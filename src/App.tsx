import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { canvasPointToWorld, renderEchoWalkFrame } from './canvas/streetRenderer';
import { ArrivalEndingOverlay } from './components/ArrivalEndingOverlay';
import {
  EpilogueOverlay,
  FINALE_CRUISE_START_U,
  FINALE_TOTAL_DURATION_SEC,
  FinaleCinemaOverlay,
} from './components/FinaleCinemaOverlay';
import { PrologueTransition } from './components/PrologueTransition';
import { RoleSwapOverlay } from './components/RoleSwapOverlay';
import { ShareAndEtiquetteModal } from './components/ShareAndEtiquetteModal';
import { StreetInspectionOverlay } from './components/StreetInspectionOverlay';
import { TitleIntroBeat, TitleScreen } from './components/TitleScreen';
import {
  TRANSFORM_CG_DURATION_SEC,
  TransformCgOverlay,
} from './components/TransformCgOverlay';
import { WalkHud } from './components/WalkHud';
import { ALL_BARRIER_IDS, BarrierId } from './core/accessibilityFacts';
import { buildWalkReport, WalkReport } from './core/reportBuilder';
import {
  advanceRoleSwap,
  createRoleSwapState,
  getLastPickedOption,
  pickRoleSwapOption,
  ROLE_SWAP_CROSSING_SEC,
  RoleSwapState,
} from './core/roleSwap';
import {
  ChallengeMode,
  createSimulationState,
  SimulationState,
  stepSimulation,
} from './core/simulation';
import {
  countFixedBarriers,
  createAllFixedRemodelState,
  createInitialRemodelState,
  Point,
  RemodelState,
} from './core/streetMap';
import { getChapterByVisionMode, VisionModeId } from './core/visionModes';
import { FirstPersonSonarWorld } from './three/firstPersonWorld';

type ScreenMode =
  | 'title'
  | 'prologue'
  | 'walk'
  | 'arriving'
  | 'survey'
  | 'transform-cg'
  | 'finale'
  | 'role-swap'
  | 'epilogue';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [visionMode, setVisionMode] = useState<VisionModeId>('low-vision');
  const [peekingClear, setPeekingClear] = useState(false);

  const [remodel, setRemodel] = useState<RemodelState>(() => createInitialRemodelState());
  const [activeBarrierId, setActiveBarrierId] = useState<BarrierId>('bike-cluster-1');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [baselineReport, setBaselineReport] = useState<WalkReport | null>(null);

  const [view3D, setView3D] = useState(true);
  const [webglAvailable, setWebglAvailable] = useState(true);
  const [muted, setMuted] = useState(false);
  const [shakeEnabled, setShakeEnabled] = useState(true);
  const [soundCaption, setSoundCaption] = useState<{
    text: string;
    tone: 'ambient' | 'traffic' | 'clear';
  } | null>(null);
  const [titleClarityLabel, setTitleClarityLabel] = useState<string>('傍晚 20:30 · 真实街景');
  const [titleIntroActive, setTitleIntroActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.hash === '#roleswap') return false;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });
  const [titleIntroBeat, setTitleIntroBeat] = useState<TitleIntroBeat>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.location.hash === '#roleswap') return 3;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 3 : 0;
  });
  const [chapterMorphing, setChapterMorphing] = useState<boolean>(false);
  const [chapterMorphKey, setChapterMorphKey] = useState<number>(0);
  const [openingAudioBlocked, setOpeningAudioBlocked] = useState<boolean>(false);
  const [transformCgElapsedSec, setTransformCgElapsedSec] = useState<number>(0);
  const [finaleElapsedSec, setFinaleElapsedSec] = useState<number>(0);
  const [roleSwap, setRoleSwap] = useState<RoleSwapState>(() => createRoleSwapState());
  const [roleSwapShowIntro, setRoleSwapShowIntro] = useState<boolean>(true);
  const [roleSwapCrossing, setRoleSwapCrossing] = useState<number>(0);
  const [roleSwapScore, setRoleSwapScore] = useState<number | null>(null);

  const roleSwapRef = useRef<RoleSwapState>(roleSwap);
  const roleSwapTimeRef = useRef<number>(0);
  const roleSwapCrossingRef = useRef<number>(0);
  const roleSwapChirpRef = useRef<number>(0);
  const roleSwapDoneRef = useRef<boolean>(false);
  const soundCaptionRemainingRef = useRef<number>(0);
  const attractTimeRef = useRef<number>(0);
  const titleIntroActiveRef = useRef<boolean>(titleIntroActive);
  const titleIntroElapsedRef = useRef<number>(titleIntroActive ? 0 : 24);
  const titleIntroBeatRef = useRef<TitleIntroBeat>(titleIntroBeat);
  const chapterMorphRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    fromClarity: number;
    toClarity: number;
  }>({
    active: false,
    elapsed: 2.0,
    duration: 2.0,
    fromClarity: 0.08,
    toClarity: 0.08,
  });
  const prologueTimeRef = useRef<number>(0);
  const transformCgTimeRef = useRef<number>(0);
  const finaleTimeRef = useRef<number>(0);
  const autoCgTimerRef = useRef<number | null>(null);
  const stage1SnapshotRef = useRef<SimulationState | null>(null);
  const activeBarrierRef = useRef<BarrierId>('bike-cluster-1');
  const inspectDragYawRef = useRef<number>(0);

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
  const shakeEnabledRef = useRef<boolean>(true);
  const visionModeRef = useRef<VisionModeId>('low-vision');
  const peekingClearRef = useRef<boolean>(false);
  const remodelRef = useRef<RemodelState>(remodel);
  const clarityAnimRef = useRef<number>(1);
  const shockwaveTimersRef = useRef<number[]>([]);

  useEffect(() => {
    remodelRef.current = remodel;
  }, [remodel]);

  useEffect(() => {
    activeBarrierRef.current = activeBarrierId;
  }, [activeBarrierId]);

  useEffect(() => {
    shakeEnabledRef.current = shakeEnabled;
  }, [shakeEnabled]);

  useEffect(() => {
    visionModeRef.current = visionMode;
  }, [visionMode]);

  useEffect(() => {
    peekingClearRef.current = peekingClear;
  }, [peekingClear]);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    roleSwapRef.current = roleSwap;
  }, [roleSwap]);

  const openingAudioBlockedRef = useRef<boolean>(false);
  const openingAudioUnlockedAtMsRef = useRef<number>(0);

  const setOpeningBlockedSync = useCallback((blocked: boolean) => {
    if (openingAudioBlockedRef.current && !blocked) {
      openingAudioUnlockedAtMsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
    openingAudioBlockedRef.current = blocked;
    setOpeningAudioBlocked(blocked);
  }, []);

  const handleSkipTitleIntro = useCallback(() => {
    soundEngine.unlock();
    soundEngine.settleOpeningToTitleRain(true);
    openingAudioBlockedRef.current = false;
    setOpeningAudioBlocked(false);
    titleIntroActiveRef.current = false;
    titleIntroElapsedRef.current = 24;
    titleIntroBeatRef.current = 3;
    setTitleIntroActive(false);
    setTitleIntroBeat(3);
    chapterMorphRef.current = {
      active: true,
      elapsed: 0,
      duration: 0.9,
      fromClarity: clarityAnimRef.current,
      toClarity: 0.0,
    };
  }, []);

  const lastOpeningBeatVoicedRef = useRef<number>(-1);

  const startOpeningBeatFromZero = useCallback((immediate: boolean) => {
    if (!titleIntroActiveRef.current || titleIntroBeatRef.current >= 2) return;
    const wasBlocked = openingAudioBlockedRef.current;
    setOpeningBlockedSync(false);
    if (wasBlocked) {
      // Restart opening timeline from 0.0s so the user never misses the start of intro-1.mp3
      titleIntroElapsedRef.current = 0;
      titleIntroBeatRef.current = 0;
      setTitleIntroBeat(0);
      lastOpeningBeatVoicedRef.current = -1;
    }
    soundEngine.startOpeningCinemaBed();
    const b = Math.min(1, titleIntroBeatRef.current) as 0 | 1;
    if (lastOpeningBeatVoicedRef.current !== b) {
      lastOpeningBeatVoicedRef.current = b;
      soundEngine.playOpeningCinemaBeat(b, immediate);
    }
  }, [setOpeningBlockedSync]);

  const handleEnableOpeningAudio = useCallback(() => {
    openingAudioUnlockedAtMsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    void soundEngine.unlockAsync().then((running) => {
      if (!running || !titleIntroActiveRef.current) return;
      startOpeningBeatFromZero(true);
    });
  }, [startOpeningBeatFromZero]);

  const handleOpeningOverlayClick = useCallback(() => {
    if (openingAudioBlockedRef.current || !soundEngine.isAudioRunning()) {
      handleEnableOpeningAudio();
      return;
    }
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Never treat the exact same click that just woke up AudioContext as a "skip opening" click
    if (nowMs - openingAudioUnlockedAtMsRef.current < 900) {
      return;
    }
    handleSkipTitleIntro();
  }, [handleEnableOpeningAudio, handleSkipTitleIntro]);

  const handleReplayTitleIntro = useCallback(() => {
    soundEngine.unlock();
    soundEngine.stopOpeningCinemaBed();
    soundEngine.stopSpeech();
    lastOpeningBeatVoicedRef.current = -1;
    openingAudioBlockedRef.current = false;
    setOpeningAudioBlocked(false);
    setPeekingClear(false);
    setVisionMode('low-vision');
    visionModeRef.current = 'low-vision';
    setChapterMorphing(false);
    chapterMorphRef.current.active = false;
    world3dRef.current?.triggerChapterWarp('low-vision', true);
    clarityAnimRef.current = 1;
    titleIntroElapsedRef.current = 0;
    titleIntroBeatRef.current = 0;
    titleIntroActiveRef.current = true;
    setTitleIntroBeat(0);
    setTitleIntroActive(true);
    setTitleClarityLabel('傍晚 20:30 · 真实街景');
  }, []);

  // Default-on background music + zero-friction browser autoplay unlock (runs immediately on mount
  // and resumes automatically on the very first tap/click/key anywhere if cold-blocked by browser policy!)
  useEffect(() => {
    soundEngine.ensureBgm(titleIntroActiveRef.current ? 'opening' : 'title');

    const removeGestureListeners = () => {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('click', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
    };

    const unsubRunning = soundEngine.onRunning(() => {
      removeGestureListeners();
      if (titleIntroActiveRef.current && titleIntroBeatRef.current < 2) {
        startOpeningBeatFromZero(openingAudioBlockedRef.current);
      } else {
        setOpeningBlockedSync(false);
      }
    });

    function onFirstGesture() {
      soundEngine.unlock();
    }

    if (!soundEngine.isAudioRunning()) {
      window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
      window.addEventListener('click', onFirstGesture, { capture: true, passive: true });
      window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
      window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    }

    return () => {
      unsubRunning();
      removeGestureListeners();
    };
  }, [setOpeningBlockedSync, startOpeningBeatFromZero]);

  // Continuously sculpt default-on background music profile across every act (zero dead silence between scenes!)
  useEffect(() => {
    if (screen === 'title') {
      soundEngine.ensureBgm(titleIntroActive && titleIntroBeat < 2 ? 'opening' : 'title');
    } else if (screen === 'prologue' || screen === 'walk' || screen === 'arriving') {
      soundEngine.ensureBgm('walk');
    } else if (screen === 'survey' || screen === 'transform-cg') {
      soundEngine.ensureBgm('survey');
    } else {
      soundEngine.ensureBgm('finale');
    }
  }, [screen, titleIntroActive, titleIntroBeat]);

  // Cleanly stop Title/Opening rain bed only when actually leaving the Title screen (BGM keeps playing smoothly!)
  useEffect(() => {
    if (screen !== 'title') {
      soundEngine.stopOpeningCinemaBed();
      openingAudioBlockedRef.current = false;
      setOpeningAudioBlocked(false);
    }
  }, [screen]);

  // Synchronized documentary opening film soundtrack & beat cues
  useEffect(() => {
    if (screen !== 'title' || !titleIntroActive) return;

    if (titleIntroBeat === 0) {
      soundEngine.startOpeningCinemaBed();
      let cancelled = false;
      void soundEngine.unlockAsync().then((running) => {
        if (cancelled || !titleIntroActiveRef.current || titleIntroBeatRef.current >= 3) return;
        if (running) {
          setOpeningBlockedSync(false);
          soundEngine.startOpeningCinemaBed();
          if (lastOpeningBeatVoicedRef.current !== 0) {
            lastOpeningBeatVoicedRef.current = 0;
            soundEngine.playOpeningCinemaBeat(0, false);
          }
        } else {
          // Browser blocked cold autoplay: pause beat clock at 0s and show tap-anywhere cue
          titleIntroElapsedRef.current = 0;
          setOpeningBlockedSync(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    if (titleIntroBeat === 1) {
      if (soundEngine.isAudioRunning()) {
        soundEngine.startOpeningCinemaBed();
        if (lastOpeningBeatVoicedRef.current !== 1) {
          lastOpeningBeatVoicedRef.current = 1;
          soundEngine.playOpeningCinemaBeat(1, false);
        }
      }
    } else if (titleIntroBeat === 2) {
      if (soundEngine.isAudioRunning()) {
        soundEngine.playOpeningCinemaBeat(2, false);
      }
    } else if (titleIntroBeat === 3) {
      setOpeningBlockedSync(false);
    }
  }, [screen, titleIntroActive, titleIntroBeat, setOpeningBlockedSync]);

  useEffect(() => {
    if (screen !== 'title' || !titleIntroActive || titleIntroBeat >= 2) return;
    const onSkipKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        handleSkipTitleIntro();
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (openingAudioBlockedRef.current || !soundEngine.isAudioRunning()) {
          handleEnableOpeningAudio();
          return;
        }
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (nowMs - openingAudioUnlockedAtMsRef.current < 900) return;
        handleSkipTitleIntro();
      }
    };
    window.addEventListener('keydown', onSkipKey);
    return () => window.removeEventListener('keydown', onSkipKey);
  }, [screen, titleIntroActive, titleIntroBeat, handleSkipTitleIntro, handleEnableOpeningAudio]);

  const clearAutoCgTimer = useCallback(() => {
    if (autoCgTimerRef.current !== null) {
      window.clearTimeout(autoCgTimerRef.current);
      autoCgTimerRef.current = null;
    }
    for (const tid of shockwaveTimersRef.current) {
      window.clearTimeout(tid);
    }
    shockwaveTimersRef.current = [];
  }, []);

  useEffect(() => () => clearAutoCgTimer(), [clearAutoCgTimer]);

  const startWalkRun = useCallback(
    (
      nextRemodel: RemodelState,
      isRemodeledRun: boolean,
      startAtCrosswalk = false,
      challengeMode: ChallengeMode = 'full-300m',
    ) => {
      clearAutoCgTimer();
      soundEngine.unlock();
      soundEngine.stopFinaleWarmPad();
      soundEngine.resetSpatialTimers();
      soundEngine.resumeUrbanAmbience();
      const activeChapter = getChapterByVisionMode(visionModeRef.current);
      const fresh = createSimulationState(
        nextRemodel,
        isRemodeledRun,
        startAtCrosswalk,
        activeChapter.openingWhisper,
        challengeMode,
      );
      simRef.current = fresh;
      walkTarget2DRef.current = null;
      pendingSonarRef.current = false;
      pendingHelpRef.current = false;
      soundEngine.stopSpeech();
      pendingYawDeltaRef.current = 0;
      pitchRadRef.current = -0.055;
      clarityAnimRef.current = 0;
      soundCaptionRemainingRef.current = 0;
      setSoundCaption(
        challengeMode === 'blind-return'
          ? { text: '回程 · 真实全盲挑战 · 听盲杖与车流声返回路口', tone: 'traffic' }
          : startAtCrosswalk
            ? { text: '傍晚微雨 · 前方路口湿滑车流滚滚驶过', tone: 'traffic' }
            : { text: '傍晚微雨 · 远处主干道车流声隐约传来', tone: 'ambient' },
      );
      soundCaptionRemainingRef.current = 3.6;
      setPeekingClear(false);
      setHudSnapshot(fresh);
      setScreen('walk');
      soundEngine.playCaneTap('tactile-dot', true);
      world3dRef.current?.triggerCaneTapAnimation();
    },
    [clearAutoCgTimer],
  );

  const selectInspectionBarrier = useCallback(
    (id: BarrierId) => {
      clearAutoCgTimer();
      if (id !== activeBarrierRef.current) {
        soundEngine.unlock();
        soundEngine.playSceneWarpWhoosh(0.45);
        world3dRef.current?.beginSceneWarp({
          duration: 0.92,
          arcHeight: 1.3,
          fovKick: 8.5,
          warpPeak: 0.52,
          reducedMotion: !shakeEnabledRef.current,
        });
      }
      activeBarrierRef.current = id;
      setActiveBarrierId(id);
      inspectDragYawRef.current = 0;
    },
    [clearAutoCgTimer],
  );

  const startTransformCg = useCallback(() => {
    clearAutoCgTimer();
    soundEngine.unlock();
    soundEngine.stopUrbanAmbience();
    soundEngine.stopFinaleWarmPad();
    soundEngine.stopSpeech();
    soundEngine.playSceneWarpWhoosh(0.75);
    world3dRef.current?.beginSceneWarp({
      duration: 0.95,
      arcHeight: 1.8,
      fovKick: 12,
      warpPeak: 0.68,
      reducedMotion: !shakeEnabledRef.current,
    });
    transformCgTimeRef.current = 0;
    setTransformCgElapsedSec(0);
    setPeekingClear(false);
    setScreen('transform-cg');
  }, [clearAutoCgTimer]);

  const startFinaleCinema = useCallback(() => {
    clearAutoCgTimer();
    soundEngine.unlock();
    soundEngine.stopUrbanAmbience();
    soundEngine.stopSpeech();
    soundEngine.startFinaleWarmPad();
    soundEngine.playSceneWarpWhoosh(0.7);
    world3dRef.current?.beginSceneWarp({
      duration: 1.25,
      arcHeight: 2.0,
      fovKick: 11,
      warpPeak: 0.64,
      reducedMotion: !shakeEnabledRef.current,
    });
    finaleTimeRef.current = 0;
    setFinaleElapsedSec(0);
    setPeekingClear(false);
    setScreen('finale');
  }, [clearAutoCgTimer]);

  const startRoleSwap = useCallback(
    (showIntro = true) => {
      clearAutoCgTimer();
      soundEngine.unlock();
      soundEngine.stopUrbanAmbience();
      soundEngine.stopSpeech();
      soundEngine.startFinaleWarmPad();
      if (showIntro) {
        soundEngine.playSceneWarpWhoosh(0.65);
        world3dRef.current?.beginSceneWarp({
          duration: 1.2,
          arcHeight: 1.7,
          fovKick: 10,
          warpPeak: 0.6,
          reducedMotion: !shakeEnabledRef.current,
        });
      }
      const fresh = createRoleSwapState();
      roleSwapRef.current = fresh;
      setRoleSwap(fresh);
      setRoleSwapShowIntro(showIntro);
      roleSwapTimeRef.current = 0;
      roleSwapCrossingRef.current = 0;
      roleSwapChirpRef.current = 0;
      setRoleSwapCrossing(0);
      world3dRef.current?.resetRoleSwapCamera();
      setPeekingClear(false);
      setScreen('role-swap');
    },
    [clearAutoCgTimer],
  );

  const finishRoleSwap = useCallback((score: number | null) => {
    roleSwapDoneRef.current = true;
    if (score !== null) setRoleSwapScore(score);
    soundEngine.stopUrbanAmbience();
    soundEngine.stopSpeech();
    soundEngine.startFinaleWarmPad();
    soundEngine.playSceneWarpWhoosh(0.55);
    world3dRef.current?.beginSceneWarp({
      duration: 1.15,
      arcHeight: 1.6,
      fovKick: 9,
      warpPeak: 0.55,
      reducedMotion: !shakeEnabledRef.current,
    });
    setPeekingClear(false);
    setScreen('epilogue');
  }, []);

  const handleRoleSwapPick = useCallback((optionId: string) => {
    soundEngine.unlock();
    const next = pickRoleSwapOption(roleSwapRef.current, optionId);
    if (next === roleSwapRef.current) return;
    roleSwapRef.current = next;
    setRoleSwap(next);
    if (getLastPickedOption(next)?.correct) {
      soundEngine.playTactileRefound();
    } else {
      soundEngine.playTactileDotAlert();
    }
  }, []);

  const handleRoleSwapAdvance = useCallback(() => {
    const cur = roleSwapRef.current;
    if (cur.phase === 'thanks') {
      finishRoleSwap(cur.firstTryCorrect);
      return;
    }
    const next = advanceRoleSwap(cur);
    if (next === cur) return;
    if (next.phase === 'crossing') {
      roleSwapCrossingRef.current = 0;
      roleSwapChirpRef.current = 0;
      soundEngine.playCrosswalkChirp();
    } else if (next.phase === 'guide') {
      soundEngine.playCrosswalkChirp();
    }
    roleSwapRef.current = next;
    setRoleSwap(next);
  }, [finishRoleSwap]);

  const handleFinaleComplete = useCallback(() => {
    if (roleSwapDoneRef.current) {
      soundEngine.stopSpeech();
      setScreen('epilogue');
    } else {
      startRoleSwap(true);
    }
  }, [startRoleSwap]);

  // Deep link: #roleswap jumps straight into「换你当路人」(works on both initial load and in-tab hash change!)
  useEffect(() => {
    const applyHashRoute = () => {
      if (window.location.hash !== '#roleswap') return;
      const allFixed = createAllFixedRemodelState();
      setRemodel(allFixed);
      simRef.current = { ...simRef.current, remodel: allFixed };
      startRoleSwap(false);
    };
    applyHashRoute();
    window.addEventListener('hashchange', applyHashRoute);
    return () => window.removeEventListener('hashchange', applyHashRoute);
  }, [startRoleSwap]);

  const triggerRevealTransition = useCallback(() => {
    clearAutoCgTimer();
    soundEngine.unlock();
    soundEngine.stopUrbanAmbience();
    soundEngine.stopFinaleWarmPad();
    soundEngine.stopSpeech();
    soundEngine.playRevealDawn();
    walkTarget2DRef.current = null;
    setPeekingClear(false);
    const activeSnap =
      simRef.current.challengeMode === 'blind-return' &&
      stage1SnapshotRef.current &&
      simRef.current.metrics.totalWalkedPx < 30
        ? { ...stage1SnapshotRef.current, remodel: { ...remodelRef.current } }
        : { ...simRef.current, remodel: { ...remodelRef.current } };
    simRef.current = activeSnap;
    setHudSnapshot(activeSnap);
    if (
      !activeSnap.isRemodeledRun &&
      activeSnap.challengeMode === 'full-300m' &&
      activeSnap.metrics.totalWalkedPx > 20
    ) {
      setBaselineReport((prev) => prev ?? buildWalkReport(activeSnap));
    }
    const firstUnfixed =
      ALL_BARRIER_IDS.find((id) => !remodelRef.current[id]) ??
      activeSnap.metrics.uniqueBarrierIdsHit[0] ??
      'bike-cluster-1';
    activeBarrierRef.current = firstUnfixed;
    setActiveBarrierId(firstUnfixed);
    inspectDragYawRef.current = 0;
    soundEngine.playSceneWarpWhoosh(0.75);
    world3dRef.current?.beginSceneWarp({
      duration: 1.15,
      arcHeight: 1.9,
      fovKick: 12,
      warpPeak: 0.72,
      reducedMotion: !shakeEnabledRef.current,
    });
    world3dRef.current?.resetInspectionCamera(firstUnfixed);
    setScreen('survey');
  }, [clearAutoCgTimer]);

  const handleRemodelBarrier = useCallback(
    (id: BarrierId) => {
      soundEngine.unlock();
      clearAutoCgTimer();
      activeBarrierRef.current = id;
      setActiveBarrierId(id);
      inspectDragYawRef.current = 0;

      setRemodel((prev) => {
        if (prev[id]) return prev;
        const next = { ...prev, [id]: true };
        simRef.current = { ...simRef.current, remodel: next };
        soundEngine.playRemodelChime();
        if (id === 'silent-crosswalk') {
          window.setTimeout(() => soundEngine.playCrosswalkChirp(), 260);
        }
        world3dRef.current?.triggerRemodelShockwave(id);
        setHudSnapshot({ ...simRef.current });

        if (countFixedBarriers(next) === ALL_BARRIER_IDS.length) {
          // All 4 remodeled live right in front of the player: let the warm clear street glow (~1.5s), then enter Finale!
          autoCgTimerRef.current = window.setTimeout(() => {
            autoCgTimerRef.current = null;
            startFinaleCinema();
          }, 1500);
        } else {
          // One-shot Steadicam glide smoothly to the next unfixed obstacle after 1.45s
          const idx = ALL_BARRIER_IDS.indexOf(id);
          const nextId =
            ALL_BARRIER_IDS.find((bid, i) => i > idx && !next[bid]) ??
            ALL_BARRIER_IDS.find((bid) => !next[bid]);
          if (nextId) {
            autoCgTimerRef.current = window.setTimeout(() => {
              autoCgTimerRef.current = null;
              soundEngine.playSceneWarpWhoosh(0.45);
              world3dRef.current?.beginSceneWarp({
                duration: 0.95,
                arcHeight: 1.35,
                fovKick: 8.5,
                warpPeak: 0.52,
                reducedMotion: !shakeEnabledRef.current,
              });
              activeBarrierRef.current = nextId;
              setActiveBarrierId(nextId);
              inspectDragYawRef.current = 0;
            }, 1450);
          }
        }
        return next;
      });
    },
    [clearAutoCgTimer, startFinaleCinema],
  );

  const handleFixAllBarriers = useCallback(() => {
    soundEngine.unlock();
    clearAutoCgTimer();
    const allFixed = createAllFixedRemodelState();
    setRemodel(allFixed);
    simRef.current = { ...simRef.current, remodel: allFixed };
    soundEngine.playRemodelChime();
    setHudSnapshot({ ...simRef.current });
    startTransformCg();
  }, [clearAutoCgTimer, startTransformCg]);

  // Keyboard controls during Walk mode
  useEffect(() => {
    if (screen !== 'walk') {
      keysRef.current.clear();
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
        keysRef.current.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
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

  // Mount ONE persistent full-screen Three.js world across the entire experience (ZERO screen-switch reload flashes!)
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

  // Master 60fps Loop driving every full-screen 3D scene seamlessly
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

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
          if (!openingAudioBlockedRef.current) {
            titleIntroElapsedRef.current += wallDt;
          }
          const it = titleIntroElapsedRef.current;
          // Continuous slow crane deceleration synced to intro-1.mp3 (8.40s) + intro-2.mp3 (11.77s) -> 23.5s total
          introProgress01 = Math.min(1, it / 23.5);

          // 0.0-8.9s: Beat 0 (HDR-bloomed clear rainy street + intro-1.mp3)
          // 8.9-21.0s: Beat 1 (smooth live optical dissolve into low-vision haze + intro-2.mp3)
          // 21.0-22.1s: Beat 2 (1.1s film dissolve-out of caption + letterbox curtain glides open)
          // 22.1-23.5s: Beat 3 (staggered homepage top bar & book-leaf emerge gracefully into place)
          const nextBeat: TitleIntroBeat = it < 8.9 ? 0 : it < 21.0 ? 1 : it < 22.1 ? 2 : 3;
          if (nextBeat !== titleIntroBeatRef.current) {
            titleIntroBeatRef.current = nextBeat;
            setTitleIntroBeat(nextBeat);
          }

          // 0.0-6.8s: HDR-bloomed crystal-clear rainy street; 6.8-11.6s: silky optical dissolve to full severe low-vision blur (0.0!)
          if (it < 6.8) {
            clarityAnimRef.current = 1;
          } else if (it < 11.6) {
            const u = (it - 6.8) / 4.8;
            const cubic = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
            clarityAnimRef.current = 1 - cubic;
          } else {
            clarityAnimRef.current = 0.0;
          }

          if (it >= 23.5) {
            titleIntroActiveRef.current = false;
            setTitleIntroActive(false);
          }
        } else if (peekingClearRef.current) {
          clarityAnimRef.current += (1 - clarityAnimRef.current) * Math.min(1, wallDt * 6.5);
        } else if (chapterMorphRef.current.active) {
          const m = chapterMorphRef.current;
          m.elapsed = Math.min(m.duration, m.elapsed + wallDt);
          const u = m.elapsed / Math.max(0.001, m.duration);
          const cubic = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          clarityAnimRef.current = m.fromClarity + (m.toClarity - m.fromClarity) * cubic;
          if (m.elapsed >= m.duration) {
            m.active = false;
            setChapterMorphing(false);
          }
        } else {
          // Pure 100% optical impairment (zero sharp-image leak!) unless holding '按住看清晰街景'
          clarityAnimRef.current += (0 - clarityAnimRef.current) * Math.min(1, wallDt * 2.4);
        }

        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderAttractCinema(
            simRef.current.remodel,
            t,
            realDt,
            visionModeRef.current,
            clarityAnimRef.current,
            introProgress01,
            wallDt,
          );
        }

        hudSyncAccum += wallDt;
        if (hudSyncAccum >= 0.25) {
          hudSyncAccum = 0;
          const ch = getChapterByVisionMode(visionModeRef.current);
          if (peekingClearRef.current || clarityAnimRef.current > 0.72) {
            setTitleClarityLabel('傍晚 20:30 · 真实街景');
          } else if (chapterMorphRef.current.active) {
            setTitleClarityLabel(`正在渐入 · ${ch.shortLabel}`);
          } else {
            setTitleClarityLabel(`当前视角 · ${ch.shortLabel}`);
          }
        }
      } else if (screen === 'prologue') {
        attractTimeRef.current += realDt;
        prologueTimeRef.current += realDt;
        const diveProgress = Math.min(1, prologueTimeRef.current / 2.85);
        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderPrologueDiveIn(
            simRef.current.remodel,
            diveProgress,
            attractTimeRef.current,
            realDt,
            visionModeRef.current,
            !shakeEnabledRef.current,
          );
        }
      } else if (screen === 'walk') {
        const keys = keysRef.current;
        const triggerSonar = pendingSonarRef.current;
        pendingSonarRef.current = false;
        const requestHelp = pendingHelpRef.current;
        pendingHelpRef.current = false;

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
          if (keys.has('KeyE')) strafe += 1;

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
              shakeStrength: shakeEnabledRef.current ? 1 : 0,
              firstPerson: {
                forward: Math.max(-1, Math.min(1, forward)),
                strafe: Math.max(-1, Math.min(1, strafe)),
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
              shakeStrength: shakeEnabledRef.current ? 1 : 0,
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
              shakeEnabledRef.current,
            );
            walkTarget2DRef.current = null;
            forceHudSync = true;
          } else if (ev.type === 'near-miss') {
            soundEngine.playBump('car-horn');
            world3dRef.current?.triggerObstacleImpact('near-miss', shakeEnabledRef.current);
            nextCaption = { text: '急刹车声 · 轮胎划过湿柏油贴身刹停', tone: 'traffic' };
            walkTarget2DRef.current = null;
            forceHudSync = true;
          } else if (ev.type === 'crosswalk-chirp') {
            soundEngine.playCrosswalkChirp();
            nextCaption = { text: '过街提示音 · 前方响起稳稳的绿灯“嘟—嘟”声', tone: 'clear' };
          } else if (ev.type === 'car-pass') {
            soundEngine.playCarWhoosh(ev.pan);
            const dir = ev.pan < -0.22 ? '左前方' : ev.pan > 0.22 ? '右前方' : '正前方';
            nextCaption = { text: `湿滑车流从${dir}呼啸驶过`, tone: 'traffic' };
          } else if (ev.type === 'puddle-splash') {
            soundEngine.playPuddleSplash();
            nextCaption = { text: '鞋尖踩进冰凉的路面积水', tone: 'ambient' };
            forceHudSync = true;
          } else if (ev.type === 'warm-shop') {
            nextCaption = { text: '左手边飘来面馆热气与微弱琴声', tone: 'ambient' };
            forceHudSync = true;
          } else if (ev.type === 'kind-tip') {
            soundEngine.playKindStrangerHelp(ev.line, ev.voiceId);
            nextCaption = { text: '擦肩路人放慢脚步，轻声提醒前方有施工围挡', tone: 'clear' };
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
                  ? '脚尖踩到路缘石边缘！旁侧疾驰车流贴耳掠过'
                  : '盲杖擦到沿街商铺墙面，已偏离盲道',
              tone: 'traffic',
            };
            forceHudSync = true;
          } else if (ev.type === 'help-started') {
            soundEngine.playKindStrangerHelp(ev.line, ev.voiceId);
            nextCaption = { text: '有位路人停下撑伞，伸出手肘轻声为你引路', tone: 'clear' };
            forceHudSync = true;
          } else if (ev.type === 'help-finished') {
            soundEngine.playKindStrangerHelp(ev.line, ev.voiceId, true);
            nextCaption = { text: '路人轻轻松开手肘，你已安全回到盲道上', tone: 'clear' };
            forceHudSync = true;
          } else if (ev.type === 'arrived') {
            soundEngine.stopSpeech();
            soundEngine.playPharmacyDoorChime();
            walkTarget2DRef.current = null;
            setPeekingClear(false);
            if (!nextState.isRemodeledRun && nextState.challengeMode === 'full-300m') {
              stage1SnapshotRef.current = { ...nextState };
              setBaselineReport(buildWalkReport(nextState));
            }
            setHudSnapshot(nextState);
            setScreen('arriving');
            forceHudSync = true;
          }
        }

        if (nextCaption) {
          soundCaptionRemainingRef.current = 3.2;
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
            visionModeRef.current,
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
      } else if (screen === 'arriving') {
        simRef.current.timeSec += realDt;
        if (is3DStage && world3dRef.current) {
          world3dRef.current.render(
            simRef.current,
            pitchRadRef.current,
            realDt,
            visionModeRef.current,
            clarityAnimRef.current,
          );
        }
      } else if (screen === 'survey') {
        // Full-screen street-level Steadicam inspection & live 3D remodel!
        simRef.current.timeSec += realDt;
        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderStreetInspection(
            simRef.current,
            activeBarrierRef.current,
            inspectDragYawRef.current,
            realDt,
          );
        }
      } else if (screen === 'transform-cg') {
        transformCgTimeRef.current = Math.min(
          TRANSFORM_CG_DURATION_SEC,
          transformCgTimeRef.current + realDt,
        );
        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderTransformCG(transformCgTimeRef.current, realDt);
        }
        hudSyncAccum += realDt;
        if (hudSyncAccum >= 0.06) {
          hudSyncAccum = 0;
          setTransformCgElapsedSec(transformCgTimeRef.current);
        }
      } else if (screen === 'role-swap') {
        roleSwapTimeRef.current += realDt;
        const rs = roleSwapRef.current;
        if (rs.phase === 'crossing') {
          roleSwapCrossingRef.current = Math.min(
            1,
            roleSwapCrossingRef.current + realDt / ROLE_SWAP_CROSSING_SEC,
          );
          roleSwapChirpRef.current += realDt;
          if (roleSwapChirpRef.current >= 1.05 && roleSwapCrossingRef.current < 0.95) {
            roleSwapChirpRef.current = 0;
            soundEngine.playCrosswalkChirp();
          }
          if (roleSwapCrossingRef.current >= 1) {
            const next = advanceRoleSwap(rs);
            roleSwapRef.current = next;
            setRoleSwap(next);
          }
        }
        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderRoleSwap(
            {
              phase: roleSwapRef.current.phase,
              solved: roleSwapRef.current.solved,
              crossingProgress: roleSwapCrossingRef.current,
              timeSec: roleSwapTimeRef.current,
            },
            realDt,
          );
        }
        hudSyncAccum += realDt;
        if (hudSyncAccum >= 0.1) {
          hudSyncAccum = 0;
          setRoleSwapCrossing(roleSwapCrossingRef.current);
        }
      } else if (screen === 'finale' || screen === 'epilogue') {
        if (screen === 'finale') {
          finaleTimeRef.current = Math.min(
            FINALE_TOTAL_DURATION_SEC,
            finaleTimeRef.current + realDt,
          );
        } else {
          finaleTimeRef.current = FINALE_TOTAL_DURATION_SEC;
        }
        if (is3DStage && world3dRef.current) {
          world3dRef.current.renderFinaleCruise(
            remodelRef.current,
            finaleTimeRef.current,
            FINALE_TOTAL_DURATION_SEC,
            realDt,
            FINALE_CRUISE_START_U,
          );
        }
        if (screen === 'finale') {
          hudSyncAccum += realDt;
          if (hudSyncAccum >= 0.12) {
            hudSyncAccum = 0;
            setFinaleElapsedSec(finaleTimeRef.current);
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
  }, [screen, is3DStage]);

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

    if (screen === 'survey') {
      inspectDragYawRef.current = Math.max(
        -0.45,
        Math.min(0.45, inspectDragYawRef.current - dx * 0.0038),
      );
      return;
    }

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

  const report = useMemo(() => buildWalkReport(hudSnapshot), [hudSnapshot]);
  const interactive3D = screen === 'walk' || screen === 'survey';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-void select-none">
      {is3DStage ? (
        <canvas
          ref={glCanvasRef}
          onPointerDown={interactive3D ? handle3DPointerDown : undefined}
          onPointerMove={interactive3D ? handle3DPointerMove : undefined}
          onPointerUp={interactive3D ? handle3DPointerUp : undefined}
          onPointerCancel={interactive3D ? handle3DPointerUp : undefined}
          className={`block h-full w-full ${
            interactive3D ? 'cursor-grab touch-none active:cursor-grabbing' : ''
          }`}
          aria-label="第一人称 3D 雨夜实景与无障碍街头场景"
        />
      ) : screen === 'walk' ? (
        <canvas
          ref={canvas2dRef}
          onPointerDown={handle2DCanvasPointerDown}
          className="block h-full w-full cursor-crosshair touch-none"
          aria-label="2D 俯视声呐探索画布"
        />
      ) : (
        <div className="h-full w-full bg-[#04070d]" />
      )}

      {screen === 'title' && (
        <TitleScreen
          selectedVisionMode={visionMode}
          peekingClear={peekingClear}
          liveClarityLabel={titleClarityLabel}
          introActive={titleIntroActive}
          introBeat={titleIntroBeat}
          openingAudioBlocked={openingAudioBlocked}
          muted={muted}
          chapterMorphKey={chapterMorphKey}
          chapterMorphing={chapterMorphing}
          onToggleMute={() => setMuted((m) => !m)}
          onEnableOpeningAudio={handleEnableOpeningAudio}
          onOpeningOverlayClick={handleOpeningOverlayClick}
          onSkipIntro={handleSkipTitleIntro}
          onReplayIntro={handleReplayTitleIntro}
          onSelectVisionMode={(mode) => {
            if (mode === visionModeRef.current && !peekingClearRef.current) return;
            soundEngine.unlock();
            setPeekingClear(false);
            setVisionMode(mode);
            visionModeRef.current = mode;
            const targetClarity = 0.0;
            const duration = shakeEnabledRef.current ? 2.0 : 0.65;
            chapterMorphRef.current = {
              active: true,
              elapsed: 0,
              duration,
              fromClarity: clarityAnimRef.current,
              toClarity: targetClarity,
            };
            setChapterMorphing(true);
            setChapterMorphKey((k) => k + 1);
            const ch = getChapterByVisionMode(mode);
            setTitleClarityLabel(`正在渐入 · ${ch.shortLabel}`);
            soundEngine.playSceneWarpWhoosh(0.45);
            world3dRef.current?.triggerChapterWarp(mode, !shakeEnabledRef.current);
          }}
          onSetPeekingClear={setPeekingClear}
          onStartWalk={() => {
            soundEngine.unlock();
            soundEngine.resumeUrbanAmbience();
            soundEngine.playSceneWarpWhoosh(0.92);
            setPeekingClear(false);
            const initial = createInitialRemodelState();
            setRemodel(initial);
            prologueTimeRef.current = 0;
            world3dRef.current?.capturePrologueStart();
            setScreen('prologue');
          }}
          onStartCrosswalkHighlight={() => {
            soundEngine.unlock();
            soundEngine.playSceneWarpWhoosh(0.85);
            world3dRef.current?.beginSceneWarp({
              duration: 1.15,
              arcHeight: 2.2,
              fovKick: 14,
              warpPeak: 0.78,
              reducedMotion: !shakeEnabledRef.current,
            });
            setPeekingClear(false);
            const initial = createInitialRemodelState();
            setRemodel(initial);
            startWalkRun(initial, false, true);
          }}
          onSkipToReveal={() => {
            setPeekingClear(false);
            const initial = createInitialRemodelState();
            setRemodel(initial);
            simRef.current = createSimulationState(initial, false);
            setHudSnapshot(simRef.current);
            activeBarrierRef.current = 'bike-cluster-1';
            setActiveBarrierId('bike-cluster-1');
            inspectDragYawRef.current = 0;
            soundEngine.unlock();
            soundEngine.stopUrbanAmbience();
            soundEngine.playRevealDawn();
            soundEngine.playSceneWarpWhoosh(0.75);
            world3dRef.current?.beginSceneWarp({
              duration: 1.1,
              arcHeight: 1.8,
              fovKick: 12,
              warpPeak: 0.7,
              reducedMotion: !shakeEnabledRef.current,
            });
            world3dRef.current?.resetInspectionCamera('bike-cluster-1');
            setScreen('survey');
          }}
        />
      )}

      {screen === 'prologue' && (
        <PrologueTransition
          chapter={getChapterByVisionMode(visionMode)}
          onComplete={() => {
            if (prologueTimeRef.current < 2.4) {
              world3dRef.current?.beginSceneWarp({
                duration: 0.65,
                arcHeight: 0.55,
                fovKick: 8,
                warpPeak: 0.45,
                reducedMotion: !shakeEnabledRef.current,
              });
            }
            startWalkRun(remodel, false, false);
          }}
        />
      )}

      {screen === 'walk' && (
        <WalkHud
          simState={hudSnapshot}
          visionMode={visionMode}
          peekingClear={peekingClear}
          soundCaption={soundCaption}
          view3D={is3DStage}
          webglAvailable={webglAvailable}
          muted={muted}
          shakeEnabled={shakeEnabled}
          onChangeVisionMode={setVisionMode}
          onSetPeekingClear={setPeekingClear}
          onToggleView3D={() => setView3D((v) => !v)}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleShake={() => setShakeEnabled((s) => !s)}
          onTriggerSonar={() => {
            soundEngine.unlock();
            pendingSonarRef.current = true;
          }}
          onRequestHelp={() => {
            soundEngine.unlock();
            pendingHelpRef.current = true;
          }}
          onTriggerReveal={triggerRevealTransition}
          onFpPad={(forward, turn) => {
            soundEngine.unlock();
            fpPadRef.current = { forward, turn };
          }}
        />
      )}

      {screen === 'arriving' && (
        <ArrivalEndingOverlay
          isRemodeledRun={hudSnapshot.isRemodeledRun}
          challengeMode={hudSnapshot.challengeMode}
          onContinueToReveal={triggerRevealTransition}
        />
      )}

      {screen === 'survey' && (
        <StreetInspectionOverlay
          simState={hudSnapshot}
          report={report}
          baselineReport={baselineReport}
          remodel={remodel}
          activeBarrierId={activeBarrierId}
          webglAvailable={webglAvailable}
          muted={muted}
          onSelectBarrier={selectInspectionBarrier}
          onRemodelBarrier={handleRemodelBarrier}
          onFixAllBarriers={handleFixAllBarriers}
          onPlayFinaleCinema={startFinaleCinema}
          onRewalkInDarkness={() => {
            clearAutoCgTimer();
            soundEngine.playSceneWarpWhoosh(0.8);
            world3dRef.current?.beginSceneWarp({
              duration: 1.1,
              arcHeight: 1.9,
              fovKick: 12,
              warpPeak: 0.7,
              reducedMotion: !shakeEnabledRef.current,
            });
            startWalkRun(remodel, true);
          }}
          onOpenShareModal={() => setShareModalOpen(true)}
          onResetOriginalWalk={() => {
            soundEngine.playSceneWarpWhoosh(0.8);
            world3dRef.current?.beginSceneWarp({
              duration: 1.1,
              arcHeight: 1.9,
              fovKick: 12,
              warpPeak: 0.7,
              reducedMotion: !shakeEnabledRef.current,
            });
            const fresh = createInitialRemodelState();
            stage1SnapshotRef.current = null;
            roleSwapDoneRef.current = false;
            setRoleSwapScore(null);
            visionModeRef.current = 'low-vision';
            setVisionMode('low-vision');
            setRemodel(fresh);
            setBaselineReport(null);
            startWalkRun(fresh, false, false, 'full-300m');
          }}
          onToggleMute={() => setMuted((m) => !m)}
        />
      )}

      {screen === 'transform-cg' && (
        <TransformCgOverlay
          elapsedSec={transformCgElapsedSec}
          onComplete={startFinaleCinema}
        />
      )}

      {screen === 'finale' && (
        <FinaleCinemaOverlay
          elapsedSec={finaleElapsedSec}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onComplete={handleFinaleComplete}
        />
      )}

      {screen === 'role-swap' && (
        <RoleSwapOverlay
          state={roleSwap}
          crossingProgress={roleSwapCrossing}
          showIntro={roleSwapShowIntro}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onPick={handleRoleSwapPick}
          onAdvance={handleRoleSwapAdvance}
          onSkip={() => finishRoleSwap(null)}
        />
      )}

      {screen === 'epilogue' && (
        <EpilogueOverlay
          muted={muted}
          baselineReport={baselineReport}
          roleSwapScore={roleSwapScore}
          onToggleMute={() => setMuted((m) => !m)}
          onOpenShareModal={() => setShareModalOpen(true)}
          onRewalkManually={() => {
            soundEngine.playSceneWarpWhoosh(0.85);
            world3dRef.current?.beginSceneWarp({
              duration: 1.15,
              arcHeight: 2.1,
              fovKick: 13,
              warpPeak: 0.74,
              reducedMotion: !shakeEnabledRef.current,
            });
            startWalkRun(remodel, true, false, 'full-300m');
          }}
          onStartBlindReturn={() => {
            soundEngine.playSceneWarpWhoosh(0.88);
            world3dRef.current?.beginSceneWarp({
              duration: 1.15,
              arcHeight: 2.0,
              fovKick: 14,
              warpPeak: 0.78,
              reducedMotion: !shakeEnabledRef.current,
            });
            visionModeRef.current = 'light-perception';
            setVisionMode('light-perception');
            startWalkRun(createInitialRemodelState(), false, false, 'blind-return');
          }}
          onReplayRoleSwap={() => {
            startRoleSwap(true);
          }}
          onReplayCinema={() => {
            startFinaleCinema();
          }}
          onBackToPanorama={() => {
            soundEngine.stopFinaleWarmPad();
            soundEngine.stopSpeech();
            activeBarrierRef.current = 'bike-cluster-1';
            setActiveBarrierId('bike-cluster-1');
            world3dRef.current?.resetInspectionCamera('bike-cluster-1');
            setScreen('survey');
          }}
        />
      )}

      <ShareAndEtiquetteModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        simState={hudSnapshot}
        report={report}
        baselineReport={baselineReport}
        roleSwapScore={roleSwapScore}
      />
    </div>
  );
}

export default App;
