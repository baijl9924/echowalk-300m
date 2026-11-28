import {
  BARRIER_CATALOG,
  BarrierId,
  LAW_ARTICLES,
  OFFICIAL_STATS,
} from './accessibilityFacts';
import { SimulationState } from './simulation';
import {
  computeAccessibilityConnectivity,
  pxToMeters,
  WORLD_CONFIG,
} from './streetMap';

export interface WalkReport {
  isRemodeledRun: boolean;
  arrived: boolean;
  actualMeters: number;
  sightedShortestMeters: number;
  detourRatio: number;
  elapsedSec: number;
  sonarTaps: number;
  totalBumps: number;
  uniqueBarriersHit: BarrierId[];
  crosswalkNearMisses: number;
  tactileCoveragePercent: number;
  offTactilePercent: number;
  connectivityPercent: number;
  headline: string;
  subline: string;
}

export interface Feedback12345Input {
  cityOrDistrict: string;
  streetLocation: string;
  barrierId: BarrierId;
  extraNote: string;
}

/**
 * Build a 100% real, zero-fabricated analytical report from the player's actual walk run.
 */
export function buildWalkReport(state: SimulationState): WalkReport {
  const m = state.metrics;
  const actualMeters = Math.max(0, pxToMeters(m.totalWalkedPx));
  const sightedShortestMeters = OFFICIAL_STATS.SIGHTED_WALK_METERS;

  // Measure straight horizontal progress achieved (so even early reveal computes honest ratio!)
  const straightAchievedMeters = Math.max(
    1,
    pxToMeters(Math.max(0, state.player.x - WORLD_CONFIG.START_POS.x)),
  );
  const ratioBase = state.arrived ? sightedShortestMeters : straightAchievedMeters;
  const detourRatio =
    actualMeters > 0 ? Math.round((actualMeters / ratioBase) * 100) / 100 : 1;

  const totalMoveTime = m.onTactileTimeSec + m.offTactileTimeSec;
  const tactileCoveragePercent =
    totalMoveTime > 0 ? Math.round((m.onTactileTimeSec / totalMoveTime) * 100) : 100;
  const offTactilePercent = 100 - tactileCoveragePercent;
  const connectivityPercent = computeAccessibilityConnectivity(state.remodel);

  let headline = '';
  let subline = '';

  if (state.isRemodeledRun && m.bumps.length === 0) {
    headline = '零碰撞！改造后的 300 米，盲道终于能让人安心走完';
    subline = `街区无障碍连通度 ${connectivityPercent}%：移走违停单车、补齐断头盲道、装上过街音响后，你全程顺畅抵达药店。`;
  } else if (state.arrived && m.bumps.length >= 3) {
    headline = `短短 300 米，你在黑暗里撞上了 ${m.bumps.length} 次人为与设计障碍`;
    subline = `健全人直线只需 300 米，你实际摸索走了 ${actualMeters} 米（绕行 ${detourRatio} 倍），有 ${offTactilePercent}% 的路被迫离开盲道。`;
  } else if (state.arrived) {
    headline = `你凭借 ${m.sonarTaps} 次盲杖探路，摸索走完了这 300 米`;
    subline = `即便非常谨慎，你仍被迫绕行至 ${actualMeters} 米，途中遭遇 ${m.uniqueBarrierIdsHit.length} 类现实盲道障碍。`;
  } else {
    headline = `走到第 ${Math.round(straightAchievedMeters)} 米时拉亮了黑幕`;
    subline = `短短一段路已触发 ${m.bumps.length} 次碰撞与 ${offTactilePercent}% 的盲道偏离——这正是许多视障者“不敢独自出门”的真实日常。`;
  }

  return {
    isRemodeledRun: state.isRemodeledRun,
    arrived: state.arrived,
    actualMeters,
    sightedShortestMeters,
    detourRatio,
    elapsedSec: Math.round(m.timeElapsedSec * 10) / 10,
    sonarTaps: m.sonarTaps,
    totalBumps: m.bumps.length,
    uniqueBarriersHit: [...m.uniqueBarrierIdsHit],
    crosswalkNearMisses: m.crosswalkNearMisses,
    tactileCoveragePercent,
    offTactilePercent,
    connectivityPercent,
    headline,
    subline,
  };
}

/**
 * Generate a calm, polite, legally grounded 12345 citizen hotline / municipal mini-program
 * feedback message citing the exact 2023 Barrier-Free Environment Construction Law & GB 50763.
 */
export function build12345FeedbackText(input: Feedback12345Input): string {
  const meta = BARRIER_CATALOG[input.barrierId];
  const area = input.cityOrDistrict.trim() || '（请填写所在城市/区县）';
  const loc = input.streetLocation.trim() || '（请填写具体道路名称及附近门牌/校门/地铁口）';
  const note = input.extraNote.trim();

  const lawCitation =
    input.barrierId === 'silent-crosswalk'
      ? LAW_ARTICLES.LAW_ART_21.title
      : input.barrierId === 'dead-end-pole' || input.barrierId === 'broken-tactile'
        ? `${LAW_ARTICLES.GB_50763_TACTILE.title} 及 ${LAW_ARTICLES.LAW_ART_21.title}`
        : LAW_ARTICLES.LAW_ART_28.title;

  const lines = [
    `【无障碍盲道设施问题反映】`,
    `所在区域：${area}`,
    `具体位置：${loc}`,
    `问题类型：${meta.reportCategory}`,
    `现场情况：该路段存在「${meta.title}」问题，导致视障行人无法连续安全通行${note ? `；补充说明：${note}` : ''}。`,
    `法规依据：依据${lawCitation}相关规定，市政人行道盲道及重点路口过街音响提示装置应当按标准连续设置并严禁非法占用或损坏。`,
    `诉求建议：恳请相关市政/城管/交通主管部门核实并协助整改（${meta.remodelActionLabel}），感谢对城市无障碍环境的守护！`,
  ];

  return lines.join('\n');
}
