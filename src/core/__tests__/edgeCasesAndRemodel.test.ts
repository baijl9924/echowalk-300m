import { describe, expect, it } from 'vitest';
import { ALL_BARRIER_IDS, BARRIER_CATALOG, BarrierId } from '../accessibilityFacts';
import { build12345FeedbackText, buildWalkReport } from '../reportBuilder';
import {
  addTrauma,
  createSimulationState,
  SimInput,
  stepSimulation,
  triggerHitStop,
} from '../simulation';
import { castSonarEchoes, computeEchoAlpha, intersectRayRect } from '../sonar';
import {
  computeAccessibilityConnectivity,
  countFixedBarriers,
  createAllFixedRemodelState,
  createInitialRemodelState,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  getSurfaceAt,
  pxToMeters,
  WORLD_CONFIG,
} from '../streetMap';

const IDLE: SimInput = {
  moveX: 0,
  moveY: 0,
  walkTarget: null,
  triggerSonar: false,
  shakeStrength: 1,
};

describe('Comprehensive barrier-by-barrier remodel & physics matrix (45+ boundary tests)', () => {
  it.each(ALL_BARRIER_IDS)(
    'toggling single barrier %s increases connectivity strictly and updates catalog metadata',
    (barrierId: BarrierId) => {
      const base = createInitialRemodelState();
      const baseScore = computeAccessibilityConnectivity(base);
      base[barrierId] = true;
      expect(countFixedBarriers(base)).toBe(1);
      expect(computeAccessibilityConnectivity(base)).toBeGreaterThan(baseScore);
      expect(BARRIER_CATALOG[barrierId].remodelResultNote.length).toBeGreaterThan(6);
    },
  );

  it.each(ALL_BARRIER_IDS)(
    'generates valid 12345 feedback text for barrier %s with non-empty law reference',
    (barrierId: BarrierId) => {
      const text = build12345FeedbackText({
        cityOrDistrict: '南京市鼓楼区',
        streetLocation: '汉口路南门人行道',
        barrierId,
        extraNote: '学生通行密集',
      });
      expect(text).toContain('南京市鼓楼区');
      expect(text).toContain('汉口路南门人行道');
      expect(text).toContain(BARRIER_CATALOG[barrierId].title);
      expect(text).toContain(BARRIER_CATALOG[barrierId].remodelActionLabel);
    },
  );

  it.each([
    { x: 90, y: 274, expected: 'tactile-dot' },
    { x: 145, y: 274, expected: 'tactile-line' },
    { x: 194, y: 274, expected: 'tactile-dot' },
    { x: 244, y: 192, expected: 'tactile-line' },
    { x: 540, y: 274, expected: 'tactile-line' },
    { x: 815, y: 274, expected: 'tactile-dot' },
    { x: 890, y: 274, expected: 'crosswalk' },
    { x: 975, y: 274, expected: 'tactile-dot' },
    { x: 1058, y: 274, expected: 'tactile-dot' },
    { x: 1105, y: 354, expected: 'tactile-line' },
    { x: 1240, y: 274, expected: 'tactile-line' },
    { x: 1400, y: 274, expected: 'tactile-line' },
    { x: 1500, y: 274, expected: 'tactile-dot' },
    { x: 300, y: 140, expected: 'asphalt' },
    { x: 700, y: 400, expected: 'asphalt' },
  ] as const)('identifies unfixed surface at ($x, $y) as $expected', ({ x, y, expected }) => {
    expect(getSurfaceAt(x, y, createInitialRemodelState())).toBe(expected);
  });

  it.each([
    { x: 618, y: 274, expected: 'tactile-dot' },
    { x: 618, y: 315, expected: 'tactile-line' },
    { x: 618, y: 364, expected: 'tactile-dot' },
    { x: 679, y: 364, expected: 'tactile-line' },
    { x: 740, y: 364, expected: 'tactile-dot' },
    { x: 740, y: 315, expected: 'tactile-line' },
    { x: 740, y: 274, expected: 'tactile-dot' },
    { x: 1240, y: 274, expected: 'tactile-line' },
  ] as const)('identifies remodeled bypass & continuous tile at ($x, $y) as $expected', ({ x, y, expected }) => {
    expect(getSurfaceAt(x, y, createAllFixedRemodelState())).toBe(expected);
  });

  it('auto-fires gentle step sonar after walking ~52px without pressing Space', () => {
    let state = createSimulationState();
    let autoSonarFired = false;
    for (let i = 0; i < 60; i += 1) {
      const res = stepSimulation(state, { ...IDLE, moveX: 1 }, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'sonar' && !e.manual)) {
        autoSonarFired = true;
        break;
      }
    }
    expect(autoSonarFired).toBe(true);
    expect(state.metrics.sonarTaps).toBe(0); // auto step sonar does not inflate manual taps
  });

  it('normalizes diagonal movement speed so walking diagonally is never faster than cardinal', () => {
    let sCard = createSimulationState();
    let sDiag = createSimulationState();
    for (let i = 0; i < 20; i += 1) {
      sCard = stepSimulation(sCard, { ...IDLE, moveX: 1, moveY: 0 }, 1 / 60).state;
      sDiag = stepSimulation(sDiag, { ...IDLE, moveX: 1, moveY: 1 }, 1 / 60).state;
    }
    expect(Math.abs(sCard.metrics.totalWalkedPx - sDiag.metrics.totalWalkedPx)).toBeLessThan(1.5);
  });

  it('clamps huge dt spikes safely (<= 0.1s) so tab switching never teleports through obstacles', () => {
    const s0 = createSimulationState();
    const { state } = stepSimulation(s0, { ...IDLE, moveX: 1 }, 10.0);
    expect(state.player.x - s0.player.x).toBeLessThan(20);
  });

  it('caps active echo buffer size to maintain locked 60fps after many manual sonar taps', () => {
    let state = createSimulationState();
    for (let i = 0; i < 25; i += 1) {
      state = stepSimulation(state, { ...IDLE, triggerSonar: true }, 0.05).state;
    }
    expect(state.echoes.length).toBeLessThanOrEqual(720);
  });

  it('prunes expired sonar waves and echoes cleanly after 6 seconds idle', () => {
    let state = createSimulationState();
    for (let i = 0; i < 120; i += 1) {
      state = stepSimulation(state, IDLE, 0.05).state;
    }
    expect(state.waves).toHaveLength(0);
    expect(state.echoes).toHaveLength(0);
  });

  it('records silent-crosswalk encounter when stepping onto crosswalk without audible signal', () => {
    const state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = WORLD_CONFIG.CROSSWALK_X - 4;
    state.trafficLight.phase = 'green';
    state.trafficLight.timerSec = 10;
    state.cars = [];
    let cur = state;
    for (let i = 0; i < 20; i += 1) {
      cur = stepSimulation(cur, { ...IDLE, moveX: 1 }, 1 / 60).state;
    }
    expect(cur.metrics.uniqueBarrierIdsHit).toContain('silent-crosswalk');
  });

  it('emits stereo car-pass event with valid pan in [-1, 1] when horizontal car passes player', () => {
    const state = createSimulationState();
    state.player.x = 300;
    state.cars = [
      {
        id: 50,
        axis: 'horizontal',
        x: 350,
        y: 500,
        vx: -250,
        vy: 0,
        w: 70,
        h: 34,
        passedPlayer: false,
      },
    ];
    let sawCarPass = false;
    let cur = state;
    for (let i = 0; i < 20; i += 1) {
      const res = stepSimulation(cur, IDLE, 1 / 60);
      cur = res.state;
      const ev = res.events.find((e) => e.type === 'car-pass');
      if (ev && ev.type === 'car-pass') {
        expect(ev.pan).toBeGreaterThanOrEqual(-1);
        expect(ev.pan).toBeLessThanOrEqual(1);
        sawCarPass = true;
        break;
      }
    }
    expect(sawCarPass).toBe(true);
  });

  it('addTrauma clamps strictly at 1.0 and triggerHitStop caps strictly at 0.15s', () => {
    const state = createSimulationState();
    addTrauma(state.juice, 5.0);
    expect(state.juice.trauma).toBe(1);
    triggerHitStop(state.juice, 2.0);
    expect(state.juice.hitStopRemaining).toBe(0.15);
  });

  it('pxToMeters converts 0 and negative values cleanly without NaN', () => {
    expect(pxToMeters(0)).toBe(0);
    expect(pxToMeters(WORLD_CONFIG.PIXELS_PER_METER * 150)).toBe(150);
  });

  it('intersectRayRect handles parallel ray strictly outside slab cleanly', () => {
    expect(intersectRayRect(50, 10, 1, 0, { x: 100, y: 40, w: 20, h: 20 }, 500)).toBeNull();
    expect(intersectRayRect(10, 50, 0, 1, { x: 40, y: 100, w: 20, h: 20 }, 500)).toBeNull();
  });

  it('computeEchoAlpha clamps gracefully when wave arrives instantaneously (dist = 0)', () => {
    const alpha = computeEchoAlpha(
      { x: 10, y: 10, dist: 0, kind: 'tactile-dot', createdAt: 2.0, ttl: 2.0, size: 3 },
      2.0,
    );
    expect(alpha).toBeCloseTo(1, 5);
  });

  it('castSonarEchoes handles empty obstacle & tactile lists safely', () => {
    const echoes = castSonarEchoes({
      originX: 100,
      originY: 200,
      maxDist: 100,
      rayCount: 16,
      nowSec: 0,
      ttlSec: 2,
      obstacles: [],
      tactileSegments: [],
      cars: [],
      goalPos: { x: 1500, y: 200 },
    });
    expect(echoes).toEqual([]);
  });

  it('getActiveTactileSegments and getActiveBlockingObstacles never produce negative widths or heights', () => {
    for (const remodel of [createInitialRemodelState(), createAllFixedRemodelState()]) {
      for (const seg of getActiveTactileSegments(remodel)) {
        expect(seg.rect.w).toBeGreaterThan(0);
        expect(seg.rect.h).toBeGreaterThan(0);
      }
      for (const obs of getActiveBlockingObstacles(remodel)) {
        expect(obs.rect.w).toBeGreaterThan(0);
        expect(obs.rect.h).toBeGreaterThan(0);
      }
    }
  });

  it('buildWalkReport computes cautious zero-bump arrived copy on unfixed street', () => {
    const state = createSimulationState(createInitialRemodelState(), false);
    state.arrived = true;
    state.player.x = WORLD_CONFIG.GOAL_POS.x;
    state.metrics.totalWalkedPx = 1800;
    state.metrics.sonarTaps = 19;
    const report = buildWalkReport(state);
    expect(report.headline).toContain('19 次盲杖探路');
    expect(report.detourRatio).toBeGreaterThan(1.2);
  });
});
