import { BumpMaterial } from '../core/accessibilityFacts';
import { SurfaceType } from '../core/streetMap';

/**
 * Sample-Driven Spatial Urban Soundscape Engine for EchoWalk 300m.
 *
 * Uses REAL recorded, CC0 / CC BY 4.0 licensed foley, ambience, and cinematic piano assets
 * stored locally under `public/audio/sfx/` (attribution in `public/audio/sfx/credits.txt`),
 * plus pre-rendered neural Chinese voices under `public/audio/voices/`.
 *
 * ZERO synthesized white-noise or pink-noise hiss loops!
 * 100% static/offline-ready after bundle load, routed through a soft master DynamicsCompressor
 * with stereo panning and automatic speech ducking.
 */
export type VoiceClipId =
  | 'intro-1'
  | 'intro-2'
  | 'ending-light'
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

type SfxId =
  | 'rain-night-loop'
  | 'opening-piano'
  | 'car-pass-wet'
  | 'car-horn'
  | 'footstep-1'
  | 'footstep-2'
  | 'footstep-3'
  | 'cane-tap-1'
  | 'cane-tap-2'
  | 'bike-clatter'
  | 'bump-thud'
  | 'puddle-splash'
  | 'shop-chime'
  | 'crosswalk-chirp';

const ALL_SFX_IDS: readonly SfxId[] = [
  'rain-night-loop',
  'opening-piano',
  'car-pass-wet',
  'car-horn',
  'footstep-1',
  'footstep-2',
  'footstep-3',
  'cane-tap-1',
  'cane-tap-2',
  'bike-clatter',
  'bump-thud',
  'puddle-splash',
  'shop-chime',
  'crosswalk-chirp',
];

export type BgmProfile = 'opening' | 'title' | 'walk' | 'survey' | 'finale';

const BGM_PROFILES: Record<
  BgmProfile,
  { gain: number; duckedGain: number; lowpassHz: number; rate: number }
> = {
  opening: { gain: 0.42, duckedGain: 0.16, lowpassHz: 3800, rate: 1.0 },
  title: { gain: 0.28, duckedGain: 0.12, lowpassHz: 2400, rate: 0.98 },
  walk: { gain: 0.13, duckedGain: 0.05, lowpassHz: 1250, rate: 0.96 },
  survey: { gain: 0.25, duckedGain: 0.11, lowpassHz: 2600, rate: 0.98 },
  finale: { gain: 0.28, duckedGain: 0.11, lowpassHz: 2200, rate: 0.95 },
};

const AMBIENT_NORMAL_GAIN = 0.24;
const AMBIENT_DUCKED_GAIN = 0.08;
const OPENING_RAIN_GAIN = 0.22;
const OPENING_RAIN_DUCKED_GAIN = 0.10;
const TITLE_IDLE_RAIN_GAIN = 0.11;

function getAudioBaseUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const baseUrl = metaEnv?.BASE_URL ?? './';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export class EchoSoundEngine {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private muted = false;

  // Decoded real-recording AudioBuffer bank + in-flight fetch promises
  private sfxBuffers = new Map<SfxId, AudioBuffer>();
  private sfxPromises = new Map<SfxId, Promise<AudioBuffer | null>>();
  private preloadingAll = false;

  // Persistent continuous background music score (real cinematic piano, default-on across every scene!)
  private bgmWanted = true;
  private bgmProfile: BgmProfile = 'opening';
  private bgmSrc: AudioBufferSourceNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmLaunching = false;
  private runningListeners = new Set<() => void>();
  private hasNotifiedRunning = false;
  private notifyingRunning = false;

  // Continuous real-rain street ambience loop
  private ambientWanted = false;
  private ambientLaunching = false;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientMasterGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  // Opening blind-science documentary rain layer & foley timers
  private openingWanted = false;
  private openingRainLaunching = false;
  private openingSettledToTitle = false;
  private openingRainGain: GainNode | null = null;
  private openingRainFilter: BiquadFilterNode | null = null;
  private openingRainSrc: AudioBufferSourceNode | null = null;
  private openingTimers: number[] = [];

  // Anti-stacking throttle for overlapping crosswalk passing cars
  private lastCarWhooshMs = 0;

  // Pre-rendered static studio-grade neural Chinese voice clips (public/audio/voices/*.mp3)
  // Decoded & played via WebAudio AudioBufferSourceNode so OSS/CDN Content-Type: application/octet-stream
  // and timed beat cues NEVER fail or get blocked by HTMLAudioElement autoplay rules!
  private voiceBuffers = new Map<VoiceClipId, AudioBuffer>();
  private voicePromises = new Map<VoiceClipId, Promise<AudioBuffer | null>>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceGain: GainNode | null = null;
  private voicePlayToken = 0;
  private voiceCache = new Map<VoiceClipId, HTMLAudioElement>();
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private queuedVoice: { clipId: VoiceClipId; volume: number } | null = null;
  private queuedVoiceTimer: number | null = null;

  // Round-robin counters so footsteps & cane taps feel organic, never robotic
  private stepIdx = 0;
  private caneIdx = 0;

  // Sparse, location-grounded ambient cues with global anti-clutter cooldown
  private ambientEventCooldown = 2.5;
  private shopChimePlayed = false;
  private warmShopPlayed = false;
  private constructionTimer = 1.8;

  public isMuted(): boolean {
    return this.muted;
  }

  public isAudioRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  private isVoiceActive(): boolean {
    return Boolean(this.activeVoiceSource || this.activeVoiceAudio);
  }

  /** Smoothly ramp an AudioParam without colliding with previously scheduled linear ramps */
  private smoothParam(param: AudioParam, target: number, now: number, tau: number): void {
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(now);
    }
    if (typeof param.setValueAtTime === 'function' && Number.isFinite(param.value)) {
      param.setValueAtTime(param.value, now);
    }
    param.setTargetAtTime(target, now, tau);
  }

  /** Subscribe to be notified once when AudioContext transitions to 'running' (autoplay or first gesture). */
  public onRunning(listener: () => void): () => void {
    this.runningListeners.add(listener);
    if (this.isAudioRunning()) {
      this.hasNotifiedRunning = true;
      try {
        listener();
      } catch {
        // ignore listener errors
      }
    }
    return () => {
      this.runningListeners.delete(listener);
    };
  }

  private getCurrentBgmGainTarget(): number {
    if (this.muted || !this.bgmWanted) return 0.0001;
    const spec = BGM_PROFILES[this.bgmProfile];
    return this.isVoiceActive() ? spec.duckedGain : spec.gain;
  }

  private applyBgmParameters(tau = 0.45): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || !this.bgmFilter || !this.bgmSrc) return;
    const now = ctx.currentTime;
    const spec = BGM_PROFILES[this.bgmProfile];
    this.smoothParam(this.bgmGain.gain, this.getCurrentBgmGainTarget(), now, tau);
    this.smoothParam(this.bgmFilter.frequency, spec.lowpassHz, now, tau);
    this.smoothParam(this.bgmSrc.playbackRate, spec.rate, now, tau);
  }

  private launchBgmIfNeeded(): void {
    if (!this.bgmWanted || this.bgmSrc || this.bgmLaunching) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    this.bgmLaunching = true;
    void this.loadSfx('opening-piano').then((buf) => {
      this.bgmLaunching = false;
      if (!buf || !this.bgmWanted || !this.ctx || this.ctx.state !== 'running' || this.bgmSrc) return;
      const now = this.ctx.currentTime;
      const spec = BGM_PROFILES[this.bgmProfile];

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.setValueAtTime(spec.rate, now);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(spec.lowpassHz, now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.setTargetAtTime(this.getCurrentBgmGainTarget(), now, 0.42);

      src.connect(lp);
      lp.connect(g);
      g.connect(this.getOut(this.ctx));
      src.start(now);

      this.bgmSrc = src;
      this.bgmFilter = lp;
      this.bgmGain = g;
    });
  }

  /**
   * Ensure the continuous real-piano background score is playing and smoothly sculpted for the active scene.
   * Starts automatically on page load whenever permitted, and auto-launches immediately on ctx resume otherwise.
   */
  public ensureBgm(profile: BgmProfile): void {
    this.bgmWanted = true;
    this.bgmProfile = profile;
    this.unlock();
    if (this.bgmSrc) {
      this.applyBgmParameters(0.55);
    } else {
      this.launchBgmIfNeeded();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.ambientMasterGain) {
      const target =
        muted || !this.ambientWanted
          ? 0.0001
          : this.isVoiceActive()
            ? AMBIENT_DUCKED_GAIN
            : AMBIENT_NORMAL_GAIN;
      this.smoothParam(this.ambientMasterGain.gain, target, now, 0.14);
    }
    if (this.openingRainGain) {
      const targetRain =
        muted || !this.openingWanted
          ? 0.0001
          : this.openingSettledToTitle
            ? TITLE_IDLE_RAIN_GAIN
            : this.isVoiceActive()
              ? OPENING_RAIN_DUCKED_GAIN
              : OPENING_RAIN_GAIN;
      this.smoothParam(this.openingRainGain.gain, targetRain, now, 0.18);
    }
    this.applyBgmParameters(0.18);
  }

  public resetSpatialTimers(): void {
    this.ambientEventCooldown = 2.5;
    this.shopChimePlayed = false;
    this.warmShopPlayed = false;
    this.constructionTimer = 1.8;
  }

  /** Soft master limiter bus so real recorded layers never clip on headphones or laptop speakers */
  private getOut(ctx: AudioContext): AudioNode {
    if (!this.masterLimiter) {
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-5, ctx.currentTime);
        comp.knee.setValueAtTime(10, ctx.currentTime);
        comp.ratio.setValueAtTime(5, ctx.currentTime);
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

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        const created = new AudioCtx();
        created.onstatechange = () => {
          if (created.state === 'running') {
            this.handleContextRunning();
          } else {
            this.hasNotifiedRunning = false;
          }
        };
        this.ctx = created;
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running') {
            this.handleContextRunning();
          }
        })
        .catch(() => {});
    } else if (this.ctx.state === 'running') {
      this.handleContextRunning();
    }
    if (!this.preloadingAll && this.ctx) {
      this.preloadingAll = true;
      for (const id of ALL_SFX_IDS) {
        void this.loadSfx(id);
      }
      // Pre-decode opening narration clips right away so Beat 0/1 start with zero latency
      void this.loadVoice('intro-1');
      void this.loadVoice('intro-2');
    }
  }

  private handleContextRunning(): void {
    this.launchBgmIfNeeded();
    if (this.openingWanted && !this.openingRainSrc) {
      this.launchOpeningRainIfNeeded();
    }
    if (this.ambientWanted && !this.ambientSource) {
      this.launchUrbanAmbienceIfNeeded();
    }
    // Notify runningListeners ONLY ONCE per suspended->running transition (with re-entrancy guard!)
    // so callbacks that call startOpeningCinemaBed()/ensureBgm()/unlock() NEVER recurse infinitely!
    if (this.hasNotifiedRunning || this.notifyingRunning) return;
    this.hasNotifiedRunning = true;
    this.notifyingRunning = true;
    try {
      for (const cb of [...this.runningListeners]) {
        try {
          cb();
        } catch {
          // ignore listener errors
        }
      }
    } finally {
      this.notifyingRunning = false;
    }
  }

  public async unlockAsync(): Promise<boolean> {
    this.unlock();
    if (!this.ctx) return false;
    if (this.ctx.state === 'running') return true;
    if (this.ctx.state === 'suspended') {
      // Chrome holds ctx.resume() pending indefinitely when autoplay is blocked before a user gesture;
      // race with a 280ms timeout so UI knows whether to show the audio prompt while still auto-starting onstatechange if resume completes slightly later.
      try {
        await Promise.race([
          this.ctx.resume(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 280)),
        ]);
      } catch {
        return false;
      }
    }
    if (this.isAudioRunning()) {
      this.handleContextRunning();
      return true;
    }
    return false;
  }

  private getReadyContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private loadSfx(id: SfxId): Promise<AudioBuffer | null> {
    const existing = this.sfxBuffers.get(id);
    if (existing) return Promise.resolve(existing);
    const inflight = this.sfxPromises.get(id);
    if (inflight) return inflight;
    const ctx = this.ctx;
    if (!ctx || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }

    const url = `${getAudioBaseUrl()}audio/sfx/${id}.mp3`;
    const p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => ctx.decodeAudioData(ab))
      .then((buf) => {
        this.sfxBuffers.set(id, buf);
        return buf;
      })
      .catch(() => {
        // Clear failed promise so subsequent attempts can retry cleanly
        this.sfxPromises.delete(id);
        return null;
      });
    this.sfxPromises.set(id, p);
    return p;
  }

  private loadVoice(clipId: VoiceClipId): Promise<AudioBuffer | null> {
    const existing = this.voiceBuffers.get(clipId);
    if (existing) return Promise.resolve(existing);
    const inflight = this.voicePromises.get(clipId);
    if (inflight) return inflight;
    const ctx = this.ctx;
    if (!ctx || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }

    const url = `${getAudioBaseUrl()}audio/voices/${clipId}.mp3`;
    const p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => ctx.decodeAudioData(ab))
      .then((buf) => {
        this.voiceBuffers.set(clipId, buf);
        return buf;
      })
      .catch(() => {
        this.voicePromises.delete(clipId);
        return null;
      });
    this.voicePromises.set(clipId, p);
    return p;
  }

  /**
   * Play a real recorded AudioBuffer with optional stereo pan, pitch rate, EQ filtering & fade envelope.
   */
  private playSample(
    id: SfxId,
    opts?: {
      gain?: number;
      pan?: number;
      rate?: number;
      lowpassHz?: number;
      highpassHz?: number;
      delaySec?: number;
      offsetSec?: number;
      durationSec?: number;
      fadeOutSec?: number;
    },
  ): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const launch = (buf: AudioBuffer | null) => {
      if (!buf || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime + (opts?.delaySec ?? 0);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const rate = opts?.rate ?? 1;
      src.playbackRate.setValueAtTime(rate, now);

      let head: AudioNode = src;
      if (opts?.highpassHz) {
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(opts.highpassHz, now);
        head.connect(hp);
        head = hp;
      }
      if (opts?.lowpassHz) {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(opts.lowpassHz, now);
        head.connect(lp);
        head = lp;
      }

      const gainNode = this.ctx.createGain();
      const targetGain = opts?.gain ?? 0.7;
      gainNode.gain.setValueAtTime(targetGain, now);
      if (opts?.fadeOutSec && opts.durationSec) {
        const fadeStart = now + Math.max(0.02, opts.durationSec - opts.fadeOutSec);
        gainNode.gain.setValueAtTime(targetGain, fadeStart);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + opts.durationSec);
      }
      head.connect(gainNode);

      const out = this.getOut(this.ctx);
      if (opts?.pan !== undefined && typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), now);
        gainNode.connect(panner);
        panner.connect(out);
      } else {
        gainNode.connect(out);
      }

      const offset = opts?.offsetSec ?? 0;
      if (opts?.durationSec) {
        src.start(now, offset, opts.durationSec * rate);
      } else {
        src.start(now, offset);
      }
    };

    const cached = this.sfxBuffers.get(id);
    if (cached) {
      launch(cached);
    } else {
      void this.loadSfx(id).then(launch);
    }
  }

  private launchUrbanAmbienceIfNeeded(): void {
    if (!this.ambientWanted || this.ambientSource || this.ambientLaunching) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    this.ambientLaunching = true;
    void this.loadSfx('rain-night-loop').then((buf) => {
      this.ambientLaunching = false;
      if (!buf || !this.ambientWanted || !this.ctx || this.ctx.state !== 'running' || this.ambientSource) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1750, now);
      filter.Q.setValueAtTime(0.55, now);

      const master = this.ctx.createGain();
      const target = this.muted
        ? 0.0001
        : this.isVoiceActive()
          ? AMBIENT_DUCKED_GAIN
          : AMBIENT_NORMAL_GAIN;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.setTargetAtTime(target, now, 0.35);

      src.connect(filter);
      filter.connect(master);
      master.connect(this.getOut(this.ctx));
      src.start(now);

      this.ambientSource = src;
      this.ambientFilter = filter;
      this.ambientMasterGain = master;
    });
  }

  /**
   * Start REAL recorded rainy-night street ambience (seamless 12s crossfaded loop — zero synthetic white noise!).
   */
  public startUrbanAmbience(): void {
    this.ambientWanted = true;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    if (this.ambientSource && this.ambientMasterGain) {
      if (!this.muted) {
        const target = this.isVoiceActive() ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
        this.smoothParam(this.ambientMasterGain.gain, target, ctx.currentTime, 0.25);
      }
      return;
    }

    this.launchUrbanAmbienceIfNeeded();
  }

  public stopUrbanAmbience(): void {
    this.ambientWanted = false;
    if (this.ambientMasterGain && this.ctx) {
      this.smoothParam(this.ambientMasterGain.gain, 0.0001, this.ctx.currentTime, 0.22);
    }
  }

  public resumeUrbanAmbience(): void {
    this.ambientWanted = true;
    if (!this.ambientSource) {
      this.startUrbanAmbience();
      return;
    }
    if (this.ambientMasterGain && this.ctx && !this.muted) {
      const target = this.isVoiceActive() ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
      this.smoothParam(this.ambientMasterGain.gain, target, this.ctx.currentTime, 0.25);
    }
  }

  /**
   * Location-accurate spatial urban cues using real recordings:
   * - Smoothly opens rain/street brightness as you step into the open 170m crosswalk
   * - Plays real store chime, warm noodle/café piano drift, and distant construction impact near fence
   */
  public updateSpatialStreetNoise(
    playerX: number,
    playerAngleRad: number,
    dt: number,
    isRemodeled: boolean,
  ): string | null {
    const ctx = this.getReadyContext();

    if (ctx && this.ambientFilter) {
      const distCross = Math.abs(playerX - 895);
      const crossProximity = Math.max(0, 1 - distCross / 360);
      const targetFreq = 1650 + crossProximity * 1450;
      this.ambientFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.3);
    }

    if (this.ambientEventCooldown > 0) {
      this.ambientEventCooldown = Math.max(0, this.ambientEventCooldown - dt);
    }
    if (this.isVoiceActive() || this.ambientEventCooldown > 0) {
      return null;
    }

    const computeRelativePan = (srcX: number, srcY: number): number => {
      const angleToSrc = Math.atan2(srcY - 274, srcX - playerX);
      let rel = angleToSrc - playerAngleRad;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      return Math.max(-0.85, Math.min(0.85, Math.sin(rel)));
    };

    // 1. Real convenience store door chime near x ≈ 150..310 (once per walk)
    if (!this.shopChimePlayed && playerX > 150 && playerX < 310) {
      this.shopChimePlayed = true;
      this.ambientEventCooldown = 7.0;
      if (ctx) {
        this.playSample('shop-chime', {
          gain: 0.44,
          pan: computeRelativePan(240, 110),
          lowpassHz: 2400,
        });
      }
      return '路边便利店门铃：叮咚';
    }

    // 2. Warm muffled piano snippet drifting from the noodle shop / café near x ≈ 1030..1185
    if (!this.warmShopPlayed && playerX > 1030 && playerX < 1185) {
      this.warmShopPlayed = true;
      this.ambientEventCooldown = 7.0;
      if (ctx) {
        this.playSample('opening-piano', {
          gain: 0.26,
          pan: computeRelativePan(1080, 110),
          lowpassHz: 1100,
          offsetSec: 1.5,
          durationSec: 3.4,
          fadeOutSec: 1.2,
        });
      }
      return null;
    }

    // 3. Muffled real construction impact near the ACTUAL un-remodeled fence (x = 1273)
    if (!isRemodeled && Math.abs(playerX - 1273) < 155) {
      this.constructionTimer -= dt;
      if (this.constructionTimer <= 0) {
        this.constructionTimer = 6.5;
        this.ambientEventCooldown = 6.5;
        if (ctx) {
          this.playSample('bump-thud', {
            gain: 0.42,
            pan: computeRelativePan(1273, 210),
            rate: 0.72,
            lowpassHz: 700,
          });
        }
        return '前方围挡内传来沉闷的施工敲击声';
      }
    }

    return null;
  }

  /**
   * Real recorded footsteps on wet concrete (round-robin 3 takes, gentle grounded mix so walking never feels noisy).
   */
  public playFootstep(surface: SurfaceType): void {
    const ids: readonly SfxId[] = ['footstep-1', 'footstep-2', 'footstep-3'];
    const id = ids[this.stepIdx % ids.length];
    this.stepIdx += 1;
    const jitter = 0.96 + Math.random() * 0.08;
    const isTactile = surface === 'tactile-line' || surface === 'tactile-dot';
    this.playSample(id, {
      gain: isTactile ? 0.34 : 0.28,
      rate: (isTactile ? 1.05 : 0.94) * jitter,
      lowpassHz: isTactile ? 3200 : 1350,
    });
  }

  /**
   * Real recorded solid stick/cane tapping concrete pavement:
   * - Automatic walking taps offset +0.24s off-beat from footsteps (authentic O&M alternating step-tap cadence!)
   * - Manual Space sweep plays immediately & clearly.
   */
  public playCaneTap(surface: SurfaceType, manual: boolean): void {
    const id: SfxId = this.caneIdx % 2 === 0 ? 'cane-tap-1' : 'cane-tap-2';
    this.caneIdx += 1;
    const jitter = 0.97 + Math.random() * 0.06;
    const baseGain = manual ? 0.56 : 0.21;
    const baseDelay = manual ? 0 : 0.24;

    if (surface === 'tactile-dot') {
      this.playSample(id, { gain: baseGain, rate: 1.08 * jitter, delaySec: baseDelay, lowpassHz: 4800 });
      this.playSample(id === 'cane-tap-1' ? 'cane-tap-2' : 'cane-tap-1', {
        gain: baseGain * 0.8,
        rate: 1.18 * jitter,
        delaySec: baseDelay + 0.075,
        lowpassHz: 4800,
      });
      return;
    }

    if (surface === 'tactile-line') {
      this.playSample(id, { gain: baseGain, rate: 1.02 * jitter, delaySec: baseDelay, lowpassHz: 4200 });
    } else if (surface === 'crosswalk') {
      this.playSample(id, { gain: baseGain * 0.9, rate: 0.86 * jitter, delaySec: baseDelay, lowpassHz: 2200 });
    } else {
      this.playSample(id, { gain: baseGain * 0.82, rate: 0.76 * jitter, delaySec: baseDelay, lowpassHz: 1350 });
    }
  }

  /**
   * Real recorded material strikes when the white cane touches an obstacle ahead BEFORE body collision.
   */
  public playCaneMaterialHit(material: 'metal' | 'concrete' | 'fence' | 'puddle'): void {
    if (material === 'metal') {
      this.playSample('bike-clatter', {
        gain: 0.38,
        rate: 1.18,
        delaySec: 0.045,
        durationSec: 0.36,
        fadeOutSec: 0.14,
      });
    } else if (material === 'concrete') {
      this.playSample('bump-thud', {
        gain: 0.42,
        rate: 1.25,
        delaySec: 0.045,
        lowpassHz: 2100,
      });
    } else if (material === 'fence') {
      this.playSample('bike-clatter', {
        gain: 0.4,
        rate: 0.78,
        delaySec: 0.045,
        lowpassHz: 2100,
        durationSec: 0.42,
        fadeOutSec: 0.14,
      });
    } else {
      this.playSample('puddle-splash', {
        gain: 0.42,
        rate: 1.16,
        delaySec: 0.045,
        durationSec: 0.42,
        fadeOutSec: 0.16,
      });
    }
  }

  /**
   * Real recorded body-bump & crosswalk near-miss audio (clear, grounded, never overly harsh).
   */
  public playBump(material: BumpMaterial): void {
    if (material === 'car-horn') {
      this.playSample('car-horn', { gain: 0.38, lowpassHz: 2200 });
      this.playSample('car-pass-wet', {
        gain: 0.34,
        offsetSec: 0.85,
        durationSec: 0.85,
        fadeOutSec: 0.35,
        lowpassHz: 2800,
      });
      return;
    }
    if (material === 'metal-bike') {
      this.playSample('bike-clatter', { gain: 0.52, rate: 0.96, lowpassHz: 3800 });
      return;
    }
    this.playSample('bump-thud', {
      gain: 0.58,
      rate: material === 'concrete-pole' ? 0.88 : 1.04,
    });
  }

  /**
   * Real recorded pedestrian crosswalk audible green-light signal chirp (when remodeled!).
   */
  public playCrosswalkChirp(): void {
    this.playSample('crosswalk-chirp', { gain: 0.42, lowpassHz: 4000 });
  }

  /**
   * Real recorded car passing on wet rainy asphalt with stereo panning & anti-stacking spacing
   * so consecutive crosswalk traffic sounds spatial and realistic rather than noisy.
   */
  public playCarWhoosh(pan: number): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastCarWhooshMs < 1150) return;
    this.lastCarWhooshMs = nowMs;
    const rate = 0.95 + Math.random() * 0.1;
    this.playSample('car-pass-wet', {
      gain: 0.44,
      pan,
      rate,
      lowpassHz: 3000,
      offsetSec: 0.35,
      durationSec: 1.85,
      fadeOutSec: 0.55,
    });
  }

  private setAmbientDuck(ducked: boolean): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    if (this.ambientMasterGain && this.ambientWanted) {
      const target = ducked ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
      this.smoothParam(this.ambientMasterGain.gain, target, ctx.currentTime, 0.18);
    }
    if (this.openingRainGain && this.openingWanted && !this.openingSettledToTitle) {
      const target = ducked ? OPENING_RAIN_DUCKED_GAIN : OPENING_RAIN_GAIN;
      this.smoothParam(this.openingRainGain.gain, target, ctx.currentTime, 0.2);
    }
    this.applyBgmParameters(0.22);
  }

  private finishVoicePlayback(): void {
    const next = this.queuedVoice;
    this.queuedVoice = null;
    if (next && !this.muted && typeof window !== 'undefined') {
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

  private playVoiceViaHtmlAudio(clipId: VoiceClipId, volume: number, token: number): void {
    if (this.muted || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (token !== this.voicePlayToken) return;

    const url = `${getAudioBaseUrl()}audio/voices/${clipId}.mp3`;
    let audio = this.voiceCache.get(clipId);
    if (!audio) {
      audio = new Audio(url);
      audio.preload = 'auto';
      this.voiceCache.set(clipId, audio);
    }

    const handleComplete = () => {
      if (this.activeVoiceAudio === audio) {
        this.activeVoiceAudio = null;
        this.finishVoicePlayback();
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
   * Play a pre-baked warm natural Chinese neural voice clip from public/audio/voices/.
   * Uses WebAudio fetch()+decodeAudioData()+AudioBufferSourceNode as primary path so static CDNs
   * serving `Content-Type: application/octet-stream` (e.g. OSS/Qoder Sites) and timed story beats
   * play 100% reliably with zero HTMLAudioElement MIME or autoplay rejections.
   */
  public playVoiceClip(clipId: VoiceClipId, volume = 0.92, queueIfBusy = false): void {
    if (this.muted || typeof window === 'undefined') return;

    if (queueIfBusy && this.isVoiceActive()) {
      this.queuedVoice = { clipId, volume };
      return;
    }

    this.stopSpeech();
    const token = ++this.voicePlayToken;
    const clampedVol = Math.max(0, Math.min(1, volume));

    const ctx = this.getReadyContext();
    if (ctx && typeof fetch === 'function' && typeof ctx.decodeAudioData === 'function') {
      const startBuffer = (buf: AudioBuffer | null) => {
        if (token !== this.voicePlayToken || this.muted) return;
        if (!buf || !this.ctx || this.ctx.state !== 'running') {
          this.playVoiceViaHtmlAudio(clipId, clampedVol, token);
          return;
        }
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(clampedVol, now);

        src.connect(gain);
        gain.connect(this.getOut(this.ctx));

        src.onended = () => {
          if (this.activeVoiceSource === src) {
            this.activeVoiceSource = null;
            this.activeVoiceGain = null;
            try {
              src.disconnect();
              gain.disconnect();
            } catch {
              // ignore
            }
            this.finishVoicePlayback();
          }
        };

        this.activeVoiceSource = src;
        this.activeVoiceGain = gain;
        this.setAmbientDuck(true);
        try {
          src.start(now);
        } catch {
          this.activeVoiceSource = null;
          this.activeVoiceGain = null;
          this.playVoiceViaHtmlAudio(clipId, clampedVol, token);
        }
      };

      const cached = this.voiceBuffers.get(clipId);
      if (cached) {
        startBuffer(cached);
      } else {
        void this.loadVoice(clipId).then(startBuffer);
      }
      return;
    }

    this.playVoiceViaHtmlAudio(clipId, clampedVol, token);
  }

  public playKindStrangerHelp(_spokenLine: string, clipId?: VoiceClipId, queueIfBusy = false): void {
    if (!queueIfBusy) {
      this.playSample('shop-chime', {
        gain: 0.24,
        rate: 0.88,
        lowpassHz: 1400,
        durationSec: 0.55,
        fadeOutSec: 0.25,
      });
    }
    if (clipId) {
      this.playVoiceClip(clipId, 0.92, queueIfBusy);
    }
  }

  public stopSpeech(): void {
    this.voicePlayToken += 1;
    this.queuedVoice = null;
    if (this.queuedVoiceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.queuedVoiceTimer);
      this.queuedVoiceTimer = null;
    }
    let stoppedAny = false;
    if (this.activeVoiceSource) {
      const src = this.activeVoiceSource;
      const gain = this.activeVoiceGain;
      this.activeVoiceSource = null;
      this.activeVoiceGain = null;
      stoppedAny = true;
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
        gain?.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.activeVoiceAudio) {
      try {
        this.activeVoiceAudio.pause();
        this.activeVoiceAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeVoiceAudio = null;
      stoppedAny = true;
    }
    if (stoppedAny) {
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
   * Warm real-piano post-rain bed beneath the 3D Warm-Night Finale Cruise, Role-Swap & Epilogue
   * (seamlessly glides the continuous BGM score into the warm finale profile without double-layering).
   */
  public startFinaleWarmPad(): void {
    this.ensureBgm('finale');
  }

  public stopFinaleWarmPad(): void {
    // Keep continuous BGM flowing softly rather than cutting to silence; scene sync adjusts profile.
    if (this.bgmProfile === 'finale') {
      this.ensureBgm('survey');
    }
  }

  public playPuddleSplash(): void {
    this.playSample('puddle-splash', { gain: 0.54, lowpassHz: 3800 });
  }

  public playTactileDotAlert(): void {
    this.playSample('cane-tap-2', { gain: 0.4, rate: 1.16, lowpassHz: 4600 });
    this.playSample('cane-tap-1', { gain: 0.34, rate: 1.24, delaySec: 0.08, lowpassHz: 4600 });
  }

  public playTactileRefound(): void {
    this.playSample('cane-tap-1', { gain: 0.38, rate: 0.96, lowpassHz: 3600 });
  }

  public playCurbEdgeWarning(isRoad: boolean): void {
    if (isRoad) {
      this.playCarWhoosh(0.65);
    }
    this.playSample('bump-thud', {
      gain: isRoad ? 0.42 : 0.34,
      rate: isRoad ? 0.95 : 1.15,
      lowpassHz: 1300,
    });
  }

  public playPharmacyDoorChime(): void {
    this.playSample('shop-chime', { gain: 0.54 });
  }

  public playTransformSweep(stepIdx: number): void {
    const rates = [0.92, 1.0, 1.08, 1.18];
    const rate = rates[Math.min(rates.length - 1, Math.max(0, stepIdx))];
    this.playSample('shop-chime', { gain: 0.38, rate, lowpassHz: 3000 });
  }

  public playRemodelChime(): void {
    this.playSample('shop-chime', { gain: 0.42, rate: 1.08, lowpassHz: 3200 });
  }

  public playRevealDawn(): void {
    this.playSample('opening-piano', {
      gain: 0.42,
      offsetSec: 0,
      durationSec: 2.8,
      fadeOutSec: 1.2,
    });
  }

  /**
   * Subtle natural wet-air transition whoosh (filtered real wet-road air glide — zero harsh synth noise).
   */
  public playSceneWarpWhoosh(intensity = 0.65): void {
    const amp = Math.max(0.1, Math.min(0.28, 0.22 * intensity));
    this.playSample('car-pass-wet', {
      gain: amp,
      rate: 1.22,
      lowpassHz: 1050,
      highpassHz: 140,
      offsetSec: 0.85,
      durationSec: 0.8,
      fadeOutSec: 0.42,
    });
  }

  private launchOpeningRainIfNeeded(): void {
    if (!this.openingWanted || this.openingRainSrc || this.openingRainLaunching) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    this.openingRainLaunching = true;
    void this.loadSfx('rain-night-loop').then((buf) => {
      this.openingRainLaunching = false;
      if (!buf || !this.openingWanted || !this.ctx || this.ctx.state !== 'running' || this.openingRainSrc) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(this.openingSettledToTitle ? 1650 : 2200, now);

      const g = this.ctx.createGain();
      const target = this.muted
        ? 0.0001
        : this.openingSettledToTitle
          ? TITLE_IDLE_RAIN_GAIN
          : this.isVoiceActive()
            ? OPENING_RAIN_DUCKED_GAIN
            : OPENING_RAIN_GAIN;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.setTargetAtTime(target, now, 0.35);

      src.connect(lp);
      lp.connect(g);
      g.connect(this.getOut(this.ctx));
      src.start(now);

      this.openingRainSrc = src;
      this.openingRainFilter = lp;
      this.openingRainGain = g;
    });
  }

  /**
   * Opening Blind-Science Documentary Film Soundtrack:
   * REAL recorded quiet street rain + persistent continuous cinematic piano BGM.
   * Marks `openingWanted = true` immediately even if AudioContext is still resuming so
   * `onstatechange` starts it automatically with ZERO dropped autoplay races!
   */
  public startOpeningCinemaBed(): boolean {
    this.openingWanted = true;
    this.openingSettledToTitle = false;
    this.ensureBgm('opening');
    if (this.muted) return true;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      return false;
    }

    if (this.openingRainSrc && this.openingRainGain) {
      const target = this.isVoiceActive() ? OPENING_RAIN_DUCKED_GAIN : OPENING_RAIN_GAIN;
      this.smoothParam(this.openingRainGain.gain, target, ctx.currentTime, 0.45);
      if (this.openingRainFilter) {
        this.smoothParam(this.openingRainFilter.frequency, 2200, ctx.currentTime, 0.45);
      }
    } else {
      this.launchOpeningRainIfNeeded();
    }

    return true;
  }

  /**
   * Smoothly settle opening piano BGM & street rain into the warm Title-screen evening atmosphere —
   * background music keeps playing gently on the homepage by default!
   */
  public settleOpeningToTitleRain(fastSkip = false): void {
    this.openingSettledToTitle = true;
    for (const tid of this.openingTimers) {
      window.clearTimeout(tid);
    }
    this.openingTimers = [];
    if (fastSkip) {
      this.stopSpeech();
    }

    this.ensureBgm('title');

    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    if (this.openingRainGain && !this.muted) {
      this.smoothParam(this.openingRainGain.gain, TITLE_IDLE_RAIN_GAIN, now, fastSkip ? 0.45 : 0.95);
    }
    if (this.openingRainFilter) {
      this.smoothParam(this.openingRainFilter.frequency, 1600, now, fastSkip ? 0.45 : 0.95);
    }
  }

  /**
   * Synchronized real foley accents & mastered studio narration for each opening cinema beat:
   * - beat 0 (0.0s): `intro-1.mp3` (8.40s) + distant wet-road car passing softly across the rainy boulevard
   * - beat 1 (8.9s): `intro-2.mp3` (11.77s) + two crisp real concrete-pavement white-cane taps
   * - beat 2 (21.0s): smooth silk tail fade of piano while rain settles softly onto the homepage
   */
  public playOpeningCinemaBeat(beat: 0 | 1 | 2, immediate = false): void {
    for (const tid of this.openingTimers) {
      window.clearTimeout(tid);
    }
    this.openingTimers = [];

    if (beat === 0) {
      if (immediate) {
        if (this.openingWanted && !this.openingSettledToTitle) {
          this.playVoiceClip('intro-1', 0.96);
        }
      } else {
        const voiceTid = window.setTimeout(() => {
          if (this.openingWanted && !this.openingSettledToTitle) {
            this.playVoiceClip('intro-1', 0.96);
          }
        }, 160);
        this.openingTimers.push(voiceTid);
      }
      const carTid = window.setTimeout(() => {
        if (this.openingWanted && !this.openingSettledToTitle && this.getReadyContext()) {
          this.playSample('car-pass-wet', {
            gain: 0.22,
            pan: 0.42,
            lowpassHz: 1950,
            offsetSec: 0.3,
            durationSec: 1.9,
            fadeOutSec: 0.55,
          });
        }
      }, 4200);
      this.openingTimers.push(carTid);
    } else if (beat === 1) {
      if (immediate) {
        if (this.openingWanted && !this.openingSettledToTitle) {
          this.playVoiceClip('intro-2', 0.96);
        }
      } else {
        const t1 = window.setTimeout(() => {
          if (this.openingWanted && !this.openingSettledToTitle) {
            this.playVoiceClip('intro-2', 0.96);
          }
        }, 180);
        this.openingTimers.push(t1);
      }
      const t2 = window.setTimeout(() => {
        if (this.openingWanted && !this.openingSettledToTitle && this.getReadyContext()) {
          this.playSample('cane-tap-1', { gain: 0.28, rate: 1.04, lowpassHz: 3800 });
        }
      }, 1500);
      const t3 = window.setTimeout(() => {
        if (this.openingWanted && !this.openingSettledToTitle && this.getReadyContext()) {
          this.playSample('cane-tap-2', { gain: 0.26, rate: 1.12, lowpassHz: 4200 });
        }
      }, 2150);
      this.openingTimers.push(t2, t3);
    } else {
      // Natural film ending: zero abrupt cut — piano melts over ~2.6s while gentle rain stays alive on Title!
      this.settleOpeningToTitleRain(false);
    }
  }

  public stopOpeningCinemaBed(): void {
    this.openingWanted = false;
    this.openingSettledToTitle = false;
    for (const tid of this.openingTimers) {
      window.clearTimeout(tid);
    }
    this.openingTimers = [];

    const ctx = this.ctx;
    if (ctx) {
      const now = ctx.currentTime;
      if (this.openingRainGain) {
        try {
          this.openingRainGain.gain.setTargetAtTime(0.0001, now, 0.28);
        } catch {
          // ignore
        }
      }
    }

    const rSrc = this.openingRainSrc;
    this.openingRainSrc = null;
    this.openingRainFilter = null;
    this.openingRainGain = null;

    if (typeof window !== 'undefined' && rSrc) {
      window.setTimeout(() => {
        try {
          rSrc.stop();
          rSrc.disconnect();
        } catch {
          // ignore
        }
      }, 950);
    }
  }
}

export const soundEngine = new EchoSoundEngine();
