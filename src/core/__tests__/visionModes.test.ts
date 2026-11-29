import { describe, expect, it } from 'vitest';
import {
  BLIND_ETIQUETTE_TIPS,
  COLLECTIVE_CHAPTERS,
  getChapterByVisionMode,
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

  it('defines 2 anonymous collective chapters with severe low vision default and total blindness optional', () => {
    expect(COLLECTIVE_CHAPTERS).toHaveLength(2);
    const modes = COLLECTIVE_CHAPTERS.map((c) => c.visionMode);
    expect(modes).toEqual(['low-vision', 'light-perception']);
    for (const ch of COLLECTIVE_CHAPTERS) {
      expect(VISION_MODES[ch.visionMode]).toBeDefined();
      expect(ch.crowdLine.length).toBeGreaterThan(15);
      expect(ch.scienceNote.length).toBeGreaterThan(15);
      expect(ch.prologueHeadline.length).toBeGreaterThan(6);
      expect(ch.prologueSubline.length).toBeGreaterThan(6);
      expect(getChapterByVisionMode(ch.visionMode).id).toBe(ch.id);
    }
  });
});
