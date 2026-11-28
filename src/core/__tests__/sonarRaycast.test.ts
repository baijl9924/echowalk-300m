import { describe, expect, it } from 'vitest';
import {
  castSonarEchoes,
  computeEchoAlpha,
  intersectRayRect,
  SonarEchoPoint,
} from '../sonar';
import {
  createInitialRemodelState,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  WORLD_CONFIG,
} from '../streetMap';

describe('sonar.ts 2D ray-AABB intersection and acoustic echolocation', () => {
  it('computes exact ray hit distance along +X, -X, +Y, -Y axes', () => {
    const box = { x: 100, y: 50, w: 40, h: 40 };
    expect(intersectRayRect(0, 70, 1, 0, box, 200)).toBeCloseTo(100, 5);
    expect(intersectRayRect(200, 70, -1, 0, box, 200)).toBeCloseTo(60, 5);
    expect(intersectRayRect(120, 0, 0, 1, box, 200)).toBeCloseTo(50, 5);
    expect(intersectRayRect(120, 150, 0, -1, box, 200)).toBeCloseTo(60, 5);
  });

  it('returns null when ray misses rect or rect is beyond maxDist', () => {
    const box = { x: 100, y: 50, w: 40, h: 40 };
    expect(intersectRayRect(0, 10, 1, 0, box, 200)).toBeNull();
    expect(intersectRayRect(0, 70, -1, 0, box, 200)).toBeNull();
    expect(intersectRayRect(0, 70, 1, 0, box, 80)).toBeNull();
  });

  it('handles diagonal ray intersections accurately', () => {
    const box = { x: 100, y: 100, w: 20, h: 20 };
    const d = Math.SQRT1_2;
    const hit = intersectRayRect(0, 0, d, d, box, 200);
    expect(hit).toBeCloseTo(Math.hypot(100, 100), 3);
  });

  it('handles ray starting inside rect returning distance 0', () => {
    const box = { x: 0, y: 0, w: 100, h: 100 };
    expect(intersectRayRect(50, 50, 1, 0, box, 200)).toBe(0);
  });

  it('detects shared bikes hazard echoes when casting sonar near x=220', () => {
    const remodel = createInitialRemodelState();
    const echoes = castSonarEchoes({
      originX: 220,
      originY: 274,
      maxDist: 280,
      rayCount: 72,
      nowSec: 1.0,
      ttlSec: 3.5,
      obstacles: getActiveBlockingObstacles(remodel),
      tactileSegments: getActiveTactileSegments(remodel),
      cars: [],
      goalPos: WORLD_CONFIG.GOAL_POS,
    });

    expect(echoes.some((e) => e.kind === 'hazard' && e.barrierId === 'bike-cluster-1')).toBe(true);
    expect(echoes.some((e) => e.kind === 'tactile-line')).toBe(true);
    expect(echoes.some((e) => e.kind === 'wall')).toBe(true);
  });

  it('detects moving car echoes in intersection when cars are within sonar radius', () => {
    const remodel = createInitialRemodelState();
    const echoes = castSonarEchoes({
      originX: 810,
      originY: 274,
      maxDist: 250,
      rayCount: 72,
      nowSec: 2.0,
      ttlSec: 3.0,
      obstacles: getActiveBlockingObstacles(remodel),
      tactileSegments: getActiveTactileSegments(remodel),
      cars: [{ rect: { x: 870, y: 245, w: 36, h: 66 } }],
      goalPos: WORLD_CONFIG.GOAL_POS,
    });

    expect(echoes.some((e) => e.kind === 'car')).toBe(true);
    expect(echoes.some((e) => e.kind === 'crosswalk')).toBe(true);
  });

  it('illuminates pharmacy goal beacon echoes when player is near x=1380', () => {
    const remodel = createInitialRemodelState();
    const echoes = castSonarEchoes({
      originX: 1380,
      originY: 274,
      maxDist: 260,
      rayCount: 48,
      nowSec: 5.0,
      ttlSec: 3.5,
      obstacles: getActiveBlockingObstacles(remodel),
      tactileSegments: getActiveTactileSegments(remodel),
      cars: [],
      goalPos: WORLD_CONFIG.GOAL_POS,
    });

    expect(echoes.some((e) => e.kind === 'goal')).toBe(true);
  });

  it('keeps echo alpha 0 before wave front arrives, peaks on arrival, and fades to 0 after TTL', () => {
    const echo: SonarEchoPoint = {
      x: 300,
      y: 274,
      dist: 210, // arrives at 210 / 420 = 0.5s
      kind: 'hazard',
      createdAt: 1.0,
      ttl: 2.0,
      size: 3.5,
    };

    expect(computeEchoAlpha(echo, 1.2, 420)).toBe(0);
    expect(computeEchoAlpha(echo, 1.5, 420)).toBeCloseTo(1, 2);
    const mid = computeEchoAlpha(echo, 2.5, 420);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.6);
    expect(computeEchoAlpha(echo, 3.6, 420)).toBe(0);
  });

  it('is 100% deterministic across repeated calls with identical inputs', () => {
    const remodel = createInitialRemodelState();
    const args = {
      originX: 430,
      originY: 274,
      maxDist: 250,
      rayCount: 64,
      nowSec: 3.0,
      ttlSec: 3.5,
      obstacles: getActiveBlockingObstacles(remodel),
      tactileSegments: getActiveTactileSegments(remodel),
      cars: [],
      goalPos: WORLD_CONFIG.GOAL_POS,
    };
    expect(castSonarEchoes(args)).toEqual(castSonarEchoes(args));
  });
});
