import {
  BARRIER_CATALOG,
  BarrierId,
  BumpMaterial,
} from './accessibilityFacts';
import { castSonarEchoes, SonarEchoPoint, SonarWave } from './sonar';
import {
  BlockingObstacle,
  createInitialRemodelState,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  getNearestTactilePoint,
  getSurfaceAt,
  getTactileSegmentAt,
  Point,
  pointInRect,
  RAIN_PUDDLE_RECT,
  Rect,
  RemodelState,
  SurfaceType,
  WORLD_CONFIG,
} from './streetMap';

export interface SimInput {
  /** Normalized movement axes [-1..1] (2D top-down mode) */
  moveX: number;
  moveY: number;
  /** Optional click/tap-to-walk target in world coordinates */
  walkTarget: Point | null;
  /** Trigger manual full-range cane sonar tap this tick */
  triggerSonar: boolean;
  /** Request a passing stranger to stop and guide player around the current obstacle by the elbow */
  requestHelp?: boolean;
  /** Player accessibility toggle for shake strength (0 or 1) */
  shakeStrength: number;
  /** Optional first-person steering mode (forward/back along player.angle, yaw turn, strafe) */
  firstPerson?: {
    forward: number; // [-1..1]
    strafe: number; // [-1..1]
    turn: number; // [-1..1] keyboard/button yaw turn rate
    yawDeltaRad: number; // direct mouse/touch drag look delta in radians
  };
}

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface CarEntity {
  id: number;
  axis: 'horizontal' | 'vertical';
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  passedPlayer: boolean;
}

export interface BumpRecord {
  barrierId: BarrierId;
  timeSec: number;
  x: number;
  y: number;
  label: string;
}

export interface TrailPoint {
  x: number;
  y: number;
  onTactile: boolean;
}

export interface TrafficLightState {
  phase: 'green' | 'red';
  timerSec: number;
  greenDuration: number;
  redDuration: number;
  chirpCooldown: number;
}

export interface FeedbackJuice {
  /** Trauma [0..1]; shake amplitude = trauma^2 * strength */
  trauma: number;
  shakeClock: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  /** Real-time hit-stop seconds remaining (never stalls real-time decay) */
  hitStopRemaining: number;
  hitStopId: number;
  /** Soft impact screen tint (capped well below WCAG 2.3.1 flash limits) */
  impactTintAlpha: number;
  particles: SparkParticle[];
}

export interface WalkMetrics {
  totalWalkedPx: number;
  timeElapsedSec: number;
  sonarTaps: number;
  onTactileTimeSec: number;
  offTactileTimeSec: number;
  bumps: BumpRecord[];
  uniqueBarrierIdsHit: BarrierId[];
  crosswalkNearMisses: number;
  helpRequests: number;
  trail: TrailPoint[];
}

export type ChallengeMode = 'full-300m' | 'blind-return';

export type StrangerVoiceId =
  | 'kind-tip-fence'
  | 'kind-tip-fence-return'
  | 'help-bike'
  | 'help-pole'
  | 'help-crosswalk'
  | 'help-fence'
  | 'help-general'
  | 'help-done';

export interface GuideAssistState {
  active: boolean;
  stage: 'idle' | 'searching' | 'waiting-crosswalk' | 'escorting';
  timerSec: number;
  waypoints: Point[];
  finishLine: string;
  helperX: number;
  helperY: number;
}

export type CaneProbeMaterial = 'metal' | 'concrete' | 'fence' | 'puddle' | 'clear';

export type SimEvent =
  | {
      type: 'sonar';
      x: number;
      y: number;
      surface: SurfaceType;
      manual: boolean;
      probeMaterial?: CaneProbeMaterial;
      struckObstacle?: boolean;
      probeCaption?: string;
    }
  | { type: 'bump'; barrierId?: BarrierId; x: number; y: number; material: BumpMaterial; whisper: string }
  | { type: 'near-miss'; x: number; y: number; whisper: string }
  | { type: 'crosswalk-chirp'; x: number; y: number }
  | { type: 'car-pass'; pan: number }
  | { type: 'puddle-splash'; x: number; y: number }
  | { type: 'warm-shop'; line: string }
  | { type: 'kind-tip'; line: string; voiceId: 'kind-tip-fence' | 'kind-tip-fence-return' }
  | { type: 'tactile-turn'; hint: string }
  | { type: 'tactile-refound' }
  | { type: 'curb-edge'; side: 'road' | 'wall' }
  | { type: 'help-started'; line: string; voiceId?: StrangerVoiceId }
  | { type: 'help-finished'; line: string; voiceId?: StrangerVoiceId }
  | { type: 'arrived' };

export interface StoryMomentsState {
  puddleTriggered: boolean;
  warmShopTriggered: boolean;
  kindTipTriggered: boolean;
  crosswalkConflictTriggered: boolean;
}

export interface SimulationState {
  remodel: RemodelState;
  isRemodeledRun: boolean;
  challengeMode: ChallengeMode;
  startPos: Point;
  goalPos: Point;
  targetMeters: number;
  guideAssist: GuideAssistState;
  storyMoments: StoryMomentsState;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    caneSweepPhase: number;
    surface: SurfaceType;
    bumpCooldown: number;
    stepSonarAccumPx: number;
    offTactileStreakSec: number;
    veerGraceSec: number;
    curbWarnCooldown: number;
    lastTurnDotId: string;
  };
  trafficLight: TrafficLightState;
  cars: CarEntity[];
  nextWaveId: number;
  nextCarId: number;
  waves: SonarWave[];
  echoes: SonarEchoPoint[];
  juice: FeedbackJuice;
  metrics: WalkMetrics;
  activeWhisper: string;
  whisperTimer: number;
  arrived: boolean;
  timeSec: number;
}

const PLAYER_SPEED = 40; // px/s (~3.0 m/s grounded human walking stride on tactile, ~2.2 m/s off-tactile)
const MANUAL_SONAR_RADIUS = 300;
const AUTO_STEP_SONAR_RADIUS = 125;
const SONAR_WAVE_SPEED = 430;
const MAX_ECHO_POINTS = 720;
const TRAUMA_DECAY_PER_SEC = 1.45;
// Restrained, grounded stumble shudder rather than violent arcade earthquake
const MAX_SHAKE_X = 5.5;
const MAX_SHAKE_Y = 4.2;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function resolveCircleRect(
  cx: number,
  cy: number,
  radius: number,
  rect: Rect,
): { collided: boolean; pushX: number; pushY: number } {
  const nearestX = clamp(cx, rect.x, rect.x + rect.w);
  const nearestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) {
    return { collided: false, pushX: 0, pushY: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    const overlap = radius - dist;
    return {
      collided: true,
      pushX: (dx / dist) * overlap,
      pushY: (dy / dist) * overlap,
    };
  }

  // Fallback if circle center ended up inside rect: push out via nearest edge
  const leftPen = cx - rect.x;
  const rightPen = rect.x + rect.w - cx;
  const topPen = cy - rect.y;
  const bottomPen = rect.y + rect.h - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
  if (minPen === leftPen) return { collided: true, pushX: -(leftPen + radius), pushY: 0 };
  if (minPen === rightPen) return { collided: true, pushX: rightPen + radius, pushY: 0 };
  if (minPen === topPen) return { collided: true, pushX: 0, pushY: -(topPen + radius) };
  return { collided: true, pushX: 0, pushY: bottomPen + radius };
}

function spawnParticles(
  particles: SparkParticle[],
  x: number,
  y: number,
  count: number,
  color: string,
  speedMin: number,
  speedMax: number,
  seedOffset: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + seedOffset) / count) * Math.PI * 2 + (i % 3) * 0.23;
    const speed = speedMin + ((i * 37) % 100) / 100 * (speedMax - speedMin);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.42 + (i % 4) * 0.08,
      maxLife: 0.66,
      color,
      size: 2.2 + (i % 3) * 0.8,
    });
  }
}

export function createSimulationState(
  remodel: RemodelState = createInitialRemodelState(),
  isRemodeledRun = false,
  startAtCrosswalk = false,
  openingWhisperOverride?: string,
  challengeMode: ChallengeMode = 'full-300m',
): SimulationState {
  const isBlindReturn = challengeMode === 'blind-return';
  const start: Point = isBlindReturn
    ? { x: 1380, y: 274 }
    : startAtCrosswalk
      ? { x: 766, y: 274 }
      : { ...WORLD_CONFIG.START_POS };
  const goal: Point = isBlindReturn ? { x: 808, y: 274 } : { ...WORLD_CONFIG.GOAL_POS };
  const targetMeters = isBlindReturn ? 120 : 300;
  const initialAngle = isBlindReturn ? Math.PI : 0;
  const initialSurface = getSurfaceAt(start.x, start.y, remodel);

  const initialCars: CarEntity[] = [
    // One ambient passing car on lower main road
    {
      id: 1,
      axis: 'horizontal',
      x: 1180,
      y: 500,
      vx: -165,
      vy: 0,
      w: 28,
      h: 16,
      passedPlayer: false,
    },
  ];

  if (startAtCrosswalk || isBlindReturn) {
    initialCars.push({
      id: 2,
      axis: 'vertical',
      x: WORLD_CONFIG.CROSSWALK_X + 34,
      y: -30,
      vx: 0,
      vy: 168,
      w: 16,
      h: 28,
      passedPlayer: false,
    });
  }

  const state: SimulationState = {
    remodel: { ...remodel },
    isRemodeledRun,
    challengeMode,
    startPos: start,
    goalPos: goal,
    targetMeters,
    guideAssist: {
      active: false,
      stage: 'idle',
      timerSec: 0,
      waypoints: [],
      finishLine: '',
      helperX: start.x + (isBlindReturn ? -28 : 28),
      helperY: start.y - 18,
    },
    storyMoments: {
      puddleTriggered: startAtCrosswalk || isBlindReturn,
      warmShopTriggered: isBlindReturn,
      kindTipTriggered: false,
      crosswalkConflictTriggered: startAtCrosswalk,
    },
    player: {
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      angle: initialAngle,
      caneSweepPhase: 0,
      surface: initialSurface,
      bumpCooldown: 0,
      stepSonarAccumPx: 0,
      offTactileStreakSec: 0,
      veerGraceSec: 0.55,
      curbWarnCooldown: 0,
      lastTurnDotId: '',
    },
    trafficLight: {
      phase: 'red',
      timerSec: startAtCrosswalk || isBlindReturn ? 5.6 : 2.2,
      greenDuration: 7.0,
      redDuration: 6.5,
      chirpCooldown: 0,
    },
    cars: initialCars,
    nextWaveId: 1,
    nextCarId: startAtCrosswalk || isBlindReturn ? 3 : 2,
    waves: [],
    echoes: [],
    juice: {
      trauma: 0,
      shakeClock: 0,
      shakeOffsetX: 0,
      shakeOffsetY: 0,
      hitStopRemaining: 0,
      hitStopId: 0,
      impactTintAlpha: 0,
      particles: [],
    },
    metrics: {
      totalWalkedPx: 0,
      timeElapsedSec: 0,
      sonarTaps: 0,
      onTactileTimeSec: 0,
      offTactileTimeSec: 0,
      bumps: [],
      uniqueBarrierIdsHit: [],
      crosswalkNearMisses: 0,
      helpRequests: 0,
      trail: [{ x: start.x, y: start.y, onTactile: true }],
    },
    activeWhisper: isBlindReturn
      ? '走出药店，夜色彻底沉了下来。这是 120 米浓缩全盲回程——凭盲杖、听觉与路人善意，绕过围挡穿过无声路口。'
      : startAtCrosswalk
        ? '脚下踩到了路口圆点警示砖——前面是马路，没有过街提示音。听清车流彻底停下再迈步。'
        : isRemodeledRun
          ? '这条街已清理畅通。敲击盲杖，听声音安静走完这 300 米。'
          : openingWhisperOverride ??
            '眼前一片昏暗。按空格或轻点画面敲击盲杖，听车流与脚下盲道前往 300 米外的药店。',
    whisperTimer: 5.8,
    arrived: false,
    timeSec: 0,
  };

  // Fire a welcoming introductory sonar pulse from start position so the first frame immediately glows!
  const obstacles = getActiveBlockingObstacles(state.remodel);
  const tactiles = getActiveTactileSegments(state.remodel);
  state.waves.push({
    id: state.nextWaveId++,
    originX: start.x + (isBlindReturn ? -18 : 18),
    originY: start.y,
    radius: 0,
    maxRadius: 230,
    speed: SONAR_WAVE_SPEED,
    createdAt: 0,
    isManual: true,
    colorKind: 'sonar',
  });
  state.echoes.push(
    ...castSonarEchoes({
      originX: start.x + (isBlindReturn ? -18 : 18),
      originY: start.y,
      maxDist: 230,
      rayCount: 64,
      nowSec: 0,
      ttlSec: 4.0,
      obstacles,
      tactileSegments: tactiles,
      cars: [],
      goalPos: goal,
    }),
  );

  return state;
}

export function triggerHitStop(juice: FeedbackJuice, durationSec: number): void {
  juice.hitStopId += 1;
  // Overlapping hits extend cleanly rather than resetting prematurely (per game-feel pattern #2)
  juice.hitStopRemaining = Math.max(juice.hitStopRemaining, clamp(durationSec, 0, 0.15));
}

export function addTrauma(juice: FeedbackJuice, amount: number): void {
  juice.trauma = clamp(juice.trauma + amount, 0, 1);
}

function buildPasserbyGuidePlan(state: SimulationState): {
  waypoints: Point[];
  startLine: string;
  finishLine: string;
  isCrosswalk: boolean;
  voiceId: StrangerVoiceId;
} {
  const px = state.player.x;
  const py = state.player.y;
  const r = state.remodel;

  // Stage 2 Westbound Blind Return-Trip Guidance (Pharmacy -> Construction Fence -> Silent Crosswalk -> Home curb)
  if (state.challengeMode === 'blind-return') {
    if (!r['construction-fence'] && px >= 1210) {
      return {
        waypoints: [
          { x: Math.max(px, 1326), y: 378 },
          { x: 1210, y: 378 },
          { x: 1196, y: 274 },
        ],
        startLine:
          '一位路人轻拍你的手背：“前面围挡把盲道截断了，来，搭着我手肘，我带你绕过去。”',
        finishLine: '“好了，踩回盲道了，正前方直走不远就是回程斑马线，慢点走。”',
        isCrosswalk: false,
        voiceId: 'help-fence',
      };
    }

    if (px >= 820 && px <= 1040) {
      return {
        waypoints: [
          { x: Math.max(px, 984), y: 274 },
          { x: 804, y: 274 },
        ],
        startLine:
          '身后一把伞停了下来：“别急，这个路口没提示音，搭着我手肘，我陪你等绿灯。”',
        finishLine: '“好了，踩回盲道了，回程马路安全过完了，慢点走。”',
        isCrosswalk: true,
        voiceId: 'help-crosswalk',
      };
    }

    return {
      waypoints: [{ x: Math.max(state.goalPos.x + 12, px - 86), y: 274 }],
      startLine: '一位路人停下来轻声说：“稍微偏离盲道了，搭着我手肘，我带你踩回黄线往前走。”',
      finishLine: '“好了，踩回盲道了，正前方直走就行，慢点走。”',
      isCrosswalk: false,
      voiceId: 'help-general',
    };
  }

  // 1. Crosswalk zone (x = 745..965): wait safely for green light, then escort across 12 o'clock zebra stripes!
  if (px >= 745 && px <= 965) {
    return {
      waypoints: [
        { x: Math.min(px, 806), y: 274 },
        { x: 988, y: 274 },
      ],
      startLine:
        '身后一把伞停了下来：“别急，这个路口没提示音，搭着我手肘，我陪你等绿灯。”',
      finishLine: '“好了，踩回盲道了，正前方直走就行，慢点走。”',
      isCrosswalk: true,
      voiceId: 'help-crosswalk',
    };
  }

  // 2. Barrier #1 (~62m): Shared bikes (x = 356..420)
  if (!r['bike-cluster-1'] && px < 440) {
    const entryX = px < 330 ? Math.max(px, 315) : Math.min(px, 330);
    return {
      waypoints:
        py > 344
          ? [
              { x: 452, y: 368 },
              { x: 462, y: 274 },
            ]
          : [
              { x: entryX, y: 368 },
              { x: 452, y: 368 },
              { x: 462, y: 274 },
            ],
      startLine:
        '身后一把伞停了下来：“需要帮忙吗？前面单车堵住盲道了，搭着我手肘，我带你往右绕过去。”',
      finishLine: '“好了，踩回盲道了，正前方直走就行，慢点走。”',
      isCrosswalk: false,
      voiceId: 'help-bike',
    };
  }

  // 3. Barrier #2 (~124m): Dead-end utility pole (x = 660..694)
  if (px >= 440 && px < 745) {
    return {
      waypoints: [
        { x: Math.min(px, 628), y: 356 },
        { x: 736, y: 356 },
        { x: 748, y: 274 },
      ],
      startLine:
        '身后有人放慢了脚步：“小心，前面盲道直撞电线杆，轻搭我手肘，我带你绕开。”',
      finishLine: '“好了，踩回盲道了，正前方直走就行，慢点走。”',
      isCrosswalk: false,
      voiceId: 'help-pole',
    };
  }

  // 4. Barrier #4 (~248m): Construction fence (x = 1236..1310)
  if (!r['construction-fence'] && px >= 1120 && px < 1340) {
    return {
      waypoints: [
        { x: Math.min(px, 1210), y: 378 },
        { x: 1336, y: 378 },
        { x: 1348, y: 274 },
      ],
      startLine:
        '一位路人轻拍你的手背：“前面围挡把盲道截断了，来，搭着我手肘，我带你绕过去。”',
      finishLine: '“好了，踩回盲道了，正前方直走就行，慢点走。”',
      isCrosswalk: false,
      voiceId: 'help-fence',
    };
  }

  // Fallback: calmly bring player back onto the tactile line facing straight toward the pharmacy
  return {
    waypoints: [{ x: Math.min(WORLD_CONFIG.GOAL_POS.x - 24, px + 76), y: 274 }],
    startLine: '一位路人停下来轻声说：“稍微偏离盲道了，搭着我手肘，我带你踩回黄线往前走。”',
    finishLine: '“好了，踩回盲道了，正前方直走就行，慢点走。”',
    isCrosswalk: false,
    voiceId: 'help-general',
  };
}

/**
 * Pure fixed-step simulation advance.
 * Separates realDt (camera shake decay & hit-stop recovery) from simDt (physics bodies & timers).
 */
export function stepSimulation(
  prevState: SimulationState,
  input: SimInput,
  realDtRaw: number,
): { state: SimulationState; events: SimEvent[] } {
  const realDt = clamp(realDtRaw, 0, 0.1);
  const events: SimEvent[] = [];

  // Shallow-clone mutable top-level containers while keeping pure functional contract
  const state: SimulationState = {
    ...prevState,
    guideAssist: {
      ...prevState.guideAssist,
      waypoints: prevState.guideAssist.waypoints.map((p) => ({ ...p })),
    },
    storyMoments: { ...prevState.storyMoments },
    player: { ...prevState.player },
    trafficLight: { ...prevState.trafficLight },
    cars: prevState.cars.map((c) => ({ ...c })),
    waves: prevState.waves.map((w) => ({ ...w })),
    echoes: [...prevState.echoes],
    juice: {
      ...prevState.juice,
      particles: prevState.juice.particles.map((p) => ({ ...p })),
    },
    metrics: {
      ...prevState.metrics,
      bumps: [...prevState.metrics.bumps],
      uniqueBarrierIdsHit: [...prevState.metrics.uniqueBarrierIdsHit],
      trail: [...prevState.metrics.trail],
    },
  };

  // 1. REAL-TIME Juice decay (shake & hit-stop ALWAYS run in real time per game-feel!)
  if (state.juice.hitStopRemaining > 0) {
    state.juice.hitStopRemaining = Math.max(0, state.juice.hitStopRemaining - realDt);
  }

  if (state.juice.trauma > 0) {
    state.juice.trauma = Math.max(0, state.juice.trauma - TRAUMA_DECAY_PER_SEC * realDt);
    const shakeAmp =
      state.juice.trauma * state.juice.trauma * clamp(input.shakeStrength, 0, 1);
    state.juice.shakeClock += realDt * 30;
    // Summed sines at irrational-ish rates -> smooth cinematic shake, never static buzz
    state.juice.shakeOffsetX = MAX_SHAKE_X * shakeAmp * Math.sin(state.juice.shakeClock * 1.7);
    state.juice.shakeOffsetY = MAX_SHAKE_Y * shakeAmp * Math.sin(state.juice.shakeClock * 2.3);
    if (state.juice.trauma === 0) {
      state.juice.shakeOffsetX = 0;
      state.juice.shakeOffsetY = 0;
    }
  } else {
    state.juice.shakeOffsetX = 0;
    state.juice.shakeOffsetY = 0;
  }

  if (state.juice.impactTintAlpha > 0) {
    state.juice.impactTintAlpha = Math.max(0, state.juice.impactTintAlpha - realDt * 2.4);
  }

  // Update sparks in real time so hit-stop impacts pop visually
  state.juice.particles = state.juice.particles.filter((p) => {
    p.x += p.vx * realDt;
    p.y += p.vy * realDt;
    p.vx *= Math.pow(0.08, realDt);
    p.vy *= Math.pow(0.08, realDt);
    p.life -= realDt;
    return p.life > 0;
  });

  if (state.arrived) {
    return { state, events };
  }

  // Scaled simulation dt during brief hit-stop
  const simDt = state.juice.hitStopRemaining > 0 ? realDt * 0.05 : realDt;
  state.timeSec += simDt;
  state.metrics.timeElapsedSec += simDt;

  if (state.whisperTimer > 0) {
    state.whisperTimer = Math.max(0, state.whisperTimer - simDt);
  }
  if (state.player.bumpCooldown > 0) {
    state.player.bumpCooldown = Math.max(0, state.player.bumpCooldown - simDt);
  }
  if (state.player.curbWarnCooldown > 0) {
    state.player.curbWarnCooldown = Math.max(0, state.player.curbWarnCooldown - simDt);
  }

  const obstacles = getActiveBlockingObstacles(state.remodel);
  const tactiles = getActiveTactileSegments(state.remodel);

  // 2. Traffic Light & Passing Cars update
  const tl = state.trafficLight;
  tl.timerSec -= simDt;
  if (tl.timerSec <= 0) {
    if (tl.phase === 'red') {
      tl.phase = 'green';
      tl.timerSec = tl.greenDuration;
    } else {
      tl.phase = 'red';
      tl.timerSec = tl.redDuration;
    }
  }

  // Audible crosswalk signal chirp when installed & green (《无障碍环境建设法》第二十三条)
  if (state.remodel['silent-crosswalk'] && tl.phase === 'green') {
    tl.chirpCooldown -= simDt;
    const distToCrosswalk = Math.abs(
      state.player.x - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W / 2),
    );
    if (tl.chirpCooldown <= 0 && distToCrosswalk < 360) {
      tl.chirpCooldown = 0.85;
      events.push({
        type: 'crosswalk-chirp',
        x: WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W / 2,
        y: 274,
      });
      state.waves.push({
        id: state.nextWaveId++,
        originX: WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W / 2,
        originY: 274,
        radius: 0,
        maxRadius: 155,
        speed: 320,
        createdAt: state.timeSec,
        isManual: false,
        colorKind: 'clear',
      });
    }
  }

  // Spawn & move ambient horizontal cars + vertical crosswalk cars during RED pedestrian light
  const hasHorizontalCar = state.cars.some((c) => c.axis === 'horizontal');
  if (!hasHorizontalCar) {
    state.cars.push({
      id: state.nextCarId++,
      axis: 'horizontal',
      x: WORLD_CONFIG.WIDTH + 80,
      y: 494,
      vx: -175,
      vy: 0,
      w: 28,
      h: 16,
      passedPlayer: false,
    });
  }

  // Steady two-lane evening cross-traffic during RED pedestrian light (realistic ~42 km/h urban speed!)
  const verticalCars = state.cars.filter((c) => c.axis === 'vertical');
  const canSpawnNextVertical =
    verticalCars.length === 0 ||
    (verticalCars.length < 3 && verticalCars.every((c) => c.y > 135));
  if (tl.phase === 'red' && canSpawnNextVertical && tl.timerSec > 0.85) {
    const laneOffset = state.nextCarId % 2 === 0 ? 28 : 80;
    state.cars.push({
      id: state.nextCarId++,
      axis: 'vertical',
      x: WORLD_CONFIG.CROSSWALK_X + laneOffset,
      y: -60,
      vx: 0,
      vy: laneOffset < 50 ? 156 : 172,
      w: 16,
      h: 28,
      passedPlayer: false,
    });
  }

  const remainingCars: CarEntity[] = [];
  for (const car of state.cars) {
    car.x += car.vx * simDt;
    car.y += car.vy * simDt;

    // Emit stereo passing whoosh when a car crosses player's longitude/latitude
    if (!car.passedPlayer) {
      if (
        (car.axis === 'horizontal' && car.x <= state.player.x + 40 && car.x >= state.player.x - 40) ||
        (car.axis === 'vertical' && Math.abs(car.x - state.player.x) < 280 && car.y >= state.player.y - 30)
      ) {
        car.passedPlayer = true;
        const pan = clamp((car.x - state.player.x) / 360, -0.9, 0.9);
        events.push({ type: 'car-pass', pan });
      }
    }

    const inBounds =
      car.x > -140 &&
      car.x < WORLD_CONFIG.WIDTH + 160 &&
      car.y > -140 &&
      car.y < WORLD_CONFIG.HEIGHT + 160;
    if (inBounds) remainingCars.push(car);
  }
  state.cars = remainingCars;

  // 3. Passerby Guided Elbow Assist ("找个人帮帮" — embodies 《科学助盲三件事》 live in gameplay!)
  if (input.requestHelp && !state.guideAssist.active) {
    const plan = buildPasserbyGuidePlan(state);
    state.metrics.helpRequests += 1;
    state.guideAssist = {
      active: true,
      stage: 'searching',
      timerSec: 1.55,
      waypoints: plan.waypoints,
      finishLine: plan.finishLine,
      helperX: state.player.x + Math.cos(state.player.angle) * 26,
      helperY: state.player.y - 16,
    };
    state.activeWhisper = plan.startLine;
    state.whisperTimer = 7.0;
    events.push({ type: 'help-started', line: plan.startLine, voiceId: plan.voiceId });
  }

  // 4. Player Movement (Guided Elbow Escort OR First-Person heading steering OR 2D keyboard/tap-to-walk)
  let dirX = input.moveX;
  let dirY = input.moveY;
  const isFirstPerson = Boolean(input.firstPerson);
  const prevX = state.player.x;
  const prevY = state.player.y;
  const forwardAxisAngle = state.challengeMode === 'blind-return' ? Math.PI : 0;

  if (state.guideAssist.active) {
    const ga = state.guideAssist;
    if (ga.stage === 'searching') {
      ga.timerSec -= simDt;
      state.player.vx *= 0.82;
      state.player.vy *= 0.82;
      // Stranger steps gently into position half a step ahead & left of your elbow
      const targetHx = state.player.x + Math.cos(forwardAxisAngle) * 22;
      const targetHy = state.player.y - 14;
      ga.helperX += (targetHx - ga.helperX) * Math.min(1, simDt * 5);
      ga.helperY += (targetHy - ga.helperY) * Math.min(1, simDt * 5);
      if (ga.timerSec <= 0) {
        ga.stage = 'escorting';
      }
    } else {
      const nextWp = ga.waypoints[0];
      if (!nextWp) {
        ga.active = false;
        ga.stage = 'idle';
        state.player.angle = forwardAxisAngle;
        state.activeWhisper = ga.finishLine;
        state.whisperTimer = 4.6;
        events.push({ type: 'help-finished', line: ga.finishLine, voiceId: 'help-done' });
      } else {
        // Wait safely at crosswalk curb if heading into crosswalk while light is red or car is passing
        const headingAcrossEast =
          state.player.x < WORLD_CONFIG.CROSSWALK_X + 10 &&
          nextWp.x > WORLD_CONFIG.CROSSWALK_X + 40;
        const headingAcrossWest =
          state.player.x > WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W - 10 &&
          nextWp.x < WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W - 40;
        const headingAcross = headingAcrossEast || headingAcrossWest;
        const carInCrosswalk = state.cars.some(
          (c) => c.axis === 'vertical' && c.y > 110 && c.y < 370,
        );
        if (headingAcross && (state.trafficLight.phase === 'red' || carInCrosswalk)) {
          ga.stage = 'waiting-crosswalk';
          state.player.vx *= 0.8;
          state.player.vy *= 0.8;
          // Smoothly face across the zebra crossing while waiting calmly
          let waitDiff = forwardAxisAngle - state.player.angle;
          while (waitDiff > Math.PI) waitDiff -= Math.PI * 2;
          while (waitDiff < -Math.PI) waitDiff += Math.PI * 2;
          state.player.angle += waitDiff * Math.min(1, simDt * 5);
          ga.helperX = state.player.x + Math.cos(forwardAxisAngle) * 24;
          ga.helperY = state.player.y - 14;
        } else {
          if (ga.stage === 'waiting-crosswalk') {
            const goLine =
              '“绿灯亮了！斑马线就在正前方 12 点方向，宽约 10 米，搭稳我的手肘，我们一起过。”';
            state.activeWhisper = goLine;
            state.whisperTimer = 4.8;
            events.push({ type: 'help-started', line: goLine });
          }
          ga.stage = 'escorting';
          const wdx = nextWp.x - state.player.x;
          const wdy = nextWp.y - state.player.y;
          const wdist = Math.hypot(wdx, wdy);
          if (wdist < 14) {
            ga.waypoints.shift();
          } else {
            // Gentle, unhurried elbow-guide pace so the kind passerby walks calmly beside you
            const gSpeed = PLAYER_SPEED * 0.88;
            state.player.vx = (wdx / wdist) * gSpeed;
            state.player.vy = (wdy / wdist) * gSpeed;
            state.player.x += state.player.vx * simDt;
            state.player.y += state.player.vy * simDt;

            const desiredAngle = Math.atan2(wdy, wdx);
            let adiff = desiredAngle - state.player.angle;
            while (adiff > Math.PI) adiff -= Math.PI * 2;
            while (adiff < -Math.PI) adiff += Math.PI * 2;
            state.player.angle += adiff * Math.min(1, simDt * 4.8);
            state.player.caneSweepPhase += simDt * 4.5;

            ga.helperX = state.player.x + Math.cos(state.player.angle) * 26 - Math.sin(state.player.angle) * 14;
            ga.helperY = state.player.y + Math.sin(state.player.angle) * 26 + Math.cos(state.player.angle) * 14;
          }
        }
      }
    }
  } else {
    if (input.firstPerson) {
      const TURN_SPEED_RAD = 1.72; // calm, deliberate first-person head turn speed
      const activeTurning =
        Math.abs(input.firstPerson.turn) >= 0.05 || Math.abs(input.firstPerson.yawDeltaRad) >= 0.005;
      state.player.angle += input.firstPerson.turn * TURN_SPEED_RAD * simDt + input.firstPerson.yawDeltaRad;

      const currentTile = getTactileSegmentAt(state.player.x, state.player.y, state.remodel);

      // 1. ON tactile paving: 4mm raised grooves steady BOTH horizontal (East/West) & vertical (North/South) walks!
      if (
        currentTile &&
        currentTile.kind === 'line' &&
        input.firstPerson.forward > 0.2 &&
        !activeTurning
      ) {
        const candidates =
          currentTile.orientation === 'horizontal' ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2];
        let bestErr = 999;
        for (const targetA of candidates) {
          let err = targetA - state.player.angle;
          while (err > Math.PI) err -= Math.PI * 2;
          while (err < -Math.PI) err += Math.PI * 2;
          if (Math.abs(err) < Math.abs(bestErr)) bestErr = err;
        }
        if (Math.abs(bestErr) < 0.44) {
          state.player.angle += bestErr * Math.min(1, simDt * 3.8);
        }
      }

      // 2. OFF tactile paving (plain stone): authentic subtle blind veering once tactile reference is lost!
      if (
        state.player.surface === 'asphalt' &&
        input.firstPerson.forward > 0.2 &&
        !activeTurning
      ) {
        if (state.player.veerGraceSec > 0) {
          state.player.veerGraceSec = Math.max(0, state.player.veerGraceSec - simDt);
        } else {
          // Gently drifts toward the dangerous roadside curb (or wall if already far north) unless corrected/swept
          const facingEast = Math.cos(state.player.angle) >= 0;
          const driftTowardSouth = state.player.y >= 248 ? 1 : -1;
          const veerSign = (facingEast ? 1 : -1) * driftTowardSouth;
          state.player.angle += veerSign * 0.16 * simDt;
        }
      }

      // Normalize angle to [-PI, PI]
      while (state.player.angle > Math.PI) state.player.angle -= Math.PI * 2;
      while (state.player.angle < -Math.PI) state.player.angle += Math.PI * 2;

      const fwdX = Math.cos(state.player.angle);
      const fwdY = Math.sin(state.player.angle);
      // Right vector in 2D screen/world coords (+X east, +Y south): right of East (+1,0) is South (0,+1)
      const rightX = -fwdY;
      const rightY = fwdX;

      dirX = fwdX * input.firstPerson.forward + rightX * input.firstPerson.strafe;
      dirY = fwdY * input.firstPerson.forward + rightY * input.firstPerson.strafe;
      const mag = Math.hypot(dirX, dirY);
      if (mag > 1) {
        dirX /= mag;
        dirY /= mag;
      }
    } else if (Math.abs(dirX) < 0.05 && Math.abs(dirY) < 0.05 && input.walkTarget) {
      const tdx = input.walkTarget.x - state.player.x;
      const tdy = input.walkTarget.y - state.player.y;
      const tdist = Math.hypot(tdx, tdy);
      if (tdist > 8) {
        dirX = tdx / tdist;
        dirY = tdy / tdist;
      }
    } else {
      const mag = Math.hypot(dirX, dirY);
      if (mag > 1) {
        dirX /= mag;
        dirY /= mag;
      }
    }

    // Hesitant slower stride once you've lost the 4mm tactile blind path (>0.45s on plain stone)
    const offSlowBlend = clamp((state.player.offTactileStreakSec - 0.45) / 0.65, 0, 1);
    const effectiveSpeed = PLAYER_SPEED * (1 - offSlowBlend * 0.28);

    // Blend knockback velocity decay + player intended velocity
    const targetVx = dirX * effectiveSpeed;
    const targetVy = dirY * effectiveSpeed;
    const accel = 1 - Math.exp(-16 * simDt);
    state.player.vx += (targetVx - state.player.vx) * accel;
    state.player.vy += (targetVy - state.player.vy) * accel;

    state.player.x += state.player.vx * simDt;
    state.player.y += state.player.vy * simDt;

    if (Math.hypot(dirX, dirY) > 0.1) {
      if (!isFirstPerson) {
        state.player.angle = Math.atan2(dirY, dirX);
      }
      state.player.caneSweepPhase += simDt * 6.5;
    }
  }

  // 4. Resolve solid collisions with smooth sliding + juicy tactile bump feedback
  let hitObstacle: BlockingObstacle | null = null;
  for (const obs of obstacles) {
    const res = resolveCircleRect(
      state.player.x,
      state.player.y,
      WORLD_CONFIG.PLAYER_RADIUS,
      obs.rect,
    );
    if (res.collided) {
      state.player.x += res.pushX;
      state.player.y += res.pushY;

      if (obs.barrierId && !hitObstacle) {
        hitObstacle = obs;
      }
    }
  }

  // Clamp strictly inside world bounds
  state.player.x = clamp(
    state.player.x,
    36 + WORLD_CONFIG.PLAYER_RADIUS,
    WORLD_CONFIG.WIDTH - 36 - WORLD_CONFIG.PLAYER_RADIUS,
  );
  state.player.y = clamp(
    state.player.y,
    WORLD_CONFIG.SIDEWALK_TOP + WORLD_CONFIG.PLAYER_RADIUS,
    WORLD_CONFIG.SIDEWALK_BOTTOM - WORLD_CONFIG.PLAYER_RADIUS,
  );

  // Trigger Medium-Tier Game-Feel Juice when bumping a street barrier (never during guided elbow escort!)
  if (hitObstacle && hitObstacle.barrierId && state.player.bumpCooldown <= 0 && !state.guideAssist.active) {
    const meta = BARRIER_CATALOG[hitObstacle.barrierId];
    // 1.45s cooldown prevents frustrating multi-hit pinballing on the exact same obstacle while squeezing past
    state.player.bumpCooldown = 1.45;

    // Controlled gentle stumble stop (feels heavy and isolating, never arcade bounce-back)
    const obsCx = hitObstacle.rect.x + hitObstacle.rect.w / 2;
    const obsCy = hitObstacle.rect.y + hitObstacle.rect.h / 2;
    const kdx = state.player.x - obsCx;
    const kdy = state.player.y - obsCy;
    const kdist = Math.max(1, Math.hypot(kdx, kdy));
    state.player.vx = (kdx / kdist) * 76;
    state.player.vy = (kdy / kdist) * 76;

    // Helpful spatial detour whisper based on which side of the sidewalk has open passage
    const detourHint =
      obsCy < (WORLD_CONFIG.SIDEWALK_TOP + WORLD_CONFIG.SIDEWALK_BOTTOM) / 2
        ? '（可向右轻绕，或按 H 向路人求助）'
        : '（可向一侧绕过，或按 H 向路人求助）';

    addTrauma(state.juice, 0.36);
    triggerHitStop(state.juice, 0.045);
    state.juice.impactTintAlpha = 0.16;
    spawnParticles(
      state.juice.particles,
      state.player.x,
      state.player.y,
      16,
      '#EF5350',
      75,
      210,
      state.metrics.bumps.length,
    );

    state.metrics.bumps.push({
      barrierId: hitObstacle.barrierId,
      timeSec: Math.round(state.timeSec * 10) / 10,
      x: Math.round(state.player.x),
      y: Math.round(state.player.y),
      label: meta.title,
    });
    if (!state.metrics.uniqueBarrierIdsHit.includes(hitObstacle.barrierId)) {
      state.metrics.uniqueBarrierIdsHit.push(hitObstacle.barrierId);
    }

    state.activeWhisper = `${meta.collisionWhisper} ${detourHint}`;
    state.whisperTimer = 4.6;

    // Emit immediate close-range danger sonar silhouette so player sees WHAT they hit!
    state.waves.push({
      id: state.nextWaveId++,
      originX: state.player.x,
      originY: state.player.y,
      radius: 0,
      maxRadius: 170,
      speed: 480,
      createdAt: state.timeSec,
      isManual: false,
      colorKind: 'hazard',
    });
    state.echoes.push(
      ...castSonarEchoes({
        originX: state.player.x,
        originY: state.player.y,
        maxDist: 175,
        rayCount: 54,
        nowSec: state.timeSec,
        ttlSec: 3.8,
        obstacles,
        tactileSegments: tactiles,
        cars: state.cars.map((c) => ({ rect: { x: c.x, y: c.y, w: c.w, h: c.h } })),
        goalPos: WORLD_CONFIG.GOAL_POS,
      }),
    );

    events.push({
      type: 'bump',
      barrierId: hitObstacle.barrierId,
      x: state.player.x,
      y: state.player.y,
      material: meta.material,
      whisper: meta.collisionWhisper,
    });
  }

  // 5. Check vertical crosswalk car near-miss!
  for (const car of state.cars) {
    if (car.axis !== 'vertical') continue;
    const carRect: Rect = { x: car.x, y: car.y, w: car.w, h: car.h };
    const hitCar = resolveCircleRect(
      state.player.x,
      state.player.y,
      WORLD_CONFIG.PLAYER_RADIUS + 3,
      carRect,
    );
    if (hitCar.collided && state.player.bumpCooldown <= 0) {
      state.player.bumpCooldown = 1.2;
      // Safely pull back to the approach curb (east curb on return trip, west curb on outbound)
      if (state.challengeMode === 'blind-return') {
        state.player.x = WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W + 24;
        state.player.vx = 120;
      } else {
        state.player.x = WORLD_CONFIG.CROSSWALK_X - 24;
        state.player.vx = -120;
      }
      state.metrics.crosswalkNearMisses += 1;
      if (!state.metrics.uniqueBarrierIdsHit.includes('silent-crosswalk')) {
        state.metrics.uniqueBarrierIdsHit.push('silent-crosswalk');
      }
      addTrauma(state.juice, 0.78);
      triggerHitStop(state.juice, 0.09);
      state.juice.impactTintAlpha = 0.36;
      spawnParticles(
        state.juice.particles,
        state.player.x + 18,
        state.player.y,
        24,
        '#EF5350',
        90,
        250,
        state.metrics.crosswalkNearMisses,
      );
      const whisper = state.remodel['silent-crosswalk']
        ? '急刹车贴着膝盖停下。请等绿灯过街提示音稳稳响起再迈步。'
        : '急刹车贴着膝盖停下。你退回马路牙子，手心冰凉——这个路口没有过街提示音，只能听车流彻底安静下来再过。';
      state.activeWhisper = whisper;
      state.whisperTimer = 4.8;
      events.push({ type: 'near-miss', x: state.player.x, y: state.player.y, whisper });
    }
  }

  // 6. Track real distance walked, surface adherence & trail history
  const movedDist = Math.hypot(state.player.x - prevX, state.player.y - prevY);
  state.metrics.totalWalkedPx += movedDist;
  state.player.stepSonarAccumPx += movedDist;

  const prevSurface = state.player.surface;
  const surface = getSurfaceAt(state.player.x, state.player.y, state.remodel);
  state.player.surface = surface;

  // ON vs OFF blind-path state transitions (makes finding & losing the 4mm yellow strip deeply tangible!)
  if (surface === 'asphalt') {
    if (movedDist > 0.08) {
      state.player.offTactileStreakSec += simDt;
    }
    state.player.lastTurnDotId = '';

    // Vulnerable curb-edge & storefront-wall alerts when drifting off the blind path
    if (!state.guideAssist.active && state.player.curbWarnCooldown <= 0 && movedDist > 0.08) {
      if (state.player.y >= WORLD_CONFIG.SIDEWALK_BOTTOM - 28) {
        state.player.curbWarnCooldown = 3.8;
        state.juice.impactTintAlpha = Math.max(state.juice.impactTintAlpha, 0.22);
        addTrauma(state.juice, 0.22);
        const roadSide = Math.cos(state.player.angle) >= 0 ? '右侧' : '左侧';
        const safeSide = roadSide === '右侧' ? '左侧' : '右侧';
        state.activeWhisper = `脚尖踩到马路牙子边缘了！${roadSide}就是疾驰机动车道，快往${safeSide}退回盲道！`;
        state.whisperTimer = 4.4;
        events.push({ type: 'curb-edge', side: 'road' });
      } else if (state.player.y <= WORLD_CONFIG.SIDEWALK_TOP + 22) {
        state.player.curbWarnCooldown = 3.8;
        const wallSide = Math.cos(state.player.angle) >= 0 ? '左侧' : '右侧';
        const safeSide = wallSide === '左侧' ? '右侧' : '左侧';
        state.activeWhisper = `盲杖擦到了${wallSide}商铺墙面——你已偏离盲道，盲道在${safeSide}。`;
        state.whisperTimer = 3.8;
        events.push({ type: 'curb-edge', side: 'wall' });
      }
    }
  } else {
    // Stepped BACK onto yellow tactile paving after drifting off -> immediate grounding relief!
    if (
      prevSurface === 'asphalt' &&
      (surface === 'tactile-line' || surface === 'tactile-dot') &&
      state.player.offTactileStreakSec >= 0.9 &&
      !state.guideAssist.active
    ) {
      state.activeWhisper = '脚底重新踩回 4 毫米黄色凸棱——方向稳住了。';
      state.whisperTimer = 3.0;
      events.push({ type: 'tactile-refound' });
    }
    state.player.offTactileStreakSec = 0;
    state.player.veerGraceSec = 0.55;

    // GB 50763 Circular Warning Dot Pad turn guidance (Left / Right bends along the blind path!)
    const segUnderFoot = getTactileSegmentAt(state.player.x, state.player.y, state.remodel);
    if (
      segUnderFoot &&
      segUnderFoot.kind === 'dot' &&
      segUnderFoot.id !== state.player.lastTurnDotId &&
      !state.guideAssist.active
    ) {
      const hint =
        state.challengeMode === 'blind-return'
          ? segUnderFoot.turnHintWest ?? segUnderFoot.turnHintEast
          : segUnderFoot.turnHintEast;
      if (hint) {
        state.player.lastTurnDotId = segUnderFoot.id;
        state.activeWhisper = hint;
        state.whisperTimer = 3.8;
        events.push({ type: 'tactile-turn', hint });
      }
    }
  }

  if (movedDist > 0.08) {
    if (surface === 'tactile-line' || surface === 'tactile-dot' || surface === 'crosswalk') {
      state.metrics.onTactileTimeSec += simDt;
    } else {
      state.metrics.offTactileTimeSec += simDt;
    }

    const lastTrail = state.metrics.trail[state.metrics.trail.length - 1];
    if (!lastTrail || Math.hypot(state.player.x - lastTrail.x, state.player.y - lastTrail.y) >= 10) {
      state.metrics.trail.push({
        x: Math.round(state.player.x),
        y: Math.round(state.player.y),
        onTactile: surface !== 'asphalt',
      });
    }
  }

  // Contextual micro-moments along the quiet breathing stretches (zero blocking, pure documentary immersion!)
  // 1) ~95m Rainwater puddle splash
  if (
    !state.storyMoments.puddleTriggered &&
    pointInRect(state.player.x, state.player.y, RAIN_PUDDLE_RECT, 6)
  ) {
    state.storyMoments.puddleTriggered = true;
    if (!state.guideAssist.active) {
      state.activeWhisper = '鞋尖灌进了冰凉的积水——晴天时，这只是个不起眼的小坑。';
      state.whisperTimer = 4.2;
    }
    events.push({ type: 'puddle-splash', x: state.player.x, y: state.player.y });
  }

  // 2) ~204m Warm noodle shop & café sensory contrast after crossing the street
  if (!state.storyMoments.warmShopTriggered && state.player.x >= 1052 && prevX < 1052) {
    state.storyMoments.warmShopTriggered = true;
    const warmLine = '左手边飘来热腾腾的面香和模糊琴声——门里很暖，门外还下着雨。';
    if (!state.guideAssist.active) {
      state.activeWhisper = warmLine;
      state.whisperTimer = 4.5;
    }
    events.push({ type: 'warm-shop', line: warmLine });
  }

  // 3) Proactive kind passing stranger warning ahead of the construction fence (outbound ~225m OR return ~1352px!)
  if (
    !state.storyMoments.kindTipTriggered &&
    !state.remodel['construction-fence'] &&
    !state.guideAssist.active
  ) {
    if (state.challengeMode === 'full-300m' && state.player.x >= 1150 && prevX < 1150) {
      state.storyMoments.kindTipTriggered = true;
      const tipLine =
        '一位路人擦肩放慢脚步：“前面二十来米有段施工围挡占了盲道，记得提前往右边绕开点啊。”';
      state.activeWhisper = tipLine;
      state.whisperTimer = 5.2;
      events.push({ type: 'kind-tip', line: tipLine, voiceId: 'kind-tip-fence' });
    } else if (state.challengeMode === 'blind-return' && state.player.x <= 1352 && prevX > 1352) {
      state.storyMoments.kindTipTriggered = true;
      const tipLine =
        '一位路人擦肩放慢脚步：“前面十几米还是那段围挡，记得提前往左边绕开点，慢点走啊。”';
      state.activeWhisper = tipLine;
      state.whisperTimer = 5.2;
      events.push({ type: 'kind-tip', line: tipLine, voiceId: 'kind-tip-fence-return' });
    }
  }

  // Guaranteed dramatic silent-crosswalk traffic arrival on first approach (never wasted on an empty green!)
  const approachingUnfixedCrosswalkEast =
    state.challengeMode === 'full-300m' &&
    state.player.x >= 756 &&
    state.player.x < WORLD_CONFIG.CROSSWALK_X &&
    prevX < 756;
  const approachingUnfixedCrosswalkWest =
    state.challengeMode === 'blind-return' &&
    state.player.x <= 1012 &&
    state.player.x > WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W &&
    prevX > 1012;
  if (
    !state.remodel['silent-crosswalk'] &&
    !state.storyMoments.crosswalkConflictTriggered &&
    !state.guideAssist.active &&
    (approachingUnfixedCrosswalkEast || approachingUnfixedCrosswalkWest)
  ) {
    state.storyMoments.crosswalkConflictTriggered = true;
    if (state.trafficLight.phase !== 'red' || state.trafficLight.timerSec < 4.5) {
      state.trafficLight.phase = 'red';
      state.trafficLight.timerSec = 6.2;
    }
    const existingVert = state.cars.filter((c) => c.axis === 'vertical');
    if (existingVert.length < 2) {
      state.cars.push(
        {
          id: state.nextCarId++,
          axis: 'vertical',
          x: WORLD_CONFIG.CROSSWALK_X + 28,
          y: 12,
          vx: 0,
          vy: 158,
          w: 16,
          h: 28,
          passedPlayer: false,
        },
        {
          id: state.nextCarId++,
          axis: 'vertical',
          x: WORLD_CONFIG.CROSSWALK_X + 80,
          y: -115,
          vx: 0,
          vy: 174,
          w: 16,
          h: 28,
          passedPlayer: false,
        },
      );
    }
  }

  // Contextual curb-approach whisper right as player steps onto the warning dot pad before the crosswalk!
  const hitWestCurb =
    state.challengeMode === 'full-300m' &&
    state.player.x >= 770 &&
    state.player.x < WORLD_CONFIG.CROSSWALK_X &&
    prevX < 770;
  const hitEastCurb =
    state.challengeMode === 'blind-return' &&
    state.player.x <= 996 &&
    state.player.x > WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W &&
    prevX > 996;
  if (hitWestCurb || hitEastCurb) {
    state.activeWhisper = state.remodel['silent-crosswalk']
      ? '脚下踩到了路口圆点砖——听见稳稳的绿灯过街提示音再安心走过去。'
      : '脚下踩到了圆点警示砖——前面是马路，没有过街提示音。先停下听清车流声。';
    state.whisperTimer = 4.6;
  }

  // Contextual whisper when entering silent crosswalk for the first time
  if (
    surface === 'crosswalk' &&
    !state.remodel['silent-crosswalk'] &&
    !state.metrics.uniqueBarrierIdsHit.includes('silent-crosswalk')
  ) {
    state.metrics.uniqueBarrierIdsHit.push('silent-crosswalk');
    state.activeWhisper = BARRIER_CATALOG['silent-crosswalk'].collisionWhisper;
    state.whisperTimer = 4.2;
  }

  // 7. Manual or Auto-Step Acoustic Sonar Pulse (matches calm human footstep cadence)
  const autoTrigger = state.player.stepSonarAccumPx >= 34;
  if (input.triggerSonar || autoTrigger) {
    const manual = input.triggerSonar;
    if (autoTrigger) state.player.stepSonarAccumPx = 0;
    if (manual) {
      state.metrics.sonarTaps += 1;
      addTrauma(state.juice, 0.08);
    }

    const caneTipX = state.player.x + Math.cos(state.player.angle) * 24;
    const caneTipY = state.player.y + Math.sin(state.player.angle) * 24;
    const maxR = manual ? MANUAL_SONAR_RADIUS : AUTO_STEP_SONAR_RADIUS;
    const rayCount = manual ? 72 : 32;

    state.waves.push({
      id: state.nextWaveId++,
      originX: caneTipX,
      originY: caneTipY,
      radius: 0,
      maxRadius: maxR,
      speed: SONAR_WAVE_SPEED,
      createdAt: state.timeSec,
      isManual: manual,
      colorKind: 'sonar',
    });

    const newEchoes = castSonarEchoes({
      originX: caneTipX,
      originY: caneTipY,
      maxDist: maxR,
      rayCount,
      nowSec: state.timeSec,
      ttlSec: manual ? 3.8 : 2.3,
      obstacles,
      tactileSegments: tactiles,
      cars: state.cars.map((c) => ({ rect: { x: c.x, y: c.y, w: c.w, h: c.h } })),
      goalPos: WORLD_CONFIG.GOAL_POS,
    });
    state.echoes.push(...newEchoes);

    if (manual) {
      spawnParticles(
        state.juice.particles,
        caneTipX,
        caneTipY,
        6,
        surface === 'asphalt' ? '#3CD3E0' : '#F4B83A',
        26,
        72,
        state.metrics.sonarTaps,
      );
    }

    // Practical 3-ray left/center/right Orientation & Mobility cane arc sweep (ahead of body reach!)
    let probeMaterial: CaneProbeMaterial = 'clear';
    let struckObstacle = false;
    let probeCaption: string | undefined;

    if (manual && !state.guideAssist.active) {
      // Sweeping the white cane actively re-orients you for 1.2s before blind veer resumes!
      state.player.veerGraceSec = Math.max(state.player.veerGraceSec, 1.2);
      const scanAngles = [0, -0.38, 0.38]; // center, left, right arc sweep
      const scanDists = [24, 42, 58, 72];
      let foundObs: BlockingObstacle | null = null;
      let foundDist = 999;
      let hitCenter = false;
      let hitLeft = false;
      let hitRight = false;

      for (let ai = 0; ai < scanAngles.length; ai += 1) {
        const rayAngle = state.player.angle + scanAngles[ai];
        const cosA = Math.cos(rayAngle);
        const sinA = Math.sin(rayAngle);
        for (const d of scanDists) {
          const px = state.player.x + cosA * d;
          const py = state.player.y + sinA * d;
          const obs = obstacles.find(
            (o) =>
              o.barrierId &&
              px >= o.rect.x - 10 &&
              px <= o.rect.x + o.rect.w + 10 &&
              py >= o.rect.y - 10 &&
              py <= o.rect.y + o.rect.h + 10,
          );
          if (obs) {
            if (ai === 0) hitCenter = true;
            if (ai === 1) hitLeft = true;
            if (ai === 2) hitRight = true;
            if (d < foundDist) {
              foundDist = d;
              foundObs = obs;
            }
            break;
          }
        }
      }

      if (foundObs) {
        struckObstacle = true;
        const stepHint =
          foundDist <= 34 ? '就在脚前' : foundDist <= 54 ? '前方两步外' : '前方三步外';
        // Determine which side (from the player's own left/right perspective!) has open detour space!
        const southGap = WORLD_CONFIG.SIDEWALK_BOTTOM - (foundObs.rect.y + foundObs.rect.h);
        const northGap = foundObs.rect.y - WORLD_CONFIG.SIDEWALK_TOP;
        const preferSouth = southGap >= northGap;
        // Player facing East (cos > 0): South is RIGHT. Facing West (cos < 0): South is LEFT!
        const facingEast = Math.cos(state.player.angle) >= 0;
        let clearSide = preferSouth === facingEast ? '右侧' : '左侧';
        if (hitLeft && !hitRight) clearSide = '右侧';
        if (hitRight && !hitLeft) clearSide = '左侧';

        const posHint = hitCenter ? '正前方' : hitLeft ? '左前方' : '右前方';
        if (foundObs.kind === 'bikes') {
          probeMaterial = 'metal';
          probeCaption = `杖尖轻叩金属单车架 · ${clearSide}可绕行`;
          state.activeWhisper = `杖尖「叮当」探到了${posHint}的金属单车（${stepHint}）——${clearSide}空着，可向${clearSide}绕开。`;
        } else if (foundObs.kind === 'pole') {
          probeMaterial = 'concrete';
          probeCaption = `杖尖敲到水泥电线杆 · ${clearSide}可绕开`;
          state.activeWhisper = `杖尖「咚」探到了${posHint}的水泥电线杆（${stepHint}）——${clearSide}留有空隙，向${clearSide}绕过去。`;
        } else {
          probeMaterial = 'fence';
          probeCaption = `杖尖碰到铁皮施工围挡 · ${clearSide}有通道`;
          state.activeWhisper = `杖尖「哐啷」敲到了${posHint}的施工铁皮围挡（${stepHint}）——${clearSide}空着，向${clearSide}绕行。`;
        }
        state.whisperTimer = 4.4;
      } else {
        // Check rainwater puddle ahead before stepping in!
        const puddleProbeX = state.player.x + Math.cos(state.player.angle) * 44;
        const puddleProbeY = state.player.y + Math.sin(state.player.angle) * 44;
        const nearPuddle =
          !state.isRemodeledRun &&
          pointInRect(puddleProbeX, puddleProbeY, RAIN_PUDDLE_RECT, 10);

        // Check crosswalk curb ahead
        const curbProbeX = state.player.x + Math.cos(state.player.angle) * 52;
        const curbProbeY = state.player.y + Math.sin(state.player.angle) * 52;
        const aheadSurface = getSurfaceAt(curbProbeX, curbProbeY, state.remodel);

        if (nearPuddle) {
          probeMaterial = 'puddle';
          probeCaption = '杖尖沾到路面积水';
          state.activeWhisper = '杖尖前方沾到了一片浅积水——往旁边错半步就能避开湿鞋。';
          state.whisperTimer = 3.6;
        } else if (surface !== 'crosswalk' && (aheadSurface === 'crosswalk' || (aheadSurface === 'tactile-dot' && Math.abs(curbProbeX - 898) < 120))) {
          probeCaption = '杖尖探到前方路口圆点警示砖';
          state.activeWhisper = state.remodel['silent-crosswalk']
            ? '杖尖探到了前方路口圆点砖——听见绿灯过街提示音再放心直走。'
            : '杖尖探到了前方路口圆点砖——前面就是无声马路，停步听清车流再过。';
          state.whisperTimer = 4.0;
        } else if (surface === 'asphalt') {
          const nearest = getNearestTactilePoint(state.player.x, state.player.y, state.remodel);
          const vx = nearest.x - state.player.x;
          const vy = nearest.y - state.player.y;
          const distM = Math.max(1, Math.round(Math.hypot(vx, vy) / WORLD_CONFIG.PIXELS_PER_METER));
          // 2D cross product of player forward vector (cos a, sin a) and vector to nearest blind path
          const sideCross = Math.cos(state.player.angle) * vy - Math.sin(state.player.angle) * vx;
          const sideLabel = sideCross > 0 ? '右侧' : '左侧';
          probeCaption = `普通石板 · 盲道在${sideLabel}约 ${distM}m`;
          state.activeWhisper = `杖尖扫过普通石板：黄色盲道在你${sideLabel}约 ${distM} 米处（也可按 H 求助路人）。`;
          state.whisperTimer = 3.4;
        } else if (state.whisperTimer <= 1.2) {
          probeCaption = '杖尖左右探扫 · 前方约 4m 畅通';
          state.activeWhisper = '杖尖左右弧形扫过：前方 4 米盲道畅通，脚下凸棱直通向前。';
          state.whisperTimer = 2.6;
        }
      }
    }

    events.push({
      type: 'sonar',
      x: caneTipX,
      y: caneTipY,
      surface,
      manual,
      probeMaterial,
      struckObstacle,
      probeCaption,
    });
  }

  // 8. Expand active sonar waves & prune expired echoes (keeps 60fps locked!)
  state.waves = state.waves.filter((w) => {
    w.radius += w.speed * simDt;
    return w.radius <= w.maxRadius + 30;
  });

  state.echoes = state.echoes.filter(
    (e) => state.timeSec - e.createdAt <= e.ttl + e.dist / SONAR_WAVE_SPEED + 0.1,
  );
  if (state.echoes.length > MAX_ECHO_POINTS) {
    state.echoes = state.echoes.slice(state.echoes.length - MAX_ECHO_POINTS);
  }

  // 9. Check Destination Arrival (24h Pharmacy on full-300m, or safe west crosswalk homebound curb on blind-return!)
  const distToGoal = Math.hypot(
    state.player.x - state.goalPos.x,
    state.player.y - state.goalPos.y,
  );
  if (distToGoal <= WORLD_CONFIG.GOAL_RADIUS) {
    state.arrived = true;
    state.metrics.trail.push({
      x: state.goalPos.x,
      y: state.goalPos.y,
      onTactile: true,
    });
    events.push({ type: 'arrived' });
  }

  return { state, events };
}
