import { describe, expect, it } from 'vitest';
import { ALL_BARRIER_IDS, LAW_ARTICLES } from '../accessibilityFacts';
import { build12345FeedbackText, buildWalkReport } from '../reportBuilder';
import { createSimulationState } from '../simulation';
import { createAllFixedRemodelState, createInitialRemodelState, WORLD_CONFIG } from '../streetMap';

describe('reportBuilder.ts real walk analytics and 12345 legal feedback generator', () => {
  it('computes honest detour ratio and bump headline for a bumpy arrived run', () => {
    const state = createSimulationState(createInitialRemodelState(), false);
    state.arrived = true;
    state.player.x = WORLD_CONFIG.GOAL_POS.x;
    state.metrics.totalWalkedPx = 1420 * 1.55; // 465m walked for 300m street
    state.metrics.onTactileTimeSec = 18;
    state.metrics.offTactileTimeSec = 12;
    state.metrics.sonarTaps = 22;
    state.metrics.bumps = [
      { barrierId: 'bike-cluster-1', timeSec: 5, x: 280, y: 274, label: '违停共享单车群占道' },
      { barrierId: 'dead-end-pole', timeSec: 11, x: 500, y: 274, label: '断头盲道直撞电线杆' },
      { barrierId: 'construction-fence', timeSec: 17, x: 655, y: 274, label: '无替代通道的施工围挡' },
    ];
    state.metrics.uniqueBarrierIdsHit = [
      'bike-cluster-1',
      'dead-end-pole',
      'construction-fence',
    ];

    const report = buildWalkReport(state);
    expect(report.actualMeters).toBeCloseTo(465, 0);
    expect(report.sightedShortestMeters).toBe(300);
    expect(report.detourRatio).toBeCloseTo(1.55, 2);
    expect(report.tactileCoveragePercent).toBe(60);
    expect(report.offTactilePercent).toBe(40);
    expect(report.totalBumps).toBe(3);
    expect(report.headline).toContain('撞上了 3 次');
  });

  it('celebrates zero-bump remodeled walk with 100% connectivity', () => {
    const state = createSimulationState(createAllFixedRemodelState(), true);
    state.arrived = true;
    state.player.x = WORLD_CONFIG.GOAL_POS.x;
    state.metrics.totalWalkedPx = 1480;
    state.metrics.onTactileTimeSec = 24;
    state.metrics.offTactileTimeSec = 1;
    state.metrics.bumps = [];

    const report = buildWalkReport(state);
    expect(report.isRemodeledRun).toBe(true);
    expect(report.connectivityPercent).toBe(100);
    expect(report.totalBumps).toBe(0);
    expect(report.headline).toContain('零碰撞');
  });

  it('handles early reveal mid-street honestly without dividing by zero', () => {
    const state = createSimulationState(createInitialRemodelState(), false);
    state.arrived = false;
    state.player.x = WORLD_CONFIG.START_POS.x;
    const report = buildWalkReport(state);
    expect(report.arrived).toBe(false);
    expect(report.detourRatio).toBe(1);
    expect(report.tactileCoveragePercent).toBe(100);
    expect(report.headline).toContain('拉亮了黑幕');
  });

  it('generates legally grounded 12345 feedback citing Article 21 for silent crosswalk', () => {
    const text = build12345FeedbackText({
      cityOrDistrict: '杭州市西湖区',
      streetLocation: '文三路学院路交叉口东侧斑马线',
      barrierId: 'silent-crosswalk',
      extraNote: '早晚高峰车流量大',
    });
    expect(text).toContain('杭州市西湖区');
    expect(text).toContain('文三路学院路交叉口东侧斑马线');
    expect(text).toContain(LAW_ARTICLES.LAW_ART_21.title);
    expect(text).toContain('早晚高峰车流量大');
  });

  it('cites Article 28 for illegal bike/ebike/construction occupation barriers', () => {
    for (const id of ['bike-cluster-1', 'construction-fence', 'ebike-block', 'bike-cluster-2'] as const) {
      const text = build12345FeedbackText({
        cityOrDistrict: '上海市杨浦区',
        streetLocation: '大学路南侧人行道',
        barrierId: id,
        extraNote: '',
      });
      expect(text).toContain(LAW_ARTICLES.LAW_ART_28.title);
    }
  });

  it('cites GB 50763-2012 for dead-end pole and broken tactile barriers', () => {
    for (const id of ['dead-end-pole', 'broken-tactile'] as const) {
      const text = build12345FeedbackText({
        cityOrDistrict: '北京市海淀区',
        streetLocation: '中关村南大街',
        barrierId: id,
        extraNote: '',
      });
      expect(text).toContain('GB 50763-2012');
    }
  });

  it('provides helpful placeholder prompts when user leaves location fields blank', () => {
    for (const id of ALL_BARRIER_IDS) {
      const text = build12345FeedbackText({
        cityOrDistrict: '',
        streetLocation: '',
        barrierId: id,
        extraNote: '',
      });
      expect(text).toContain('请填写所在城市/区县');
      expect(text).toContain('请填写具体道路名称');
    }
  });
});
