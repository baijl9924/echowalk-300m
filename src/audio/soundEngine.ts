import { BumpMaterial } from '../core/accessibilityFacts';
import { SurfaceType } from '../core/streetMap';

/**
 * Multi-layer WebAudio Spatial Urban Soundscape Engine for EchoWalk 300m.
 *
 * Designed for a quiet, restrained, melancholic contrast:
 * - The city around you is continuously alive, noisy, and indifferent
 *   (distant arterial traffic rumble, evening breeze, passing bicycle bells,
 *   convenience store "ding-dong" chimes, distant construction thuds, muted café warmth,
 *   wet-asphalt rushing cars at the silent crosswalk).
 * - Your own personal sounds (footsteps on 4mm tactile tiles vs stone, quiet white-cane taps,
 *   muted metallic scrape when bumping a parked bike) stay intimate and restrained.
 *
 * 100% procedural WebAudio (zero external MP3 bloat, 100% offline, instant unlock).
 */
export type VoiceClipId =
  | 'kind-tip-fence'
  | 'kind-tip-fence-return'
  | 'help-bike'
  | 'help-pole'
  | 'help-crosswalk'
  | 'help-fence'
  | 'help-general'
  | 'help-done'
  | 'finale-1'
  | 'finale-2'
  | 'finale-3'
  | 'finale-4';

const AMBIENT_NORMAL_GAIN = 0.4;
const AMBIENT_DUCKED_GAIN = 0.13;
const FINALE_PAD_GAIN = 0.058;

class EchoSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Continuous ambient city bed nodes
  private ambientRunning = false;
  private ambientWanted = false;
  private ambientMasterGain: GainNode | null = null;
  private trafficFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Pre-rendered static studio-grade neural Chinese voice clips (public/audio/voices/*.mp3)
  private voiceCache = new Map<VoiceClipId, HTMLAudioElement>();
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private queuedVoice: { clipId: VoiceClipId; volume: number } | null = null;
  private queuedVoiceTimer: number | null = null;

  // Warm post-rain documentary ambient pad for the 3D Finale Cruise
  private finalePadGain: GainNode | null = null;
  private finalePadOscs: OscillatorNode[] = [];

  // Sparse, location-grounded ambient cues with a global anti-clutter cooldown
  private ambientEventCooldown = 2.5;
  private shopChimePlayed = false;
  private warmShopPlayed = false;
  private constructionTimer = 1.8;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
    if (this.ambientMasterGain && this.ctx) {
      const target =
        muted || !this.ambientWanted
          ? 0.0001
          : this.activeVoiceAudio
            ? AMBIENT_DUCKED_GAIN
            : AMBIENT_NORMAL_GAIN;
      this.ambientMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
    if (this.finalePadGain && this.ctx) {
      const target = muted ? 0.0001 : FINALE_PAD_GAIN;
      this.finalePadGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  public resetSpatialTimers(): void {
    this.ambientEventCooldown = 2.5;
    this.shopChimePlayed = false;
    this.warmShopPlayed = false;
    this.constructionTimer = 1.8;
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
    if (!this.noiseBuffer && this.ctx) {
      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 6.0);
    }
  }

  private getReadyContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.16;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private connectWithPan(node: AudioNode, pan: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  /**
   * Start quiet, clean dusk rain & distant traffic bed (keeps white-cane & voices crystal clear).
   */
  public startUrbanAmbience(): void {
    this.ambientWanted = true;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.ambientRunning) {
      if (this.ambientMasterGain && !this.muted) {
        const target = this.activeVoiceAudio ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
        this.ambientMasterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
      }
      return;
    }
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.createPinkNoiseBuffer(ctx, 6.0);
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0.0001 : AMBIENT_NORMAL_GAIN, ctx.currentTime);
    master.connect(ctx.destination);
    this.ambientMasterGain = master;

    // Layer 1: Rich low-frequency distant wet-road hum (rises smoothly as you near the crosswalk)
    const trafficSrc = ctx.createBufferSource();
    trafficSrc.buffer = this.noiseBuffer;
    trafficSrc.loop = true;

    const trafficFilter = ctx.createBiquadFilter();
    trafficFilter.type = 'lowpass';
    trafficFilter.frequency.setValueAtTime(290, ctx.currentTime);
    trafficFilter.Q.setValueAtTime(0.65, ctx.currentTime);
    this.trafficFilter = trafficFilter;

    const trafficGain = ctx.createGain();
    trafficGain.gain.setValueAtTime(0.62, ctx.currentTime);

    trafficSrc.connect(trafficFilter);
    trafficFilter.connect(trafficGain);
    trafficGain.connect(master);
    trafficSrc.start(ctx.currentTime, 0);

    // Layer 2: Audible silky evening drizzle (offset 2.3s so it never phase-combs with Layer 1)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    rainSrc.playbackRate.setValueAtTime(1.18, ctx.currentTime);

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(2600, ctx.currentTime);
    rainFilter.Q.setValueAtTime(0.45, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.26, ctx.currentTime);

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start(ctx.currentTime, 2.3);

    this.ambientRunning = true;
  }

  public stopUrbanAmbience(): void {
    this.ambientWanted = false;
    if (!this.ambientMasterGain || !this.ctx) return;
    this.ambientMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.22);
  }

  public resumeUrbanAmbience(): void {
    this.ambientWanted = true;
    if (!this.ambientRunning) {
      this.startUrbanAmbience();
      return;
    }
    if (this.ambientMasterGain && this.ctx && !this.muted) {
      const target = this.activeVoiceAudio ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
      this.ambientMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  /**
   * Restrained, location-accurate spatial soundscape:
   * - Modulates distant road hum smoothly as you approach the 170m crosswalk (x ≈ 895)
   * - Plays only 3 grounded landmark cues (convenience store chime, noodle shop/café warmth,
   *   and construction thud near the ACTUAL x=1273 fence) with anti-clutter spacing and speech ducking.
   */
  public updateSpatialStreetNoise(
    playerX: number,
    playerAngleRad: number,
    dt: number,
    isRemodeled: boolean,
  ): string | null {
    const ctx = this.getReadyContext();
    const clockSec = ctx ? ctx.currentTime : performance.now() / 1000;

    // Modulate distant wet-road hum smoothly as player nears the crosswalk intersection (x=895)
    if (ctx && this.trafficFilter) {
      const distCross = Math.abs(playerX - 895);
      const crossProximity = Math.max(0, 1 - distCross / 360);
      const targetFreq = 265 + crossProximity * 380 + Math.sin(clockSec * 0.55) * 32;
      this.trafficFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.25);
    }

    if (this.ambientEventCooldown > 0) {
      this.ambientEventCooldown = Math.max(0, this.ambientEventCooldown - dt);
    }

    // Never layer decorative ambient sounds while a voice line is speaking or inside the cooldown window
    if (this.activeVoiceAudio || this.ambientEventCooldown > 0) {
      return null;
    }

    const computeRelativePan = (srcX: number, srcY: number): number => {
      const angleToSrc = Math.atan2(srcY - 274, srcX - playerX);
      let rel = angleToSrc - playerAngleRad;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      return Math.max(-0.85, Math.min(0.85, Math.sin(rel)));
    };

    // 1. Convenience store door chime near x ≈ 150..310 (once per walk)
    if (!this.shopChimePlayed && playerX > 150 && playerX < 310) {
      this.shopChimePlayed = true;
      this.ambientEventCooldown = 7.0;
      if (ctx) this.playConvenienceChime(computeRelativePan(240, 110));
      return '路边便利店门铃：叮咚';
    }

    // 2. Muffled warm noodle shop / café chord near x ≈ 1030..1185 (matches ~204m warm-shop story moment)
    if (!this.warmShopPlayed && playerX > 1030 && playerX < 1185) {
      this.warmShopPlayed = true;
      this.ambientEventCooldown = 7.0;
      if (ctx) this.playMutedCafeDrift(computeRelativePan(1080, 110));
      return null;
    }

    // 3. Muffled construction thud near the ACTUAL construction fence (x = 1273, only when un-remodeled)
    if (!isRemodeled && Math.abs(playerX - 1273) < 155) {
      this.constructionTimer -= dt;
      if (this.constructionTimer <= 0) {
        this.constructionTimer = 6.5;
        this.ambientEventCooldown = 6.5;
        if (ctx) this.playConstructionClank(computeRelativePan(1273, 210));
        return '前方围挡内传来沉闷的施工敲击声';
      }
    }

    return null;
  }

  private playConvenienceChime(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 523.25]; // classic E5 -> C5 muffled store chime
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.22);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1250, now);
      env.gain.setValueAtTime(0.001, now + i * 0.22);
      env.gain.linearRampToValueAtTime(0.095, now + i * 0.22 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.56);
      osc.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.58);
    });
  }

  private playConstructionClank(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.2);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    env.gain.setValueAtTime(0.095, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private playMutedCafeDrift(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft muffled minor-7 evening chord behind glass
    const chord = [220, 261.63, 329.63, 392];
    chord.forEach((f) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(640, now);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.044, now + 0.45);
      env.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      osc.start(now);
      osc.stop(now + 2.5);
    });
  }

  /**
   * Subtle realistic footstep sound on damp urban stone vs textured 4mm tactile tiles.
   */
  public playFootstep(surface: SurfaceType): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      surface === 'tactile-line' || surface === 'tactile-dot' ? 880 : 410,
      now,
    );
    filter.Q.setValueAtTime(2.0, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.082, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    src.start(now, Math.random() * 4.5, 0.11);
  }

  /**
   * Restrained, realistic white-cane tap acoustic signature (replaces sci-fi ping).
   * - tactile-line: crisp ceramic/stone hollow tap
   * - tactile-dot: distinct double raised-bump click
   * - crosswalk: low asphalt tap
   * - asphalt: dull hollow thud
   */
  public playCaneTap(surface: SurfaceType, manual: boolean): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainMaster = ctx.createGain();
    gainMaster.gain.setValueAtTime(manual ? 0.25 : 0.115, now);
    gainMaster.connect(ctx.destination);

    // Physical cane ferrule click
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const baseFreq =
      surface === 'tactile-dot'
        ? 1240
        : surface === 'tactile-line'
          ? 840
          : surface === 'crosswalk'
            ? 560
            : 290;

    osc.type = surface === 'asphalt' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.055);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.95, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(env);
    env.connect(gainMaster);
    osc.start(now);
    osc.stop(now + 0.075);

    if (surface === 'tactile-dot') {
      const osc2 = ctx.createOscillator();
      const env2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1520, now + 0.055);
      osc2.frequency.exponentialRampToValueAtTime(880, now + 0.115);
      env2.gain.setValueAtTime(0.001, now + 0.055);
      env2.gain.linearRampToValueAtTime(0.65, now + 0.062);
      env2.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
      osc2.connect(env2);
      env2.connect(gainMaster);
      osc2.start(now + 0.055);
      osc2.stop(now + 0.13);
    }

    // Subtle soft damped acoustic room tail on manual tap (melancholic, not arcade!)
    if (manual) {
      const echo = ctx.createOscillator();
      const echoEnv = ctx.createGain();
      echo.type = 'sine';
      echo.frequency.setValueAtTime(surface === 'asphalt' ? 320 : 490, now + 0.04);
      echo.frequency.exponentialRampToValueAtTime(220, now + 0.42);
      echoEnv.gain.setValueAtTime(0.001, now + 0.04);
      echoEnv.gain.linearRampToValueAtTime(0.07, now + 0.08);
      echoEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      echo.connect(echoEnv);
      echoEnv.connect(ctx.destination);
      echo.start(now + 0.04);
      echo.stop(now + 0.46);
    }
  }

  /**
   * Distinct real-world material acoustic tap when the white cane tip strikes an obstacle
   * BEFORE the player's body collides (metal bike frame, concrete pole, hollow tin fence, puddle).
   */
  public playCaneMaterialHit(material: 'metal' | 'concrete' | 'fence' | 'puddle'): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.045; // tiny natural delay right after ferrule ground brush

    if (material === 'metal') {
      // Crisp hollow metallic bicycle-frame "叮当" overtone pair
      [1480, 2290].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.24);
        env.gain.setValueAtTime(0.001, now + idx * 0.03);
        env.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.1, now + idx * 0.03 + 0.006);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(now + idx * 0.03);
        osc.stop(now + 0.3);
      });
    } else if (material === 'concrete') {
      // Dry solid concrete utility-pole knock ("咚")
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.12);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.24, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (material === 'fence') {
      // Hollow sheet-metal construction barrier rattle ("哐啷")
      [620, 895].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.04);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(980, now);
        filter.Q.setValueAtTime(2.6, now);
        env.gain.setValueAtTime(0.001, now + idx * 0.04);
        env.gain.linearRampToValueAtTime(0.14, now + idx * 0.04 + 0.01);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(filter);
        filter.connect(env);
        env.connect(ctx.destination);
        osc.start(now + idx * 0.04);
        osc.stop(now + 0.28);
      });
    } else if (material === 'puddle' && this.noiseBuffer) {
      // Gentle cane-tip water dip splash
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750, now);
      filter.frequency.exponentialRampToValueAtTime(580, now + 0.18);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);
      src.start(now, Math.random() * 1.5, 0.24);
    }
  }

  /**
   * Restrained, cold tactile bump sound (replaces harsh arcade clash):
   * muted metal bike spoke knock, heavy damp concrete thump, or tense crosswalk brake horn.
   */
  public playBump(material: BumpMaterial): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (material === 'car-horn') {
      // Wet-asphalt sudden brake screech + muted tense car horn (realistic crosswalk scare!)
      if (this.noiseBuffer) {
        const skid = ctx.createBufferSource();
        skid.buffer = this.noiseBuffer;
        const skidFilter = ctx.createBiquadFilter();
        skidFilter.type = 'bandpass';
        skidFilter.frequency.setValueAtTime(1650, now);
        skidFilter.frequency.exponentialRampToValueAtTime(680, now + 0.34);
        skidFilter.Q.setValueAtTime(5.5, now);
        const skidEnv = ctx.createGain();
        skidEnv.gain.setValueAtTime(0.001, now);
        skidEnv.gain.linearRampToValueAtTime(0.11, now + 0.03);
        skidEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        skid.connect(skidFilter);
        skidFilter.connect(skidEnv);
        skidEnv.connect(ctx.destination);
        skid.start(now, Math.random() * 4.0, 0.36);
      }

      for (const freq of [392, 493.88]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + 0.04);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(820, now + 0.04);

        env.gain.setValueAtTime(0.001, now + 0.04);
        env.gain.linearRampToValueAtTime(0.075, now + 0.065);
        env.gain.setValueAtTime(0.075, now + 0.28);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

        osc.connect(filter);
        filter.connect(env);
        env.connect(ctx.destination);
        osc.start(now + 0.04);
        osc.stop(now + 0.5);
      }
      return;
    }

    if (material === 'metal-bike') {
      // Muted hollow metallic bike frame knock (quiet, cold, realistic)
      const freqs = [430, 685, 1080];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.78, now + 0.24);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, now);
        env.gain.setValueAtTime(0.095 / (idx + 1), now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(filter);
        filter.connect(env);
        env.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      });
      return;
    }

    // Dull heavy pole / fence stumble thud
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(material === 'concrete-pole' ? 125 : 175, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.17);
    env.gain.setValueAtTime(0.22, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  /**
   * Warm, reassuring accessible crosswalk audible signal chirp (when remodeled!).
   */
  public playCrosswalkChirp(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.13]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1960, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1480, now + offset + 0.07);
      env.gain.setValueAtTime(0.001, now + offset);
      env.gain.linearRampToValueAtTime(0.085, now + offset + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.09);
    }
  }

  /**
   * Stereo wet-asphalt passing car swoosh (heavier & more realistic than dry noise!).
   */
  public playCarWhoosh(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = 1.05;
    // Layer 1: Wet-asphalt tire spray Doppler sweep
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(540, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + dur);
    filter.Q.setValueAtTime(0.85, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.25, now + dur * 0.28);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    noise.start(now, Math.random() * 4.0, dur + 0.05);

    // Layer 2: Low-frequency engine body rumble passing close by
    const engine = ctx.createOscillator();
    const engEnv = ctx.createGain();
    engine.type = 'triangle';
    engine.frequency.setValueAtTime(104, now);
    engine.frequency.exponentialRampToValueAtTime(56, now + dur * 0.85);
    engEnv.gain.setValueAtTime(0.001, now);
    engEnv.gain.linearRampToValueAtTime(0.082, now + dur * 0.25);
    engEnv.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
    engine.connect(engEnv);
    this.connectWithPan(engEnv, pan);
    engine.start(now);
    engine.stop(now + dur);
  }

  private setAmbientDuck(ducked: boolean): void {
    if (!this.ambientMasterGain || !this.ctx || !this.ambientRunning || !this.ambientWanted || this.muted) {
      return;
    }
    const target = ducked ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
    this.ambientMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  /**
   * Play a pre-baked warm natural Chinese neural voice clip from public/audio/voices/.
   * Works 100% offline & in WeChat mobile browser (zero runtime API keys, zero robotic TTS).
   */
  public playVoiceClip(clipId: VoiceClipId, volume = 0.9, queueIfBusy = false): void {
    if (this.muted || typeof window === 'undefined' || typeof Audio === 'undefined') return;

    // Never interrupt an active passerby sentence when a closing line arrives early!
    if (
      queueIfBusy &&
      this.activeVoiceAudio &&
      !this.activeVoiceAudio.paused &&
      !this.activeVoiceAudio.ended
    ) {
      this.queuedVoice = { clipId, volume };
      return;
    }

    this.stopSpeech();

    const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
    const baseUrl = metaEnv?.BASE_URL ?? './';
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const url = `${normalizedBase}audio/voices/${clipId}.mp3`;

    let audio = this.voiceCache.get(clipId);
    if (!audio) {
      audio = new Audio(url);
      audio.preload = 'auto';
      this.voiceCache.set(clipId, audio);
    }

    const handleComplete = () => {
      if (this.activeVoiceAudio === audio) {
        this.activeVoiceAudio = null;
        const next = this.queuedVoice;
        this.queuedVoice = null;
        if (next && !this.muted) {
          this.queuedVoiceTimer = window.setTimeout(() => {
            this.queuedVoiceTimer = null;
            if (!this.muted) {
              this.playVoiceClip(next.clipId, next.volume, false);
            }
          }, 220);
        } else {
          this.setAmbientDuck(false);
        }
      }
    };

    audio.volume = Math.max(0, Math.min(1, volume));
    audio.currentTime = 0;
    audio.onended = handleComplete;
    audio.onerror = handleComplete;

    this.activeVoiceAudio = audio;
    this.setAmbientDuck(true);
    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(handleComplete);
      }
    } catch {
      handleComplete();
    }
  }

  /**
   * Warm human acoustic cue + authentic neural human voice when a kind passerby speaks.
   */
  public playKindStrangerHelp(_spokenLine: string, clipId?: VoiceClipId, queueIfBusy = false): void {
    const ctx = this.getReadyContext();
    if (ctx && !queueIfBusy) {
      const now = ctx.currentTime;
      // Soft, warm two-note human chime (C4 -> G4, gentle & comforting against cold rain)
      [261.63, 392.0].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.14;
        osc.frequency.setValueAtTime(f, t);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(880, t);
        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(0.085, t + 0.04);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
        osc.connect(filter);
        filter.connect(env);
        env.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.72);
      });
    }

    if (clipId) {
      this.playVoiceClip(clipId, 0.9, queueIfBusy);
    }
  }

  public stopSpeech(): void {
    this.queuedVoice = null;
    if (this.queuedVoiceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.queuedVoiceTimer);
      this.queuedVoiceTimer = null;
    }
    if (this.activeVoiceAudio) {
      try {
        this.activeVoiceAudio.pause();
        this.activeVoiceAudio.currentTime = 0;
      } catch {
        // ignore pause errors
      }
      this.activeVoiceAudio = null;
      this.setAmbientDuck(false);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Gentle post-rain warm acoustic chord bed under the 3D Warm-Night Finale Cinema.
   */
  public startFinaleWarmPad(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    if (this.finalePadGain && this.finalePadOscs.length > 0) {
      const target = this.muted ? 0.0001 : FINALE_PAD_GAIN;
      this.finalePadGain.gain.setTargetAtTime(target, ctx.currentTime, 0.3);
      return;
    }
    this.stopFinaleWarmPad();

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(this.muted ? 0.0001 : FINALE_PAD_GAIN, now + 1.8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);

    master.connect(filter);
    filter.connect(ctx.destination);

    // Warm, pure-sine Cmaj9 nocturnal harmony (gentle & clean beneath human narration)
    const freqs = [130.81, 196.0, 246.94, 293.66, 329.63];
    const oscs: OscillatorNode[] = [];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(master);
      osc.start(now);
      oscs.push(osc);
    }
    this.finalePadGain = master;
    this.finalePadOscs = oscs;
  }

  public stopFinaleWarmPad(): void {
    if (this.finalePadGain && this.ctx) {
      try {
        this.finalePadGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
      } catch {
        // ignore
      }
    }
    const oscs = this.finalePadOscs;
    this.finalePadOscs = [];
    this.finalePadGain = null;
    if (oscs.length > 0) {
      window.setTimeout(() => {
        for (const osc of oscs) {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // ignore
          }
        }
      }, 450);
    }
  }

  /**
   * Realistic wet rainwater puddle splash ("啪嗒") when stepping into the ~95m dip.
   */
  public playPuddleSplash(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.32);
    filter.Q.setValueAtTime(1.1, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.26, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    src.start(now, Math.random() * 1.5, 0.4);
  }

  /**
   * Crisp ceramic double-click when stepping onto a GB 50763 turn warning dot pad.
   */
  public playTactileDotAlert(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1180, 1520].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.08);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  /**
   * Warm, grounding tactile confirmation when your shoe finds the 4mm blind-path ridge again.
   */
  public playTactileRefound(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.095, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /**
   * Urgent curb-edge car blast when drifting off the blind path onto the road curb (or wall brush).
   */
  public playCurbEdgeWarning(isRoad: boolean): void {
    if (isRoad) {
      this.playCarWhoosh(0.65);
    }
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isRoad ? 210 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isRoad ? 110 : 175, now + 0.16);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(isRoad ? 0.1 : 0.08, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /**
   * Crisp, warm 24h community pharmacy automatic sliding-door bell ("叮咚") on arrival.
   */
  public playPharmacyDoorChime(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [783.99, 659.25].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.22;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  /**
   * Warm ascending transformation chord played on each Before -> After cut of the 3D Remodel CG.
   */
  public playTransformSweep(stepIdx: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Escalating pentatonic warmth across cuts #1 -> #4 so the final cut feels resolved & uplifting
    const roots = [329.63, 392.0, 440.0, 523.25];
    const base = roots[Math.min(roots.length - 1, Math.max(0, stepIdx))];
    [base, base * 1.25, base * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.095, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      osc.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.66);
    });
  }

  public playRemodelChime(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25]; // Warm A major soft chime
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.08, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playRevealDawn(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Quiet, poignant piano-like warm swell (not loud arcade fanfare)
    const chord = [220, 277.18, 329.63, 440];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(f, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.06, t + 0.25);
      env.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
      osc.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  /**
   * Soft cinematic air-swell whoosh accompanying 3D chapter dives & scene fly-through warps ("穿越感").
   */
  public playSceneWarpWhoosh(intensity = 0.65): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.03, Math.min(0.14, 0.095 * intensity));

    // Silky bandpass air-stream sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.1, now);
    bp.frequency.setValueAtTime(190, now);
    bp.frequency.exponentialRampToValueAtTime(640, now + 0.28);
    bp.frequency.exponentialRampToValueAtTime(210, now + 0.72);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.22);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    src.connect(bp);
    bp.connect(env);
    env.connect(ctx.destination);
    src.start(now, Math.random() * 2.5, 0.85);

    // Subtle deep warm glass-resonance undertone
    const osc = ctx.createOscillator();
    const oEnv = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(146.83, now); // D3
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.34); // A3
    oEnv.gain.setValueAtTime(0.001, now);
    oEnv.gain.linearRampToValueAtTime(0.028 * intensity, now + 0.16);
    oEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(oEnv);
    oEnv.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
  }
}

export const soundEngine = new EchoSoundEngine();
