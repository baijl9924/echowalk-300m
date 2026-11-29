import { ALL_BARRIER_IDS, BarrierId } from './accessibilityFacts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface TactileSegment {
  id: string;
  kind: 'line' | 'dot';
  orientation: 'horizontal' | 'vertical';
  rect: Rect;
  /** Optional directional guidance whispered when stepping onto a GB 50763 turn warning dot pad */
  turnHintEast?: string;
  turnHintWest?: string;
}

export interface BlockingObstacle {
  id: string;
  barrierId?: BarrierId;
  kind: 'wall' | 'curb' | 'bikes' | 'pole' | 'fence' | 'ebike' | 'cafe';
  label: string;
  rect: Rect;
}

export type SurfaceType = 'tactile-line' | 'tactile-dot' | 'crosswalk' | 'asphalt';

export type RemodelState = Record<BarrierId, boolean>;

/**
 * 1600 x 640 world units representing a 300-meter city street from Home Gate to 24h Pharmacy.
 * Straight distance from START_POS.x (90) to GOAL_POS.x (1510) = 1420 world units = 300.0 meters.
 */
export const WORLD_CONFIG = {
  WIDTH: 1600,
  HEIGHT: 640,
  SIDEWALK_TOP: 112,
  SIDEWALK_BOTTOM: 432,
  MAIN_ROAD_TOP: 432,
  MAIN_ROAD_BOTTOM: 596,
  CROSSWALK_X: 836,
  CROSSWALK_W: 124,
  START_POS: { x: 90, y: 274 } as Point,
  GOAL_POS: { x: 1510, y: 274 } as Point,
  GOAL_RADIUS: 42,
  PLAYER_RADIUS: 14,
  PIXELS_PER_METER: 1420 / 300, // 4.7333... px per real meter
} as const;

/** Exact center coordinates for clickable barrier remodel pins on the revealed panoramic map (3 obstacles + 1 crosswalk) */
export const BARRIER_PIN_POSITIONS: Record<BarrierId, Point> = {
  'bike-cluster-1': { x: 388, y: 270 },
  'dead-end-pole': { x: 677, y: 274 },
  'silent-crosswalk': { x: 898, y: 274 },
  'construction-fence': { x: 1273, y: 244 },
};

/** Non-blocking evening rainwater puddle position (~95m breather stretch) */
export const RAIN_PUDDLE_RECT: Rect = {
  x: 526,
  y: 236,
  w: 44,
  h: 76,
};

export function createInitialRemodelState(): RemodelState {
  return {
    'bike-cluster-1': false,
    'dead-end-pole': false,
    'silent-crosswalk': false,
    'construction-fence': false,
  };
}

export function createAllFixedRemodelState(): RemodelState {
  return {
    'bike-cluster-1': true,
    'dead-end-pole': true,
    'silent-crosswalk': true,
    'construction-fence': true,
  };
}

export function countFixedBarriers(remodel: RemodelState): number {
  let count = 0;
  for (const id of ALL_BARRIER_IDS) {
    if (remodel[id]) count += 1;
  }
  return count;
}

/**
 * Compute street accessibility connectivity score (0..100).
 * Real-world unfixed street starts at 26% (many broken/blocked segments);
 * fixing all 7 barriers raises connectivity smoothly to 100%.
 */
export function computeAccessibilityConnectivity(remodel: RemodelState): number {
  const fixed = countFixedBarriers(remodel);
  return Math.round(26 + (fixed / ALL_BARRIER_IDS.length) * 74);
}

/**
 * Static & dynamic solid blocking rectangles in the street world.
 * Every unfixed barrier leaves a passable (but frustrating) detour corridor so
 * players are never soft-locked.
 */
export function getActiveBlockingObstacles(remodel: RemodelState): BlockingObstacle[] {
  const obstacles: BlockingObstacle[] = [
    // Upper building shopfronts (split cleanly by the vertical side-street intersection)
    {
      id: 'wall-north-west',
      kind: 'wall',
      label: '沿街商铺墙面',
      rect: { x: 0, y: 0, w: WORLD_CONFIG.CROSSWALK_X, h: WORLD_CONFIG.SIDEWALK_TOP },
    },
    {
      id: 'wall-north-east',
      kind: 'wall',
      label: '沿街商铺与药店墙面',
      rect: {
        x: WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W,
        y: 0,
        w: WORLD_CONFIG.WIDTH - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W),
        h: WORLD_CONFIG.SIDEWALK_TOP,
      },
    },
    // Upper intersection curb guard so players stay on the sidewalk corridor
    {
      id: 'crosswalk-north-guard',
      kind: 'curb',
      label: '路口北侧机动车道边界',
      rect: { x: WORLD_CONFIG.CROSSWALK_X, y: 0, w: WORLD_CONFIG.CROSSWALK_W, h: WORLD_CONFIG.SIDEWALK_TOP },
    },
    // Lower main-road curb guard (prevents stepping blindly into horizontal 4-lane road)
    {
      id: 'curb-south',
      kind: 'curb',
      label: '人行道南侧马路牙子',
      rect: {
        x: 0,
        y: WORLD_CONFIG.SIDEWALK_BOTTOM,
        w: WORLD_CONFIG.WIDTH,
        h: WORLD_CONFIG.HEIGHT - WORLD_CONFIG.SIDEWALK_BOTTOM,
      },
    },
    // Left & right world boundaries
    {
      id: 'wall-west',
      kind: 'wall',
      label: '小区大门西侧墙',
      rect: { x: 0, y: 0, w: 32, h: WORLD_CONFIG.HEIGHT },
    },
    {
      id: 'wall-east',
      kind: 'wall',
      label: '24小时药店东侧边界',
      rect: { x: WORLD_CONFIG.WIDTH - 32, y: 0, w: 32, h: WORLD_CONFIG.HEIGHT },
    },
  ];

  // Barrier 1 (~62m): Shared bikes blocking the tactile line at x=356..420 (gives calm opening breather!)
  if (!remodel['bike-cluster-1']) {
    obstacles.push({
      id: 'obs-bike-cluster-1',
      barrierId: 'bike-cluster-1',
      kind: 'bikes',
      label: '违停共享单车群',
      rect: { x: 356, y: 214, w: 64, h: 116 },
    });
  }

  // Barrier 2 (~124m): Concrete utility pole right on the unfixed tactile line.
  // Even after remodel, the pole physically remains — tactile paving properly detours around it (GB 50763)!
  obstacles.push({
    id: 'obs-dead-end-pole',
    barrierId: remodel['dead-end-pole'] ? undefined : 'dead-end-pole',
    kind: 'pole',
    label: remodel['dead-end-pole'] ? '已做盲道绕行的电线杆' : '断头盲道直撞电线杆',
    rect: { x: 660, y: 252, w: 34, h: 48 },
  });

  // Barrier 4 (~248m, after crosswalk + warm shop + kind passerby tip): Construction fence blocking upper/center sidewalk
  if (!remodel['construction-fence']) {
    obstacles.push({
      id: 'obs-construction-fence',
      barrierId: 'construction-fence',
      kind: 'fence',
      label: '占道施工围挡',
      rect: { x: 1236, y: 152, w: 74, h: 178 },
    });
  }

  return obstacles;
}

/**
 * Active GB 50763 tactile paving segments along the 300m street:
 * includes two real-world left/right bends guided by circular warning dots (Bend #1 north + Bend #2 south)
 * plus the 3 obstacles + 1 silent crosswalk, so players genuinely experience both intact turning guidance
 * and the vulnerability of being forced off the 4mm tactile lifeline!
 */
export function getActiveTactileSegments(remodel: RemodelState): TactileSegment[] {
  const y = 262;
  const h = 24;
  const segs: TactileSegment[] = [
    // Start warning dot pad outside home gate
    {
      id: 'tactile-start-dot',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 76, y: y - 4, w: 32, h: h + 8 },
    },
    // Home gate -> Bend #1 approach (x = 108..180, y = 274)
    {
      id: 'tactile-seg-1a',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 108, y, w: 72, h },
    },
    // === BEND #1 (~22m): Real GB 50763 Left (North) Turn -> East along storefronts -> Right (South) back ===
    {
      id: 'tactile-bend1-dot-1',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 180, y, w: 28, h },
      turnHintEast: '脚下圆点提示砖——完好盲道在此向左转弯，左转顺着黄线走。',
      turnHintWest: '脚下圆点提示砖——盲道直通前方小区大门。',
    },
    {
      id: 'tactile-bend1-v-up',
      kind: 'line',
      orientation: 'vertical',
      rect: { x: 182, y: 204, w: 24, h: 58 },
    },
    {
      id: 'tactile-bend1-dot-2',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 180, y: 180, w: 28, h },
      turnHintEast: '脚下圆点提示砖——向右转，顺着商铺门前的盲道直行。',
      turnHintWest: '脚下圆点提示砖——向左转回到主街盲道。',
    },
    {
      id: 'tactile-bend1-top',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 208, y: 180, w: 72, h },
    },
    {
      id: 'tactile-bend1-dot-3',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 280, y: 180, w: 28, h },
      turnHintEast: '脚下圆点提示砖——盲道在此向右转弯，准备并回主路。',
      turnHintWest: '脚下圆点提示砖——向左转沿商铺门前直行。',
    },
    {
      id: 'tactile-bend1-v-down',
      kind: 'line',
      orientation: 'vertical',
      rect: { x: 282, y: 204, w: 24, h: 58 },
    },
    {
      id: 'tactile-bend1-dot-4',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 280, y, w: 28, h },
      turnHintEast: '脚下圆点提示砖——向左转回正前方，顺着主路盲道直行。',
      turnHintWest: '脚下圆点提示砖——向右转进入北侧弯道盲道。',
    },
    // Main stretch -> Shared Bikes -> Rain Puddle -> Pole approach (x = 308..604)
    {
      id: 'tactile-seg-1b',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 308, y, w: 296, h },
    },
  ];

  if (remodel['dead-end-pole']) {
    // Compliant GB 50763 detour cleanly routing south around the utility pole with dot warning corners!
    segs.push(
      {
        id: 'tactile-pole-dot-1',
        kind: 'dot',
        orientation: 'horizontal',
        rect: { x: 604, y, w: 28, h },
        turnHintEast: '脚下圆点提示砖——整改后的合规盲道向右绕开电线杆。',
        turnHintWest: '脚下圆点提示砖——已绕过电线杆，继续直行。',
      },
      {
        id: 'tactile-pole-v-down',
        kind: 'line',
        orientation: 'vertical',
        rect: { x: 606, y: y + h, w: 24, h: 66 },
      },
      {
        id: 'tactile-pole-dot-2',
        kind: 'dot',
        orientation: 'horizontal',
        rect: { x: 604, y: y + h + 66, w: 28, h },
        turnHintEast: '脚下圆点提示砖——向左转，沿绕行盲道直行。',
      },
      {
        id: 'tactile-pole-bypass',
        kind: 'line',
        orientation: 'horizontal',
        rect: { x: 632, y: y + h + 66, w: 94, h },
      },
      {
        id: 'tactile-pole-dot-3',
        kind: 'dot',
        orientation: 'horizontal',
        rect: { x: 726, y: y + h + 66, w: 28, h },
        turnHintEast: '脚下圆点提示砖——向左转回到主盲道。',
      },
      {
        id: 'tactile-pole-v-up',
        kind: 'line',
        orientation: 'vertical',
        rect: { x: 728, y: y + h, w: 24, h: 66 },
      },
      {
        id: 'tactile-pole-dot-4',
        kind: 'dot',
        orientation: 'horizontal',
        rect: { x: 726, y, w: 28, h },
        turnHintEast: '脚下圆点提示砖——向右转直行，前方临近斑马线路口。',
      },
    );
  } else {
    // Infamous dead-end tactile paving running straight into the concrete utility pole!
    segs.push({
      id: 'tactile-dead-end-into-pole',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 604, y, w: 56, h },
    });
  }

  // Post-pole -> Crosswalk -> Bend #2 (South turn & back) -> Construction fence -> 24h Pharmacy
  segs.push(
    {
      id: 'tactile-seg-2',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 754, y, w: 52, h },
    },
    // West crosswalk warning dot strip
    {
      id: 'tactile-cross-west-dot',
      kind: 'dot',
      orientation: 'vertical',
      rect: { x: 806, y: y - 10, w: 26, h: h + 20 },
    },
    // East crosswalk warning dot strip
    {
      id: 'tactile-cross-east-dot',
      kind: 'dot',
      orientation: 'vertical',
      rect: { x: 964, y: y - 10, w: 26, h: h + 20 },
    },
    // Crosswalk east -> Bend #2 approach (x = 990..1044)
    {
      id: 'tactile-seg-3a',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 990, y, w: 54, h },
    },
    // === BEND #2 (~202m): Real GB 50763 Right (South) Turn around street corner -> East -> Left (North) back ===
    {
      id: 'tactile-bend2-dot-1',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 1044, y, w: 28, h },
      turnHintEast: '脚下圆点提示砖——盲道向右转弯绕开街角，顺着右侧黄线走。',
      turnHintWest: '脚下圆点提示砖——向右转回正前方，前面就是回程斑马线。',
    },
    {
      id: 'tactile-bend2-v-down',
      kind: 'line',
      orientation: 'vertical',
      rect: { x: 1046, y: y + h, w: 24, h: 56 },
    },
    {
      id: 'tactile-bend2-dot-2',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 1044, y: y + h + 56, w: 28, h },
      turnHintEast: '脚下圆点提示砖——向左转继续向东直行。',
      turnHintWest: '脚下圆点提示砖——向右转，准备回到斑马线直道。',
    },
    {
      id: 'tactile-bend2-bot',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 1072, y: y + h + 56, w: 68, h },
    },
    {
      id: 'tactile-bend2-dot-3',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 1140, y: y + h + 56, w: 28, h },
      turnHintEast: '脚下圆点提示砖——盲道向左转弯，回到主街盲道。',
      turnHintWest: '脚下圆点提示砖——向右转沿街角弯道继续向西。',
    },
    {
      id: 'tactile-bend2-v-up',
      kind: 'line',
      orientation: 'vertical',
      rect: { x: 1142, y: y + h, w: 24, h: 56 },
    },
    {
      id: 'tactile-bend2-dot-4',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 1140, y, w: 28, h },
      turnHintEast: '脚下圆点提示砖——向右转回正前方，直通 24 小时药店方向。',
      turnHintWest: '脚下圆点提示砖——盲道向左转弯绕开街角，顺着左侧黄线走。',
    },
    // Post-bend -> Construction fence -> 24h Pharmacy approach (x = 1168..1482)
    {
      id: 'tactile-seg-3b',
      kind: 'line',
      orientation: 'horizontal',
      rect: { x: 1168, y, w: 314, h },
    },
    {
      id: 'tactile-goal-dot',
      kind: 'dot',
      orientation: 'horizontal',
      rect: { x: 1482, y: y - 8, w: 36, h: h + 16 },
    },
  );

  return segs;
}

export function pointInRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

export function getTactileSegmentAt(
  x: number,
  y: number,
  remodel: RemodelState,
): TactileSegment | null {
  const segs = getActiveTactileSegments(remodel);
  for (const s of segs) {
    if (s.kind === 'dot' && pointInRect(x, y, s.rect, 6)) {
      return s;
    }
  }
  for (const s of segs) {
    if (s.kind === 'line' && pointInRect(x, y, s.rect, 6)) {
      return s;
    }
  }
  return null;
}

/**
 * Find the exact closest point on any active tactile paving segment (supports curved/bent paths!).
 */
export function getNearestTactilePoint(
  x: number,
  y: number,
  remodel: RemodelState,
): Point {
  const segs = getActiveTactileSegments(remodel);
  let bestX = x;
  let bestY = 274;
  let bestDistSq = Infinity;
  for (const s of segs) {
    const cx = Math.max(s.rect.x, Math.min(x, s.rect.x + s.rect.w));
    const cy = Math.max(s.rect.y, Math.min(y, s.rect.y + s.rect.h));
    const dSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestY = cy;
    }
  }
  return { x: bestX, y: bestY };
}

export function getSurfaceAt(x: number, y: number, remodel: RemodelState): SurfaceType {
  if (
    x >= WORLD_CONFIG.CROSSWALK_X &&
    x <= WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W
  ) {
    return 'crosswalk';
  }

  const segs = getActiveTactileSegments(remodel);
  // Check warning dots first so intersections take priority over lines
  for (const s of segs) {
    if (s.kind === 'dot' && pointInRect(x, y, s.rect, 6)) {
      return 'tactile-dot';
    }
  }
  for (const s of segs) {
    if (s.kind === 'line' && pointInRect(x, y, s.rect, 6)) {
      return 'tactile-line';
    }
  }
  return 'asphalt';
}

export function pxToMeters(px: number): number {
  return Math.round((px / WORLD_CONFIG.PIXELS_PER_METER) * 10) / 10;
}
