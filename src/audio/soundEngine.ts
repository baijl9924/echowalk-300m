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
  | 'bike-cake'
  | 'bike-coffee'
  | 'bike-lifted'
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

const AMBIENT_NORMAL_GAIN = 0.24;
const AMBIENT_DUCKED_GAIN = 0.08;
const OPENING_RAIN_GAIN = 0.22;
const OPENING_RAIN_DUCKED_GAIN = 0.10;
const TITLE_IDLE_RAIN_GAIN = 0.11;
const OPENING_PIANO_GAIN = 0.44;
const OPENING_PIANO_DUCKED_GAIN = 0.18;
const FINALE_PIANO_GAIN = 0.26;
const FINALE_PIANO_DUCKED_GAIN = 0.1;

function getAudioBaseUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const baseUrl = metaEnv?.BASE_URL ?? './';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

class EchoSoundEngine {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private muted = false;

  // Decoded real-recording AudioBuffer bank + in-flight fetch promises
  private sfxBuffers = new Map<SfxId, AudioBuffer>();
  private sfxPromises = new Map<SfxId, Promise<AudioBuffer | null>>();
  private preloadingAll = false;

  // Continuous real-rain street ambience loop
  private ambientWanted = false;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientMasterGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  // Opening blind-science documentary cinema bed (real rain + real cinematic piano)
  private openingWanted = false;
  private openingSettledToTitle = false;
  private openingRainGain: GainNode | null = null;
  private openingRainFilter: BiquadFilterNode | null = null;
  private openingRainSrc: AudioBufferSourceNode | null = null;
  private openingPianoGain: GainNode | null = null;
  private openingPianoSrc: AudioBufferSourceNode | null = null;
  private openingTimers: number[] = [];

  // Anti-stacking throttle for overlapping crosswalk passing cars
  private lastCarWhooshMs = 0;

  // Warm post-rain documentary piano bed for the 3D Finale Cruise
  private finaleWanted = false;
  private finaleGain: GainNode | null = null;
  private finaleSrc: AudioBufferSourceNode | null = null;

  // Pre-rendered static studio-grade neural Chinese voice clips (public/audio/voices/*.mp3)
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
          : this.activeVoiceAudio
            ? AMBIENT_DUCKED_GAIN
            : AMBIENT_NORMAL_GAIN;
      this.ambientMasterGain.gain.setTargetAtTime(target, now, 0.14);
    }
    if (this.openingRainGain) {
      const targetRain =
        muted || !this.openingWanted
          ? 0.0001
          : this.openingSettledToTitle
            ? TITLE_IDLE_RAIN_GAIN
            : this.activeVoiceAudio
              ? OPENING_RAIN_DUCKED_GAIN
              : OPENING_RAIN_GAIN;
      this.openingRainGain.gain.setTargetAtTime(targetRain, now, 0.18);
    }
    if (this.openingPianoGain) {
      const targetPiano =
        muted || !this.openingWanted || this.openingSettledToTitle
          ? 0.0001
          : this.activeVoiceAudio
            ? OPENING_PIANO_DUCKED_GAIN
            : OPENING_PIANO_GAIN;
      this.openingPianoGain.gain.setTargetAtTime(targetPiano, now, 0.18);
    }
    if (this.finaleGain) {
      const target =
        muted || !this.finaleWanted
          ? 0.0001
          : this.activeVoiceAudio
            ? FINALE_PIANO_DUCKED_GAIN
            : FINALE_PIANO_GAIN;
      this.finaleGain.gain.setTargetAtTime(target, now, 0.2);
    }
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
        this.ctx = new AudioCtx();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.preloadingAll && this.ctx) {
      this.preloadingAll = true;
      for (const id of ALL_SFX_IDS) {
        void this.loadSfx(id);
      }
    }
  }

  public async unlockAsync(): Promise<boolean> {
    this.unlock();
    if (!this.ctx) return false;
    if (this.ctx.state === 'running') return true;
    if (this.ctx.state === 'suspended') {
      // Chrome holds ctx.resume() pending indefinitely when autoplay is blocked before a user gesture;
      // race with a 160ms timeout so UI immediately knows whether to show "开启电影音效".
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

  private loadSfx(id: SfxId): Promise<AudioBuffer | null> {
    const existing = this.sfxBuffers.get(id);
    if (existing) return Promise.resolve(existing);
    const inflight = this.sfxPromises.get(id);
    if (inflight) return inflight;
    const ctx = this.ctx;
    if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);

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
      .catch(() => null);
    this.sfxPromises.set(id, p);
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
        const target = this.activeVoiceAudio ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
        this.ambientMasterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
      }
      return;
    }

    void this.loadSfx('rain-night-loop').then((buf) => {
      if (!buf || !this.ambientWanted || !this.ctx || this.ambientSource) return;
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
        : this.activeVoiceAudio
          ? AMBIENT_DUCKED_GAIN
          : AMBIENT_NORMAL_GAIN;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(target, now + 0.85);

      src.connect(filter);
      filter.connect(master);
      master.connect(this.getOut(this.ctx));
      src.start(now);

      this.ambientSource = src;
      this.ambientFilter = filter;
      this.ambientMasterGain = master;
    });
  }

  public stopUrbanAmbience(): void {
    this.ambientWanted = false;
    if (this.ambientMasterGain && this.ctx) {
      this.ambientMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.22);
    }
  }

  public resumeUrbanAmbience(): void {
    this.ambientWanted = true;
    if (!this.ambientSource) {
      this.startUrbanAmbience();
      return;
    }
    if (this.ambientMasterGain && this.ctx && !this.muted) {
      const target = this.activeVoiceAudio ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN;
      this.ambientMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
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
      this.ambientMasterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.18);
    }
    if (this.openingRainGain && this.openingWanted && !this.openingSettledToTitle) {
      const target = ducked ? OPENING_RAIN_DUCKED_GAIN : OPENING_RAIN_GAIN;
      this.openingRainGain.gain.setTargetAtTime(target, ctx.currentTime, 0.2);
    }
    if (this.openingPianoGain && this.openingWanted && !this.openingSettledToTitle) {
      const target = ducked ? OPENING_PIANO_DUCKED_GAIN : OPENING_PIANO_GAIN;
      this.openingPianoGain.gain.setTargetAtTime(target, ctx.currentTime, 0.22);
    }
    if (this.finaleGain && this.finaleWanted) {
      const target = ducked ? FINALE_PIANO_DUCKED_GAIN : FINALE_PIANO_GAIN;
      this.finaleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.22);
    }
  }

  /**
   * Play a pre-baked warm natural Chinese neural voice clip from public/audio/voices/.
   */
  public playVoiceClip(clipId: VoiceClipId, volume = 0.92, queueIfBusy = false): void {
    if (this.muted || typeof window === 'undefined' || typeof Audio === 'undefined') return;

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
        // ignore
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
   * Warm real-piano post-rain bed beneath the 3D Warm-Night Finale Cruise (automatically ducks for narration).
   */
  public startFinaleWarmPad(): void {
    this.finaleWanted = true;
    const ctx = this.getReadyContext();
    if (!ctx) return;
    if (this.finaleSrc && this.finaleGain) {
      const target = this.muted
        ? 0.0001
        : this.activeVoiceAudio
          ? FINALE_PIANO_DUCKED_GAIN
          : FINALE_PIANO_GAIN;
      this.finaleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.35);
      return;
    }

    void this.loadSfx('opening-piano').then((buf) => {
      if (!buf || !this.finaleWanted || !this.ctx || this.finaleSrc) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.setValueAtTime(0.94, now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, now);

      const master = this.ctx.createGain();
      const target = this.muted
        ? 0.0001
        : this.activeVoiceAudio
          ? FINALE_PIANO_DUCKED_GAIN
          : FINALE_PIANO_GAIN;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(target, now + 1.5);

      src.connect(filter);
      filter.connect(master);
      master.connect(this.getOut(this.ctx));
      src.start(now);

      this.finaleSrc = src;
      this.finaleGain = master;
    });
  }

  public stopFinaleWarmPad(): void {
    this.finaleWanted = false;
    const ctx = this.ctx;
    if (this.finaleGain && ctx) {
      try {
        this.finaleGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.22);
      } catch {
        // ignore
      }
    }
    const src = this.finaleSrc;
    this.finaleSrc = null;
    this.finaleGain = null;
    if (src && typeof window !== 'undefined') {
      window.setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      }, 450);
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

  /**
   * Opening Blind-Science Documentary Film Soundtrack:
   * REAL recorded quiet street rain + REAL recorded cinematic piano.
   */
  public startOpeningCinemaBed(): boolean {
    if (this.muted) return true;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      return false;
    }
    this.openingWanted = true;
    this.openingSettledToTitle = false;

    if (this.openingRainSrc && this.openingRainGain) {
      this.openingRainGain.gain.setTargetAtTime(OPENING_RAIN_GAIN, ctx.currentTime, 0.45);
      if (this.openingRainFilter) {
        this.openingRainFilter.frequency.setTargetAtTime(2200, ctx.currentTime, 0.45);
      }
    } else {
      // Layer 1: Real quiet street rain loop
      void this.loadSfx('rain-night-loop').then((buf) => {
        if (!buf || !this.openingWanted || !this.ctx || this.openingRainSrc) return;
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
            : OPENING_RAIN_GAIN;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(target, now + 1.0);

        src.connect(lp);
        lp.connect(g);
        g.connect(this.getOut(this.ctx));
        src.start(now);

        this.openingRainSrc = src;
        this.openingRainFilter = lp;
        this.openingRainGain = g;
      });
    }

    // Layer 2: Real emotional documentary cinematic piano recording (loops gently until Beat 2 silk fade-out)
    if (!this.openingPianoSrc) {
      void this.loadSfx('opening-piano').then((buf) => {
        if (!buf || !this.openingWanted || this.openingSettledToTitle || !this.ctx || this.openingPianoSrc) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        const g = this.ctx.createGain();
        const target = this.muted
          ? 0.0001
          : this.activeVoiceAudio
            ? OPENING_PIANO_DUCKED_GAIN
            : OPENING_PIANO_GAIN;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(target, now + 0.8);

        src.connect(g);
        g.connect(this.getOut(this.ctx));
        src.start(now);

        this.openingPianoSrc = src;
        this.openingPianoGain = g;
      });
    }

    return true;
  }

  /**
   * Gracefully dissolve opening piano over a silky exponential tail while settling the real rain
   * into a whisper-quiet Title-screen evening drizzle — ZERO abrupt audio cutoff on homepage reveal!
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

    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const pianoTau = fastSkip ? 0.38 : 0.82; // ~2.6s silky film tail on natural ending, ~1.1s on skip

    if (this.openingPianoGain) {
      try {
        this.openingPianoGain.gain.setTargetAtTime(0.0001, now, pianoTau);
      } catch {
        // ignore
      }
    }
    const pSrc = this.openingPianoSrc;
    this.openingPianoSrc = null;
    this.openingPianoGain = null;
    if (pSrc && typeof window !== 'undefined') {
      const cleanupMs = fastSkip ? 1500 : 3800;
      window.setTimeout(() => {
        try {
          pSrc.stop();
          pSrc.disconnect();
        } catch {
          // ignore
        }
      }, cleanupMs);
    }

    // Rain stays softly alive on the rainy Title homepage instead of dropping to dead silence!
    if (this.openingRainGain && !this.muted) {
      this.openingRainGain.gain.setTargetAtTime(TITLE_IDLE_RAIN_GAIN, now, fastSkip ? 0.45 : 0.95);
    }
    if (this.openingRainFilter) {
      this.openingRainFilter.frequency.setTargetAtTime(1600, now, fastSkip ? 0.45 : 0.95);
    }
  }

  /**
   * Synchronized real foley accents & studio neural narration for each opening cinema beat:
   * - beat 0: `intro-1.mp3` (8.40s) + distant wet-road car passing softly across the rainy boulevard
   * - beat 1: `intro-2.mp3` (11.77s) + two crisp real concrete-pavement white-cane taps as the 4mm tactile caption enters
   * - beat 2: smooth silk tail fade of piano while rain settles softly onto the homepage
   */
  public playOpeningCinemaBeat(beat: 0 | 1 | 2): void {
    if (beat === 0) {
      const voiceTid = window.setTimeout(() => {
        if (this.openingWanted && !this.openingSettledToTitle) {
          this.playVoiceClip('intro-1', 0.96);
        }
      }, 260);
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
      this.openingTimers.push(voiceTid, carTid);
    } else if (beat === 1) {
      // Real white-cane taps on stone right as "4 毫米高的盲道凸棱与盲杖回声" appears, paired with `intro-2.mp3`!
      const t1 = window.setTimeout(() => {
        if (this.openingWanted && !this.openingSettledToTitle) {
          this.playVoiceClip('intro-2', 0.96);
        }
      }, 240);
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
      this.openingTimers.push(t1, t2, t3);
    } else {
      // Natural film ending: zero abrupt cut — piano melts over ~2.6s while gentle rain stays alive on Title!
      this.settleOpeningToTitleRain(false);
    }
  }

  /** Metallic kickstand/wheel clack + warm relief chime when player lifts the 08:42 shared bike back into the white bay */
  public playBikeLiftComplete(): void {
    this.playSample('bike-clatter', {
      gain: 0.42,
      rate: 1.08,
      lowpassHz: 3200,
      durationSec: 0.48,
      fadeOutSec: 0.16,
    });
    this.playSample('shop-chime', {
      gain: 0.32,
      rate: 1.12,
      delaySec: 0.22,
      lowpassHz: 2600,
    });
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
      if (this.openingPianoGain) {
        try {
          this.openingPianoGain.gain.setTargetAtTime(0.0001, now, 0.28);
        } catch {
          // ignore
        }
      }
    }

    const rSrc = this.openingRainSrc;
    const pSrc = this.openingPianoSrc;
    this.openingRainSrc = null;
    this.openingRainFilter = null;
    this.openingRainGain = null;
    this.openingPianoSrc = null;
    this.openingPianoGain = null;

    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        for (const s of [rSrc, pSrc]) {
          if (!s) continue;
          try {
            s.stop();
            s.disconnect();
          } catch {
            // ignore
          }
        }
      }, 950);
    }
  }
}

export const soundEngine = new EchoSoundEngine();
