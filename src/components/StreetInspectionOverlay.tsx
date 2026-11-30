import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Construction,
  Download,
  Film,
  Map as MapIcon,
  Moon,
  RotateCcw,
  Scale,
  ShieldCheck,
  Signpost,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  canvasPointToWorld,
  hitTestBarrierPin,
  renderEchoWalkFrame,
} from '../canvas/streetRenderer';
import { ALL_BARRIER_IDS, BARRIER_CATALOG, BarrierId } from '../core/accessibilityFacts';
import { WalkReport } from '../core/reportBuilder';
import { SimulationState } from '../core/simulation';
import {
  BARRIER_PIN_POSITIONS,
  computeAccessibilityConnectivity,
  countFixedBarriers,
  RemodelState,
  WORLD_CONFIG,
} from '../core/streetMap';

interface StreetInspectionOverlayProps {
  simState: SimulationState;
  report: WalkReport;
  baselineReport: WalkReport | null;
  remodel: RemodelState;
  activeBarrierId: BarrierId;
  webglAvailable: boolean;
  muted: boolean;
  onSelectBarrier: (id: BarrierId) => void;
  onRemodelBarrier: (id: BarrierId) => void;
  onFixAllBarriers: () => void;
  onPlayFinaleCinema: () => void;
  onRewalkInDarkness: () => void;
  onOpenShareModal: () => void;
  onResetOriginalWalk: () => void;
  onToggleMute: () => void;
}

function getBarrierMeterMark(id: BarrierId): number {
  const x = BARRIER_PIN_POSITIONS[id].x;
  return Math.max(10, Math.round((x - WORLD_CONFIG.START_POS.x) / WORLD_CONFIG.PIXELS_PER_METER));
}

function BarrierIcon({ id, className }: { id: BarrierId; className?: string }) {
  switch (id) {
    case 'bike-cluster-1':
      return <Bike className={className} aria-hidden="true" />;
    case 'dead-end-pole':
      return <Signpost className={className} aria-hidden="true" />;
    case 'silent-crosswalk':
      return <Volume2 className={className} aria-hidden="true" />;
    case 'construction-fence':
      return <Construction className={className} aria-hidden="true" />;
  }
}

/**
 * Full-screen cinematic Street-Level Inspection & Live Remodel HUD.
 * Floats transparently over the persistent 100vw x 100vh 3D street world so the visual language
 * matches Walk, Finale, and Role-Swap seamlessly — no scrolling dashboard or WebGL remount.
 */
export function StreetInspectionOverlay({
  simState,
  report,
  baselineReport,
  remodel,
  activeBarrierId,
  webglAvailable,
  muted,
  onSelectBarrier,
  onRemodelBarrier,
  onFixAllBarriers,
  onPlayFinaleCinema,
  onRewalkInDarkness,
  onOpenShareModal,
  onResetOriginalWalk,
  onToggleMute,
}: StreetInspectionOverlayProps) {
  const [mapModalOpen, setMapModalOpen] = useState(!webglAvailable);
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const connectivity = computeAccessibilityConnectivity(remodel);
  const fixedCount = countFixedBarriers(remodel);
  const allFixed = fixedCount === ALL_BARRIER_IDS.length;
  const activeIdx = Math.max(0, ALL_BARRIER_IDS.indexOf(activeBarrierId));
  const meta = BARRIER_CATALOG[activeBarrierId];
  const fixed = remodel[activeBarrierId];
  const hitThis = report.uniqueBarriersHit.includes(activeBarrierId);
  const meters = getBarrierMeterMark(activeBarrierId);
  const hasWalkData = report.actualMeters > 5;
  const showBeforeAfter = Boolean(
    report.isRemodeledRun && baselineReport && !baselineReport.isRemodeledRun,
  );

  const nextUnfixedId =
    ALL_BARRIER_IDS.find((id, i) => i > activeIdx && !remodel[id]) ??
    ALL_BARRIER_IDS.find((id) => !remodel[id]) ??
    null;

  // Keyboard navigation: Left/Right switch stations, Enter/Space remodel or advance
  useEffect(() => {
    if (mapModalOpen) {
      const onEsc = (e: KeyboardEvent) => {
        if (e.code === 'Escape' && webglAvailable) setMapModalOpen(false);
      };
      window.addEventListener('keydown', onEsc);
      return () => window.removeEventListener('keydown', onEsc);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const prev = ALL_BARRIER_IDS[(activeIdx + ALL_BARRIER_IDS.length - 1) % ALL_BARRIER_IDS.length];
        onSelectBarrier(prev);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        const next = ALL_BARRIER_IDS[(activeIdx + 1) % ALL_BARRIER_IDS.length];
        onSelectBarrier(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapModalOpen, webglAvailable, activeIdx, onSelectBarrier]);

  // Draw crisp 2D panoramic blueprint whenever the 2D Trajectory Modal is open
  useEffect(() => {
    if (!mapModalOpen) return;
    const draw = () => {
      const c2d = mapCanvasRef.current;
      if (!c2d) return;
      const rect = c2d.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c2d.width = Math.max(1, Math.floor(rect.width * dpr));
      c2d.height = Math.max(1, Math.floor(rect.height * dpr));
      const ctx = c2d.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderEchoWalkFrame(ctx, rect.width, rect.height, simState, {
        revealProgress: 1,
        panoramic: true,
        selectedBarrierId: activeBarrierId,
        remodelMode: true,
        walkTarget: null,
      });
    };
    const raf = requestAnimationFrame(draw);
    window.addEventListener('resize', draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', draw);
    };
  }, [mapModalOpen, simState, remodel, activeBarrierId]);

  const handle2DPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c2d = mapCanvasRef.current;
    if (!c2d) return;
    const rect = c2d.getBoundingClientRect();
    const worldPt = canvasPointToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      simState.player.x,
      true,
    );
    const hitId = hitTestBarrierPin(worldPt.x, worldPt.y, remodel, 48);
    if (hitId) {
      onSelectBarrier(hitId);
      if (!remodel[hitId]) {
        onRemodelBarrier(hitId);
      }
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-4 pt-4 pb-6 sm:px-8 sm:pt-6 sm:pb-8 select-none">
      {/* Subtle cinematic top/bottom edge scrim keeping the HDR rainy 3D world breathing */}
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#02050a]/60 via-transparent to-[#02050a]/85"
        aria-hidden="true"
      />

      {/* Top Hairline Gallery Telemetry & Utility Bar */}
      <header className="relative z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto space-y-1.5 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          <div className="flex flex-wrap items-center gap-3 text-xs tracking-[0.14em] text-[#faf4e8]">
            <span className="tactile-stripe-bar h-1.5 w-6" aria-hidden="true" />
            <span className="font-art-serif font-semibold">街头逐点勘察与整改</span>
            <span className="text-white/25">|</span>
            <span
              className={`tabular-nums-strict font-mono text-[11px] ${
                allFixed ? 'text-[#38c98a]' : 'text-[#f4b83a]'
              }`}
            >
              连通度 {connectivity}%
            </span>
            <span className="flex items-center gap-1.5" aria-hidden="true">
              {ALL_BARRIER_IDS.map((bid) => (
                <span
                  key={bid}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    remodel[bid]
                      ? 'bg-[#38c98a] shadow-[0_0_6px_#38c98a]'
                      : bid === activeBarrierId
                        ? 'bg-[#f4b83a] shadow-[0_0_6px_#f4b83a]'
                        : 'bg-[#ef5350]/80'
                  }`}
                />
              ))}
            </span>
          </div>

          {hasWalkData && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tracking-wide text-slate-300/90">
              {showBeforeAfter && baselineReport ? (
                <>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#38c98a]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    改造对照
                  </span>
                  <span className="tabular-nums-strict font-mono">
                    磕绊 <span className="text-[#fca5a5]">{baselineReport.totalBumps}</span> →{' '}
                    <strong className="text-[#38c98a]">{report.totalBumps} 次</strong>
                  </span>
                  <span className="tabular-nums-strict font-mono">
                    脱离盲道 <span className="text-[#f4b83a]">{baselineReport.offTactilePercent}%</span> →{' '}
                    <strong className="text-[#38c98a]">{report.offTactilePercent}%</strong>
                  </span>
                </>
              ) : (
                <>
                  <span className="tabular-nums-strict font-mono">
                    实走 <strong className="text-[#8ceaf2]">{report.actualMeters}m</strong>{' '}
                    <span className="text-slate-400">({report.detourRatio}×)</span>
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="tabular-nums-strict font-mono">
                    磕绊{' '}
                    <strong className={report.totalBumps > 0 ? 'text-[#fca5a5]' : 'text-[#38c98a]'}>
                      {report.totalBumps} 次
                    </strong>
                  </span>
                  <span className="hidden text-white/20 sm:inline">·</span>
                  <span className="hidden tabular-nums-strict font-mono sm:inline">
                    脱离盲道 <strong className="text-[#f4b83a]">{report.offTactilePercent}%</strong>
                  </span>
                  {report.helpRequests > 0 && (
                    <>
                      <span className="hidden text-white/20 md:inline">·</span>
                      <span className="hidden tabular-nums-strict font-mono md:inline">
                        路人相助 <strong className="text-[#38c98a]">{report.helpRequests} 次</strong>
                      </span>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Hairline Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMapModalOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-white/20 bg-black/40 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#f4dfb0] backdrop-blur-md transition-colors hover:border-[#f4b83a]/70 hover:text-white"
          >
            <MapIcon className="h-3.5 w-3.5 text-[#3cd3e0]" aria-hidden="true" />
            <span>{hasWalkData ? '2D 轨迹复盘' : '2D 全景图'}</span>
          </button>

          {!allFixed && (
            <button
              type="button"
              onClick={onFixAllBarriers}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-[#38c98a]/65 bg-[#38c98a]/15 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#6ee7b7] backdrop-blur-md transition-colors hover:bg-[#38c98a] hover:text-[#04070d]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>一键全改</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/40 text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#f4b83a]" />
            )}
          </button>
        </div>
      </header>

      {/* Bottom Hairline Exhibition Inspection Dock (slim, sharp architectural edges — zero chunky dashboard box!) */}
      <footer className="relative z-10 mx-auto w-full max-w-2xl">
        {/* 4 Architectural Underline Station Tabs on crisp translucent midnight ink strip (high contrast over wet reflections) */}
        <div
          className="pointer-events-auto flex items-end gap-5 overflow-x-auto overflow-y-hidden border-x border-t border-white/15 bg-[#040810]/85 px-5 pt-2.5 backdrop-blur-md"
          role="tablist"
          aria-label="4 处盲道痛点"
        >
          {ALL_BARRIER_IDS.map((id, idx) => {
            const isAct = id === activeBarrierId;
            const isFx = remodel[id];
            const isHit = report.uniqueBarriersHit.includes(id);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isAct}
                onClick={() => onSelectBarrier(id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap pb-2.5 text-[11px] font-semibold tracking-wider transition-colors sm:text-xs ${
                  isAct
                    ? isFx
                      ? 'text-[#6ee7b7]'
                      : 'text-[#faf4e8]'
                    : isFx
                      ? 'text-[#38c98a]/80 hover:text-[#6ee7b7]'
                      : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className={`font-mono text-[10px] font-bold ${
                    isFx
                      ? 'text-[#38c98a]'
                      : isAct
                        ? 'text-[#f4b83a]'
                        : isHit
                          ? 'text-[#fca5a5]'
                          : 'text-slate-500'
                  }`}
                >
                  {isFx ? '✓' : `0${idx + 1}`}
                </span>
                <span className="hidden sm:inline">{BARRIER_CATALOG[id].shortTag}</span>
                <span className="sm:hidden">#{idx + 1}</span>
                {isAct && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 -bottom-px h-[2px] ${
                      isFx ? 'bg-[#38c98a]' : 'bg-[#f4b83a]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Sleek Translucent Exhibition Caption Strip */}
        <section
          key={activeBarrierId}
          className={`pointer-events-auto border border-white/15 bg-[#040810]/90 px-5 py-4 backdrop-blur-md transition-colors duration-300 ${
            fixed ? 'border-b-[#38c98a]/45' : 'border-b-[#f4b83a]/35'
          }`}
          aria-labelledby="inspect-station-title"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold tracking-wider ${
                  fixed
                    ? 'text-[#38c98a]'
                    : hitThis
                      ? 'text-[#fca5a5]'
                      : 'text-[#f4b83a]'
                }`}
              >
                {fixed ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    已合规整改
                  </>
                ) : hitThis ? (
                  <>
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    刚才撞到
                  </>
                ) : (
                  <>
                    <BarrierIcon id={activeBarrierId} className="h-3.5 w-3.5" />
                    0{activeIdx + 1} / 04
                  </>
                )}
              </span>

              <h2
                id="inspect-station-title"
                className="font-art-serif text-base font-bold tracking-wide text-[#faf4e8] sm:text-xl"
              >
                {meta.title}
              </h2>

              <span className="font-mono text-[11px] text-[#e6c785]/85">约 {meters}m</span>
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-300/85">
              <Scale className="h-3 w-3 text-[#f4b83a]" aria-hidden="true" />
              <span>{meta.lawReference}</span>
            </span>
          </div>

          <p
            className={`mt-2 text-xs leading-relaxed sm:text-sm ${
              fixed ? 'text-emerald-100/95' : 'text-[#e3d8c4]/90'
            }`}
          >
            {fixed ? meta.remodelResultNote : meta.realityNote}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {!fixed ? (
                <button
                  type="button"
                  onClick={() => onRemodelBarrier(activeBarrierId)}
                  className="inline-flex min-h-[42px] items-center gap-2 bg-[#f4b83a] px-5 py-2 text-xs font-extrabold tracking-wider text-[#05080f] shadow-[0_0_24px_rgba(244,184,58,0.28)] transition-all hover:bg-[#fcd26d] active:scale-[0.98] sm:text-sm"
                >
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                  <span>整改：{meta.remodelActionLabel}</span>
                </button>
              ) : allFixed ? (
                <>
                  <button
                    type="button"
                    onClick={onPlayFinaleCinema}
                    className="inline-flex min-h-[42px] items-center gap-2 bg-[#38c98a] px-5 py-2 text-xs font-extrabold tracking-wider text-[#04070d] shadow-[0_0_24px_rgba(56,201,138,0.3)] transition-all hover:bg-[#6ee7b7] sm:text-sm"
                  >
                    <Film className="h-4 w-4" aria-hidden="true" />
                    <span>进入「雨停暖夜」实景</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onRewalkInDarkness}
                    className="inline-flex min-h-[42px] items-center gap-1.5 border border-[#38c98a]/50 bg-[#38c98a]/10 px-3.5 py-2 text-xs font-semibold tracking-wider text-[#6ee7b7] hover:bg-[#38c98a] hover:text-[#04070d]"
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>重走对照</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => nextUnfixedId && onSelectBarrier(nextUnfixedId)}
                  className="inline-flex min-h-[42px] items-center gap-2 bg-[#38c98a] px-5 py-2 text-xs font-extrabold tracking-wider text-[#04070d] hover:bg-[#6ee7b7] sm:text-sm"
                >
                  <span>前往下一处障碍</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="上一处站点"
                onClick={() => {
                  const prev =
                    ALL_BARRIER_IDS[(activeIdx + ALL_BARRIER_IDS.length - 1) % ALL_BARRIER_IDS.length];
                  onSelectBarrier(prev);
                }}
                className="flex h-9 w-9 items-center justify-center border border-white/15 bg-black/40 text-slate-300 transition-colors hover:border-[#f4b83a]/70 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="下一处站点"
                onClick={() => {
                  const next = ALL_BARRIER_IDS[(activeIdx + 1) % ALL_BARRIER_IDS.length];
                  onSelectBarrier(next);
                }}
                className="flex h-9 w-9 items-center justify-center border border-white/15 bg-black/40 text-slate-300 transition-colors hover:border-[#f4b83a]/70 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </footer>

      {/* Sleek 2D Panoramic Trajectory & Measured Metrics Modal */}
      {mapModalOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-modal-title"
          onClick={() => webglAvailable && setMapModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#c8a258]/35 bg-[#080d16] p-4 text-ivory shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 id="map-modal-title" className="font-art-serif text-lg font-bold text-[#f6efe0]">
                  300 米全景轨迹与无障碍勘察蓝图
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  青色为盲道内行走，红色为被迫绕离轨迹；点击地图上的编号可直接整改对应障碍
                </p>
              </div>
              {webglAvailable && (
                <button
                  type="button"
                  onClick={() => setMapModalOpen(false)}
                  aria-label="返回 3D 街头现场"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="mt-4 aspect-[1600/640] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#050810]">
              <canvas
                ref={mapCanvasRef}
                onPointerDown={handle2DPointerDown}
                className="block h-full w-full cursor-pointer"
                aria-label="300 米街区全景与盲道改造 2D 蓝图"
              />
            </div>

            {hasWalkData && (
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#0c1320] p-3">
                  <p className="text-[11px] text-slate-400">实际行走 / 直线基准</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-sonar">
                    {report.actualMeters}m{' '}
                    <span className="text-xs font-semibold opacity-80">({report.detourRatio}×)</span>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0c1320] p-3">
                  <p className="text-[11px] text-slate-400">真实碰撞障碍</p>
                  <p
                    className={`mt-1 font-mono text-lg font-extrabold ${
                      report.totalBumps > 0 ? 'text-hazard' : 'text-clear'
                    }`}
                  >
                    {report.totalBumps} 次
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0c1320] p-3">
                  <p className="text-[11px] text-slate-400">被迫脱离盲道</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-tactile">
                    {report.offTactilePercent}%
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0c1320] p-3">
                  <p className="text-[11px] text-slate-400">求助 / 耗时</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-[#f4ecdd]">
                    {report.helpRequests} 次 · {report.elapsedSec}s
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (webglAvailable) setMapModalOpen(false);
                    onOpenShareModal();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-tactile px-4 py-2 text-xs font-extrabold text-void hover:bg-amber-300"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>分享卡 &amp; 助盲三件事</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (webglAvailable) setMapModalOpen(false);
                    onResetOriginalWalk();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:border-tactile hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>重走原始 300m</span>
                </button>
              </div>
              {webglAvailable && (
                <button
                  type="button"
                  onClick={() => setMapModalOpen(false)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-clear/45 bg-clear/10 px-4 py-2 text-xs font-bold text-clear hover:bg-clear hover:text-void"
                >
                  返回 3D 街头现场
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
