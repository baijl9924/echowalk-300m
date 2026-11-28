import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import {
  canvasPointToWorld,
  hitTestBarrierPin,
  renderEchoWalkFrame,
} from './canvas/streetRenderer';
import { Action12345Modal } from './components/Action12345Modal';
import { RevealRemodelPanel } from './components/RevealRemodelPanel';
import { TitleScreen } from './components/TitleScreen';
import { WalkHud } from './components/WalkHud';
import { BarrierId } from './core/accessibilityFacts';
import { buildWalkReport } from './core/reportBuilder';
import {
  createSimulationState,
  SimulationState,
  stepSimulation,
} from './core/simulation';
import {
  createAllFixedRemodelState,
  createInitialRemodelState,
  Point,
  RemodelState,
} from './core/streetMap';

type ScreenMode = 'title' | 'walk' | 'reveal' | 'remodel';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [remodel, setRemodel] = useState<RemodelState>(() => createInitialRemodelState());
  const [selectedBarrierId, setSelectedBarrierId] = useState<BarrierId | null>('bike-cluster-1');
  const [actionModalOpen, setActionModalOpen] = useState(false);

  const [muted, setMuted] = useState(false);
  const [shakeEnabled, setShakeEnabled] = useState(true);

  // Mutable 60fps simulation engine ref + throttled HUD snapshot for React (zero React re-render lag!)
  const simRef = useRef<SimulationState>(createSimulationState(createInitialRemodelState(), false));
  const [hudSnapshot, setHudSnapshot] = useState<SimulationState>(() => simRef.current);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const padDirRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const walkTargetRef = useRef<Point | null>(null);
  const pendingSonarRef = useRef<boolean>(false);
  const shakeEnabledRef = useRef<boolean>(true);
  const revealProgressRef = useRef<number>(0);

  useEffect(() => {
    shakeEnabledRef.current = shakeEnabled;
  }, [shakeEnabled]);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  const startWalkRun = useCallback((nextRemodel: RemodelState, isRemodeledRun: boolean) => {
    soundEngine.unlock();
    const fresh = createSimulationState(nextRemodel, isRemodeledRun);
    simRef.current = fresh;
    walkTargetRef.current = null;
    pendingSonarRef.current = false;
    revealProgressRef.current = 0;
    setHudSnapshot(fresh);
    setScreen('walk');
    soundEngine.playCaneTap('tactile-dot', true);
  }, []);

  const triggerRevealTransition = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playRevealDawn();
    walkTargetRef.current = null;
    setHudSnapshot({ ...simRef.current });
    const firstHit = simRef.current.metrics.uniqueBarrierIdsHit[0] ?? 'bike-cluster-1';
    setSelectedBarrierId(firstHit);
    setScreen('reveal');
  }, []);

  const handleToggleBarrier = useCallback((id: BarrierId) => {
    soundEngine.unlock();
    setRemodel((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      simRef.current = { ...simRef.current, remodel: next };
      if (next[id]) soundEngine.playRemodelChime();
      setHudSnapshot({ ...simRef.current });
      return next;
    });
  }, []);

  const handleFixAllBarriers = useCallback(() => {
    soundEngine.unlock();
    const allFixed = createAllFixedRemodelState();
    setRemodel(allFixed);
    simRef.current = { ...simRef.current, remodel: allFixed };
    soundEngine.playRemodelChime();
    setHudSnapshot({ ...simRef.current });
  }, []);

  // Keyboard controls during Walk mode (ignore key-repeat on Spacebar!)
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
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
        soundEngine.unlock();
        walkTargetRef.current = null; // Manual keyboard overrides click waypoint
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

  // Main 60fps Canvas Loop (runs in walk, reveal & remodel screens)
  useEffect(() => {
    if (screen === 'title') return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const frame = (now: number) => {
      const realDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        resizeCanvas();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cssW = canvas.width / dpr;
        const cssH = canvas.height / dpr;
        const ctx = canvas.getContext('2d');

        if (screen === 'walk') {
          // Build current frame input vector
          const keys = keysRef.current;
          let mx = padDirRef.current.x;
          let my = padDirRef.current.y;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

          // Clear tap waypoint once reached
          if (walkTargetRef.current) {
            const d = Math.hypot(
              walkTargetRef.current.x - simRef.current.player.x,
              walkTargetRef.current.y - simRef.current.player.y,
            );
            if (d < 14) walkTargetRef.current = null;
          }

          const triggerSonar = pendingSonarRef.current;
          pendingSonarRef.current = false;

          const { state: nextState, events } = stepSimulation(
            simRef.current,
            {
              moveX: mx,
              moveY: my,
              walkTarget: walkTargetRef.current,
              triggerSonar,
              shakeStrength: shakeEnabledRef.current ? 1 : 0,
            },
            realDt,
          );
          simRef.current = nextState;

          // Dispatch Event-Driven Audio & Arrival Transition!
          let forceHudSync = false;
          for (const ev of events) {
            if (ev.type === 'sonar') {
              soundEngine.playCaneTap(ev.surface, ev.manual);
              if (ev.manual) forceHudSync = true;
            } else if (ev.type === 'bump') {
              soundEngine.playBump(ev.material);
              walkTargetRef.current = null; // Stop walking into obstacle on impact!
              forceHudSync = true;
            } else if (ev.type === 'near-miss') {
              soundEngine.playBump('car-horn');
              walkTargetRef.current = null;
              forceHudSync = true;
            } else if (ev.type === 'crosswalk-chirp') {
              soundEngine.playCrosswalkChirp();
            } else if (ev.type === 'car-pass') {
              soundEngine.playCarWhoosh(ev.pan);
            } else if (ev.type === 'arrived') {
              triggerRevealTransition();
              forceHudSync = true;
            }
          }

          hudSyncAccum += realDt;
          if (forceHudSync || hudSyncAccum >= 0.12) {
            hudSyncAccum = 0;
            setHudSnapshot(nextState);
          }

          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderEchoWalkFrame(ctx, cssW, cssH, nextState, {
              revealProgress: 0,
              panoramic: false,
              selectedBarrierId: null,
              remodelMode: false,
              walkTarget: walkTargetRef.current,
            });
          }
        } else {
          // Reveal / Remodel panoramic animated dawn light-wipe (0 -> 1 over ~1.15s)
          if (revealProgressRef.current < 1) {
            revealProgressRef.current = Math.min(1, revealProgressRef.current + realDt * 0.92);
          }
          // Gentle time increment for pulsing remodel pins & crosswalk speaker halo
          simRef.current.timeSec += realDt;

          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderEchoWalkFrame(ctx, cssW, cssH, simRef.current, {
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
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [screen, selectedBarrierId, triggerRevealTransition]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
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
      walkTargetRef.current = worldPt;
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

  if (screen === 'title') {
    return (
      <TitleScreen
        onStartWalk={() => {
          const initial = createInitialRemodelState();
          setRemodel(initial);
          startWalkRun(initial, false);
        }}
        onSkipToReveal={() => {
          const initial = createInitialRemodelState();
          setRemodel(initial);
          simRef.current = createSimulationState(initial, false);
          revealProgressRef.current = 0;
          setHudSnapshot(simRef.current);
          soundEngine.unlock();
          soundEngine.playRevealDawn();
          setScreen('reveal');
        }}
      />
    );
  }

  if (screen === 'walk') {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-void select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          className="block h-full w-full cursor-crosshair touch-none"
          aria-label="盲杖声呐黑屏探索画布"
        />
        <WalkHud
          simState={hudSnapshot}
          muted={muted}
          shakeEnabled={shakeEnabled}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleShake={() => setShakeEnabled((s) => !s)}
          onTriggerSonar={() => {
            soundEngine.unlock();
            pendingSonarRef.current = true;
          }}
          onTriggerReveal={triggerRevealTransition}
          onPadDirection={(dx, dy) => {
            soundEngine.unlock();
            walkTargetRef.current = null;
            padDirRef.current = { x: dx, y: dy };
          }}
        />
      </div>
    );
  }

  // Reveal & Remodel panoramic theater screen
  return (
    <div className="min-h-screen w-full bg-void text-ivory">
      {/* Full-width Panoramic Street Canvas */}
      <div className="w-full border-b border-slate-800 bg-[#070B14]">
        <div className="mx-auto max-w-7xl px-2 py-3 sm:px-6 sm:py-4">
          <div className="relative aspect-[1600/640] w-full overflow-hidden rounded-2xl border border-slate-800 bg-void shadow-2xl">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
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

      {/* Verdict Metrics, Barrier Inspector & Remodel Controls */}
      <RevealRemodelPanel
        mode={screen}
        report={report}
        remodel={remodel}
        selectedBarrierId={selectedBarrierId}
        onSelectBarrier={setSelectedBarrierId}
        onToggleBarrier={handleToggleBarrier}
        onFixAllBarriers={handleFixAllBarriers}
        onEnterRemodel={() => {
          revealProgressRef.current = 1;
          setScreen('remodel');
        }}
        onRewalkInDarkness={() => startWalkRun(remodel, true)}
        onOpenActionModal={() => setActionModalOpen(true)}
        onResetOriginalWalk={() => {
          const fresh = createInitialRemodelState();
          setRemodel(fresh);
          startWalkRun(fresh, false);
        }}
      />

      <Action12345Modal
        open={actionModalOpen}
        onClose={() => setActionModalOpen(false)}
        simState={hudSnapshot}
        report={report}
      />
    </div>
  );
}

export default App;
