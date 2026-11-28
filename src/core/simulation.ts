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
  getSurfaceAt,
  Point,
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
  trail: TrailPoint[];
}

export type SimEvent =
  | { type: 'sonar'; x: number; y: number; surface: SurfaceType; manual: boolean }
  | { type: 'bump'; barrierId?: BarrierId; x: number; y: number; material: BumpMaterial; whisper: string }
  | { type: 'near-miss'; x: number; y: number; whisper: string }
  | { type: 'crosswalk-chirp'; x: number; y: number }
  | { type: 'car-pass'; pan: number }
  | { type: 'arrived' };

export interface SimulationState {
  remodel: RemodelState;
  isRemodeledRun: boolean;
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

const PLAYER_SPEED = 128; // px/s (~27 m/s scaled walk feels snappy yet careful across 1420px -> ~25-45s exciting run!)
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
): SimulationState {
  const start = startAtCrosswalk ? { x: 766, y: 274 } : WORLD_CONFIG.START_POS;
  const initialSurface = getSurfaceAt(start.x, start.y, remodel);

  const initialCars: CarEntity[] = [
    // One ambient passing car on lower main road
    {
      id: 1,
      axis: 'horizontal',
      x: 1180,
      y: 500,
      vx: -240,
      vy: 0,
      w: 68,
      h: 32,
      passedPlayer: false,
    },
  ];

  if (startAtCrosswalk) {
    initialCars.push({
      id: 2,
      axis: 'vertical',
      x: WORLD_CONFIG.CROSSWALK_X + 26,
      y: -30,
      vx: 0,
      vy: 272,
      w: 36,
      h: 66,
      passedPlayer: false,
    });
  }

  const state: SimulationState = {
    remodel: { ...remodel },
    isRemodeledRun,
    player: {
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      angle: 0,
      caneSweepPhase: 0,
      surface: initialSurface,
      bumpCooldown: 0,
      stepSonarAccumPx: 0,
    },
    trafficLight: {
      phase: 'red',
      timerSec: startAtCrosswalk ? 4.6 : 2.2,
      greenDuration: 7.0,
      redDuration: 5.5,
      chirpCooldown: 0,
    },
    cars: initialCars,
    nextWaveId: 1,
    nextCarId: startAtCrosswalk ? 3 : 2,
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
      trail: [{ x: start.x, y: start.y, onTactile: true }],
    },
    activeWhisper: startAtCrosswalk
      ? '脚下踩到了路口圆点警示砖——前面是马路，没有过街提示音。听清车流彻底停下再迈步。'
      : isRemodeledRun
        ? '这条街已清理畅通。敲击盲杖，听声音安静走完这 300 米。'
        : '眼前一片昏暗。按空格或轻点画面敲击盲杖，听车流与脚下盲道前往 300 米外的药店。',
    whisperTimer: 5.8,
    arrived: false,
    timeSec: 0,
  };

  // Fire a welcoming introductory sonar pulse from start position so the first frame immediately glows!
  const obstacles = getActiveBlockingObstacles(state.remodel);
  const tactiles = getActiveTactileSegments(state.remodel);
  state.waves.push({
    id: state.nextWaveId++,
    originX: start.x + 18,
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
      originX: start.x + 18,
      originY: start.y,
      maxDist: 230,
      rayCount: 64,
      nowSec: 0,
      ttlSec: 4.0,
      obstacles,
      tactileSegments: tactiles,
      cars: [],
      goalPos: WORLD_CONFIG.GOAL_POS,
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

  // Audible crosswalk signal chirp when installed & green (《无障碍环境建设法》第二十一条)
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
      vx: -255,
      vy: 0,
      w: 70,
      h: 34,
      passedPlayer: false,
    });
  }

  // Steady evening cross-traffic during RED pedestrian light (creates unmistakable audio/light conflict at crosswalk!)
  const verticalCars = state.cars.filter((c) => c.axis === 'vertical');
  const canSpawnNextVertical =
    verticalCars.length === 0 ||
    (verticalCars.length < 2 && verticalCars.every((c) => c.y > 220));
  if (tl.phase === 'red' && canSpawnNextVertical && tl.timerSec > 1.2) {
    const laneOffset = verticalCars.length % 2 === 0 ? 22 : 70;
    state.cars.push({
      id: state.nextCarId++,
      axis: 'vertical',
      x: WORLD_CONFIG.CROSSWALK_X + laneOffset,
      y: -75,
      vx: 0,
      vy: 272,
      w: 36,
      h: 66,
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

  // 3. Player Movement (First-Person heading steering OR 2D keyboard/tap-to-walk)
  let dirX = input.moveX;
  let dirY = input.moveY;
  const isFirstPerson = Boolean(input.firstPerson);

  if (input.firstPerson) {
    const TURN_SPEED_RAD = 2.05; // crisp comfortable first-person turn speed
    state.player.angle += input.firstPerson.turn * TURN_SPEED_RAD * simDt + input.firstPerson.yawDeltaRad;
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

  // Blend knockback velocity decay + player intended velocity
  const targetVx = dirX * PLAYER_SPEED;
  const targetVy = dirY * PLAYER_SPEED;
  const accel = 1 - Math.exp(-16 * simDt);
  state.player.vx += (targetVx - state.player.vx) * accel;
  state.player.vy += (targetVy - state.player.vy) * accel;

  const prevX = state.player.x;
  const prevY = state.player.y;
  state.player.x += state.player.vx * simDt;
  state.player.y += state.player.vy * simDt;

  if (Math.hypot(dirX, dirY) > 0.1) {
    if (!isFirstPerson) {
      state.player.angle = Math.atan2(dirY, dirX);
    }
    state.player.caneSweepPhase += simDt * 6.5;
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

  // Trigger Medium-Tier Game-Feel Juice when bumping a street barrier!
  if (hitObstacle && hitObstacle.barrierId && state.player.bumpCooldown <= 0) {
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
        ? '（向右轻偏绕过）'
        : '（稍向一侧绕过）';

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
      WORLD_CONFIG.PLAYER_RADIUS + 6,
      carRect,
    );
    if (hitCar.collided && state.player.bumpCooldown <= 0) {
      state.player.bumpCooldown = 1.2;
      // Safely pull back to west curb so player never dies frustratingly, but feels real shock!
      state.player.x = WORLD_CONFIG.CROSSWALK_X - 24;
      state.player.vx = -120;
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

  const surface = getSurfaceAt(state.player.x, state.player.y, state.remodel);
  state.player.surface = surface;

  if (movedDist > 0.2) {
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

  // Contextual curb-approach whisper right as player steps onto the warning dot pad before the crosswalk!
  if (
    state.player.x >= 770 &&
    state.player.x < WORLD_CONFIG.CROSSWALK_X &&
    prevX < 770
  ) {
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

  // 7. Manual or Auto-Step Acoustic Sonar Pulse
  const autoTrigger = state.player.stepSonarAccumPx >= 52;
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

    events.push({
      type: 'sonar',
      x: caneTipX,
      y: caneTipY,
      surface,
      manual,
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

  // 9. Check Pharmacy Arrival!
  const distToGoal = Math.hypot(
    state.player.x - WORLD_CONFIG.GOAL_POS.x,
    state.player.y - WORLD_CONFIG.GOAL_POS.y,
  );
  if (distToGoal <= WORLD_CONFIG.GOAL_RADIUS) {
    state.arrived = true;
    state.metrics.trail.push({
      x: WORLD_CONFIG.GOAL_POS.x,
      y: WORLD_CONFIG.GOAL_POS.y,
      onTactile: true,
    });
    events.push({ type: 'arrived' });
  }

  return { state, events };
}
