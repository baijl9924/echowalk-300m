import { describe, expect, it } from 'vitest';
import {
  addTrauma,
  createSimulationState,
  SimInput,
  stepSimulation,
  triggerHitStop,
} from '../simulation';
import {
  createAllFixedRemodelState,
  createInitialRemodelState,
  WORLD_CONFIG,
} from '../streetMap';

const IDLE_INPUT: SimInput = {
  moveX: 0,
  moveY: 0,
  walkTarget: null,
  triggerSonar: false,
  shakeStrength: 1,
};

describe('simulation.ts physics, collisions, crosswalks & game-feel invariants', () => {
  it('initializes at start position with an opening sonar wave and echo points', () => {
    const state = createSimulationState();
    expect(state.player.x).toBe(WORLD_CONFIG.START_POS.x);
    expect(state.player.y).toBe(WORLD_CONFIG.START_POS.y);
    expect(state.waves.length).toBeGreaterThanOrEqual(1);
    expect(state.echoes.length).toBeGreaterThan(10);
    expect(state.arrived).toBe(false);
  });

  it('moves player east smoothly on keyboard input and records real walked distance & trail', () => {
    let state = createSimulationState();
    for (let i = 0; i < 65; i += 1) {
      state = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60).state;
    }
    expect(state.player.x).toBeGreaterThan(WORLD_CONFIG.START_POS.x + 32);
    expect(state.metrics.totalWalkedPx).toBeGreaterThan(32);
    expect(state.metrics.trail.length).toBeGreaterThan(3);
  });

  it('supports click/tap-to-walk target navigation without keyboard input', () => {
    let state = createSimulationState();
    for (let i = 0; i < 120; i += 1) {
      state = stepSimulation(
        state,
        { ...IDLE_INPUT, walkTarget: { x: 240, y: 274 } },
        1 / 60,
      ).state;
    }
    expect(state.player.x).toBeGreaterThan(150);
  });

  it('emits manual sonar event, increments sonarTaps, and spawns expanding wave + particles', () => {
    const s0 = createSimulationState();
    const { state, events } = stepSimulation(s0, { ...IDLE_INPUT, triggerSonar: true }, 1 / 60);
    expect(state.metrics.sonarTaps).toBe(1);
    expect(events.some((e) => e.type === 'sonar' && e.manual)).toBe(true);
    expect(state.juice.particles.length).toBeGreaterThanOrEqual(4);
  });

  it('collides with bike-cluster-1 when walking straight along unfixed tactile paving', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    let bumpedBike = false;
    for (let i = 0; i < 520; i += 1) {
      const res = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'bump' && e.barrierId === 'bike-cluster-1')) {
        bumpedBike = true;
        break;
      }
    }
    expect(bumpedBike).toBe(true);
    expect(state.metrics.bumps.length).toBeGreaterThanOrEqual(1);
    expect(state.metrics.uniqueBarrierIdsHit).toContain('bike-cluster-1');
    expect(state.juice.trauma).toBeGreaterThan(0.3);
    expect(state.juice.hitStopRemaining).toBeGreaterThan(0.03);
    expect(state.activeWhisper).toContain('共享单车');
  });

  it('game-feel check: overlapping hit-stops recover cleanly and trauma decays to exact 0', () => {
    let state = createSimulationState();
    // Fire first impact
    addTrauma(state.juice, 0.45);
    triggerHitStop(state.juice, 0.06);
    // Advance 30ms real time, then fire second overlapping impact (per game-feel verification step 7!)
    state = stepSimulation(state, IDLE_INPUT, 0.03).state;
    expect(state.juice.hitStopRemaining).toBeGreaterThan(0);
    addTrauma(state.juice, 0.45);
    triggerHitStop(state.juice, 0.09);

    // Advance 120ms real time -> hit-stop must be fully over
    for (let i = 0; i < 4; i += 1) {
      state = stepSimulation(state, IDLE_INPUT, 0.03).state;
    }
    expect(state.juice.hitStopRemaining).toBe(0);

    // Advance 1.2s real time -> trauma must reach exact 0 and shake offset exact (0, 0)
    for (let i = 0; i < 40; i += 1) {
      state = stepSimulation(state, IDLE_INPUT, 0.03).state;
    }
    expect(state.juice.trauma).toBe(0);
    expect(state.juice.shakeOffsetX).toBe(0);
    expect(state.juice.shakeOffsetY).toBe(0);
  });

  it('respects shakeStrength = 0 accessibility setting (zero camera offset even under trauma)', () => {
    let state = createSimulationState();
    addTrauma(state.juice, 0.8);
    state = stepSimulation(state, { ...IDLE_INPUT, shakeStrength: 0 }, 1 / 60).state;
    expect(state.juice.shakeOffsetX).toBe(0);
    expect(state.juice.shakeOffsetY).toBe(0);
  });

  it('never clips player outside sidewalk vertical bounds or world walls', () => {
    let state = createSimulationState();
    for (let i = 0; i < 120; i += 1) {
      state = stepSimulation(state, { ...IDLE_INPUT, moveY: -1 }, 1 / 60).state;
    }
    expect(state.player.y).toBeGreaterThanOrEqual(
      WORLD_CONFIG.SIDEWALK_TOP + WORLD_CONFIG.PLAYER_RADIUS - 0.1,
    );

    for (let i = 0; i < 240; i += 1) {
      state = stepSimulation(state, { ...IDLE_INPUT, moveY: 1 }, 1 / 60).state;
    }
    expect(state.player.y).toBeLessThanOrEqual(
      WORLD_CONFIG.SIDEWALK_BOTTOM - WORLD_CONFIG.PLAYER_RADIUS + 0.1,
    );
  });

  it('emits audible crosswalk-chirp events ONLY when silent-crosswalk is fixed and light is green', () => {
    const unfixed = createSimulationState(createInitialRemodelState(), false);
    unfixed.player.x = 800;
    unfixed.trafficLight.phase = 'green';
    unfixed.trafficLight.timerSec = 5.0;
    unfixed.trafficLight.chirpCooldown = 0;
    const resUnfixed = stepSimulation(unfixed, IDLE_INPUT, 1 / 60);
    expect(resUnfixed.events.some((e) => e.type === 'crosswalk-chirp')).toBe(false);

    const fixed = createSimulationState(createAllFixedRemodelState(), true);
    fixed.player.x = 800;
    fixed.trafficLight.phase = 'green';
    fixed.trafficLight.timerSec = 5.0;
    fixed.trafficLight.chirpCooldown = 0;
    const resFixed = stepSimulation(fixed, IDLE_INPUT, 1 / 60);
    expect(resFixed.events.some((e) => e.type === 'crosswalk-chirp')).toBe(true);
  });

  it('cycles traffic light cleanly from red -> green -> red over time', () => {
    let state = createSimulationState();
    expect(state.trafficLight.phase).toBe('red');
    for (let i = 0; i < 180; i += 1) {
      state = stepSimulation(state, IDLE_INPUT, 1 / 30).state; // 6s
    }
    expect(state.trafficLight.phase).toBe('green');
    for (let i = 0; i < 240; i += 1) {
      state = stepSimulation(state, IDLE_INPUT, 1 / 30).state; // +8s
    }
    expect(state.trafficLight.phase).toBe('red');
  });

  it('triggers crosswalk near-miss and safely pulls player back to west curb when hit by vertical car', () => {
    const state = createSimulationState();
    state.player.x = WORLD_CONFIG.CROSSWALK_X + 50;
    state.player.y = 274;
    state.cars = [
      {
        id: 99,
        axis: 'vertical',
        x: WORLD_CONFIG.CROSSWALK_X + 34,
        y: 250,
        vx: 0,
        vy: 260,
        w: 36,
        h: 66,
        passedPlayer: false,
      },
    ];
    const res = stepSimulation(state, IDLE_INPUT, 1 / 60);
    expect(res.events.some((e) => e.type === 'near-miss')).toBe(true);
    expect(res.state.metrics.crosswalkNearMisses).toBe(1);
    expect(res.state.player.x).toBeLessThan(WORLD_CONFIG.CROSSWALK_X);
    expect(res.state.juice.trauma).toBeGreaterThanOrEqual(0.7);
  });

  it('allows zero-bump arrival at 24h Pharmacy after remodeling all 4 barriers and following bypass around pole', () => {
    let state = createSimulationState(createAllFixedRemodelState(), true);
    state.trafficLight.phase = 'green';
    state.trafficLight.timerSec = 30;
    state.cars = [];

    // Follow the compliant tactile paving: east to x=618, south around pole to y=364, east to x=740, north to y=274, east to goal!
    const waypoints = [
      { x: 618, y: 274 },
      { x: 618, y: 364 },
      { x: 740, y: 364 },
      { x: 740, y: 274 },
      { x: 1510, y: 274 },
      { x: WORLD_CONFIG.GOAL_POS.x, y: WORLD_CONFIG.GOAL_POS.y },
    ];
    let wpIdx = 0;
    let arrivedEvent = false;

    for (let i = 0; i < 3200; i += 1) {
      const wp = waypoints[wpIdx];
      if (Math.hypot(state.player.x - wp.x, state.player.y - wp.y) < 16 && wpIdx < waypoints.length - 1) {
        wpIdx += 1;
      }
      const res = stepSimulation(state, { ...IDLE_INPUT, walkTarget: waypoints[wpIdx] }, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'arrived')) {
        arrivedEvent = true;
        break;
      }
    }

    expect(arrivedEvent).toBe(true);
    expect(state.arrived).toBe(true);
    expect(state.metrics.bumps).toHaveLength(0);
  });

  it('does not advance position or metrics once already arrived', () => {
    const state = createSimulationState();
    state.arrived = true;
    const prevX = state.player.x;
    const res = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
    expect(res.state.player.x).toBe(prevX);
    expect(res.events).toHaveLength(0);
  });

  it('supports judge fast-path starting directly at the 165m silent crosswalk curb with live oncoming traffic', () => {
    const state = createSimulationState(createInitialRemodelState(), false, true);
    expect(state.player.x).toBeGreaterThanOrEqual(760);
    expect(state.player.x).toBeLessThan(WORLD_CONFIG.CROSSWALK_X);
    expect(state.trafficLight.phase).toBe('red');
    expect(state.cars.some((c) => c.axis === 'vertical')).toBe(true);
    expect(state.metrics.totalWalkedPx).toBe(0);
    expect(state.activeWhisper).toContain('圆点警示砖');
  });

  it('guides player cleanly around bike-cluster-1 and back onto the tactile path when requesting passerby help', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 330;
    state.player.y = 274;
    let started = false;
    let finished = false;

    const first = stepSimulation(state, { ...IDLE_INPUT, requestHelp: true }, 1 / 60);
    state = first.state;
    if (first.events.some((e) => e.type === 'help-started')) started = true;
    expect(state.metrics.helpRequests).toBe(1);
    expect(state.guideAssist.active).toBe(true);

    for (let i = 0; i < 600; i += 1) {
      const res = stepSimulation(state, IDLE_INPUT, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'help-finished')) {
        finished = true;
        break;
      }
    }

    expect(started).toBe(true);
    expect(finished).toBe(true);
    expect(state.guideAssist.active).toBe(false);
    expect(state.player.x).toBeGreaterThan(440);
    expect(Math.abs(state.player.y - 274)).toBeLessThan(18);
    expect(state.metrics.bumps).toHaveLength(0);
  });

  it('triggers non-blocking rainy-night puddle splash once at ~95m without counting as a bump', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 516;
    state.player.y = 274;
    let splashCount = 0;
    for (let i = 0; i < 60; i += 1) {
      const res = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      state = res.state;
      splashCount += res.events.filter((e) => e.type === 'puddle-splash').length;
    }
    expect(splashCount).toBe(1);
    expect(state.storyMoments.puddleTriggered).toBe(true);
    expect(state.metrics.bumps).toHaveLength(0);
    expect(state.activeWhisper).toContain('积水');
  });

  it('triggers warm noodle shop / cafe sensory contrast whisper once at ~204m', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 1044;
    state.player.y = 274;
    let warmCount = 0;
    for (let i = 0; i < 30; i += 1) {
      const res = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      state = res.state;
      warmCount += res.events.filter((e) => e.type === 'warm-shop').length;
    }
    expect(warmCount).toBe(1);
    expect(state.storyMoments.warmShopTriggered).toBe(true);
    expect(state.activeWhisper).toContain('面香');
  });

  it('triggers proactive kind stranger warning ahead of unremodeled construction fence without hijacking controls', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 1142;
    state.player.y = 274;
    let kindTipCount = 0;
    for (let i = 0; i < 30; i += 1) {
      const res = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      state = res.state;
      kindTipCount += res.events.filter((e) => e.type === 'kind-tip').length;
    }
    expect(kindTipCount).toBe(1);
    expect(state.storyMoments.kindTipTriggered).toBe(true);
    expect(state.guideAssist.active).toBe(false);
    expect(state.activeWhisper).toContain('施工围挡');

    // Should NOT trigger when construction fence has already been remodeled!
    let fixedState = createSimulationState(createAllFixedRemodelState(), true);
    fixedState.player.x = 1142;
    fixedState.player.y = 274;
    let fixedTipCount = 0;
    for (let i = 0; i < 30; i += 1) {
      const res = stepSimulation(fixedState, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      fixedState = res.state;
      fixedTipCount += res.events.filter((e) => e.type === 'kind-tip').length;
    }
    expect(fixedTipCount).toBe(0);
  });

  it('gently aligns slight heading drift along 4mm raised tactile grooves when walking forward on tactile-line', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 150;
    state.player.y = 274;
    state.player.surface = 'tactile-line';
    state.player.angle = 0.22;

    for (let i = 0; i < 30; i += 1) {
      state = stepSimulation(
        state,
        {
          ...IDLE_INPUT,
          firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 },
        },
        1 / 60,
      ).state;
    }

    expect(Math.abs(state.player.angle)).toBeLessThan(0.1);
  });

  it('initializes Stage 2 blind-return challenge facing west from pharmacy to homeward crosswalk curb (120m)', () => {
    const state = createSimulationState(createInitialRemodelState(), false, false, undefined, 'blind-return');
    expect(state.challengeMode).toBe('blind-return');
    expect(state.player.x).toBe(1380);
    expect(state.goalPos.x).toBe(808);
    expect(state.targetMeters).toBe(120);
    expect(state.player.angle).toBeCloseTo(Math.PI, 4);
    expect(state.storyMoments.kindTipTriggered).toBe(false);
  });

  it('emits westbound return-trip kind stranger voice tip and guides player west around fence in Stage 2', () => {
    let state = createSimulationState(createInitialRemodelState(), false, false, undefined, 'blind-return');
    let sawReturnTip = false;
    for (let i = 0; i < 80; i += 1) {
      const res = stepSimulation(state, { ...IDLE_INPUT, moveX: -1 }, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'kind-tip' && e.voiceId === 'kind-tip-fence-return')) {
        sawReturnTip = true;
        break;
      }
    }
    expect(sawReturnTip).toBe(true);

    // Request passerby help on westbound return trip -> emits 'help-fence' and escorts cleanly past fence west!
    const helpStart = stepSimulation(state, { ...IDLE_INPUT, requestHelp: true }, 1 / 60);
    state = helpStart.state;
    expect(helpStart.events.some((e) => e.type === 'help-started' && e.voiceId === 'help-fence')).toBe(true);

    let finished = false;
    for (let i = 0; i < 900; i += 1) {
      const res = stepSimulation(state, IDLE_INPUT, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'help-finished' && e.voiceId === 'help-done')) {
        finished = true;
        break;
      }
    }
    expect(finished).toBe(true);
    expect(state.player.x).toBeLessThan(1215);
    expect(Math.abs(state.player.y - 274)).toBeLessThan(18);
    expect(state.metrics.bumps).toHaveLength(0);
  });

  it('guarantees dramatic red-light two-lane cross-traffic when first approaching unremodeled silent crosswalk', () => {
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 750;
    state.player.y = 274;
    state.trafficLight.phase = 'green';
    state.trafficLight.timerSec = 6.5;
    state.cars = [];

    for (let i = 0; i < 15; i += 1) {
      state = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60).state;
    }

    expect(state.storyMoments.crosswalkConflictTriggered).toBe(true);
    expect(state.trafficLight.phase).toBe('red');
    expect(state.cars.filter((c) => c.axis === 'vertical').length).toBeGreaterThanOrEqual(2);
  });

  it('detects parked metal bikes via 3-ray manual cane sweep BEFORE body collision and reports clear detour side', () => {
    const s0 = createSimulationState(createInitialRemodelState(), false);
    // Stand ~50px west of bike-cluster-1 (x=356..420) — well outside body collision!
    s0.player.x = 306;
    s0.player.y = 274;
    s0.player.angle = 0;

    const { state, events } = stepSimulation(s0, { ...IDLE_INPUT, triggerSonar: true }, 1 / 60);
    const sonarEv = events.find((e) => e.type === 'sonar' && e.manual);
    expect(sonarEv && sonarEv.type === 'sonar' ? sonarEv.probeMaterial : null).toBe('metal');
    expect(sonarEv && sonarEv.type === 'sonar' ? sonarEv.struckObstacle : false).toBe(true);
    expect(state.metrics.bumps).toHaveLength(0);
    expect(state.activeWhisper).toContain('金属单车');
    expect(state.activeWhisper).toContain('右侧');
  });

  it('creates clear physical contrast off blind path (slower stride, gentle blind veering, curb danger, tactile-refound)', () => {
    // 1. Compare steady on-tactile walk vs off-tactile walk over 2.0s in first-person
    let onPath = createSimulationState(createInitialRemodelState(), false);
    onPath.player.x = 450;
    onPath.player.y = 274;
    onPath.player.surface = 'tactile-line';

    let offPath = createSimulationState(createInitialRemodelState(), false);
    offPath.player.x = 450;
    offPath.player.y = 350;
    offPath.player.surface = 'asphalt';

    for (let i = 0; i < 120; i += 1) {
      onPath = stepSimulation(
        onPath,
        { ...IDLE_INPUT, firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
      offPath = stepSimulation(
        offPath,
        { ...IDLE_INPUT, firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
    }

    expect(onPath.metrics.totalWalkedPx).toBeGreaterThan(offPath.metrics.totalWalkedPx + 10);
    expect(Math.abs(offPath.player.angle)).toBeGreaterThan(0.12); // organic blind veer!
    expect(Math.abs(onPath.player.angle)).toBeLessThan(0.02); // steady on 4mm grooves!

    // 2. Drifting near south road curb emits 'curb-edge' warning
    let curbState = createSimulationState(createInitialRemodelState(), false);
    curbState.player.x = 450;
    curbState.player.y = WORLD_CONFIG.SIDEWALK_BOTTOM - 22;
    curbState.player.surface = 'asphalt';
    const curbRes = stepSimulation(curbState, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
    expect(curbRes.events.some((e) => e.type === 'curb-edge' && e.side === 'road')).toBe(true);

    // 3. Stepping onto the single pharmacy-entry warning dot pad emits 'tactile-turn' guidance
    let turnState = createSimulationState(createInitialRemodelState(), false);
    turnState.player.x = 1482;
    turnState.player.y = 274;
    let sawTurn = false;
    for (let i = 0; i < 45; i += 1) {
      const res = stepSimulation(turnState, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      turnState = res.state;
      if (res.events.some((e) => e.type === 'tactile-turn')) {
        sawTurn = true;
        break;
      }
    }
    expect(sawTurn).toBe(true);

    // 4. Returning to yellow tactile paving after >=0.9s off-tactile emits 'tactile-refound'
    let refind = createSimulationState(createInitialRemodelState(), false);
    refind.player.x = 460;
    refind.player.y = 304;
    refind.player.surface = 'asphalt';
    refind.player.offTactileStreakSec = 1.4;
    let sawRefound = false;
    for (let i = 0; i < 80; i += 1) {
      const res = stepSimulation(refind, { ...IDLE_INPUT, moveY: -1 }, 1 / 60);
      refind = res.state;
      if (res.events.some((e) => e.type === 'tactile-refound')) {
        sawRefound = true;
        break;
      }
    }
    expect(sawRefound).toBe(true);
  });

  it('tightened obstacle & car hitboxes eliminate premature invisible air-walls before bikes and cars', () => {
    // Player should be able to walk right up to x >= 358 (within ~1.5m of front bike row at x=368) without stopping early
    let state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 340;
    state.player.y = 274;
    for (let i = 0; i < 40; i += 1) {
      const res = stepSimulation(state, { ...IDLE_INPUT, moveX: 1 }, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'bump')) break;
    }
    expect(state.player.x).toBeGreaterThanOrEqual(358);

    // Crosswalk car ~28px away from player should NOT trigger premature invisible near-miss
    const carState = createSimulationState();
    carState.player.x = WORLD_CONFIG.CROSSWALK_X + 10;
    carState.player.y = 274;
    carState.cars = [
      {
        id: 101,
        axis: 'vertical',
        x: WORLD_CONFIG.CROSSWALK_X + 46,
        y: 260,
        vx: 0,
        vy: 255,
        w: 16,
        h: 28,
        passedPlayer: false,
      },
    ];
    const farRes = stepSimulation(carState, IDLE_INPUT, 1 / 60);
    expect(farRes.events.some((e) => e.type === 'near-miss')).toBe(false);
  });
});
