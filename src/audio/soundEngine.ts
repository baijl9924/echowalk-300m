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

class EchoSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Continuous ambient city bed nodes
  private ambientRunning = false;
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

  // Ambient spatial event scheduler timers
  private bellTimer = 3.8;
  private passerbyTimer = 2.6;
  private roadSwooshTimer = 2.0;
  private busBrakeTimer = 8.5;
  private shopChimeCooldown = 0;
  private constructionTimer = 1.4;
  private cafeTimer = 2.2;
  private distantHornTimer = 6.2;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
    if (this.ambientMasterGain && this.ctx) {
      const target = muted ? 0.0001 : 0.48;
      this.ambientMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
    if (this.finalePadGain && this.ctx) {
      const target = muted ? 0.0001 : 0.042;
      this.finalePadGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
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
      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 4.0);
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
   * Start continuous dusk street atmosphere (distant city traffic wash + cool evening drizzle hush).
   */
  public startUrbanAmbience(): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || this.ambientRunning) return;
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0.0001 : 0.48, ctx.currentTime);
    master.connect(ctx.destination);
    this.ambientMasterGain = master;

    // Layer 1: Rich evening arterial city traffic roar (unmistakable wet-road city bed)
    const trafficSrc = ctx.createBufferSource();
    trafficSrc.buffer = this.noiseBuffer;
    trafficSrc.loop = true;

    const trafficFilter = ctx.createBiquadFilter();
    trafficFilter.type = 'lowpass';
    trafficFilter.frequency.setValueAtTime(320, ctx.currentTime);
    trafficFilter.Q.setValueAtTime(0.75, ctx.currentTime);
    this.trafficFilter = trafficFilter;

    const trafficGain = ctx.createGain();
    trafficGain.gain.setValueAtTime(0.62, ctx.currentTime);

    trafficSrc.connect(trafficFilter);
    trafficFilter.connect(trafficGain);
    trafficGain.connect(master);
    trafficSrc.start();

    // Layer 2: Audible evening rain pattering on umbrellas & damp pavement
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    rainSrc.playbackRate.setValueAtTime(1.22, ctx.currentTime);

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(2500, ctx.currentTime);
    rainFilter.Q.setValueAtTime(0.55, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.28, ctx.currentTime);

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();

    // Layer 3: Muffled indifferent evening street crowd / distant shop murmur bed
    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = this.noiseBuffer;
    crowdSrc.loop = true;
    crowdSrc.playbackRate.setValueAtTime(0.86, ctx.currentTime);

    const crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.setValueAtTime(640, ctx.currentTime);
    crowdFilter.Q.setValueAtTime(1.35, ctx.currentTime);

    const crowdGain = ctx.createGain();
    crowdGain.gain.setValueAtTime(0.18, ctx.currentTime);

    crowdSrc.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(master);
    crowdSrc.start();

    this.ambientRunning = true;
  }

  public stopUrbanAmbience(): void {
    if (!this.ambientMasterGain || !this.ctx) return;
    this.ambientMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
  }

  public resumeUrbanAmbience(): void {
    if (!this.ambientRunning) {
      this.startUrbanAmbience();
      return;
    }
    if (this.ambientMasterGain && this.ctx && !this.muted) {
      this.ambientMasterGain.gain.setTargetAtTime(0.48, this.ctx.currentTime, 0.25);
    }
  }

  /**
   * Called each frame during Walk to breathe living spatial city noise around the player:
   * - Increases low traffic roar as you approach the crosswalk (x ≈ 895)
   * - Triggers passing bicycle bells, convenience store chimes, distant construction clanks,
   *   muffled café chords, and distant city horns panned realistically in stereo!
   */
  public updateSpatialStreetNoise(
    playerX: number,
    playerAngleRad: number,
    dt: number,
    isRemodeled: boolean,
  ): string | null {
    const ctx = this.getReadyContext();
    const clockSec = ctx ? ctx.currentTime : performance.now() / 1000;

    // Modulate traffic roar filter as player nears the busy crosswalk intersection (x=895)
    if (ctx && this.trafficFilter) {
      const distCross = Math.abs(playerX - 895);
      const crossProximity = Math.max(0, 1 - distCross / 380);
      const targetFreq = 280 + crossProximity * 440 + Math.sin(clockSec * 0.65) * 48;
      this.trafficFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.2);
    }

    // Helper: compute stereo pan [-0.9, 0.9] of a world sound source relative to player heading
    const computeRelativePan = (srcX: number, srcY: number): number => {
      const angleToSrc = Math.atan2(srcY - 274, srcX - playerX);
      let rel = angleToSrc - playerAngleRad;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      return Math.max(-0.9, Math.min(0.9, Math.sin(rel)));
    };

    let caption: string | null = null;

    // 1. Convenience Store electronic "ding-dong" door chime near x ≈ 120..360
    if (this.shopChimeCooldown > 0) this.shopChimeCooldown -= dt;
    if (playerX > 110 && playerX < 380 && this.shopChimeCooldown <= 0) {
      this.shopChimeCooldown = 10.5;
      if (ctx) this.playConvenienceChime(computeRelativePan(255, 110));
      caption = '路边便利店门铃：叮咚';
    }

    // 2. Indifferent pedestrians striding past in the rain (quick wet footsteps on left or right)
    this.passerbyTimer -= dt;
    if (this.passerbyTimer <= 0) {
      this.passerbyTimer = 3.8 + (Math.sin(clockSec * 1.3) + 1) * 1.4;
      const sidePan = Math.sin(clockSec * 2.1) > 0 ? 0.68 : -0.68;
      if (ctx) this.playPasserbySteps(sidePan);
      if (!caption) caption = sidePan > 0 ? '右侧路人撑伞匆匆擦肩而过' : '左侧路人撑伞快步走过';
    }

    // 3. Continuous ambient wet-road passing cars along the adjacent 4-lane avenue
    this.roadSwooshTimer -= dt;
    if (this.roadSwooshTimer <= 0) {
      this.roadSwooshTimer = 3.4 + (Math.cos(clockSec * 1.1) + 1) * 1.3;
      const roadPan = computeRelativePan(playerX + 40, 510);
      if (ctx) this.playAmbientRoadSwoosh(roadPan);
    }

    // 4. Passing commuter bicycle / e-bike bell ("叮铃铃") every ~4.5-7.5s
    this.bellTimer -= dt;
    if (this.bellTimer <= 0) {
      this.bellTimer = 4.6 + (Math.sin(clockSec * 1.7) + 1) * 1.6;
      const sidePan = Math.cos(clockSec) > 0 ? 0.65 : -0.65;
      if (ctx) this.playDistantBicycleBell(sidePan);
      if (!caption) caption = sidePan > 0 ? '右侧有电动车/单车响铃掠过' : '左侧有单车响铃掠过';
    }

    // 5. Distant city bus air-brake hiss ("嘶——") on main avenue
    this.busBrakeTimer -= dt;
    if (this.busBrakeTimer <= 0) {
      this.busBrakeTimer = 11.0 + (Math.sin(clockSec * 0.7) + 1) * 3.0;
      const busPan = computeRelativePan(playerX + 120, 520);
      if (ctx) this.playBusBrakeHiss(busPan);
      if (!caption) caption = '远处主干道公交车靠站气刹声';
    }

    // 6. Distant muffled metallic construction clank near construction zone (x ≈ 680)
    if (!isRemodeled && Math.abs(playerX - 690) < 240) {
      this.constructionTimer -= dt;
      if (this.constructionTimer <= 0) {
        this.constructionTimer = 1.7 + (Math.sin(clockSec * 3.1) + 1) * 0.55;
        if (ctx) this.playConstructionClank(computeRelativePan(695, 210));
        if (!caption) caption = '前方围挡内传来沉闷的施工敲击声';
      }
    }

    // 7. Muffled warm café chord drifting out of window near x ≈ 1240
    if (Math.abs(playerX - 1245) < 220) {
      this.cafeTimer -= dt;
      if (this.cafeTimer <= 0) {
        this.cafeTimer = 3.0;
        if (ctx) this.playMutedCafeDrift(computeRelativePan(1245, 110));
        if (!caption) caption = '街角咖啡馆隔窗飘来模糊琴声';
      }
    }

    // 8. Distant impatient evening traffic horn far down the road
    this.distantHornTimer -= dt;
    if (this.distantHornTimer <= 0) {
      this.distantHornTimer = 7.2 + (Math.sin(clockSec * 0.9) + 1) * 2.6;
      if (ctx) this.playDistantCityHorn(computeRelativePan(895, 520));
      if (!caption) caption = '远处路口传来短促鸣笛';
    }

    return caption;
  }

  private playPasserbySteps(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    // 4 brisk damp footsteps striding past you indifferently
    for (let i = 0; i < 4; i += 1) {
      const t = now + i * 0.31;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(760 + (i % 2) * 140, t);
      filter.Q.setValueAtTime(1.8, t);
      const env = ctx.createGain();
      const peak = 0.14 * (1 - Math.abs(i - 1.5) * 0.22);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      src.start(t, Math.random() * 2.2, 0.14);
    }
  }

  private playAmbientRoadSwoosh(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const dur = 1.5;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(175, now + dur);
    filter.Q.setValueAtTime(0.85, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.45);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    src.start(now, Math.random() * 1.5, dur + 0.05);
  }

  private playBusBrakeHiss(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1900, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.085, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    src.start(now, Math.random() * 1.5, 0.7);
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
      filter.frequency.setValueAtTime(1500, now);
      env.gain.setValueAtTime(0.001, now + i * 0.22);
      env.gain.linearRampToValueAtTime(0.105, now + i * 0.22 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.58);
      osc.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.6);
    });
  }

  private playDistantBicycleBell(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.14]) {
      for (const freq of [1960, 2945]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        env.gain.setValueAtTime(0.001, now + offset);
        env.gain.linearRampToValueAtTime(0.072, now + offset + 0.008);
        env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.36);
        osc.connect(env);
        this.connectWithPan(env, pan);
        osc.start(now + offset);
        osc.stop(now + offset + 0.38);
      }
    }
  }

  private playConstructionClank(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.22);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    env.gain.setValueAtTime(0.125, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playMutedCafeDrift(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft muffled minor-7 evening café chord behind glass
    const chord = [220, 261.63, 329.63, 392];
    chord.forEach((f) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.048, now + 0.4);
      env.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      osc.start(now);
      osc.stop(now + 2.5);
    });
  }

  private playDistantCityHorn(pan: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const f of [370, 466.16]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760, now);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.068, now + 0.04);
      env.gain.setValueAtTime(0.068, now + 0.22);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(filter);
      filter.connect(env);
      this.connectWithPan(env, pan);
      osc.start(now);
      osc.stop(now + 0.46);
    }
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
      surface === 'tactile-line' || surface === 'tactile-dot' ? 920 : 420,
      now,
    );
    filter.Q.setValueAtTime(2.0, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.085, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    src.start(now, Math.random() * 2.5, 0.12);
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
    gainMaster.gain.setValueAtTime(manual ? 0.26 : 0.11, now);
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
        skidEnv.gain.linearRampToValueAtTime(0.16, now + 0.03);
        skidEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        skid.connect(skidFilter);
        skidFilter.connect(skidEnv);
        skidEnv.connect(ctx.destination);
        skid.start(now, Math.random() * 1.5, 0.4);
      }

      for (const freq of [392, 493.88]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + 0.04);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1050, now + 0.04);

        env.gain.setValueAtTime(0.001, now + 0.04);
        env.gain.linearRampToValueAtTime(0.11, now + 0.065);
        env.gain.setValueAtTime(0.11, now + 0.3);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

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
    env.gain.linearRampToValueAtTime(0.28, now + dur * 0.28);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);
    noise.start(now, Math.random() * 1.8, dur + 0.05);

    // Layer 2: Low-frequency engine body rumble passing close by
    const engine = ctx.createOscillator();
    const engEnv = ctx.createGain();
    engine.type = 'triangle';
    engine.frequency.setValueAtTime(108, now);
    engine.frequency.exponentialRampToValueAtTime(58, now + dur * 0.85);
    engEnv.gain.setValueAtTime(0.001, now);
    engEnv.gain.linearRampToValueAtTime(0.085, now + dur * 0.25);
    engEnv.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
    engine.connect(engEnv);
    this.connectWithPan(engEnv, pan);
    engine.start(now);
    engine.stop(now + dur);
  }

  private setAmbientDuck(ducked: boolean): void {
    if (!this.ambientMasterGain || !this.ctx || !this.ambientRunning || this.muted) return;
    const target = ducked ? 0.24 : 0.48;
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
    this.stopFinaleWarmPad();
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(this.muted ? 0.0001 : 0.042, now + 1.8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);

    master.connect(filter);
    filter.connect(ctx.destination);

    // Warm Cmaj9 nocturnal harmony (C3, G3, B3, D4, E4)
    const freqs = [130.81, 196.0, 246.94, 293.66, 329.63];
    const oscs: OscillatorNode[] = [];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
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
    const env = ctx.createGain();
    osc.type = isRoad ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isRoad ? 240 : 310, now);
    osc.frequency.exponentialRampToValueAtTime(isRoad ? 115 : 190, now + 0.16);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(isRoad ? 0.16 : 0.11, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(env);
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
}

export const soundEngine = new EchoSoundEngine();
