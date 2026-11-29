import { describe, expect, it } from 'vitest';
import {
  advanceRoleSwap,
  createRoleSwapState,
  getLastPickedOption,
  getQuestion,
  pickRoleSwapOption,
  ROLE_SWAP_QUESTIONS,
} from '../roleSwap';
import { BLIND_ETIQUETTE_TIPS } from '../visionModes';

function correctId(phase: 'ask' | 'guide' | 'describe'): string {
  return getQuestion(phase)!.options.find((o) => o.correct)!.id;
}

describe('role swap · 换你当路人', () => {
  it('every question has exactly one correct option and maps to a real etiquette tip', () => {
    for (const q of ROLE_SWAP_QUESTIONS) {
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(BLIND_ETIQUETTE_TIPS[q.etiquetteIndex - 1]).toBeDefined();
      for (const o of q.options) expect(o.feedback.length).toBeGreaterThan(8);
    }
  });

  it('wrong pick shows feedback, stays on the question, and allows re-pick', () => {
    let s = createRoleSwapState();
    s = pickRoleSwapOption(s, 'grab-arm');
    expect(s.solved).toBe(false);
    expect(s.wrongPicks).toBe(1);
    expect(getLastPickedOption(s)?.correct).toBe(false);
    // cannot advance until solved
    expect(advanceRoleSwap(s).phase).toBe('ask');
    s = pickRoleSwapOption(s, correctId('ask'));
    expect(s.solved).toBe(true);
    expect(s.firstTryCorrect).toBe(0);
  });

  it('ignores duplicate picks and picks after solving', () => {
    let s = pickRoleSwapOption(createRoleSwapState(), 'grab-arm');
    const dup = pickRoleSwapOption(s, 'grab-arm');
    expect(dup).toBe(s);
    s = pickRoleSwapOption(s, correctId('ask'));
    expect(pickRoleSwapOption(s, 'walk-away')).toBe(s);
  });

  it('runs ask -> guide -> crossing -> describe -> thanks and counts first-try answers', () => {
    let s = createRoleSwapState();
    s = advanceRoleSwap(pickRoleSwapOption(s, correctId('ask')));
    expect(s.phase).toBe('guide');
    expect(s.pickedIds).toEqual([]);
    s = advanceRoleSwap(pickRoleSwapOption(s, correctId('guide')));
    expect(s.phase).toBe('crossing');
    s = advanceRoleSwap(s);
    expect(s.phase).toBe('describe');
    s = advanceRoleSwap(pickRoleSwapOption(s, correctId('describe')));
    expect(s.phase).toBe('thanks');
    expect(s.firstTryCorrect).toBe(3);
    expect(s.wrongPicks).toBe(0);
    expect(advanceRoleSwap(s)).toBe(s);
  });
});
