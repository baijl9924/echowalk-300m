import { describe, expect, it } from 'vitest';
import { createSimulationState, SimInput, stepSimulation } from '../simulation';
import { WORLD_CONFIG } from '../streetMap';

const BASE_FP: SimInput = {
  moveX: 0,
  moveY: 0,
  walkTarget: null,
  triggerSonar: false,
  shakeStrength: 1,
  firstPerson: {
    forward: 0,
    strafe: 0,
    turn: 0,
    yawDeltaRad: 0,
  },
};

describe('First-person heading & steering physics', () => {
  it('walks forward along initial East heading (angle = 0) when forward = 1', () => {
    let state = createSimulationState();
    for (let i = 0; i < 45; i += 1) {
      state = stepSimulation(
        state,
        { ...BASE_FP, firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
    }
    expect(state.player.x).toBeGreaterThan(WORLD_CONFIG.START_POS.x + 45);
    expect(Math.abs(state.player.y - WORLD_CONFIG.START_POS.y)).toBeLessThan(1);
    expect(state.player.angle).toBeCloseTo(0, 5);
  });

  it('turns heading clockwise (South) with positive turn input and walks South when moving forward', () => {
    let state = createSimulationState();
    // Turn ~90 degrees clockwise (PI/2)
    state = stepSimulation(
      state,
      { ...BASE_FP, firstPerson: { forward: 0, strafe: 0, turn: 0, yawDeltaRad: Math.PI / 2 } },
      1 / 60,
    ).state;
    expect(state.player.angle).toBeCloseTo(Math.PI / 2, 4);

    const startY = state.player.y;
    for (let i = 0; i < 45; i += 1) {
      state = stepSimulation(
        state,
        { ...BASE_FP, firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
    }
    expect(state.player.y).toBeGreaterThan(startY + 40);
  });

  it('strafes right (South when facing East) without altering camera yaw angle', () => {
    let state = createSimulationState();
    const startY = state.player.y;
    for (let i = 0; i < 36; i += 1) {
      state = stepSimulation(
        state,
        { ...BASE_FP, firstPerson: { forward: 0, strafe: 1, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
    }
    expect(state.player.y).toBeGreaterThan(startY + 30);
    expect(state.player.angle).toBeCloseTo(0, 5);
  });

  it('normalizes diagonal forward + strafe speed so strafe-running is never faster than walking forward', () => {
    let sFwd = createSimulationState();
    let sDiag = createSimulationState();
    for (let i = 0; i < 20; i += 1) {
      sFwd = stepSimulation(
        sFwd,
        { ...BASE_FP, firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
      sDiag = stepSimulation(
        sDiag,
        { ...BASE_FP, firstPerson: { forward: 1, strafe: 1, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
    }
    expect(Math.abs(sFwd.metrics.totalWalkedPx - sDiag.metrics.totalWalkedPx)).toBeLessThan(1.5);
  });

  it('normalizes continuous spinning yaw angle cleanly inside [-PI, PI]', () => {
    let state = createSimulationState();
    for (let i = 0; i < 40; i += 1) {
      state = stepSimulation(
        state,
        { ...BASE_FP, firstPerson: { forward: 0, strafe: 0, turn: 1, yawDeltaRad: 0.4 } },
        1 / 30,
      ).state;
      expect(state.player.angle).toBeGreaterThanOrEqual(-Math.PI - 1e-6);
      expect(state.player.angle).toBeLessThanOrEqual(Math.PI + 1e-6);
    }
  });

  it('steps backward smoothly with forward = -1 while keeping facing direction unchanged', () => {
    let state = createSimulationState();
    state.player.x = 180;
    for (let i = 0; i < 30; i += 1) {
      state = stepSimulation(
        state,
        { ...BASE_FP, firstPerson: { forward: -1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      ).state;
    }
    expect(state.player.x).toBeLessThan(160);
    expect(state.player.angle).toBeCloseTo(0, 5);
  });

  it('bumps into bike-cluster-1 straight ahead in first-person mode and recoils backward cleanly', () => {
    let state = createSimulationState();
    let bumped = false;
    for (let i = 0; i < 260; i += 1) {
      const res = stepSimulation(
        state,
        { ...BASE_FP, firstPerson: { forward: 1, strafe: 0, turn: 0, yawDeltaRad: 0 } },
        1 / 60,
      );
      state = res.state;
      if (res.events.some((e) => e.type === 'bump' && e.barrierId === 'bike-cluster-1')) {
        bumped = true;
        break;
      }
    }
    expect(bumped).toBe(true);
    expect(state.player.vx).toBeLessThan(0); // knockback pushes back West away from bikes!
  });
});
