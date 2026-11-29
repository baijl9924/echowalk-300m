import { describe, expect, it } from 'vitest';
import {
  buildSpatialTelemetry,
  evaluateLocalRoleSwapSpeech,
  generateLocalCompanionReply,
  vectorToClockDirection,
} from '../aiCompanion';
import { createSimulationState } from '../simulation';
import { createInitialRemodelState } from '../streetMap';

describe('aiCompanion.ts spatial telemetry, local AI guide & role-swap free speech', () => {
  it('computes accurate clock-face orientation directions relative to player heading', () => {
    expect(vectorToClockDirection(10, 0, 0)).toContain('12 点钟');
    expect(vectorToClockDirection(0, 10, 0)).toContain('3 点钟');
    expect(vectorToClockDirection(0, -10, 0)).toContain('9 点钟');
    expect(vectorToClockDirection(10, 6, 0)).toContain('1 点钟');
  });

  it('builds live spatial telemetry detecting upcoming shared bikes & honest crosswalk boundary', () => {
    const state = createSimulationState(createInitialRemodelState(), false);
    state.player.x = 300;
    state.player.y = 274;
    state.player.angle = 0;

    const tel = buildSpatialTelemetry(state, 'low-vision');
    expect(tel.nearestObstacle).not.toBeNull();
    expect(tel.nearestObstacle?.barrierId).toBe('bike-cluster-1');
    expect(tel.nearestObstacle?.clockDirection).toContain('12 点钟');

    const reply = generateLocalCompanionReply('前面挡路的是什么？怎么绕？', tel);
    expect(reply.source).toBe('local');
    expect(reply.text).toContain('共享单车');
    expect(reply.text).toContain('绕');

    // Crosswalk honest safety limit check
    const cwState = createSimulationState(createInitialRemodelState(), false, true);
    const cwTel = buildSpatialTelemetry(cwState, 'low-vision');
    const cwReply = generateLocalCompanionReply('现在能过马路吗？绿灯了吗？', cwTel);
    expect(cwReply.text).toContain('不能替你');
    expect(cwReply.text).toContain('H');
  });

  it('evaluates free-text passerby speech accurately across all 3 role-swap phases', () => {
    expect(evaluateLocalRoleSwapSpeech('ask', '直接拉着你走吧').accepted).toBe(false);
    expect(evaluateLocalRoleSwapSpeech('ask', '您好，需要帮忙过马路吗？').accepted).toBe(true);

    expect(evaluateLocalRoleSwapSpeech('guide', '我抓着你盲杖带你').accepted).toBe(false);
    expect(evaluateLocalRoleSwapSpeech('guide', '您轻搭我手肘，我走前半步').accepted).toBe(true);

    expect(evaluateLocalRoleSwapSpeech('describe', '就在那边自己找吧').accepted).toBe(false);
    expect(evaluateLocalRoleSwapSpeech('describe', '沿盲道 12 点钟直走约 100 米，药店在左手边').accepted).toBe(true);
  });
});
