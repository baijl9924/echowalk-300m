import { BumpMaterial } from '../core/accessibilityFacts';
import { SurfaceType } from '../core/streetMap';

/**
 * Pure WebAudio procedural spatial sound engine for EchoWalk 300m.
 * Zero external audio assets — works 100% offline and degrades silently if unavailable.
 */
class EchoSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private getReadyContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /**
   * Crisp white-cane tap acoustic signature differentiated by ground surface:
   * - tactile-line: warm hollow ceramic/stone click (920Hz)
   * - tactile-dot: crisp double warning tap (1320Hz + 1680Hz)
   * - crosswalk: sharp painted-asphalt snap (620Hz)
   * - asphalt: dull low thud (310Hz) -> immediately tells your ears you drifted off the blind path!
   */
  public playCaneTap(surface: SurfaceType, manual: boolean): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainMaster = ctx.createGain();
    gainMaster.gain.setValueAtTime(manual ? 0.34 : 0.14, now);
    gainMaster.connect(ctx.destination);

    // 1. Short physical cane click transient
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const baseFreq =
      surface === 'tactile-dot'
        ? 1340
        : surface === 'tactile-line'
          ? 880
          : surface === 'crosswalk'
            ? 640
            : 300;

    osc.type = surface === 'asphalt' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, now + 0.065);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(1.0, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(env);
    env.connect(gainMaster);
    osc.start(now);
    osc.stop(now + 0.08);

    // Second quick tap harmonic for GB 50763 warning dot tiles
    if (surface === 'tactile-dot') {
      const osc2 = ctx.createOscillator();
      const env2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1680, now + 0.055);
      osc2.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      env2.gain.setValueAtTime(0.001, now + 0.055);
      env2.gain.linearRampToValueAtTime(0.75, now + 0.062);
      env2.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc2.connect(env2);
      env2.connect(gainMaster);
      osc2.start(now + 0.055);
      osc2.stop(now + 0.14);
    }

    // 2. Subtle sonar harmonic bloom on manual spacebar/tap pulse
    if (manual) {
      const ping = ctx.createOscillator();
      const pingEnv = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(surface === 'asphalt' ? 480 : 660, now + 0.02);
      ping.frequency.exponentialRampToValueAtTime(310, now + 0.45);
      pingEnv.gain.setValueAtTime(0.001, now + 0.02);
      pingEnv.gain.linearRampToValueAtTime(0.16, now + 0.06);
      pingEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      ping.connect(pingEnv);
      pingEnv.connect(ctx.destination);
      ping.start(now + 0.02);
      ping.stop(now + 0.5);
    }
  }

  /**
   * Visceral material-specific impact sound when colliding in darkness.
   */
  public playBump(material: BumpMaterial): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (material === 'car-horn') {
      // Dramatic dual-tone car horn near-miss!
      for (const freq of [392, 493.88]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);

        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.14, now + 0.02);
        env.gain.setValueAtTime(0.14, now + 0.28);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

        osc.connect(filter);
        filter.connect(env);
        env.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.44);
      }
      return;
    }

    if (material === 'metal-bike' || material === 'ebike') {
      // Metallic bicycle clang + handlebar rattle (inharmonic partials)
      const freqs = material === 'metal-bike' ? [520, 790, 1290] : [260, 415, 740];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.28);
        env.gain.setValueAtTime(0.14 / (idx + 1), now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.32);
      });
      return;
    }

    // Concrete pole or fence heavy dull thud
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(material === 'concrete-pole' ? 145 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.18);
    env.gain.setValueAtTime(0.32, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /**
   * Accessible audible pedestrian green-light chirp (per 《无障碍环境建设法》第21条).
   */
  public playCrosswalkChirp(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (const offset of [0, 0.11]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1650, now + offset + 0.06);
      env.gain.setValueAtTime(0.001, now + offset);
      env.gain.linearRampToValueAtTime(0.11, now + offset + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    }
  }

  /**
   * Stereo-panned passing vehicle whoosh (adds deep real-street acoustic immersion).
   */
  public playCarWhoosh(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.7;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);
    filter.Q.setValueAtTime(1.4, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.08, now + dur * 0.35);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(env);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      env.connect(panner);
      panner.connect(ctx.destination);
    } else {
      env.connect(ctx.destination);
    }

    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  public playRemodelChime(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.11, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playRevealDawn(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.08, t + 0.16);
      env.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }
}

export const soundEngine = new EchoSoundEngine();
