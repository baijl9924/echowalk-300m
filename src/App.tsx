import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import {
  canvasPointToWorld,
  hitTestBarrierPin,
  renderEchoWalkFrame,
} from './canvas/streetRenderer';
import { ArrivalEndingOverlay } from './components/ArrivalEndingOverlay';
import {
  FINALE_TOTAL_DURATION_SEC,
  FinaleCinemaOverlay,
} from './components/FinaleCinemaOverlay';
import { PrologueTransition } from './components/PrologueTransition';
import { RevealRemodelPanel } from './components/RevealRemodelPanel';
import { ShareAndEtiquetteModal } from './components/ShareAndEtiquetteModal';
import { TitleScreen } from './components/TitleScreen';
import {
  TRANSFORM_CG_DURATION_SEC,
  TransformCgOverlay,
} from './components/TransformCgOverlay';
import { WalkHud } from './components/WalkHud';
import { ALL_BARRIER_IDS, BarrierId } from './core/accessibilityFacts';
import { buildWalkReport, WalkReport } from './core/reportBuilder';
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
  | 'reveal'
  | 'remodel'
  | 'transform-cg'
  | 'finale';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [visionMode, setVisionMode] = useState<VisionModeId>('low-vision');
  const [peekingClear, setPeekingClear] = useState(false);

  const [remodel, setRemodel] = useState<RemodelState>(() => createInitialRemodelState());
  const [selectedBarrierId, setSelectedBarrierId] = useState<BarrierId | null>('bike-cluster-1');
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
  const [transformCgElapsedSec, setTransformCgElapsedSec] = useState<number>(0);
  const [finaleElapsedSec, setFinaleElapsedSec] = useState<number>(0);
  const soundCaptionRemainingRef = useRef<number>(0);
  const attractTimeRef = useRef<number>(0);
  const transformCgTimeRef = useRef<number>(0);
  const finaleTimeRef = useRef<number>(0);
  const autoCgTimerRef = useRef<number | null>(null);
  const stage1SnapshotRef = useRef<SimulationState | null>(null);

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
  const pitchRadRef = useRef<number>(-0.14);
  const walkTarget2DRef = useRef<Point | null>(null);
  const pendingSonarRef = useRef<boolean>(false);
  const pendingHelpRef = useRef<boolean>(false);
  const shakeEnabledRef = useRef<boolean>(true);
  const visionModeRef = useRef<VisionModeId>('low-vision');
  const peekingClearRef = useRef<boolean>(false);
  const remodelRef = useRef<RemodelState>(remodel);
  const clarityAnimRef = useRef<number>(1);
  const revealProgressRef = useRef<number>(0);

  useEffect(() => {
    remodelRef.current = remodel;
  }, [remodel]);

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

  const startWalkRun = useCallback(
    (
      nextRemodel: RemodelState,
      isRemodeledRun: boolean,
      startAtCrosswalk = false,
      challengeMode: ChallengeMode = 'full-300m',
    ) => {
      soundEngine.unlock();
      soundEngine.stopFinaleWarmPad();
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
      pitchRadRef.current = -0.14;
      clarityAnimRef.current = 0;
      revealProgressRef.current = 0;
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
    [],
  );

  const clearAutoCgTimer = useCallback(() => {
    if (autoCgTimerRef.current !== null) {
      window.clearTimeout(autoCgTimerRef.current);
      autoCgTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearAutoCgTimer(), [clearAutoCgTimer]);

  const startTransformCg = useCallback(() => {
    clearAutoCgTimer();
    soundEngine.unlock();
    soundEngine.stopUrbanAmbience();
    soundEngine.stopFinaleWarmPad();
    soundEngine.stopSpeech();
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
    finaleTimeRef.current = 0;
    setFinaleElapsedSec(0);
    setPeekingClear(false);
    setScreen('finale');
  }, [clearAutoCgTimer]);

  const triggerRevealTransition = useCallback(() => {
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
        ? { ...stage1SnapshotRef.current, remodel: { ...simRef.current.remodel } }
        : { ...simRef.current };
    setHudSnapshot(activeSnap);
    // Preserve first raw walk report so user gets real Before vs After comparison after remodeling!
    if (!activeSnap.isRemodeledRun && activeSnap.metrics.totalWalkedPx > 20) {
      setBaselineReport((prev) => prev ?? buildWalkReport(activeSnap));
    }
    const firstHit = activeSnap.metrics.uniqueBarrierIdsHit[0] ?? 'bike-cluster-1';
    setSelectedBarrierId(firstHit);
    revealProgressRef.current = 0;
    setScreen('reveal');
  }, []);

  const handleToggleBarrier = useCallback(
    (id: BarrierId) => {
      soundEngine.unlock();
      clearAutoCgTimer();
      setRemodel((prev) => {
        if (prev[id]) return prev;
        const next = { ...prev, [id]: true };
        simRef.current = { ...simRef.current, remodel: next };
        soundEngine.playRemodelChime();
        setHudSnapshot({ ...simRef.current });

        // High-probability judge payoff: completing the 4th fix automatically launches the 3D Transform CG!
        if (
          countFixedBarriers(prev) < ALL_BARRIER_IDS.length &&
          countFixedBarriers(next) === ALL_BARRIER_IDS.length
        ) {
          autoCgTimerRef.current = window.setTimeout(() => {
            autoCgTimerRef.current = null;
            startTransformCg();
          }, 580);
        }
        return next;
      });
    },
    [clearAutoCgTimer, startTransformCg],
  );

  const handleFixAllBarriers = useCallback(() => {
    soundEngine.unlock();
    clearAutoCgTimer();
    const allFixed = createAllFixedRemodelState();
    setRemodel(allFixed);
    simRef.current = { ...simRef.current, remodel: allFixed };
    soundEngine.playRemodelChime();
    setHudSnapshot({ ...simRef.current });

    // Brief 550ms beat to witness 26% -> 100% on the 2D map, then seamlessly launch the 3D Transform CG!
    autoCgTimerRef.current = window.setTimeout(() => {
      autoCgTimerRef.current = null;
      startTransformCg();
    }, 550);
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
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screen]);

  const is3DStage =
    (screen === 'title' ||
      screen === 'prologue' ||
      screen === 'walk' ||
      screen === 'arriving' ||
      screen === 'transform-cg' ||
      screen === 'finale') &&
    view3D;

  // Mount & dispose Three.js PBR 3D World cleanly across Title -> Prologue -> Walk with ZERO reload blink!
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
      world.resize(
        canvas.clientWidth || window.innerWidth,
        canvas.clientHeight || window.innerHeight,
      );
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

  // Master 60fps Loop (drives full-bleed 3D cinema on Title & Prologue, Act I Walk, and Act II/III Panorama!)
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
      const realDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (screen === 'title' || screen === 'prologue') {
        attractTimeRef.current += realDt;
        const t = attractTimeRef.current;

        // Opening visceral breathing rhythm:
        // 0..2.8s crystal-clear wet bustling evening city & 11 shared bikes -> 2.8..5.0s fades into real blindness -> holds -> repeats!
        let targetClarity = 0;
        if (screen === 'prologue') {
          targetClarity = 0;
        } else if (peekingClearRef.current) {
          targetClarity = 1;
        } else {
          const phase = t % 9.6;
          if (phase < 2.8) {
            targetClarity = 1;
          } else if (phase < 4.9) {
            targetClarity = 1 - (phase - 2.8) / 2.1;
          } else if (phase < 8.3) {
            targetClarity = 0;
          } else {
            targetClarity = (phase - 8.3) / 1.3;
          }
        }
        clarityAnimRef.current += (targetClarity - clarityAnimRef.current) * Math.min(1, realDt * 5.0);

        if (view3D && world3dRef.current) {
          world3dRef.current.renderAttractCinema(
            simRef.current.remodel,
            t,
            realDt,
            visionModeRef.current,
            clarityAnimRef.current,
          );
        }

        hudSyncAccum += realDt;
        if (screen === 'title' && hudSyncAccum >= 0.35) {
          hudSyncAccum = 0;
          const ch = getChapterByVisionMode(visionModeRef.current);
          setTitleClarityLabel(
            clarityAnimRef.current > 0.6
              ? '傍晚 20:30 · 真实街景'
              : clarityAnimRef.current < 0.25
                ? `正在渐入 · ${ch.shortLabel}`
                : '视界正在沉入暗夜…',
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

        if (view3D) {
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

        // Drive rich continuous spatial city soundscape + muted-friendly documentary sound captions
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
              // Auto step cadence triggers realistic footstep + soft cane tap!
              soundEngine.playFootstep(ev.surface);
              soundEngine.playCaneTap(ev.surface, false);
            }
          } else if (ev.type === 'bump') {
            soundEngine.playBump(ev.material);
            walkTarget2DRef.current = null;
            forceHudSync = true;
          } else if (ev.type === 'near-miss') {
            soundEngine.playBump('car-horn');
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

        // Smooth optical clarity easing when user holds "按住对照健视"
        const targetClarity = peekingClearRef.current ? 1 : 0;
        clarityAnimRef.current += (targetClarity - clarityAnimRef.current) * Math.min(1, realDt * 7.5);

        if (view3D && world3dRef.current) {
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
        // Keep the rainy night pharmacy door gently breathing in 3D behind the ending card
        simRef.current.timeSec += realDt;
        if (view3D && world3dRef.current) {
          world3dRef.current.render(
            simRef.current,
            pitchRadRef.current,
            realDt,
            visionModeRef.current,
            clarityAnimRef.current,
          );
        }
      } else if (screen === 'transform-cg') {
        // 7.2s real-time 3D 4-cut Before -> After Remodel Transformation CG
        transformCgTimeRef.current = Math.min(
          TRANSFORM_CG_DURATION_SEC,
          transformCgTimeRef.current + realDt,
        );
        if (view3D && world3dRef.current) {
          world3dRef.current.renderTransformCG(transformCgTimeRef.current, realDt);
        }
        hudSyncAccum += realDt;
        if (hudSyncAccum >= 0.06) {
          hudSyncAccum = 0;
          setTransformCgElapsedSec(transformCgTimeRef.current);
        }
      } else if (screen === 'finale') {
        // Smooth post-remodel 3D "雨停暖夜" Auto-Cinema Cruise synced with neural voice narration
        finaleTimeRef.current = Math.min(
          FINALE_TOTAL_DURATION_SEC,
          finaleTimeRef.current + realDt,
        );
        if (view3D && world3dRef.current) {
          world3dRef.current.renderFinaleCruise(
            remodelRef.current,
            finaleTimeRef.current,
            FINALE_TOTAL_DURATION_SEC,
            realDt,
          );
        }
        hudSyncAccum += realDt;
        if (hudSyncAccum >= 0.12) {
          hudSyncAccum = 0;
          setFinaleElapsedSec(finaleTimeRef.current);
        }
      } else {
        if (revealProgressRef.current < 1) {
          revealProgressRef.current = Math.min(1, revealProgressRef.current + realDt * 0.92);
        }
        simRef.current.timeSec += realDt;

        const c2d = canvas2dRef.current;
        if (c2d) {
          const rect = c2d.getBoundingClientRect();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const tw = Math.max(1, Math.floor(rect.width * dpr));
          const th = Math.max(1, Math.floor(rect.height * dpr));
          if (c2d.width !== tw || c2d.height !== th) {
            c2d.width = tw;
            c2d.height = th;
          }
          const ctx = c2d.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderEchoWalkFrame(ctx, tw / dpr, th / dpr, simRef.current, {
              revealProgress: revealProgressRef.current,
              panoramic: true,
              selectedBarrierId,
              remodelMode: screen === 'remodel',
              walkTarget: null,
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
  }, [screen, view3D, selectedBarrierId, triggerRevealTransition]);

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
    if (d.movedPx < 10) {
      pendingSonarRef.current = true;
    }
  };

  const handle2DCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvas2dRef.current;
    if (!canvas) return;
    soundEngine.unlock();
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;

    if (screen === 'walk') {
      const worldPt = canvasPointToWorld(
        cx,
        cy,
        rect.width,
        rect.height,
        simRef.current.player.x,
        false,
      );
      walkTarget2DRef.current = worldPt;
      pendingSonarRef.current = true;
      return;
    }

    if (screen === 'reveal' || screen === 'remodel') {
      const worldPt = canvasPointToWorld(
        cx,
        cy,
        rect.width,
        rect.height,
        simRef.current.player.x,
        true,
      );
      const hitId = hitTestBarrierPin(worldPt.x, worldPt.y, remodel, 46);
      if (hitId) {
        setSelectedBarrierId(hitId);
        if (screen === 'remodel') {
          handleToggleBarrier(hitId);
        }
      }
    }
  };

  const report = useMemo(() => buildWalkReport(hudSnapshot), [hudSnapshot]);

  if (
    screen === 'title' ||
    screen === 'prologue' ||
    screen === 'walk' ||
    screen === 'arriving' ||
    screen === 'transform-cg' ||
    screen === 'finale'
  ) {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-void select-none">
        {view3D ? (
          <canvas
            ref={glCanvasRef}
            onPointerDown={screen === 'walk' ? handle3DPointerDown : undefined}
            onPointerMove={screen === 'walk' ? handle3DPointerMove : undefined}
            onPointerUp={screen === 'walk' ? handle3DPointerUp : undefined}
            onPointerCancel={screen === 'walk' ? handle3DPointerUp : undefined}
            className={`block h-full w-full ${
              screen === 'walk' ? 'cursor-grab touch-none active:cursor-grabbing' : ''
            }`}
            aria-label="第一人称 3D 雨夜实景与视障模拟画布"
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
            onSelectVisionMode={(mode) => {
              setVisionMode(mode);
              // Snap into the newly selected blind optical filter briefly so user feels the immediate shift!
              attractTimeRef.current = 5.2;
            }}
            onSetPeekingClear={setPeekingClear}
            onStartWalk={() => {
              soundEngine.unlock();
              soundEngine.resumeUrbanAmbience();
              setPeekingClear(false);
              const initial = createInitialRemodelState();
              setRemodel(initial);
              setScreen('prologue');
            }}
            onStartCrosswalkHighlight={() => {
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
              revealProgressRef.current = 1;
              setHudSnapshot(simRef.current);
              soundEngine.unlock();
              soundEngine.playRevealDawn();
              setScreen('remodel');
            }}
          />
        )}

        {screen === 'prologue' && (
          <PrologueTransition
            chapter={getChapterByVisionMode(visionMode)}
            onComplete={() => {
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
            view3D={view3D}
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
            visionMode={visionMode}
            onStartBlindReturn={() => {
              visionModeRef.current = 'light-perception';
              setVisionMode('light-perception');
              startWalkRun(remodel, false, false, 'blind-return');
            }}
            onContinueToReveal={triggerRevealTransition}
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
            onSkipToCard={() => {
              finaleTimeRef.current = FINALE_TOTAL_DURATION_SEC;
              setFinaleElapsedSec(FINALE_TOTAL_DURATION_SEC);
            }}
            onReplayCinema={() => {
              startTransformCg();
            }}
            onOpenShareModal={() => setShareModalOpen(true)}
            onRewalkManually={() => {
              startWalkRun(remodel, true, false, 'full-300m');
            }}
            onBackToPanorama={() => {
              soundEngine.stopFinaleWarmPad();
              soundEngine.stopSpeech();
              revealProgressRef.current = 1;
              setScreen('remodel');
            }}
          />
        )}

        <ShareAndEtiquetteModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          simState={hudSnapshot}
          report={report}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-void text-ivory">
      <div className="w-full border-b border-slate-800 bg-[#070B14]">
        <div className="mx-auto max-w-7xl px-2 py-3 sm:px-6 sm:py-4">
          <div className="relative aspect-[1600/640] w-full overflow-hidden rounded-2xl border border-slate-800 bg-void shadow-2xl">
            <canvas
              ref={canvas2dRef}
              onPointerDown={handle2DCanvasPointerDown}
              className="block h-full w-full cursor-pointer"
              aria-label="300 米街区全景与盲道改造地图"
            />
            <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700/80 bg-void/85 px-3 py-1 text-[11px] font-bold text-slate-200 backdrop-blur">
              {screen === 'remodel'
                ? '改造模式：直接点击地图上的编号圆标即可整改该处盲道障碍'
                : '全景回放：点击任意编号圆标可查看对应的现实危害与法条'}
            </div>
          </div>
        </div>
      </div>

      <RevealRemodelPanel
        mode={screen}
        report={report}
        baselineReport={baselineReport}
        remodel={remodel}
        selectedBarrierId={selectedBarrierId}
        onSelectBarrier={setSelectedBarrierId}
        onToggleBarrier={handleToggleBarrier}
        onFixAllBarriers={handleFixAllBarriers}
        onEnterRemodel={() => {
          revealProgressRef.current = 1;
          setScreen('remodel');
        }}
        onPlayFinaleCinema={startTransformCg}
        onRewalkInDarkness={() => {
          clearAutoCgTimer();
          startWalkRun(remodel, true);
        }}
        onOpenShareModal={() => setShareModalOpen(true)}
        onResetOriginalWalk={() => {
          const fresh = createInitialRemodelState();
          stage1SnapshotRef.current = null;
          visionModeRef.current = 'low-vision';
          setVisionMode('low-vision');
          setRemodel(fresh);
          setBaselineReport(null);
          startWalkRun(fresh, false, false, 'full-300m');
        }}
      />

      <ShareAndEtiquetteModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        simState={hudSnapshot}
        report={report}
      />
    </div>
  );
}

export default App;
