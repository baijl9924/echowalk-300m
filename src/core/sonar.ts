import { BarrierId } from './accessibilityFacts';
import {
  BlockingObstacle,
  Point,
  Rect,
  TactileSegment,
  WORLD_CONFIG,
} from './streetMap';

export type EchoKind =
  | 'hazard'
  | 'wall'
  | 'tactile-line'
  | 'tactile-dot'
  | 'crosswalk'
  | 'goal'
  | 'car';

export interface SonarEchoPoint {
  x: number;
  y: number;
  /** Distance from wave origin when created (controls wave-front reveal timing) */
  dist: number;
  kind: EchoKind;
  createdAt: number;
  ttl: number;
  barrierId?: BarrierId;
  size: number;
}

export interface SonarWave {
  id: number;
  originX: number;
  originY: number;
  radius: number;
  maxRadius: number;
  speed: number;
  createdAt: number;
  isManual: boolean;
  colorKind: 'sonar' | 'hazard' | 'clear';
}

/**
 * Exact 2D ray vs Axis-Aligned Bounding Box (slab method).
 * Returns distance t along ray (ox, oy) + t*(dx, dy) in [0, maxDist], or null if no hit.
 */
export function intersectRayRect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  rect: Rect,
  maxDist: number,
): number | null {
  const minX = rect.x;
  const maxX = rect.x + rect.w;
  const minY = rect.y;
  const maxY = rect.y + rect.h;

  let tMin = 0;
  let tMax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const invDx = 1 / dx;
    let t1 = (minX - ox) * invDx;
    let t2 = (maxX - ox) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const invDy = 1 / dy;
    let t1 = (minY - oy) * invDy;
    let t2 = (maxY - oy) * invDy;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= maxDist ? tMin : null;
}

/**
 * Cast N radial acoustic rays from (originX, originY) against all active street obstacles,
 * cars, crosswalk stripes, goal pharmacy beacon, and GB 50763 tactile tiles.
 * Produces deterministic echo points that light up progressively as the sonar ring passes them.
 */
export function castSonarEchoes(params: {
  originX: number;
  originY: number;
  maxDist: number;
  rayCount: number;
  nowSec: number;
  ttlSec: number;
  obstacles: BlockingObstacle[];
  tactileSegments: TactileSegment[];
  cars: Array<{ rect: Rect }>;
  goalPos: Point;
}): SonarEchoPoint[] {
  const {
    originX,
    originY,
    maxDist,
    rayCount,
    nowSec,
    ttlSec,
    obstacles,
    tactileSegments,
    cars,
    goalPos,
  } = params;

  const echoes: SonarEchoPoint[] = [];

  // 1. Radial raycasting against solid walls, barriers, and active cars
  const step = (Math.PI * 2) / Math.max(8, rayCount);
  for (let i = 0; i < rayCount; i += 1) {
    const angle = i * step;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    let bestDist = maxDist + 1;
    let bestKind: EchoKind | null = null;
    let bestBarrierId: BarrierId | undefined;

    for (const obs of obstacles) {
      const t = intersectRayRect(originX, originY, dx, dy, obs.rect, maxDist);
      if (t !== null && t < bestDist) {
        bestDist = t;
        bestKind = obs.kind === 'wall' || obs.kind === 'curb' ? 'wall' : 'hazard';
        bestBarrierId = obs.barrierId;
      }
    }

    for (const car of cars) {
      const t = intersectRayRect(originX, originY, dx, dy, car.rect, maxDist);
      if (t !== null && t < bestDist) {
        bestDist = t;
        bestKind = 'car';
        bestBarrierId = 'silent-crosswalk';
      }
    }

    if (bestKind !== null && bestDist <= maxDist) {
      echoes.push({
        x: originX + dx * bestDist,
        y: originY + dy * bestDist,
        dist: bestDist,
        kind: bestKind,
        createdAt: nowSec,
        ttl: bestKind === 'hazard' ? ttlSec * 1.25 : ttlSec,
        barrierId: bestBarrierId,
        size: bestKind === 'hazard' || bestKind === 'car' ? 3.8 : 2.4,
      });
    }
  }

  // 2. Sample tactile paving ridges within sonar radius (illuminated in warm GB 50763 gold!)
  const tileSampleStep = 18;
  for (const seg of tactileSegments) {
    const r = seg.rect;
    // Quick bounding-box reject
    const nearestX = Math.max(r.x, Math.min(originX, r.x + r.w));
    const nearestY = Math.max(r.y, Math.min(originY, r.y + r.h));
    if (Math.hypot(nearestX - originX, nearestY - originY) > maxDist) continue;

    for (let sx = r.x + 8; sx < r.x + r.w; sx += tileSampleStep) {
      for (let sy = r.y + 8; sy < r.y + r.h; sy += tileSampleStep) {
        const d = Math.hypot(sx - originX, sy - originY);
        if (d <= maxDist) {
          echoes.push({
            x: sx,
            y: sy,
            dist: d,
            kind: seg.kind === 'dot' ? 'tactile-dot' : 'tactile-line',
            createdAt: nowSec,
            ttl: ttlSec * 1.15,
            size: seg.kind === 'dot' ? 3.4 : 2.6,
          });
        }
      }
    }
  }

  // 3. Crosswalk zebra-stripe echoes when approaching the intersection
  const cwLeft = WORLD_CONFIG.CROSSWALK_X;
  const cwRight = cwLeft + WORLD_CONFIG.CROSSWALK_W;
  if (Math.abs(originX - (cwLeft + cwRight) / 2) <= maxDist + 80) {
    for (let cy = WORLD_CONFIG.SIDEWALK_TOP + 24; cy < WORLD_CONFIG.SIDEWALK_BOTTOM; cy += 36) {
      for (const cx of [cwLeft + 18, cwLeft + 62, cwRight - 18]) {
        const d = Math.hypot(cx - originX, cy - originY);
        if (d <= maxDist) {
          echoes.push({
            x: cx,
            y: cy,
            dist: d,
            kind: 'crosswalk',
            createdAt: nowSec,
            ttl: ttlSec,
            size: 2.8,
          });
        }
      }
    }
  }

  // 4. Pharmacy entrance warm beacon echoes when within range
  const goalDist = Math.hypot(goalPos.x - originX, goalPos.y - originY);
  if (goalDist <= maxDist + 40) {
    for (let a = 0; a < 10; a += 1) {
      const ang = (a / 10) * Math.PI * 2;
      const gx = goalPos.x + Math.cos(ang) * 26;
      const gy = goalPos.y + Math.sin(ang) * 26;
      echoes.push({
        x: gx,
        y: gy,
        dist: Math.hypot(gx - originX, gy - originY),
        kind: 'goal',
        createdAt: nowSec,
        ttl: ttlSec * 1.3,
        size: 3.6,
      });
    }
  }

  return echoes;
}

/**
 * Compute smooth visibility alpha [0..1] for an echo point given wave propagation & age decay.
 */
export function computeEchoAlpha(
  echo: SonarEchoPoint,
  nowSec: number,
  waveSpeed = 420,
): number {
  const age = nowSec - echo.createdAt;
  const arriveTime = echo.dist / waveSpeed;
  if (age < arriveTime) return 0;
  const visibleAge = age - arriveTime;
  if (visibleAge >= echo.ttl) return 0;
  const norm = 1 - visibleAge / echo.ttl;
  return Math.pow(Math.max(0, Math.min(1, norm)), 1.45);
}
