import { describe, expect, it } from 'vitest';
import {
  BLIND_ETIQUETTE_TIPS,
  getPersonaByVisionMode,
  STORY_PERSONAS,
  VISION_MODE_ORDER,
  VISION_MODES,
} from '../visionModes';

describe('visionModes.ts real visual impairment definitions & blind etiquette', () => {
  it('defines 4 distinct optical vision impairment modes with unique shader codes 0..3', () => {
    expect(VISION_MODE_ORDER).toHaveLength(4);
    const codes = VISION_MODE_ORDER.map((id) => VISION_MODES[id].shaderCode);
    expect(codes).toEqual([0, 1, 2, 3]);
    for (const id of VISION_MODE_ORDER) {
      expect(VISION_MODES[id].zhName.length).toBeGreaterThan(4);
      expect(VISION_MODES[id].medicalBasis.length).toBeGreaterThan(6);
      expect(VISION_MODES[id].experienceDesc.length).toBeGreaterThan(15);
    }
  });

  it('defines 3 actionable everyday blind-assistance etiquette tips with wrong vs right contrast', () => {
    expect(BLIND_ETIQUETTE_TIPS).toHaveLength(3);
    for (const tip of BLIND_ETIQUETTE_TIPS) {
      expect(tip.title.length).toBeGreaterThan(6);
      expect(tip.wrongWay.length).toBeGreaterThan(8);
      expect(tip.rightWay.length).toBeGreaterThan(12);
    }
    expect(BLIND_ETIQUETTE_TIPS.some((t) => t.rightWay.includes('手肘'))).toBe(true);
    expect(BLIND_ETIQUETTE_TIPS.some((t) => t.title.includes('共享单车'))).toBe(true);
  });

  it('defines 3 distinct human story personas mapped cleanly to valid optical vision modes', () => {
    expect(STORY_PERSONAS).toHaveLength(3);
    const modes = new Set(STORY_PERSONAS.map((p) => p.visionMode));
    expect(modes.size).toBe(3);
    for (const p of STORY_PERSONAS) {
      expect(VISION_MODES[p.visionMode]).toBeDefined();
      expect(p.quote.length).toBeGreaterThan(10);
      expect(p.openingWhisper.length).toBeGreaterThan(10);
      expect(getPersonaByVisionMode(p.visionMode).id).toBe(p.id);
    }
  });
});
