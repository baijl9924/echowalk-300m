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

const AMBIENT_NORMAL_GAIN = 0.72;
const AMBIENT_DUCKED_GAIN = 0.22;
const FINALE_PAD_GAIN = 0.11;
const OPENING_BED_GAIN = 0.56;

class EchoSoundEngine {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private muted = false;

  // Continuous ambient city bed nodes
  private ambientRunning = false;
  private ambientWanted = false;
  private ambientMasterGain: GainNode | null = null;
  private trafficFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Opening blind-science cinema documentary bed (rain mist + warm low felt drone)
  private openingBedGain: GainNode | null = null;
  private openingBedNodes: AudioScheduledSourceNode[] = [];
  private openingBedTimers: number[] = [];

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
    if (this.openingBedGain && this.ctx) {
      const target = muted ? 0.0001 : OPENING_BED_GAIN;
      this.openingBedGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.2);
    }
  }

  public isAudioRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  /** Soft master limiter bus so realistic boosted SFX stay punchy, tactile, and zero-clipping on all speakers */
  private getOut(ctx: AudioContext): AudioNode {
    if (!this.masterLimiter) {
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-6, ctx.currentTime);
        comp.knee.setValueAtTime(10, ctx.currentTime);
        comp.ratio.setValueAtTime(6, ctx.currentTime);
        comp.attack.setValueAtTime(0.004, ctx.currentTime);
        comp.release.setValueAtTime(0.12, ctx.currentTime);
        comp.connect(ctx.destination);
        this.masterLimiter = comp;
      } else {
        return ctx.destination;
      }
    }
    return this.masterLimiter;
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

  public async unlockAsync(): Promise<boolean> {
    this.unlock();
    if (!this.ctx) return false;
    if (this.ctx.state === 'running') return true;
    if (this.ctx.state === 'suspended') {
      // Chrome holds ctx.resume() pending indefinitely when autoplay is blocked before a user gesture;
      // race with a short 160ms timeout so UI immediately knows whether to show "开启电影音效"!
      try {
        await Promise.race([
          this.ctx.resume(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 160)),
        ]);
      } catch {
        return false;
      }
    }
    return this.isAudioRunning();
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
    const out = this.getOut(ctx);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(out);
    } else {
      node.connect(out);
    }
  }

  /**
   * Start quiet, rich dusk rain & distant traffic bed (keeps white-cane & voices crystal clear).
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
    master.connect(this.getOut(ctx));
    this.ambientMasterGain = master;

    // Layer 1: Rich low-frequency distant wet-road hum (rises smoothly as you near the crosswalk)
    const trafficSrc = ctx.createBufferSource();
    trafficSrc.buffer = this.noiseBuffer;
    trafficSrc.loop = true;

    const trafficFilter = ctx.createBiquadFilter();
    trafficFilter.type = 'lowpass';
    trafficFilter.frequency.setValueAtTime(320, ctx.currentTime);
    trafficFilter.Q.setValueAtTime(0.65, ctx.currentTime);
    this.trafficFilter = trafficFilter;

    const trafficGain = ctx.createGain();
    trafficGain.gain.setValueAtTime(0.82, ctx.currentTime);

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
    rainFilter.frequency.setValueAtTime(2400, ctx.currentTime);
    rainFilter.Q.setValueAtTime(0.42, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.46, ctx.currentTime);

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
      env.gain.linearRampToValueAtTime(0.22, now + i * 0.22 + 0.02);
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
    filter.frequency.setValueAtTime(580, now);
    env.gain.setValueAtTime(0.26, now);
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
      filter.frequency.setValueAtTime(680, now);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.095, now + 0.45);
      env.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      osc.start(now);
      osc.stop(now + 2.5);
    });
  }

  /**
   * Realistic wet urban footstep: damp shoe-sole friction + subtle heel weight thump
   * (crisp ridged ceramic click on 4mm tactile paving vs duller damp concrete on asphalt).
   */
  public playFootstep(surface: SurfaceType): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      surface === 'tactile-line' || surface === 'tactile-dot' ? 1120 : 480,
      now,
    );
    filter.Q.setValueAtTime(1.5, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.36, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    src.connect(filter);
    filter.connect(env);
    env.connect(out);
    src.start(now, Math.random() * 4.5, 0.12);

    // Subtle grounded heel body thump so every stride has authentic human weight
    const heel = ctx.createOscillator();
    const heelEnv = ctx.createGain();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(surface === 'asphalt' ? 92 : 122, now);
    heel.frequency.exponentialRampToValueAtTime(48, now + 0.07);
    heelEnv.gain.setValueAtTime(0.001, now);
    heelEnv.gain.linearRampToValueAtTime(0.11, now + 0.008);
    heelEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    heel.connect(heelEnv);
    heelEnv.connect(out);
    heel.start(now);
    heel.stop(now + 0.085);
  }

  /**
   * Crisp, realistic white-cane tap acoustic signature:
   * - tactile-line: clear ceramic/stone hollow tap
   * - tactile-dot: unmistakable double raised-bump click
   * - crosswalk: muted asphalt tap
   * - asphalt: dull hollow thud
   */
  public playCaneTap(surface: SurfaceType, manual: boolean): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOut(ctx);
    const gainMaster = ctx.createGain();
    gainMaster.gain.setValueAtTime(manual ? 0.44 : 0.24, now);
    gainMaster.connect(out);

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
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(env);
    env.connect(gainMaster);
    osc.start(now);
    osc.stop(now + 0.08);

    if (surface === 'tactile-dot') {
      const osc2 = ctx.createOscillator();
      const env2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1520, now + 0.055);
      osc2.frequency.exponentialRampToValueAtTime(880, now + 0.115);
      env2.gain.setValueAtTime(0.001, now + 0.055);
      env2.gain.linearRampToValueAtTime(0.72, now + 0.062);
      env2.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc2.connect(env2);
      env2.connect(gainMaster);
      osc2.start(now + 0.055);
      osc2.stop(now + 0.14);
    }

    // Soft acoustic night-street resonance tail on manual tap
    if (manual) {
      const echo = ctx.createOscillator();
      const echoEnv = ctx.createGain();
      echo.type = 'sine';
      echo.frequency.setValueAtTime(surface === 'asphalt' ? 320 : 490, now + 0.04);
      echo.frequency.exponentialRampToValueAtTime(220, now + 0.42);
      echoEnv.gain.setValueAtTime(0.001, now + 0.04);
      echoEnv.gain.linearRampToValueAtTime(0.14, now + 0.08);
      echoEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      echo.connect(echoEnv);
      echoEnv.connect(out);
      echo.start(now + 0.04);
      echo.stop(now + 0.48);
    }
  }

  /**
   * Distinct real-world material acoustic tap when the white cane tip strikes an obstacle
   * BEFORE the player's body collides (metal bike frame, concrete pole, hollow tin fence, puddle).
   */
  public playCaneMaterialHit(material: 'metal' | 'concrete' | 'fence' | 'puddle'): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.045;
    const out = this.getOut(ctx);

    if (material === 'metal') {
      // Crisp hollow metallic bicycle-frame "叮当" overtone pair
      [1480, 2290].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.24);
        env.gain.setValueAtTime(0.001, now + idx * 0.03);
        env.gain.linearRampToValueAtTime(idx === 0 ? 0.34 : 0.22, now + idx * 0.03 + 0.006);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(env);
        env.connect(out);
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
      env.gain.linearRampToValueAtTime(0.44, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(env);
      env.connect(out);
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
        filter.Q.setValueAtTime(2.4, now);
        env.gain.setValueAtTime(0.001, now + idx * 0.04);
        env.gain.linearRampToValueAtTime(0.32, now + idx * 0.04 + 0.01);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(filter);
        filter.connect(env);
        env.connect(out);
        osc.start(now + idx * 0.04);
        osc.stop(now + 0.28);
      });
    } else if (material === 'puddle' && this.noiseBuffer) {
      // Crisp cane-tip water dip splash
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750, now);
      filter.frequency.exponentialRampToValueAtTime(580, now + 0.18);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.48, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filter);
      filter.connect(env);
      env.connect(out);
      src.start(now, Math.random() * 1.5, 0.24);
    }
  }

  /**
   * Realistic physical bump feedback: hollow metal bike clatter, heavy damp concrete thump,
   * or startling wet-asphalt brake screech + dual-tone urban car horn at the silent crosswalk.
   */
  public playBump(material: BumpMaterial): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOut(ctx);

    if (material === 'car-horn') {
      // Wet-asphalt sudden brake screech + urgent realistic dual-tone car horn
      if (this.noiseBuffer) {
        const skid = ctx.createBufferSource();
        skid.buffer = this.noiseBuffer;
        const skidFilter = ctx.createBiquadFilter();
        skidFilter.type = 'bandpass';
        skidFilter.frequency.setValueAtTime(1650, now);
        skidFilter.frequency.exponentialRampToValueAtTime(680, now + 0.36);
        skidFilter.Q.setValueAtTime(4.8, now);
        const skidEnv = ctx.createGain();
        skidEnv.gain.setValueAtTime(0.001, now);
        skidEnv.gain.linearRampToValueAtTime(0.42, now + 0.025);
        skidEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        skid.connect(skidFilter);
        skidFilter.connect(skidEnv);
        skidEnv.connect(out);
        skid.start(now, Math.random() * 4.0, 0.38);
      }

      for (const freq of [392, 493.88]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + 0.035);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1120, now + 0.035);

        env.gain.setValueAtTime(0.001, now + 0.035);
        env.gain.linearRampToValueAtTime(0.24, now + 0.06);
        env.gain.setValueAtTime(0.24, now + 0.32);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

        osc.connect(filter);
        filter.connect(env);
        env.connect(out);
        osc.start(now + 0.035);
        osc.stop(now + 0.54);
      }
      return;
    }

    if (material === 'metal-bike') {
      // Realistic hollow metallic bicycle-frame clatter + handlebar rattle
      const freqs = [430, 685, 1080];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.78, now + 0.28);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        env.gain.setValueAtTime(0.28 / (idx + 1), now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(filter);
        filter.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.32);
      });
      return;
    }

    // Solid heavy pole / construction-fence stumble thud
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(material === 'concrete-pole' ? 128 : 178, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.19);
    env.gain.setValueAtTime(0.46, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /**
   * Clear, reassuring accessible crosswalk audible signal chirp (when remodeled!).
   */
  public playCrosswalkChirp(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);
    for (const offset of [0, 0.13]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1960, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1480, now + offset + 0.07);
      env.gain.setValueAtTime(0.001, now + offset);
      env.gain.linearRampToValueAtTime(0.22, now + offset + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
      osc.connect(env);
      env.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.095);
    }
  }

  /**
   * Stereo wet-asphalt passing car swoosh (present, spatial, and palpably close at the silent crosswalk!).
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
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(150, now + dur);
    filter.Q.setValueAtTime(0.75, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.74, now + dur * 0.28);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    noise.start(now, Math.random() * 4.0, dur + 0.05);

    // Layer 2: Low-frequency engine body rumble passing close by
    const engine = ctx.createOscillator();
    const engEnv = ctx.createGain();
    engine.type = 'triangle';
    engine.frequency.setValueAtTime(108, now);
    engine.frequency.exponentialRampToValueAtTime(54, now + dur * 0.85);
    engEnv.gain.setValueAtTime(0.001, now);
    engEnv.gain.linearRampToValueAtTime(0.22, now + dur * 0.25);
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
        env.gain.linearRampToValueAtTime(0.18, t + 0.04);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
        osc.connect(filter);
        filter.connect(env);
        env.connect(this.getOut(ctx));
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
    filter.connect(this.getOut(ctx));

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
    env.gain.linearRampToValueAtTime(0.68, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.getOut(ctx));
    src.start(now, Math.random() * 1.5, 0.42);
  }

  /**
   * Crisp ceramic double-click when stepping onto a GB 50763 turn warning dot pad.
   */
  public playTactileDotAlert(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);
    [1180, 1520].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.08);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.28, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(env);
      env.connect(out);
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
    const out = this.getOut(ctx);
    [440, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.22, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(env);
      env.connect(out);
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
    filter.frequency.setValueAtTime(640, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(isRoad ? 0.26 : 0.2, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.getOut(ctx));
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
    const out = this.getOut(ctx);
    [783.99, 659.25].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.22;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.28, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.connect(env);
      env.connect(out);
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
    const out = this.getOut(ctx);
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
      filter.frequency.setValueAtTime(1450, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.2, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      osc.connect(filter);
      filter.connect(env);
      env.connect(out);
      osc.start(t);
      osc.stop(t + 0.66);
    });
  }

  public playRemodelChime(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);
    const notes = [440, 554.37, 659.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.2, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(env);
      env.connect(out);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playRevealDawn(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);
    const chord = [220, 277.18, 329.63, 440];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(f, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.25);
      env.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
      osc.connect(filter);
      filter.connect(env);
      env.connect(out);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  /**
   * Tactile cinematic air-swell whoosh accompanying 3D chapter dives & scene fly-through warps ("穿越感").
   */
  public playSceneWarpWhoosh(intensity = 0.65): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);
    const amp = Math.max(0.12, Math.min(0.46, 0.34 * intensity));

    // Silky bandpass air-stream sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.0, now);
    bp.frequency.setValueAtTime(190, now);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.3);
    bp.frequency.exponentialRampToValueAtTime(210, now + 0.78);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.22);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.82);

    src.connect(bp);
    bp.connect(env);
    env.connect(out);
    src.start(now, Math.random() * 2.5, 0.9);

    // Warm glass-resonance undertone
    const osc = ctx.createOscillator();
    const oEnv = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(146.83, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.36);
    oEnv.gain.setValueAtTime(0.001, now);
    oEnv.gain.linearRampToValueAtTime(0.085 * intensity, now + 0.16);
    oEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(oEnv);
    oEnv.connect(out);
    osc.start(now);
    osc.stop(now + 0.76);
  }

  /**
   * Documentary Opening Cinema Soundscape:
   * soft wet-rain film bed + warm low nocturnal felt drone. Returns true if WebAudio is actively running
   * (false when browser autoplay policy temporarily suspended AudioContext awaiting user tap).
   */
  public startOpeningCinemaBed(): boolean {
    if (this.muted) return true;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      return false;
    }
    if (this.openingBedGain && this.openingBedNodes.length > 0) {
      this.openingBedGain.gain.setTargetAtTime(OPENING_BED_GAIN, ctx.currentTime, 0.35);
      return true;
    }
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.createPinkNoiseBuffer(ctx, 6.0);
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(OPENING_BED_GAIN, now + 1.1);
    master.connect(this.getOut(ctx));

    const nodes: AudioScheduledSourceNode[] = [];

    // 1. Silky evening rain drizzle bed
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    rainSrc.playbackRate.setValueAtTime(1.14, now);
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(2200, now);
    rainFilter.Q.setValueAtTime(0.45, now);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.55, now);
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start(now, 1.1);
    nodes.push(rainSrc);

    // 2. Distant wet-road city breath
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = this.noiseBuffer;
    citySrc.loop = true;
    const cityFilter = ctx.createBiquadFilter();
    cityFilter.type = 'lowpass';
    cityFilter.frequency.setValueAtTime(260, now);
    const cityGain = ctx.createGain();
    cityGain.gain.setValueAtTime(0.75, now);
    citySrc.connect(cityFilter);
    cityFilter.connect(cityGain);
    cityGain.connect(master);
    citySrc.start(now, 0);
    nodes.push(citySrc);

    // 3. Minimalist warm low documentary drone (D2 + A2, pure sine through soft lowpass)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(360, now);
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.11, now);
    droneFilter.connect(droneGain);
    droneGain.connect(master);
    for (const freq of [73.42, 110.0]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(droneFilter);
      osc.start(now);
      nodes.push(osc);
    }

    this.openingBedGain = master;
    this.openingBedNodes = nodes;
    return true;
  }

  /**
   * Synchronized documentary film musical & foley cues for each opening beat:
   * - beat 0 (0.0s): felt-piano Dmin9 swell + distant wet-street car pass
   * - beat 1 (3.5s): 2s optical focus-pull lowpass sink + 2 authentic tactile white-cane taps ("哒、哒")
   * - beat 2 (6.8s): warm open fifth curtain-lift shimmer as the homepage book-leaf rises
   */
  public playOpeningCinemaBeat(beat: 0 | 1 | 2): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOut(ctx);

    const playFeltNote = (freq: number, delay: number, dur: number, peak: number) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760, now + delay);
      filter.frequency.exponentialRampToValueAtTime(340, now + delay + dur);
      env.gain.setValueAtTime(0.001, now + delay);
      env.gain.linearRampToValueAtTime(peak, now + delay + 0.08);
      env.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(filter);
      filter.connect(env);
      env.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.05);
    };

    if (beat === 0) {
      // Poignant rainy-night felt-piano motif (D3 -> A3 -> E4 -> F4)
      playFeltNote(146.83, 0.08, 3.0, 0.15);
      playFeltNote(220.0, 0.55, 2.7, 0.13);
      playFeltNote(329.63, 1.15, 2.3, 0.11);
      // Soft distant passing car on wet boulevard
      const tid = window.setTimeout(() => {
        if (this.openingBedGain) this.playCarWhoosh(0.45);
      }, 1100);
      this.openingBedTimers.push(tid);
    } else if (beat === 1) {
      // Optical focus-pull whoosh as the crisp street dissolves into 2.0s low-vision blur
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, now);
        lp.frequency.exponentialRampToValueAtTime(220, now + 1.85);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.32, now + 0.35);
        env.gain.exponentialRampToValueAtTime(0.001, now + 1.95);
        src.connect(lp);
        lp.connect(env);
        env.connect(out);
        src.start(now, 0.6, 2.0);
      }
      playFeltNote(174.61, 0.15, 2.8, 0.14); // F3
      playFeltNote(261.63, 0.72, 2.4, 0.11); // C4

      // Two authentic white-cane ceramic taps on the 4mm tactile tiles right as the caption talks about cane echoes!
      const t1 = window.setTimeout(() => {
        if (this.openingBedGain) this.playCaneTap('tactile-line', true);
      }, 950);
      const t2 = window.setTimeout(() => {
        if (this.openingBedGain) this.playCaneTap('tactile-dot', true);
      }, 1620);
      this.openingBedTimers.push(t1, t2);
    } else {
      // Beat 2: Open warm curtain-lift chord (A3 + E4 + B4) + polite gentle fade of opening rain bed
      playFeltNote(220.0, 0.05, 2.2, 0.13);
      playFeltNote(329.63, 0.28, 2.0, 0.11);
      playFeltNote(493.88, 0.55, 1.9, 0.085);
      if (this.openingBedGain) {
        this.openingBedGain.gain.setTargetAtTime(0.0001, now + 0.9, 0.55);
      }
    }
  }

  public stopOpeningCinemaBed(): void {
    for (const tid of this.openingBedTimers) {
      window.clearTimeout(tid);
    }
    this.openingBedTimers = [];
    if (this.openingBedGain && this.ctx) {
      try {
        this.openingBedGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.18);
      } catch {
        // ignore
      }
    }
    const nodes = this.openingBedNodes;
    this.openingBedNodes = [];
    this.openingBedGain = null;
    if (nodes.length > 0 && typeof window !== 'undefined') {
      window.setTimeout(() => {
        for (const n of nodes) {
          try {
            n.stop();
            n.disconnect();
          } catch {
            // ignore
          }
        }
      }, 420);
    }
  }
}

export const soundEngine = new EchoSoundEngine();
