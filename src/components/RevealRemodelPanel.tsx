import {
  ArrowRight,
  Bike,
  CheckCircle2,
  Construction,
  Download,
  Film,
  Hammer,
  HeartHandshake,
  Lock,
  MapPin,
  Moon,
  RotateCcw,
  Scale,
  ShieldCheck,
  Signpost,
  Sparkles,
  Volume2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { ALL_BARRIER_IDS, BARRIER_CATALOG, BarrierId } from '../core/accessibilityFacts';
import { WalkReport } from '../core/reportBuilder';
import {
  BARRIER_PIN_POSITIONS,
  computeAccessibilityConnectivity,
  countFixedBarriers,
  RemodelState,
  WORLD_CONFIG,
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

/** Subtle embossed 6-dot Braille strip unifying the dossier with the nocturnal opening book leaf */
function DossierBrailleDots() {
  const dots = [
    [4, 4, 0.72], [4, 10, 0.25], [10, 4, 0.25], [10, 10, 0.72],
    [22, 4, 0.72], [22, 10, 0.72], [28, 4, 0.25], [28, 10, 0.72],
    [40, 4, 0.72], [40, 10, 0.25], [46, 4, 0.72], [46, 10, 0.25],
    [58, 4, 0.25], [58, 10, 0.72], [64, 4, 0.72], [64, 10, 0.72],
  ];
  return (
    <svg width="68" height="14" viewBox="0 0 68 14" aria-hidden="true" className="opacity-65">
      {dots.map(([cx, cy, op], i) => (
        <circle key={i} cx={cx} cy={cy} r="1.6" fill="#d6bb80" fillOpacity={op} />
      ))}
    </svg>
  );
}

/** Animated circular connectivity dial showing 26% -> 100% street clearance */
function ConnectivityDial({
  connectivity,
  fixedCount,
  totalCount,
}: {
  connectivity: number;
  fixedCount: number;
  totalCount: number;
}) {
  const allFixed = fixedCount === totalCount;
  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - connectivity / 100);

  return (
    <div
      className={`relative flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border p-1.5 backdrop-blur-sm transition-colors duration-500 ${
        allFixed
          ? 'border-clear/40 bg-clear/10 shadow-[0_0_28px_rgba(56,201,138,0.16)]'
          : 'border-[#c8a258]/30 bg-[#070c16]/85 shadow-[0_0_24px_rgba(244,184,58,0.1)]'
      }`}
    >
      <svg className="h-full w-full -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth="6"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={allFixed ? '#38C98A' : '#F4B83A'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`tabular-nums-strict font-mono text-lg font-extrabold leading-none ${
            allFixed ? 'text-clear' : 'text-tactile'
          }`}
        >
          {connectivity}%
        </span>
        <span className="mt-1 text-[10px] font-semibold text-slate-400">
          {allFixed ? '全线畅通' : `已改 ${fixedCount}/${totalCount}`}
        </span>
      </div>
    </div>
  );
}

function getBarrierMeterMark(id: BarrierId): number {
  const x = BARRIER_PIN_POSITIONS[id].x;
  return Math.max(10, Math.round((x - WORLD_CONFIG.START_POS.x) / WORLD_CONFIG.PIXELS_PER_METER));
}

function BarrierIcon({ id, className }: { id: BarrierId; className?: string }) {
  switch (id) {
    case 'bike-cluster-1':
      return <Bike className={className} />;
    case 'dead-end-pole':
      return <Signpost className={className} />;
    case 'silent-crosswalk':
      return <Volume2 className={className} />;
    case 'construction-fence':
      return <Construction className={className} />;
  }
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
  const allFixed = fixedCount === ALL_BARRIER_IDS.length;
  const activeMeta = selectedBarrierId ? BARRIER_CATALOG[selectedBarrierId] : null;
  const activeMeter = selectedBarrierId ? getBarrierMeterMark(selectedBarrierId) : null;
  const showBeforeAfter = Boolean(
    mode === 'reveal' && report.isRemodeledRun && baselineReport && !baselineReport.isRemodeledRun,
  );
  const onTactilePercent = Math.max(0, Math.min(100, 100 - report.offTactilePercent));
  const detourBarPercent = Math.min(100, Math.max(20, Math.round((300 / Math.max(300, report.actualMeters)) * 100)));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 pb-20 pt-5 sm:px-6">
      {/* 1. Nocturnal Documentary Hero Dossier */}
      <section
        className={`ink-paper-surface relative overflow-hidden rounded-2xl border p-5 shadow-[0_24px_70px_rgba(0,0,0,0.68)] transition-colors duration-500 sm:p-7 ${
          allFixed ? 'border-clear/35' : 'border-[#c8a258]/30'
        }`}
      >
        {/* Delicate inner parchment hairline frame + left vertical tactile seam */}
        <div
          className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#e9dfc9]/[0.06]"
          aria-hidden="true"
        />
        <div
          className={`pointer-events-none absolute inset-y-6 left-0 w-1 rounded-r-full transition-colors duration-500 ${
            allFixed
              ? 'bg-gradient-to-b from-clear/90 via-tactile/70 to-clear/40'
              : 'bg-gradient-to-b from-tactile/90 via-[#c8a258]/60 to-hazard/50'
          }`}
          aria-hidden="true"
        />
        {/* Subtle warm ambient corner glow */}
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full blur-3xl"
          style={{
            background: allFixed
              ? 'radial-gradient(circle, rgba(56, 201, 138, 0.16), transparent 70%)'
              : 'radial-gradient(circle, rgba(244, 184, 58, 0.12), transparent 70%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 space-y-5">
          {/* Top Dossier Header + Connectivity Dial */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="tactile-stripe-bar h-1.5 w-8 rounded-sm" aria-hidden="true" />
                <span
                  className={`font-art-serif text-xs font-semibold tracking-[0.16em] ${
                    mode === 'remodel'
                      ? allFixed
                        ? 'text-clear'
                        : 'text-tactile'
                      : allFixed
                        ? 'text-emerald-300'
                        : 'text-[#d6bb80]'
                  }`}
                >
                  {mode === 'remodel'
                    ? '3D 街区无障碍实景沙盘 · 点击悬浮标签或站点实时整改'
                    : allFixed
                      ? '雨停之后 · 改造后 300 米 3D 实测复盘'
                      : '傍晚微雨 · 300 米 3D 视障出行实测档案'}
                </span>
                <DossierBrailleDots />
              </div>

              {mode === 'remodel' ? (
                <>
                  <h2 className="font-art-serif text-2xl font-bold leading-snug text-[#f6efe0] sm:text-[28px]">
                    {allFixed
                      ? '四处阻断已全部打通，这条 300 米盲道终于完整了'
                      : '把这四处被占与断裂的地方，一点点还给盲道'}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#d7cfbe]/85">
                    {allFixed ? (
                      <>
                        违停单车入框、断头绕杆补砖、路口装上过街提示音、围挡清退——现在可以重播{' '}
                        <strong className="text-clear">3D 整治变身 CG &amp; 雨停暖夜实景</strong>
                        ，或戴回视障视角亲手重走对照。
                      </>
                    ) : (
                      <>
                        在上方 <strong className="text-[#f4ecdd]">3D 实景沙盘</strong>
                        或下方 4 个站点逐一点选，镜头会聚焦并实时改造——4 处修完后自动播放{' '}
                        <strong className="text-tactile">3D 整治变身</strong>
                        ，然后<strong className="text-clear">换你当一次路人</strong>。
                      </>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="font-art-serif text-2xl font-bold leading-snug text-[#f6efe0] sm:text-[28px]">
                    {report.headline}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#d7cfbe]/85">{report.subline}</p>
                </>
              )}

              {/* Primary Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                {mode === 'reveal' ? (
                  <>
                    {allFixed ? (
                      <button
                        type="button"
                        onClick={onPlayFinaleCinema}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-clear px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_26px_rgba(56,201,138,0.34)] transition-all hover:bg-emerald-300"
                      >
                        <Film className="h-4 w-4" />
                        <span>重播 3D 整治变身 &amp; 暖夜终章</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onEnterRemodel}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_26px_rgba(244,184,58,0.32)] transition-all hover:bg-amber-300"
                      >
                        <Hammer className="h-4 w-4" />
                        <span>亲手改造这条街 · 看 3D 变身 CG</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenShareModal}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#c8a258]/40 bg-[#121926]/80 px-4 py-2.5 text-sm font-bold text-[#f0e3c6] transition-colors hover:border-tactile hover:bg-[#192334]"
                    >
                      <HeartHandshake className="h-4 w-4 text-tactile" />
                      <span>战报海报 &amp; 助盲 3 件事</span>
                    </button>
                    {allFixed && (
                      <button
                        type="button"
                        onClick={onRewalkInDarkness}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-clear/45 bg-clear/10 px-4 py-2.5 text-sm font-bold text-clear transition-colors hover:bg-clear hover:text-void"
                      >
                        <Moon className="h-4 w-4" />
                        <span>再次重走对照</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {!allFixed && (
                      <button
                        type="button"
                        onClick={onFixAllBarriers}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_26px_rgba(244,184,58,0.34)] transition-all hover:bg-amber-300"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>一键全部合规整改（立即看 3D 变身 CG）</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!allFixed}
                      onClick={onPlayFinaleCinema}
                      className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold transition-all ${
                        allFixed
                          ? 'bg-clear text-void shadow-[0_0_26px_rgba(56,201,138,0.38)] hover:bg-emerald-300'
                          : 'cursor-not-allowed border border-slate-700/80 bg-[#0c1320]/80 text-slate-400'
                      }`}
                    >
                      {allFixed ? (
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
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-clear/45 bg-clear/10 px-4 py-2.5 text-xs font-bold text-clear transition-colors hover:bg-clear hover:text-void sm:text-sm"
                    >
                      <Moon className="h-4 w-4" />
                      <span>亲手重走对照</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenShareModal}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#c8a258]/35 bg-[#121926]/80 px-4 py-2.5 text-sm font-bold text-[#f0e3c6] transition-colors hover:border-tactile"
                    >
                      <Download className="h-4 w-4 text-tactile" />
                      <span>战报 &amp; 助盲礼仪</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Right Visual Focal Dial */}
            <div className="flex items-center gap-3 self-start lg:flex-col lg:items-end">
              <ConnectivityDial
                connectivity={connectivity}
                fixedCount={fixedCount}
                totalCount={ALL_BARRIER_IDS.length}
              />
              <span className="font-art-serif text-[11px] tracking-wider text-[#c8a258]/80">
                街区无障碍连通度
              </span>
            </div>
          </div>

          {/* Before vs After Remodel Real Measured Comparison Banner */}
          {showBeforeAfter && baselineReport && (
            <div className="rounded-xl border border-clear/35 bg-gradient-to-r from-clear/12 via-[#0d1a1f]/90 to-tactile/10 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold text-clear">
                <ShieldCheck className="h-4 w-4" />
                <span>改造前 vs 改造后 · 你的两次真实行走实测对比</span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="flex items-center justify-between rounded-lg border border-[#e9dfc9]/10 bg-[#060b14]/75 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-400">实际行走距离</span>
                  <span className="tabular-nums-strict flex items-center gap-1.5 font-mono font-extrabold">
                    <span className="text-hazard">{baselineReport.actualMeters}m</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-clear">{report.actualMeters}m</span>
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[#e9dfc9]/10 bg-[#060b14]/75 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-400">真实碰撞障碍</span>
                  <span className="tabular-nums-strict flex items-center gap-1.5 font-mono font-extrabold">
                    <span className="text-hazard">{baselineReport.totalBumps} 次</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-clear">{report.totalBumps} 次</span>
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[#e9dfc9]/10 bg-[#060b14]/75 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-400">被迫脱离盲道</span>
                  <span className="tabular-nums-strict flex items-center gap-1.5 font-mono font-extrabold">
                    <span className="text-tactile">{baselineReport.offTactilePercent}%</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-clear">{report.offTactilePercent}%</span>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 4 Expressive Survey Ledger Metrics (Reveal Mode) */}
          {mode === 'reveal' && (
            <div className="grid grid-cols-1 gap-3 border-t border-[#e9dfc9]/10 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              {/* Pillar 1: Actual vs Sighted 300m Bar */}
              <div className="flex flex-col justify-between rounded-xl border border-[#e9dfc9]/10 bg-[#060b14]/75 p-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">实际行走 / 直线基准</p>
                  <p className="tabular-nums-strict mt-1.5 font-mono text-2xl font-extrabold text-sonar">
                    {report.actualMeters}
                    <span className="ml-0.5 text-sm font-bold text-sonar/80">m</span>
                    <span className="ml-2 rounded-md bg-sonar/12 px-1.5 py-0.5 text-[11px] font-semibold text-sonar">
                      {report.detourRatio}×
                    </span>
                  </p>
                </div>
                <div className="mt-3 space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sonar to-clear"
                      style={{ width: `${detourBarPercent}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">健全人直线基准 300.0m</p>
                </div>
              </div>

              {/* Pillar 2: Real Bumps & Crosswalk Status */}
              <div className="flex flex-col justify-between rounded-xl border border-[#e9dfc9]/10 bg-[#060b14]/75 p-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">真实碰撞障碍</p>
                  <p
                    className={`tabular-nums-strict mt-1.5 font-mono text-2xl font-extrabold ${
                      report.totalBumps > 0 ? 'text-hazard' : 'text-clear'
                    }`}
                  >
                    {report.totalBumps}
                    <span className="ml-1 text-sm font-bold opacity-85">次</span>
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-[11px]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      report.totalBumps > 0
                        ? 'bg-hazard shadow-[0_0_6px_#ef5350]'
                        : 'bg-clear shadow-[0_0_6px_#38c98a]'
                    }`}
                  />
                  <span className={report.totalBumps > 0 ? 'text-hazard/90' : 'text-clear/90'}>
                    {report.crosswalkNearMisses > 0
                      ? `另含 ${report.crosswalkNearMisses} 次无声路口险情`
                      : report.totalBumps === 0
                        ? '全程零碰撞安全抵达'
                        : '均为物理实测碰撞记录'}
                  </span>
                </div>
              </div>

              {/* Pillar 3: Tactile Adherence Split Bar */}
              <div className="flex flex-col justify-between rounded-xl border border-[#e9dfc9]/10 bg-[#060b14]/75 p-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">被迫脱离盲道比例</p>
                  <p
                    className={`tabular-nums-strict mt-1.5 font-mono text-2xl font-extrabold ${
                      report.offTactilePercent === 0 ? 'text-clear' : 'text-tactile'
                    }`}
                  >
                    {report.offTactilePercent}%
                  </p>
                </div>
                <div className="mt-3 space-y-1">
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-clear transition-all duration-500"
                      style={{ width: `${onTactilePercent}%` }}
                    />
                    <div
                      className="h-full bg-hazard transition-all duration-500"
                      style={{ width: `${report.offTactilePercent}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">盲道内行走占比 {onTactilePercent}%</p>
                </div>
              </div>

              {/* Pillar 4: White Cane Probes & Time */}
              <div className="flex flex-col justify-between rounded-xl border border-[#e9dfc9]/10 bg-[#060b14]/75 p-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {report.helpRequests > 0 ? '向路人求助 / 扫杖探路' : '盲杖探路 / 用时'}
                  </p>
                  <p className="tabular-nums-strict mt-1.5 font-mono text-2xl font-extrabold text-[#f4ecdd]">
                    {report.helpRequests > 0 ? (
                      <>
                        <span className="text-clear">{report.helpRequests}</span>
                        <span className="ml-1 text-sm font-bold text-clear/80">次相助</span>
                      </>
                    ) : (
                      <>
                        {report.sonarTaps}
                        <span className="ml-1 text-sm font-bold text-slate-400">次</span>
                      </>
                    )}
                  </p>
                </div>
                <p className="tabular-nums-strict mt-3 font-mono text-[11px] text-slate-400">
                  {report.helpRequests > 0
                    ? `扫杖 ${report.sonarTaps} 次 · 耗时 ${report.elapsedSec}s`
                    : `本程实测耗时 ${report.elapsedSec}s`}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Spatial 300m Corridor Rail + 4 Interactive Street Station Cards */}
      <section className="space-y-3">
        {/* 300m Sequential Corridor Rail (real spatial order from 0m Home Gate to 300m Pharmacy) */}
        <div className="hidden items-center justify-between gap-2 rounded-xl border border-[#c8a258]/18 bg-[#080d17]/80 px-4 py-2.5 sm:flex">
          <div className="flex items-center gap-2 text-xs font-bold text-sonar">
            <span className="h-2 w-2 rounded-full bg-sonar shadow-[0_0_8px_#3cd3e0]" />
            <span className="font-mono">0m</span>
            <span className="text-slate-400">小区大门</span>
          </div>

          <div className="relative mx-2 flex flex-1 items-center justify-around">
            {/* Continuous corridor hairline */}
            <div
              className={`absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 transition-colors duration-500 ${
                allFixed
                  ? 'bg-gradient-to-r from-sonar/60 via-clear to-clear'
                  : 'bg-gradient-to-r from-sonar/40 via-[#c8a258]/40 to-clear/40'
              }`}
              aria-hidden="true"
            />
            {ALL_BARRIER_IDS.map((id, idx) => {
              const fixed = remodel[id];
              const selected = selectedBarrierId === id;
              const meters = getBarrierMeterMark(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectBarrier(id)}
                  className={`relative z-10 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all ${
                    fixed
                      ? selected
                        ? 'border-clear bg-[#103827] text-emerald-100 ring-2 ring-clear/30'
                        : 'border-clear/55 bg-[#0b261b] text-clear hover:border-clear'
                      : selected
                        ? 'border-sonar bg-[#0f1f30] text-white ring-2 ring-sonar/30'
                        : 'border-hazard/55 bg-[#1b1117] text-rose-200 hover:border-tactile'
                  }`}
                >
                  <span className="font-mono">{fixed ? '✓' : `#${idx + 1}`}</span>
                  <span className="font-mono text-[10px] opacity-80">{meters}m</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-clear">
            <span className="text-slate-400">24h 药店</span>
            <span className="font-mono">300m</span>
            <span className="h-2 w-2 rounded-full bg-clear shadow-[0_0_8px_#38c98a]" />
          </div>
        </div>

        {/* 4 Station Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ALL_BARRIER_IDS.map((id, idx) => {
            const meta = BARRIER_CATALOG[id];
            const fixed = remodel[id];
            const hit = report.uniqueBarriersHit.includes(id);
            const selected = selectedBarrierId === id;
            const meters = getBarrierMeterMark(id);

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
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                  fixed
                    ? selected
                      ? 'border-clear/70 bg-gradient-to-b from-clear/16 to-[#091616] shadow-[0_0_24px_rgba(56,201,138,0.16)]'
                      : 'border-clear/35 bg-gradient-to-b from-clear/10 to-[#081214] hover:border-clear/60'
                    : selected
                      ? 'border-tactile/75 bg-gradient-to-b from-[#1a1813] to-[#0a101c] shadow-[0_0_24px_rgba(244,184,58,0.14)]'
                      : 'border-[#c8a258]/20 bg-[#090f1b]/95 hover:border-[#c8a258]/50 hover:bg-[#0d1525]'
                }`}
              >
                {/* Top colored station hairline */}
                <div
                  className={`absolute inset-x-0 top-0 h-[3px] transition-colors ${
                    fixed
                      ? 'bg-clear'
                      : selected
                        ? 'bg-tactile'
                        : hit
                          ? 'bg-hazard/85'
                          : 'bg-slate-700/70'
                  }`}
                  aria-hidden="true"
                />

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                          fixed
                            ? 'border-clear/40 bg-clear/15 text-clear'
                            : hit
                              ? 'border-hazard/40 bg-hazard/15 text-hazard'
                              : 'border-[#c8a258]/30 bg-[#141c2c] text-[#d6bb80]'
                        }`}
                      >
                        <BarrierIcon id={id} className="h-4 w-4" />
                      </span>
                      <div className="flex flex-col">
                        <span className="font-mono text-[11px] font-bold text-slate-400">
                          节点 #{idx + 1}
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-[#c8a258]/85">
                          <MapPin className="h-2.5 w-2.5" />
                          约 {meters}m
                        </span>
                      </div>
                    </div>

                    {fixed ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-clear/40 bg-clear/15 px-2 py-0.5 text-[11px] font-bold text-clear">
                        <CheckCircle2 className="h-3 w-3" />
                        已整改
                      </span>
                    ) : hit ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-hazard/40 bg-hazard/15 px-2 py-0.5 text-[11px] font-bold text-hazard">
                        <XCircle className="h-3 w-3" />
                        刚才撞到
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-700 bg-slate-900/90 px-2 py-0.5 text-[11px] font-semibold text-slate-400">
                        待整改
                      </span>
                    )}
                  </div>

                  <p className="mt-3 font-art-serif text-base font-bold text-[#f6efe0]">
                    {meta.shortTag}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {fixed ? meta.remodelResultNote : meta.remodelActionLabel}
                  </p>
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px] font-semibold">
                  {fixed ? (
                    <span className="text-clear/90">盲道净宽已恢复</span>
                  ) : mode === 'remodel' ? (
                    <span className="inline-flex items-center gap-1 text-tactile group-hover:translate-x-0.5 transition-transform">
                      <Wrench className="h-3 w-3" />
                      点击立即整改
                    </span>
                  ) : (
                    <span className="text-slate-400 group-hover:text-slate-200">查看勘察档案</span>
                  )}
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selected
                        ? fixed
                          ? 'bg-clear'
                          : 'bg-tactile'
                        : 'bg-transparent'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Selected Barrier Before -> After Urban Inspection Dossier */}
      {activeMeta && (
        <section
          className={`ink-paper-surface relative overflow-hidden rounded-2xl border p-5 shadow-xl sm:p-6 ${
            remodel[activeMeta.id] ? 'border-clear/35' : 'border-[#c8a258]/28'
          }`}
        >
          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${
                    remodel[activeMeta.id]
                      ? 'border-clear/45 bg-clear/15 text-clear'
                      : 'border-hazard/45 bg-hazard/15 text-hazard'
                  }`}
                >
                  {remodel[activeMeta.id] ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      已合规整改
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" />
                      现实常见障碍
                    </>
                  )}
                </span>
                <h3 className="font-art-serif text-lg font-bold text-[#f6efe0] sm:text-xl">
                  {activeMeta.title}
                </h3>
                {activeMeter !== null && (
                  <span className="rounded-md border border-[#c8a258]/30 bg-[#141b28] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#d6bb80]">
                    距起点约 {activeMeter}m
                  </span>
                )}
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
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-clear px-4 py-2 text-xs font-extrabold text-void shadow-[0_0_20px_rgba(56,201,138,0.28)] transition-colors hover:bg-emerald-300"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>整改：{activeMeta.remodelActionLabel}</span>
                </button>
              )}
            </div>

            {/* Structured Before -> After Split */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-hazard/25 bg-[#120d14]/75 p-4">
                <p className="text-[11px] font-bold text-hazard">现实困境 · 盲道痛点</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {activeMeta.realityNote}
                </p>
              </div>
              <div
                className={`rounded-xl border p-4 transition-colors ${
                  remodel[activeMeta.id]
                    ? 'border-clear/40 bg-[#0a1a17]/85'
                    : 'border-[#c8a258]/25 bg-[#0b1320]/80'
                }`}
              >
                <p
                  className={`text-[11px] font-bold ${
                    remodel[activeMeta.id] ? 'text-clear' : 'text-tactile'
                  }`}
                >
                  {remodel[activeMeta.id] ? '整改实效 · 已落地状态' : '国标整改方案 · 目标状态'}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#e6dfd1]">
                  {activeMeta.remodelResultNote}
                </p>
              </div>
            </div>

            {/* Legal Citation Strip */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#e9dfc9]/10 pt-3 text-xs text-[#d6bb80]">
              <Scale className="h-3.5 w-3.5 shrink-0 text-tactile" />
              <span className="font-semibold">法规与国标依据：</span>
              <span className="text-slate-300">{activeMeta.lawReference}</span>
            </div>
          </div>
        </section>
      )}

      {/* 4. Documentary Footer + Clean Full-Reset Action */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-4">
        <p className="text-xs text-slate-500">
          所有距离、碰撞与绕行轨迹均由当次真实操作计算 · 纯前端本地运行，无需联网与账号
        </p>
        <button
          type="button"
          onClick={onResetOriginalWalk}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-dashed border-[#c8a258]/40 bg-[#090e18]/80 px-4 py-2 text-xs font-bold text-[#e6dac3] transition-colors hover:border-tactile hover:text-white"
        >
          <RotateCcw className="h-4 w-4 text-tactile" />
          <span>重新体验原始 300m</span>
        </button>
      </footer>
    </div>
  );
}
