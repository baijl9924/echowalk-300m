import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { canvasPointToWorld, renderEchoWalkFrame } from './canvas/streetRenderer';
import { ParticleFinaleOverlay } from './components/ParticleFinaleOverlay';
import { PrologueTransition } from './components/PrologueTransition';
import { ShareAndEtiquetteModal } from './components/ShareAndEtiquetteModal';
import { TitleIntroBeat, TitleScreen } from './components/TitleScreen';
import { WalkHud } from './components/WalkHud';
import { buildWalkReport, WalkReport } from './core/reportBuilder';
import {
  createSimulationState,
  SimulationState,
  stepSimulation,
} from './core/simulation';
import {
  createInitialRemodelState,
  Point,
  RemodelState,
} from './core/streetMap';
import { getChapterByVisionMode, VisionModeId } from './core/visionModes';
import { FirstPersonSonarWorld } from './three/firstPersonWorld';

type ScreenMode = 'title' | 'prologue' | 'walk' | 'finale';

interface CityLightsState {
  bikeLifted: boolean;
  warmStreet: boolean;
  arrivedPharmacy: boolean;
}

const SINGLE_VISION_MODE: VisionModeId = 'low-vision';
const BIKE_LIFT_HOLD_SEC = 1.5;

// Documentary opening beats synced to exact mastered durations of intro-1.mp3 (8.40s) & intro-2.mp3 (11.77s)
const INTRO_BEAT1_START_SEC = 8.9;
const INTRO_BEAT2_START_SEC = 21.0;
const INTRO_BEAT3_START_SEC = 22.1;
const INTRO_FINISH_SEC = 23.5;

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [peekingClear, setPeekingClear] = useState(false);
  const [remodel, setRemodel] = useState<RemodelState>(() => createInitialRemodelState());
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [finalReport, setFinalReport] = useState<WalkReport | null>(null);

  const [view3D, setView3D] = useState(true);
  const [webglAvailable, setWebglAvailable] = useState(true);
  const [muted, setMuted] = useState(false);
  const [soundCaption, setSoundCaption] = useState<{
    text: string;
    tone: 'ambient' | 'traffic' | 'clear';
  } | null>(null);
  const [titleClarityLabel, setTitleClarityLabel] = useState<string>('18:15 · 雨夜清晰街景');
  const [titleIntroActive, setTitleIntroActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.hash === '#finale' || window.location.hash === '#bike') return false;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });
  const [titleIntroBeat, setTitleIntroBeat] = useState<TitleIntroBeat>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.location.hash === '#finale' || window.location.hash === '#bike') return 3;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 3 : 0;
  });
  const [openingAudioBlocked, setOpeningAudioBlocked] = useState<boolean>(false);

  // Single-scene emotional arc states: 08:42 bike lift + ✦ 0/3 city micro-lights
  const [cityLights, setCityLights] = useState<CityLightsState>({
    bikeLifted: false,
    warmStreet: false,
    arrivedPharmacy: false,
  });
  const [cityLightToast, setCityLightToast] = useState<string | null>(null);
  const [canLiftBike, setCanLiftBike] = useState<boolean>(false);
  const [bikeLiftProgress, setBikeLiftProgress] = useState<number>(0);
  const [helpUsedCount, setHelpUsedCount] = useState<number>(0);

  const cityLightsRef = useRef<CityLightsState>(cityLights);
  const cityLightToastTimerRef = useRef<number | null>(null);
  const bikeLiftHoldUiRef = useRef<boolean>(false);
  const bikeLiftHoldStartMsRef = useRef<number | null>(null);
  const bikeLiftCompletedPendingRef = useRef<boolean>(false);
  const bikeLiftProgressRef = useRef<number>(0);
  const bikeBumpCakePlayedRef = useRef<boolean>(false);
  const bikeCoffeePeekPlayedRef = useRef<boolean>(false);
  const soundCaptionRemainingRef = useRef<number>(0);
  const attractTimeRef = useRef<number>(0);
  const titleIntroActiveRef = useRef<boolean>(titleIntroActive);
  const titleIntroElapsedRef = useRef<number>(titleIntroActive ? 0 : INTRO_FINISH_SEC);
  const titleIntroBeatRef = useRef<TitleIntroBeat>(titleIntroBeat);
  const prologueTimeRef = useRef<number>(0);

  const simRef = useRef<SimulationState>(createSimulationState(createInitialRemodelState(), false));
  const [hudSnapshot, setHudSnapshot] = useState<SimulationState>(() => simRef.current);

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const world3dRef = useRef<FirstPersonSonarWorld | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const fpPadRef = useRef<{ forward: number; turn: number }>({ forward: 0, turn: 0 });
  const dragLookRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    movedPx: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, movedPx: 0 });

  const pendingYawDeltaRef = useRef<number>(0);
  const pitchRadRef = useRef<number>(-0.055);
  const walkTarget2DRef = useRef<Point | null>(null);
  const pendingSonarRef = useRef<boolean>(false);
  const pendingHelpRef = useRef<boolean>(false);
  const peekingClearRef = useRef<boolean>(false);
  const remodelRef = useRef<RemodelState>(remodel);
  const clarityAnimRef = useRef<number>(titleIntroActive ? 1 : 0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    remodelRef.current = remodel;
  }, [remodel]);

  useEffect(() => {
    peekingClearRef.current = peekingClear;
  }, [peekingClear]);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const tid = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== tid);
      fn();
    }, ms);
    timersRef.current.push(tid);
    return tid;
  }, []);

  const clearScheduledTimers = useCallback(() => {
    for (const tid of timersRef.current) {
      window.clearTimeout(tid);
    }
    timersRef.current = [];
    if (cityLightToastTimerRef.current !== null) {
      window.clearTimeout(cityLightToastTimerRef.current);
      cityLightToastTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearScheduledTimers(), [clearScheduledTimers]);

  const unlockCityLight = useCallback((key: keyof CityLightsState, toastLabel: string) => {
    if (cityLightsRef.current[key]) return;
    const next: CityLightsState = { ...cityLightsRef.current, [key]: true };
    cityLightsRef.current = next;
    setCityLights(next);
    const total = (next.bikeLifted ? 1 : 0) + (next.warmStreet ? 1 : 0) + (next.arrivedPharmacy ? 1 : 0);
    setCityLightToast(`✦ ${total}/3 · ${toastLabel}`);
    if (cityLightToastTimerRef.current !== null) {
      window.clearTimeout(cityLightToastTimerRef.current);
    }
    cityLightToastTimerRef.current = window.setTimeout(() => {
      cityLightToastTimerRef.current = null;
      setCityLightToast(null);
    }, 3600);
  }, []);

  const handleSkipTitleIntro = useCallback(() => {
    soundEngine.unlock();
    soundEngine.settleOpeningToTitleRain(true);
    setOpeningAudioBlocked(false);
    titleIntroActiveRef.current = false;
    titleIntroElapsedRef.current = INTRO_FINISH_SEC;
    titleIntroBeatRef.current = 3;
    setTitleIntroActive(false);
    setTitleIntroBeat(3);
  }, []);

  const handleEnableOpeningAudio = useCallback(() => {
    void soundEngine.unlockAsync().then((running) => {
      if (!running || !titleIntroActiveRef.current) return;
      setOpeningAudioBlocked(false);
      soundEngine.startOpeningCinemaBed();
      const b = Math.min(2, titleIntroBeatRef.current) as 0 | 1 | 2;
      soundEngine.playOpeningCinemaBeat(b);
    });
  }, []);

  const handleReplayTitleIntro = useCallback(() => {
    soundEngine.unlock();
    soundEngine.stopOpeningCinemaBed();
    soundEngine.stopSpeech();
    setPeekingClear(false);
    clarityAnimRef.current = 1;
    titleIntroElapsedRef.current = 0;
    titleIntroBeatRef.current = 0;
    titleIntroActiveRef.current = true;
    setTitleIntroBeat(0);
    setTitleIntroActive(true);
    setTitleClarityLabel('18:15 · 雨夜清晰街景');
  }, []);

  // Stop opening audio cleanly whenever leaving the Title screen
  useEffect(() => {
    if (screen !== 'title') {
      soundEngine.stopOpeningCinemaBed();
      setOpeningAudioBlocked(false);
    }
  }, [screen]);

  // Synchronized documentary opening narration & cinema piano + rain bed
  useEffect(() => {
    if (screen !== 'title' || !titleIntroActive) return;

    if (titleIntroBeat === 0) {
      let cancelled = false;
      void soundEngine.unlockAsync().then((running) => {
        if (cancelled || !titleIntroActiveRef.current || titleIntroBeatRef.current >= 3) return;
        if (running) {
          setOpeningAudioBlocked(false);
          soundEngine.startOpeningCinemaBed();
          soundEngine.playOpeningCinemaBeat(0);
        } else {
          setOpeningAudioBlocked(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    if (titleIntroBeat === 1) {
      if (soundEngine.isAudioRunning()) {
        soundEngine.startOpeningCinemaBed();
        soundEngine.playOpeningCinemaBeat(1);
      }
    } else if (titleIntroBeat === 2) {
      if (soundEngine.isAudioRunning()) {
        soundEngine.playOpeningCinemaBeat(2);
      }
    } else if (titleIntroBeat === 3) {
      setOpeningAudioBlocked(false);
    }
  }, [screen, titleIntroActive, titleIntroBeat]);

  useEffect(() => {
    if (screen !== 'title' || !titleIntroActive || titleIntroBeat >= 2) return;
    const onSkipKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        handleSkipTitleIntro();
      }
    };
    window.addEventListener('keydown', onSkipKey);
    return () => window.removeEventListener('keydown', onSkipKey);
  }, [screen, titleIntroActive, titleIntroBeat, handleSkipTitleIntro]);

  const startWalkRun = useCallback(
    (startNearBike = false) => {
      clearScheduledTimers();
      soundEngine.unlock();
      soundEngine.stopFinaleWarmPad();
      soundEngine.stopSpeech();
      soundEngine.resetSpatialTimers();
      soundEngine.resumeUrbanAmbience();

      const freshRemodel = createInitialRemodelState();
      remodelRef.current = freshRemodel;
      setRemodel(freshRemodel);

      const initialLights: CityLightsState = {
        bikeLifted: false,
        warmStreet: false,
        arrivedPharmacy: false,
      };
      cityLightsRef.current = initialLights;
      setCityLights(initialLights);
      setCityLightToast(null);
      setHelpUsedCount(0);
      setFinalReport(null);

      bikeLiftHoldUiRef.current = false;
      bikeLiftHoldStartMsRef.current = null;
      bikeLiftCompletedPendingRef.current = false;
      bikeLiftProgressRef.current = 0;
      setBikeLiftProgress(0);
      setCanLiftBike(false);
      bikeBumpCakePlayedRef.current = false;
      bikeCoffeePeekPlayedRef.current = false;
      world3dRef.current?.setBikeLiftProgress(0);

      const activeChapter = getChapterByVisionMode(SINGLE_VISION_MODE);
      const fresh = createSimulationState(
        freshRemodel,
        false,
        false,
        activeChapter.openingWhisper,
        'full-300m',
      );
      if (startNearBike) {
        fresh.player.x = 308;
        fresh.player.y = 274;
        fresh.player.angle = 0;
        fresh.activeWhisper = '盲杖前方似乎挡着几辆单车——按住 F 可看清车筐，长按 E 将它抬回白线。';
        fresh.whisperTimer = 6.0;
      }

      simRef.current = fresh;
      walkTarget2DRef.current = null;
      pendingSonarRef.current = false;
      pendingHelpRef.current = false;
      pendingYawDeltaRef.current = 0;
      pitchRadRef.current = -0.055;
      clarityAnimRef.current = 0;
      soundCaptionRemainingRef.current = 3.6;
      setSoundCaption({ text: '傍晚微雨 · 远处主干道车流声隐约传来', tone: 'ambient' });
      setPeekingClear(false);
      setHudSnapshot(fresh);
      setScreen('walk');
      soundEngine.playCaneTap('tactile-dot', true);
      world3dRef.current?.triggerCaneTapAnimation();
    },
    [clearScheduledTimers],
  );

  // Trigger 08:42 coffee-cup peek realization once when user holds F near the blocking blue bike!
  useEffect(() => {
    if (screen !== 'walk' || !peekingClear) return;
    if (bikeCoffeePeekPlayedRef.current || remodelRef.current['bike-cluster-1']) return;
    const px = simRef.current.player.x;
    if (px >= 235 && px <= 465) {
      bikeCoffeePeekPlayedRef.current = true;
      simRef.current.activeWhisper =
        '车筐里，留着一杯今早 08:42 的咖啡纸杯。拦住脚步的往往不是恶意，只是赶时间多停出来的那半米。';
      simRef.current.whisperTimer = 8.6;
      setHudSnapshot({ ...simRef.current });
      soundEngine.playVoiceClip('bike-coffee', 0.96);
    }
  }, [screen, peekingClear]);

  // Handy demo/QA deep links (#bike & #finale) without altering default user arrival!
  useEffect(() => {
    if (window.location.hash === '#bike') {
      startWalkRun(true);
    } else if (window.location.hash === '#finale') {
      const lights: CityLightsState = {
        bikeLifted: true,
        warmStreet: true,
        arrivedPharmacy: true,
      };
      cityLightsRef.current = lights;
      setCityLights(lights);
      setFinalReport(buildWalkReport(simRef.current));
      setScreen('finale');
    }
  }, [startWalkRun]);

  // Keyboard controls during Walk mode
  useEffect(() => {
    if (screen !== 'walk') {
      keysRef.current.clear();
      bikeLiftHoldUiRef.current = false;
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          soundEngine.unlock();
          pendingSonarRef.current = true;
        }
        return;
      }
      if (e.code === 'KeyH') {
        e.preventDefault();
        if (!e.repeat) {
          soundEngine.unlock();
          pendingHelpRef.current = true;
        }
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        if (!e.repeat) setPeekingClear(true);
        return;
      }
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'KeyQ',
          'KeyE',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      ) {
        e.preventDefault();
        soundEngine.unlock();
        walkTarget2DRef.current = null;
        if (e.code === 'KeyE' && !e.repeat && bikeLiftHoldStartMsRef.current === null) {
          bikeLiftHoldStartMsRef.current =
            performance.now() - bikeLiftProgressRef.current * BIKE_LIFT_HOLD_SEC * 1000;
        }
        keysRef.current.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && bikeLiftHoldStartMsRef.current !== null) {
        if (performance.now() - bikeLiftHoldStartMsRef.current >= BIKE_LIFT_HOLD_SEC * 1000) {
          bikeLiftCompletedPendingRef.current = true;
        }
      }
      keysRef.current.delete(e.code);
      if (e.code === 'KeyF') setPeekingClear(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screen]);

  const is3DStage = view3D && webglAvailable;

  // Mount ONE persistent full-screen Three.js world across Title -> Prologue -> Walk
  useEffect(() => {
    if (!is3DStage) {
      if (world3dRef.current) {
        world3dRef.current.dispose();
        world3dRef.current = null;
      }
      return;
    }

    const canvas = glCanvasRef.current;
    if (!canvas) return;

    try {
      const world = new FirstPersonSonarWorld(canvas);
      world.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
      world.triggerCaneTapAnimation();
      world3dRef.current = world;
    } catch {
      setWebglAvailable(false);
      setView3D(false);
    }

    return () => {
      if (world3dRef.current) {
        world3dRef.current.dispose();
        world3dRef.current = null;
      }
    };
  }, [is3DStage]);

  // Master 60fps Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let lastCanLift = false;
    let lastLiftUi = 0;

    const handleResize = () => {
      if (is3DStage && glCanvasRef.current && world3dRef.current) {
        world3dRef.current.resize(
          glCanvasRef.current.clientWidth || window.innerWidth,
          glCanvasRef.current.clientHeight || window.innerHeight,
        );
      }
      if (canvas2dRef.current) {
        const rect = canvas2dRef.current.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas2dRef.current.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas2dRef.current.height = Math.max(1, Math.floor(rect.height * dpr));
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const frame = (now: number) => {
      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      const wallDt = Math.min(0.5, rawDt);
      const realDt = Math.min(0.05, rawDt);
      lastTime = now;

      if (screen === 'title') {
        attractTimeRef.current += wallDt;
        const t = attractTimeRef.current;

        let introProgress01 = 1;
        if (titleIntroActiveRef.current) {
          titleIntroElapsedRef.current += wallDt;
          const it = titleIntroElapsedRef.current;
          introProgress01 = Math.min(1, it / INTRO_FINISH_SEC);

          const nextBeat: TitleIntroBeat =
            it < INTRO_BEAT1_START_SEC
              ? 0
              : it < INTRO_BEAT2_START_SEC
                ? 1
                : it < INTRO_BEAT3_START_SEC
                  ? 2
                  : 3;
          if (nextBeat !== titleIntroBeatRef.current) {
            titleIntroBeatRef.current = nextBeat;
            setTitleIntroBeat(nextBeat);
          }

          // 0..6.8s: HDR-bloomed crystal-clear rainy street; 6.8..11.6s: silky optical dissolve into severe low-vision haze!
          if (it < 6.8) {
            clarityAnimRef.current = 1;
          } else if (it < 11.6) {
            const u = (it - 6.8) / 4.8;
            const cubic = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
            clarityAnimRef.current = 1 - cubic;
          } else {
            clarityAnimRef.current = 0;
          }

          if (it >= INTRO_FINISH_SEC) {
            titleIntroActiveRef.current = false;
            setTitleIntroActive(false);
          }
        } else if (peekingClearRef.current) {
          clarityAnimRef.current += (1 - clarityAnimRef.current) * Math.min(1, wallDt * 6.5);
        } else {
          clarityAnimRef.current += (0 - clarityAnimRef.current) * Math.min(1, wallDt * 2.8);
        }

        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderAttractCinema(
            simRef.current.remodel,
            t,
            realDt,
            SINGLE_VISION_MODE,
            clarityAnimRef.current,
            introProgress01,
            wallDt,
          );
        }

        hudSyncAccum += wallDt;
        if (hudSyncAccum >= 0.25) {
          hudSyncAccum = 0;
          if (peekingClearRef.current || clarityAnimRef.current > 0.72) {
            setTitleClarityLabel('18:15 · 雨夜清晰街景');
          } else {
            setTitleClarityLabel('18:15 · 重度低视力视角');
          }
        }
      } else if (screen === 'prologue') {
        attractTimeRef.current += realDt;
        prologueTimeRef.current += realDt;
        const diveProgress = Math.min(1, prologueTimeRef.current / 2.4);
        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderPrologueDiveIn(
            simRef.current.remodel,
            diveProgress,
            attractTimeRef.current,
            realDt,
            SINGLE_VISION_MODE,
            false,
          );
        }
      } else if (screen === 'walk') {
        const keys = keysRef.current;
        const triggerSonar = pendingSonarRef.current;
        pendingSonarRef.current = false;
        const requestHelp = pendingHelpRef.current;
        pendingHelpRef.current = false;

        // Check proximity to unmoved #1 cobalt-blue 08:42 bike cluster
        const pxNow = simRef.current.player.x;
        const nearUnmovedBike =
          !remodelRef.current['bike-cluster-1'] && pxNow >= 255 && pxNow <= 450;

        if (nearUnmovedBike !== lastCanLift) {
          lastCanLift = nearUnmovedBike;
          setCanLiftBike(nearUnmovedBike);
        }

        // 1.5s wall-clock muscle-memory hold-to-lift interaction (exact across 60fps & slow software WebGL!)
        const isHoldingLift = nearUnmovedBike && (keys.has('KeyE') || bikeLiftHoldUiRef.current);
        if (bikeLiftCompletedPendingRef.current && nearUnmovedBike) {
          bikeLiftProgressRef.current = 1;
        } else if (isHoldingLift) {
          if (bikeLiftHoldStartMsRef.current === null) {
            bikeLiftHoldStartMsRef.current = now - bikeLiftProgressRef.current * BIKE_LIFT_HOLD_SEC * 1000;
          }
          bikeLiftProgressRef.current = Math.min(
            1,
            (now - bikeLiftHoldStartMsRef.current) / (BIKE_LIFT_HOLD_SEC * 1000),
          );
        } else {
          bikeLiftHoldStartMsRef.current = null;
          if (bikeLiftProgressRef.current > 0) {
            bikeLiftProgressRef.current = Math.max(0, bikeLiftProgressRef.current - wallDt * 2.4);
          }
        }

        world3dRef.current?.setBikeLiftProgress(bikeLiftProgressRef.current);

        if (Math.abs(bikeLiftProgressRef.current - lastLiftUi) >= 0.015 || bikeLiftProgressRef.current === 0 || bikeLiftProgressRef.current >= 1) {
          lastLiftUi = bikeLiftProgressRef.current;
          setBikeLiftProgress(bikeLiftProgressRef.current);
        }

        // Complete the 1.5s lift live inside the exact same rainy street!
        if (nearUnmovedBike && bikeLiftProgressRef.current >= 1) {
          bikeLiftHoldStartMsRef.current = null;
          bikeLiftCompletedPendingRef.current = false;
          bikeLiftProgressRef.current = 0;
          bikeLiftHoldUiRef.current = false;
          lastLiftUi = 0;
          lastCanLift = false;
          setBikeLiftProgress(0);
          setCanLiftBike(false);

          const nextRemodel: RemodelState = {
            ...remodelRef.current,
            'bike-cluster-1': true,
          };
          remodelRef.current = nextRemodel;
          setRemodel(nextRemodel);
          simRef.current = {
            ...simRef.current,
            remodel: nextRemodel,
            activeWhisper: '单车稳稳归进白线框了。脚下被切断的盲道，重新连上了。',
            whisperTimer: 6.4,
          };
          world3dRef.current?.setBikeLiftProgress(0);
          soundEngine.playBikeLiftComplete();
          scheduleTimer(() => {
            soundEngine.playVoiceClip('bike-lifted', 0.96);
          }, 320);
          unlockCityLight('bikeLifted', '顺手将 08:42 蓝单车抬回白线');
          setSoundCaption({ text: '单车稳稳落进白线停放区 · 黄色盲道恢复畅通', tone: 'clear' });
          soundCaptionRemainingRef.current = 3.8;
          setHudSnapshot({ ...simRef.current });
        }

        let nextState = simRef.current;
        let events: ReturnType<typeof stepSimulation>['events'] = [];

        if (is3DStage) {
          let forward = fpPadRef.current.forward;
          let turn = fpPadRef.current.turn;
          let strafe = 0;
          if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) turn -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) turn += 1;
          if (keys.has('KeyQ')) strafe -= 1;
          // Dedicated KeyE for lifting when near the blue bike so player stays firmly planted while lifting!
          if (keys.has('KeyE') && !nearUnmovedBike) strafe += 1;

          const yawDeltaRad = pendingYawDeltaRef.current;
          pendingYawDeltaRef.current = 0;

          const stepRes = stepSimulation(
            simRef.current,
            {
              moveX: 0,
              moveY: 0,
              walkTarget: null,
              triggerSonar,
              requestHelp,
              shakeStrength: 1,
              firstPerson: {
                forward: isHoldingLift ? 0 : Math.max(-1, Math.min(1, forward)),
                strafe: isHoldingLift ? 0 : Math.max(-1, Math.min(1, strafe)),
                turn: Math.max(-1, Math.min(1, turn)),
                yawDeltaRad,
              },
            },
            realDt,
          );
          nextState = stepRes.state;
          events = stepRes.events;
        } else {
          let mx = fpPadRef.current.turn;
          let my = -fpPadRef.current.forward;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

          if (walkTarget2DRef.current) {
            const d = Math.hypot(
              walkTarget2DRef.current.x - simRef.current.player.x,
              walkTarget2DRef.current.y - simRef.current.player.y,
            );
            if (d < 14) walkTarget2DRef.current = null;
          }

          const stepRes = stepSimulation(
            simRef.current,
            {
              moveX: mx,
              moveY: my,
              walkTarget: walkTarget2DRef.current,
              triggerSonar,
              requestHelp,
              shakeStrength: 1,
            },
            realDt,
          );
          nextState = stepRes.state;
          events = stepRes.events;
        }

        simRef.current = nextState;

        const ambientCue = soundEngine.updateSpatialStreetNoise(
          nextState.player.x,
          nextState.player.angle,
          realDt,
          nextState.isRemodeledRun,
        );

        let nextCaption: { text: string; tone: 'ambient' | 'traffic' | 'clear' } | null = null;
        if (ambientCue && soundCaptionRemainingRef.current <= 0.2) {
          nextCaption = { text: ambientCue, tone: 'ambient' };
        }

        let forceHudSync = false;
        for (const ev of events) {
          if (ev.type === 'sonar') {
            if (ev.manual) {
              soundEngine.playCaneTap(ev.surface, true);
              if (ev.probeMaterial && ev.probeMaterial !== 'clear') {
                soundEngine.playCaneMaterialHit(ev.probeMaterial);
              }
              world3dRef.current?.triggerCaneTapAnimation(Boolean(ev.struckObstacle));
              if (ev.probeCaption) {
                nextCaption = {
                  text: ev.probeCaption,
                  tone: ev.struckObstacle ? 'traffic' : 'ambient',
                };
              }
              forceHudSync = true;
            } else {
              soundEngine.playFootstep(ev.surface);
              soundEngine.playCaneTap(ev.surface, false);
            }
          } else if (ev.type === 'bump') {
            soundEngine.playBump(ev.material);
            world3dRef.current?.triggerObstacleImpact(
              ev.barrierId === 'bike-cluster-1'
                ? 'bike'
                : ev.barrierId === 'dead-end-pole'
                  ? 'pole'
                  : 'fence',
              true,
            );
            // Emotional 08:42 cake-box punch on first collision with the blocking blue shared bike!
            if (ev.barrierId === 'bike-cluster-1' && !bikeBumpCakePlayedRef.current) {
              bikeBumpCakePlayedRef.current = true;
              nextState.activeWhisper =
                '盲杖磕到了冰凉的蓝单车车轮。你下意识护紧怀里的小蛋糕盒：“还好……没压扁。”';
              nextState.whisperTimer = 6.2;
              nextCaption = {
                text: '蓝色共享单车横压在盲道上 · 按住 F 看车筐，长按 E 抬回白线',
                tone: 'traffic',
              };
              scheduleTimer(() => {
                soundEngine.playVoiceClip('bike-cake', 0.96);
              }, 340);
            }
            walkTarget2DRef.current = null;
            forceHudSync = true;
          } else if (ev.type === 'near-miss') {
            soundEngine.playBump('car-horn');
            world3dRef.current?.triggerObstacleImpact('near-miss', true);
            nextCaption = { text: '急刹车声 · 轮胎划过湿柏油贴身刹停', tone: 'traffic' };
            walkTarget2DRef.current = null;
            forceHudSync = true;
          } else if (ev.type === 'crosswalk-chirp') {
            soundEngine.playCrosswalkChirp();
            nextCaption = { text: '过街提示音 · 绿灯“嘟—嘟”声响起', tone: 'clear' };
          } else if (ev.type === 'car-pass') {
            soundEngine.playCarWhoosh(ev.pan);
            const dir = ev.pan < -0.22 ? '左前方' : ev.pan > 0.22 ? '右前方' : '正前方';
            nextCaption = { text: `湿滑车流从${dir}呼啸驶过`, tone: 'traffic' };
          } else if (ev.type === 'puddle-splash') {
            soundEngine.playPuddleSplash();
            nextCaption = { text: '鞋尖踩进冰凉的路面积水', tone: 'ambient' };
            forceHudSync = true;
          } else if (ev.type === 'warm-shop') {
            nextCaption = { text: '左手边飘来巷口面馆的热气与微弱琴声', tone: 'clear' };
            unlockCityLight('warmStreet', '听见巷口面馆的热气与善意');
            forceHudSync = true;
          } else if (ev.type === 'kind-tip') {
            soundEngine.playKindStrangerHelp(ev.line, ev.voiceId);
            nextCaption = { text: '擦肩路人放慢脚步，轻声提醒前方有施工围挡', tone: 'clear' };
            unlockCityLight('warmStreet', '陌生人的善意提醒');
            forceHudSync = true;
          } else if (ev.type === 'tactile-turn') {
            soundEngine.playTactileDotAlert();
            nextCaption = { text: '圆点警示砖 · 盲道转弯方向提示', tone: 'ambient' };
            forceHudSync = true;
          } else if (ev.type === 'tactile-refound') {
            soundEngine.playTactileRefound();
            nextCaption = { text: '脚底重新摸到 4mm 盲道凸棱 · 方向稳住了', tone: 'clear' };
            forceHudSync = true;
          } else if (ev.type === 'curb-edge') {
            soundEngine.playCurbEdgeWarning(ev.side === 'road');
            nextCaption = {
              text:
                ev.side === 'road'
                  ? '脚尖踩到路缘石边缘！旁侧车流贴耳掠过'
                  : '盲杖擦到沿街商铺墙面，已偏离盲道',
              tone: 'traffic',
            };
            forceHudSync = true;
          } else if (ev.type === 'help-started') {
            soundEngine.playKindStrangerHelp(ev.line, ev.voiceId);
            setHelpUsedCount((c) => c + 1);
            unlockCityLight('warmStreet', '路人停下撑伞递出手肘');
            nextCaption = { text: '有位路人停下撑伞，伸出手肘轻声为你引路', tone: 'clear' };
            forceHudSync = true;
          } else if (ev.type === 'help-finished') {
            soundEngine.playKindStrangerHelp(ev.line, ev.voiceId, true);
            nextCaption = { text: '路人轻轻松开手肘，你已稳稳回到盲道上', tone: 'clear' };
            forceHudSync = true;
          } else if (ev.type === 'arrived') {
            soundEngine.stopSpeech();
            soundEngine.stopUrbanAmbience();
            soundEngine.playPharmacyDoorChime();
            walkTarget2DRef.current = null;
            setPeekingClear(false);
            unlockCityLight('arrivedPharmacy', '安全抵达 24H 社区大药房');
            setFinalReport(buildWalkReport(nextState));
            setHudSnapshot(nextState);
            setScreen('finale');
            forceHudSync = true;
          }
        }

        if (nextCaption) {
          soundCaptionRemainingRef.current = 3.4;
          setSoundCaption(nextCaption);
        } else if (soundCaptionRemainingRef.current > 0) {
          soundCaptionRemainingRef.current = Math.max(0, soundCaptionRemainingRef.current - realDt);
          if (soundCaptionRemainingRef.current === 0) {
            setSoundCaption(null);
          }
        }

        hudSyncAccum += realDt;
        if (forceHudSync || hudSyncAccum >= 0.1) {
          hudSyncAccum = 0;
          setHudSnapshot(nextState);
        }

        const targetClarity = peekingClearRef.current ? 1 : 0;
        clarityAnimRef.current += (targetClarity - clarityAnimRef.current) * Math.min(1, realDt * 7.5);

        if (is3DStage && world3dRef.current) {
          world3dRef.current.render(
            nextState,
            pitchRadRef.current,
            realDt,
            SINGLE_VISION_MODE,
            clarityAnimRef.current,
          );
        } else if (canvas2dRef.current) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const cssW = canvas2dRef.current.width / dpr;
          const cssH = canvas2dRef.current.height / dpr;
          const ctx = canvas2dRef.current.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderEchoWalkFrame(ctx, cssW, cssH, nextState, {
              revealProgress: 0,
              panoramic: false,
              selectedBarrierId: null,
              remodelMode: false,
              walkTarget: walkTarget2DRef.current,
            });
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [screen, is3DStage, scheduleTimer, unlockCityLight]);

  const handle3DPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragLookRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      movedPx: 0,
    };
  };

  const handle3DPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragLookRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.movedPx += Math.hypot(dx, dy);

    pendingYawDeltaRef.current -= dx * 0.0052;
    pitchRadRef.current = Math.max(-0.38, Math.min(0.22, pitchRadRef.current - dy * 0.003));
  };

  const handle3DPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragLookRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    if (screen === 'walk' && d.movedPx < 10) {
      pendingSonarRef.current = true;
    }
  };

  const handle2DCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvas2dRef.current;
    if (!canvas || screen !== 'walk') return;
    soundEngine.unlock();
    const rect = canvas.getBoundingClientRect();
    const worldPt = canvasPointToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      simRef.current.player.x,
      false,
    );
    walkTarget2DRef.current = worldPt;
    pendingSonarRef.current = true;
  };

  const report = useMemo(() => finalReport ?? buildWalkReport(hudSnapshot), [finalReport, hudSnapshot]);
  const cityLightsCount =
    (cityLights.bikeLifted ? 1 : 0) +
    (cityLights.warmStreet ? 1 : 0) +
    (cityLights.arrivedPharmacy ? 1 : 0);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-void select-none">
      {is3DStage ? (
        <canvas
          ref={glCanvasRef}
          onPointerDown={screen === 'walk' ? handle3DPointerDown : undefined}
          onPointerMove={screen === 'walk' ? handle3DPointerMove : undefined}
          onPointerUp={screen === 'walk' ? handle3DPointerUp : undefined}
          onPointerCancel={screen === 'walk' ? handle3DPointerUp : undefined}
          className={`block h-full w-full ${
            screen === 'walk' ? 'cursor-grab touch-none active:cursor-grabbing' : ''
          }`}
          aria-label="第一人称 3D 雨夜盲道重度低视力场景"
        />
      ) : screen === 'walk' ? (
        <canvas
          ref={canvas2dRef}
          onPointerDown={handle2DCanvasPointerDown}
          className="block h-full w-full cursor-crosshair touch-none"
          aria-label="2D 俯视声呐探索画布"
        />
      ) : (
        <div className="h-full w-full bg-[#020408]" />
      )}

      {screen === 'title' && (
        <TitleScreen
          peekingClear={peekingClear}
          liveClarityLabel={titleClarityLabel}
          introActive={titleIntroActive}
          introBeat={titleIntroBeat}
          openingAudioBlocked={openingAudioBlocked}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onEnableOpeningAudio={handleEnableOpeningAudio}
          onSkipIntro={handleSkipTitleIntro}
          onReplayIntro={handleReplayTitleIntro}
          onSetPeekingClear={setPeekingClear}
          onStartWalk={() => {
            soundEngine.unlock();
            soundEngine.stopSpeech();
            soundEngine.resumeUrbanAmbience();
            soundEngine.playSceneWarpWhoosh(0.88);
            setPeekingClear(false);
            const initial = createInitialRemodelState();
            remodelRef.current = initial;
            setRemodel(initial);
            prologueTimeRef.current = 0;
            world3dRef.current?.capturePrologueStart();
            setScreen('prologue');
          }}
        />
      )}

      {screen === 'prologue' && (
        <PrologueTransition
          onComplete={() => {
            if (prologueTimeRef.current < 2.0) {
              world3dRef.current?.beginSceneWarp({
                duration: 0.65,
                arcHeight: 0.55,
                fovKick: 8,
                warpPeak: 0.45,
                reducedMotion: false,
              });
            }
            startWalkRun(false);
          }}
        />
      )}

      {screen === 'walk' && (
        <WalkHud
          simState={hudSnapshot}
          peekingClear={peekingClear}
          soundCaption={soundCaption}
          view3D={is3DStage}
          muted={muted}
          cityLightsCount={cityLightsCount}
          cityLightToast={cityLightToast}
          canLiftBike={canLiftBike}
          bikeLiftProgress={bikeLiftProgress}
          onSetBikeLiftHold={(holding) => {
            if (holding) {
              soundEngine.unlock();
              if (bikeLiftHoldStartMsRef.current === null) {
                bikeLiftHoldStartMsRef.current =
                  performance.now() - bikeLiftProgressRef.current * BIKE_LIFT_HOLD_SEC * 1000;
              }
            } else if (
              bikeLiftHoldStartMsRef.current !== null &&
              performance.now() - bikeLiftHoldStartMsRef.current >= BIKE_LIFT_HOLD_SEC * 1000
            ) {
              bikeLiftCompletedPendingRef.current = true;
            }
            bikeLiftHoldUiRef.current = holding;
          }}
          onSetPeekingClear={setPeekingClear}
          onToggleMute={() => setMuted((m) => !m)}
          onTriggerSonar={() => {
            soundEngine.unlock();
            pendingSonarRef.current = true;
          }}
          onRequestHelp={() => {
            soundEngine.unlock();
            pendingHelpRef.current = true;
          }}
          onFpPad={(forward, turn) => {
            soundEngine.unlock();
            fpPadRef.current = { forward, turn };
          }}
        />
      )}

      {screen === 'finale' && (
        <ParticleFinaleOverlay
          report={report}
          bikeLiftedByPlayer={cityLights.bikeLifted}
          cityLightsCount={cityLightsCount}
          helpUsedCount={helpUsedCount}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onOpenShareModal={() => setShareModalOpen(true)}
          onReplayWalk={() => {
            soundEngine.stopFinaleWarmPad();
            soundEngine.stopSpeech();
            startWalkRun(false);
          }}
        />
      )}

      <ShareAndEtiquetteModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        simState={hudSnapshot}
        report={report}
        baselineReport={report}
        roleSwapScore={cityLights.bikeLifted ? 3 : null}
      />
    </div>
  );
}

export default App;
