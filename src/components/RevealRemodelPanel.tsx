import {
  ArrowRight,
  CheckCircle2,
  Download,
  Film,
  Hammer,
  HeartHandshake,
  Lock,
  Moon,
  RotateCcw,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { ALL_BARRIER_IDS, BARRIER_CATALOG, BarrierId } from '../core/accessibilityFacts';
import { WalkReport } from '../core/reportBuilder';
import {
  computeAccessibilityConnectivity,
  countFixedBarriers,
  RemodelState,
} from '../core/streetMap';

interface RevealRemodelPanelProps {
  mode: 'reveal' | 'remodel';
  report: WalkReport;
  baselineReport: WalkReport | null;
  remodel: RemodelState;
  selectedBarrierId: BarrierId | null;
  onSelectBarrier: (id: BarrierId) => void;
  onToggleBarrier: (id: BarrierId) => void;
  onFixAllBarriers: () => void;
  onEnterRemodel: () => void;
  onPlayFinaleCinema: () => void;
  onRewalkInDarkness: () => void;
  onOpenShareModal: () => void;
  onResetOriginalWalk: () => void;
}

export function RevealRemodelPanel({
  mode,
  report,
  baselineReport,
  remodel,
  selectedBarrierId,
  onSelectBarrier,
  onToggleBarrier,
  onFixAllBarriers,
  onEnterRemodel,
  onPlayFinaleCinema,
  onRewalkInDarkness,
  onOpenShareModal,
  onResetOriginalWalk,
}: RevealRemodelPanelProps) {
  const connectivity = computeAccessibilityConnectivity(remodel);
  const fixedCount = countFixedBarriers(remodel);
  const activeMeta = selectedBarrierId ? BARRIER_CATALOG[selectedBarrierId] : null;
  const showBeforeAfter = Boolean(
    mode === 'reveal' && report.isRemodeledRun && baselineReport && !baselineReport.isRemodeledRun,
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 pb-8 pt-4 sm:px-6">
      {/* Top Verdict + Metrics Bar */}
      <section className="rounded-2xl border border-slate-800 bg-[#0B111E] p-5 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            {mode === 'remodel' ? (
              <>
                <div className="flex items-center gap-2 text-xs font-bold text-clear">
                  <Wrench className="h-4 w-4" />
                  亲手改造这 300 米街区 · 点击地图编号或下方卡片即可修复
                </div>
                <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                  街区无障碍连通度：
                  <span className="ml-1 font-mono text-tactile">{connectivity}%</span>
                  <span className="ml-2 text-sm font-semibold text-slate-400">
                    （已整改 {fixedCount} / {ALL_BARRIER_IDS.length} 处障碍）
                  </span>
                </h2>
                <p className="text-sm text-slate-300">
                  点下方 4 处痛点逐一整改，或点一键整改——4 处修完后自动播放{' '}
                  <strong className="text-tactile">3D 实景变身 CG</strong> 与「雨停暖夜」巡游终章。
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-bold text-tactile">
                  <span>全景轨迹回放 · 青线为盲道行走轨迹，红线为被迫绕离轨迹</span>
                </div>
                <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                  {report.headline}
                </h2>
                <p className="text-sm text-slate-300">{report.subline}</p>
              </>
            )}
          </div>

          {/* Primary Action Cluster (Zero bureaucratic 12345 reporting!) */}
          <div className="flex flex-wrap items-center gap-2.5">
            {mode === 'reveal' ? (
              <>
                {fixedCount === ALL_BARRIER_IDS.length ? (
                  <button
                    type="button"
                    onClick={onPlayFinaleCinema}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-clear px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_24px_rgba(56,201,138,0.38)] transition-all hover:bg-emerald-300"
                  >
                    <Film className="h-4 w-4" />
                    重播 3D 整治变身 &amp; 暖夜终章
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onEnterRemodel}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_24px_rgba(244,184,58,0.34)] transition-all hover:bg-amber-300"
                  >
                    <Hammer className="h-4 w-4" />
                    亲手改造这条街 · 看 3D 变身 CG
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenShareModal}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-sonar/60 bg-sonar/15 px-4 py-2.5 text-sm font-bold text-sonar hover:bg-sonar hover:text-void"
                >
                  <HeartHandshake className="h-4 w-4" />
                  战报海报 &amp; 助盲 3 件事
                </button>
              </>
            ) : (
              <>
                {fixedCount < ALL_BARRIER_IDS.length && (
                  <button
                    type="button"
                    onClick={onFixAllBarriers}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_24px_rgba(244,184,58,0.34)] hover:bg-amber-300"
                  >
                    <Sparkles className="h-4 w-4" />
                    一键全部合规整改（立即看 3D 变身 CG）
                  </button>
                )}
                <button
                  type="button"
                  disabled={fixedCount < ALL_BARRIER_IDS.length}
                  onClick={onPlayFinaleCinema}
                  className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold transition-all ${
                    fixedCount === ALL_BARRIER_IDS.length
                      ? 'bg-clear text-void shadow-[0_0_24px_rgba(56,201,138,0.38)] hover:bg-emerald-300'
                      : 'cursor-not-allowed border border-slate-700/80 bg-slate-900/70 text-slate-400'
                  }`}
                >
                  {fixedCount === ALL_BARRIER_IDS.length ? (
                    <>
                      <Film className="h-4 w-4" />
                      <span>重播 3D 整治变身 &amp; 暖夜实景</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      <span>改满 4 处自动触发 3D 变身 CG（{fixedCount}/4）</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onRewalkInDarkness}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-clear/55 bg-clear/10 px-4 py-2.5 text-xs font-bold text-clear hover:bg-clear hover:text-void sm:text-sm"
                >
                  <Moon className="h-4 w-4" />
                  亲手重走对照
                </button>
                <button
                  type="button"
                  onClick={onOpenShareModal}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-bold text-slate-200 hover:border-sonar"
                >
                  <Download className="h-4 w-4 text-sonar" />
                  战报 &amp; 助盲礼仪
                </button>
              </>
            )}
          </div>
        </div>

        {/* Before vs After Remodel Real Measured Comparison Banner! */}
        {showBeforeAfter && baselineReport && (
          <div className="mt-4 rounded-xl border border-clear/40 bg-clear/10 p-4">
            <p className="text-xs font-extrabold text-clear">
              改造前 vs 改造后 · 你的两次真实行走实测对比
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-lg bg-void/70 px-3.5 py-2.5 text-xs">
                <span className="text-slate-400">实际行走距离</span>
                <span className="flex items-center gap-1.5 font-mono font-extrabold">
                  <span className="text-hazard">{baselineReport.actualMeters}m</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-clear">{report.actualMeters}m</span>
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-void/70 px-3.5 py-2.5 text-xs">
                <span className="text-slate-400">真实碰撞障碍</span>
                <span className="flex items-center gap-1.5 font-mono font-extrabold">
                  <span className="text-hazard">{baselineReport.totalBumps} 次</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-clear">{report.totalBumps} 次</span>
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-void/70 px-3.5 py-2.5 text-xs">
                <span className="text-slate-400">被迫脱离盲道</span>
                <span className="flex items-center gap-1.5 font-mono font-extrabold">
                  <span className="text-tactile">{baselineReport.offTactilePercent}%</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-clear">{report.offTactilePercent}%</span>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 4 Real Measured Data Pillars */}
        {mode === 'reveal' && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5">
              <p className="text-xs text-slate-400">实际行走 / 直线最短</p>
              <p className="tabular-nums-strict mt-1 font-mono text-xl font-extrabold text-sonar">
                {report.actualMeters}m
                <span className="ml-1.5 text-xs font-semibold text-slate-400">
                  ({report.detourRatio}×)
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5">
              <p className="text-xs text-slate-400">真实碰撞障碍</p>
              <p
                className={`tabular-nums-strict mt-1 font-mono text-xl font-extrabold ${
                  report.totalBumps > 0 ? 'text-hazard' : 'text-clear'
                }`}
              >
                {report.totalBumps} 次
                {report.crosswalkNearMisses > 0 && (
                  <span className="ml-1.5 text-xs text-hazard">
                    (+{report.crosswalkNearMisses} 险情)
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5">
              <p className="text-xs text-slate-400">被迫脱离盲道比例</p>
              <p className="tabular-nums-strict mt-1 font-mono text-xl font-extrabold text-tactile">
                {report.offTactilePercent}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5">
              <p className="text-xs text-slate-400">
                {report.helpRequests > 0 ? '向路人求助 / 敲杖探路' : '盲杖探路 / 用时'}
              </p>
              <p className="tabular-nums-strict mt-1 font-mono text-xl font-extrabold text-ivory">
                {report.helpRequests > 0 ? (
                  <>
                    <span className="text-clear">{report.helpRequests} 次</span>
                    <span className="ml-1.5 text-xs font-normal text-slate-400">
                      · {report.sonarTaps} 敲 · {report.elapsedSec}s
                    </span>
                  </>
                ) : (
                  <>
                    {report.sonarTaps} 次
                    <span className="ml-1.5 text-xs font-normal text-slate-400">
                      · {report.elapsedSec}s
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Selected Barrier Reality Detail Strip */}
      {activeMeta && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0F1726] px-5 py-4">
          <div className="max-w-3xl space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-extrabold ${
                  remodel[activeMeta.id]
                    ? 'bg-clear/20 text-clear'
                    : 'bg-hazard/20 text-hazard'
                }`}
              >
                {remodel[activeMeta.id] ? '✓ 已合规整改' : '✕ 现实常见障碍'}
              </span>
              <h3 className="text-base font-extrabold text-white">{activeMeta.title}</h3>
              <span className="text-xs text-tactile">{activeMeta.lawReference}</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              {remodel[activeMeta.id] ? activeMeta.remodelResultNote : activeMeta.realityNote}
            </p>
          </div>
          {remodel[activeMeta.id] ? (
            <span className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-clear/45 bg-clear/12 px-4 py-2 text-xs font-extrabold text-clear">
              <CheckCircle2 className="h-4 w-4" />
              <span>该处已完成合规整治</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onToggleBarrier(activeMeta.id)}
              className="min-h-[42px] shrink-0 rounded-xl bg-clear px-4 py-2 text-xs font-extrabold text-void transition-colors hover:bg-emerald-300"
            >
              整改：{activeMeta.remodelActionLabel}
            </button>
          )}
        </section>
      )}

      {/* 4 Iconic Urban Barriers Interactive Grid */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {ALL_BARRIER_IDS.map((id, idx) => {
          const meta = BARRIER_CATALOG[id];
          const fixed = remodel[id];
          const hit = report.uniqueBarriersHit.includes(id);
          const selected = selectedBarrierId === id;

          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelectBarrier(id);
                if (mode === 'remodel' && !fixed) {
                  onToggleBarrier(id);
                }
              }}
              className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                fixed
                  ? 'border-clear/50 bg-clear/10 hover:bg-clear/15'
                  : selected
                    ? 'border-sonar bg-slate-900 ring-1 ring-sonar/50'
                    : 'border-slate-800 bg-[#0B111E] hover:border-slate-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400">#{idx + 1}</span>
                  {fixed ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-clear">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      已整改
                    </span>
                  ) : hit ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-hazard">
                      <XCircle className="h-3.5 w-3.5" />
                      刚才撞到
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-400">未修复</span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-extrabold text-white">{meta.shortTag}</p>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                  {fixed ? meta.remodelResultNote : meta.remodelActionLabel}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onResetOriginalWalk}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-dashed border-slate-700 bg-void/50 px-4 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-sonar hover:text-white"
        >
          <RotateCcw className="h-4 w-4 text-sonar" />
          <span>重新体验原始 300m</span>
        </button>
      </div>
    </div>
  );
}
