import { describe, expect, it } from 'vitest';
import {
  ALL_BARRIER_IDS,
  BARRIER_CATALOG,
  HONEST_BOUNDARIES,
  LAW_ARTICLES,
  OFFICIAL_STATS,
} from '../accessibilityFacts';
import {
  BARRIER_PIN_POSITIONS,
  computeAccessibilityConnectivity,
  countFixedBarriers,
  createAllFixedRemodelState,
  createInitialRemodelState,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  getSurfaceAt,
  pointInRect,
  pxToMeters,
  RAIN_PUDDLE_RECT,
  WORLD_CONFIG,
} from '../streetMap';

describe('accessibilityFacts.ts verified stats & legal citations', () => {
  it('stores official China visually impaired population benchmark (17.31 million)', () => {
    expect(OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_COUNT).toBe(17_310_000);
    expect(OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL).toBe('1731 万');
    expect(OFFICIAL_STATS.SIGHTED_WALK_METERS).toBe(300);
    expect(OFFICIAL_STATS.TACTILE_RIDGE_HEIGHT_MM).toBe(4);
  });

  it('cites exact 2023 Barrier-Free Law Articles 21 & 28 and GB 50763-2012', () => {
    expect(LAW_ARTICLES.LAW_ART_21.title).toContain('第二十一条');
    expect(LAW_ARTICLES.LAW_ART_21.summary).toContain('过街音响');
    expect(LAW_ARTICLES.LAW_ART_28.title).toContain('第二十八条');
    expect(LAW_ARTICLES.LAW_ART_28.summary).toContain('非法占用');
    expect(LAW_ARTICLES.GB_50763_TACTILE.title).toContain('GB 50763-2012');
    expect(LAW_ARTICLES.GB_50763_TACTILE.summary).toContain('行进盲道');
    expect(LAW_ARTICLES.GB_50763_TACTILE.summary).toContain('提示盲道');
  });

  it('defines complete metadata for all 4 core city blind-path barriers (3 obstacles + 1 silent crosswalk)', () => {
    expect(ALL_BARRIER_IDS).toHaveLength(4);
    for (const id of ALL_BARRIER_IDS) {
      const meta = BARRIER_CATALOG[id];
      expect(meta.id).toBe(id);
      expect(meta.collisionWhisper.length).toBeGreaterThan(8);
      expect(meta.lawReference.length).toBeGreaterThan(6);
      expect(meta.remodelActionLabel.length).toBeGreaterThan(4);
    }
  });

  it('declares clear honest boundaries (not blind navigation software, zero upload)', () => {
    expect(HONEST_BOUNDARIES.NOT_NAVIGATION).toContain('并非真实视障导航软件');
    expect(HONEST_BOUNDARIES.PRIVACY_OFFLINE).toContain('断网可用');
  });
});

describe('streetMap.ts topology, GB 50763 tactile tiles & remodel state', () => {
  it('maps straight start-to-goal distance to exactly 300.0 meters', () => {
    const straightPx = WORLD_CONFIG.GOAL_POS.x - WORLD_CONFIG.START_POS.x;
    expect(pxToMeters(straightPx)).toBe(300);
  });

  it('starts with 0 fixed barriers (connectivity 26%) and climbs monotonically to 100%', () => {
    const remodel = createInitialRemodelState();
    expect(countFixedBarriers(remodel)).toBe(0);
    let prev = computeAccessibilityConnectivity(remodel);
    expect(prev).toBe(26);

    for (const id of ALL_BARRIER_IDS) {
      remodel[id] = true;
      const next = computeAccessibilityConnectivity(remodel);
      expect(next).toBeGreaterThan(prev);
      prev = next;
    }
    expect(countFixedBarriers(remodel)).toBe(4);
    expect(prev).toBe(100);
    expect(computeAccessibilityConnectivity(createAllFixedRemodelState())).toBe(100);
  });

  it('removes blocking shared bikes & construction fence when remodeled while keeping physical pole', () => {
    const initialObs = getActiveBlockingObstacles(createInitialRemodelState());
    const fixedObs = getActiveBlockingObstacles(createAllFixedRemodelState());

    expect(initialObs.some((o) => o.barrierId === 'bike-cluster-1')).toBe(true);
    expect(initialObs.some((o) => o.barrierId === 'dead-end-pole')).toBe(true);
    expect(initialObs.some((o) => o.barrierId === 'construction-fence')).toBe(true);

    expect(fixedObs.filter((o) => o.barrierId !== undefined)).toHaveLength(0);
    // The physical pole still exists as a non-hazard object once tactile paving routes around it
    expect(fixedObs.some((o) => o.id === 'obs-dead-end-pole')).toBe(true);
  });

  it('keeps a passable detour corridor around every unfixed sidewalk barrier (no soft-lock)', () => {
    const obs = getActiveBlockingObstacles(createInitialRemodelState());
    const minPassableGap = WORLD_CONFIG.PLAYER_RADIUS * 2 + 12;

    for (const item of obs) {
      if (!item.barrierId) continue;
      const northGap = item.rect.y - WORLD_CONFIG.SIDEWALK_TOP;
      const southGap = WORLD_CONFIG.SIDEWALK_BOTTOM - (item.rect.y + item.rect.h);
      expect(Math.max(northGap, southGap), `${item.id} detour gap`).toBeGreaterThanOrEqual(
        minPassableGap,
      );
    }
  });

  it('reroutes GB 50763 tactile segments around the utility pole with warning dot corners when fixed', () => {
    const unfixedSegs = getActiveTactileSegments(createInitialRemodelState());
    const fixedSegs = getActiveTactileSegments(createAllFixedRemodelState());

    expect(unfixedSegs.some((s) => s.id === 'tactile-dead-end-into-pole')).toBe(true);
    expect(fixedSegs.some((s) => s.id === 'tactile-pole-bypass')).toBe(true);
    expect(fixedSegs.filter((s) => s.id.startsWith('tactile-pole-dot-'))).toHaveLength(4);
  });

  it('places the non-blocking rainy-night puddle cleanly along the tactile stretch between bikes and pole', () => {
    expect(RAIN_PUDDLE_RECT.x).toBeGreaterThan(420);
    expect(RAIN_PUDDLE_RECT.x + RAIN_PUDDLE_RECT.w).toBeLessThan(650);
    expect(pointInRect(RAIN_PUDDLE_RECT.x + 10, 274, RAIN_PUDDLE_RECT)).toBe(true);
    expect(getSurfaceAt(1240, 274, createInitialRemodelState())).toBe('tactile-line');
  });

  it('classifies start dot pad, bends, main tactile line, crosswalk, and plain asphalt accurately', () => {
    const remodel = createInitialRemodelState();
    expect(getSurfaceAt(90, 274, remodel)).toBe('tactile-dot');
    expect(getSurfaceAt(140, 274, remodel)).toBe('tactile-line');
    expect(getSurfaceAt(194, 274, remodel)).toBe('tactile-dot'); // Bend #1 left turn dot pad
    expect(getSurfaceAt(240, 192, remodel)).toBe('tactile-line'); // Bend #1 north corridor
    expect(getSurfaceAt(895, 274, remodel)).toBe('crosswalk');
    expect(getSurfaceAt(1058, 274, remodel)).toBe('tactile-dot'); // Bend #2 right turn dot pad
    expect(getSurfaceAt(1105, 354, remodel)).toBe('tactile-line'); // Bend #2 south corridor
    expect(getSurfaceAt(200, 390, remodel)).toBe('asphalt');
    expect(getSurfaceAt(1500, 274, remodel)).toBe('tactile-dot');
  });

  it('places all 4 remodel pin positions strictly inside world bounds', () => {
    for (const id of ALL_BARRIER_IDS) {
      const p = BARRIER_PIN_POSITIONS[id];
      expect(p.x).toBeGreaterThan(32);
      expect(p.x).toBeLessThan(WORLD_CONFIG.WIDTH - 32);
      expect(p.y).toBeGreaterThanOrEqual(WORLD_CONFIG.SIDEWALK_TOP);
      expect(p.y).toBeLessThanOrEqual(WORLD_CONFIG.SIDEWALK_BOTTOM);
    }
  });

  it('evaluates pointInRect with optional padding accurately', () => {
    const r = { x: 10, y: 20, w: 30, h: 40 };
    expect(pointInRect(10, 20, r)).toBe(true);
    expect(pointInRect(40, 60, r)).toBe(true);
    expect(pointInRect(5, 20, r)).toBe(false);
    expect(pointInRect(5, 20, r, 5)).toBe(true);
  });
});
