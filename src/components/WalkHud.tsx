import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  Footprints,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SimulationState } from '../core/simulation';
import { pxToMeters, SurfaceType, WORLD_CONFIG } from '../core/streetMap';

interface WalkHudProps {
  simState: SimulationState;
  muted: boolean;
  shakeEnabled: boolean;
  onToggleMute: () => void;
  onToggleShake: () => void;
  onTriggerSonar: () => void;
  onTriggerReveal: () => void;
  onPadDirection: (dx: number, dy: number) => void;
}

function getSurfaceReadout(surface: SurfaceType, audibleCrosswalk: boolean, lightPhase: 'red' | 'green') {
  if (surface === 'tactile-line') {
    return {
      label: '条形行进盲道（直行）',
      dotColor: 'bg-tactile',
      textColor: 'text-tactile',
    };
  }
  if (surface === 'tactile-dot') {
    return {
      label: '圆点提示盲道（前方转弯/路口）',
      dotColor: 'bg-tactile',
      textColor: 'text-amber-300',
    };
  }
  if (surface === 'crosswalk') {
    return {
      label: audibleCrosswalk
        ? lightPhase === 'green'
          ? '斑马线 · 绿灯提示音已响（可通行）'
          : '斑马线 · 红灯等待中'
        : '无声斑马线 · 注意听车流！',
      dotColor: audibleCrosswalk && lightPhase === 'green' ? 'bg-clear' : 'bg-sonar',
      textColor: audibleCrosswalk && lightPhase === 'green' ? 'text-clear' : 'text-sonar',
    };
  }
  return {
    label: '普通路面（已偏离盲道）',
    dotColor: 'bg-hazard',
    textColor: 'text-hazard',
  };
}

/**
 * Edge-anchored minimal HUD over the full-bleed 60fps sonar canvas (follows game-ui-ux).
 */
export function WalkHud({
  simState,
  muted,
  shakeEnabled,
  onToggleMute,
  onToggleShake,
  onTriggerSonar,
  onTriggerReveal,
  onPadDirection,
}: WalkHudProps) {
  const progressMeters = Math.min(
    300,
    Math.max(0, Math.round(pxToMeters(simState.player.x - WORLD_CONFIG.START_POS.x))),
  );
  const progressPct = Math.min(100, Math.round((progressMeters / 300) * 100));
  const surfaceInfo = getSurfaceReadout(
    simState.player.surface,
    simState.remodel['silent-crosswalk'],
    simState.trafficLight.phase,
  );

  const isHazardWhisper =
    simState.activeWhisper.includes('哐当') ||
    simState.activeWhisper.includes('咚') ||
    simState.activeWhisper.includes('咔啦') ||
    simState.activeWhisper.includes('急刹车') ||
    simState.activeWhisper.includes('撞上') ||
    simState.activeWhisper.includes('消失');

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Edge Anchors */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        {/* Top-Left: Distance & Underfoot Tactile Readout */}
        <div className="pointer-events-auto rounded-xl border border-slate-800/90 bg-void/85 px-3.5 py-2.5 backdrop-blur-md shadow-xl">
          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="tabular-nums-strict font-mono text-2xl font-extrabold text-white">
                {progressMeters}
              </span>
              <span className="font-mono text-xs text-slate-400">/ 300 m</span>
            </div>
            <span className="h-4 w-px bg-slate-800" />
            <div className="flex items-center gap-1.5 text-xs">
              <AlertTriangle
                className={`h-3.5 w-3.5 ${
                  simState.metrics.bumps.length > 0 ? 'text-hazard' : 'text-slate-500'
                }`}
              />
              <span className="tabular-nums-strict font-semibold text-slate-200">
                碰撞 {simState.metrics.bumps.length} 次
              </span>
            </div>
            {simState.isRemodeledRun && (
              <span className="rounded bg-clear/20 px-1.5 py-0.5 text-[11px] font-bold text-clear">
                改造后重走
              </span>
            )}
          </div>

          {/* Slim golden progress track */}
          <div className="mt-2 h-1.5 w-52 overflow-hidden rounded-full bg-slate-800 sm:w-64">
            <div
              className="h-full rounded-full bg-tactile transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Underfoot surface tactile indicator */}
          <div className="mt-2 flex items-center gap-2 text-xs">
            <Footprints className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className={`h-2 w-2 shrink-0 rounded-full ${surfaceInfo.dotColor}`} />
            <span className={`font-bold ${surfaceInfo.textColor}`}>{surfaceInfo.label}</span>
          </div>
        </div>

        {/* Top-Right: Reveal Curtain + Sound & Shake Accessibility Toggles */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTriggerReveal}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-tactile/60 bg-tactile/15 px-3.5 py-2 text-xs font-extrabold text-tactile backdrop-blur-md transition-colors hover:bg-tactile hover:text-void"
          >
            <Eye className="h-4 w-4" />
            拉亮街区看真相
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 bg-void/85 px-3 py-2 text-xs font-bold text-slate-200 backdrop-blur-md hover:border-sonar"
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-sonar" />}
            <span className="hidden sm:inline">{muted ? '已静音' : '声场开启'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleShake}
            aria-label={shakeEnabled ? '减弱碰撞震动' : '恢复碰撞震动'}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold backdrop-blur-md ${
              shakeEnabled
                ? 'border-slate-700 bg-void/85 text-slate-200 hover:border-sonar'
                : 'border-clear/50 bg-clear/15 text-clear'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span className="hidden sm:inline">{shakeEnabled ? '震动开' : '震动已关'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Area: Whisper Subtitles + Touch D-pad + Big Sonar Tap Action */}
      <div className="space-y-3">
        {/* Sensory Whisper Caption */}
        {simState.whisperTimer > 0 && simState.activeWhisper && (
          <div className="mx-auto max-w-xl">
            <div
              className={`rounded-xl border px-4 py-2.5 text-center text-sm font-bold backdrop-blur-md shadow-2xl ${
                isHazardWhisper
                  ? 'border-hazard/70 bg-hazard/20 text-white'
                  : 'border-slate-700/80 bg-void/85 text-ivory'
              }`}
            >
              {simState.activeWhisper}
            </div>
          </div>
        )}

        {/* Controls Bar */}
        <div className="flex items-end justify-between gap-3">
          {/* Touch D-Pad (especially handy on mobile 375px & WeChat!) */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1 sm:gap-1.5">
            <div />
            <button
              type="button"
              aria-label="向上走"
              onPointerDown={() => onPadDirection(0, -1)}
              onPointerUp={() => onPadDirection(0, 0)}
              onPointerLeave={() => onPadDirection(0, 0)}
              onPointerCancel={() => onPadDirection(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/80 text-ivory active:bg-sonar active:text-void"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
            <div />
            <button
              type="button"
              aria-label="向左走"
              onPointerDown={() => onPadDirection(-1, 0)}
              onPointerUp={() => onPadDirection(0, 0)}
              onPointerLeave={() => onPadDirection(0, 0)}
              onPointerCancel={() => onPadDirection(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/80 text-ivory active:bg-sonar active:text-void"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="向下走"
              onPointerDown={() => onPadDirection(0, 1)}
              onPointerUp={() => onPadDirection(0, 0)}
              onPointerLeave={() => onPadDirection(0, 0)}
              onPointerCancel={() => onPadDirection(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/80 text-ivory active:bg-sonar active:text-void"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="向右走"
              onPointerDown={() => onPadDirection(1, 0)}
              onPointerUp={() => onPadDirection(0, 0)}
              onPointerLeave={() => onPadDirection(0, 0)}
              onPointerCancel={() => onPadDirection(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/80 text-ivory active:bg-sonar active:text-void"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>

          {/* Center desktop hint */}
          <p className="hidden rounded-lg bg-void/75 px-3 py-1.5 text-xs text-slate-400 backdrop-blur md:block">
            键盘 WASD / 方向键 或 直接点击画面行走 · 目的地在右侧 300m 处药店
          </p>

          {/* Primary Sonar Tap Button (zero-latency pointerdown!) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTriggerSonar();
            }}
            className="pointer-events-auto inline-flex min-h-[54px] items-center gap-2 rounded-2xl border border-sonar/70 bg-sonar/20 px-5 py-3 text-sm font-extrabold text-white shadow-[0_0_24px_rgba(60,211,224,0.28)] backdrop-blur-md transition-transform active:scale-95 hover:bg-sonar hover:text-void"
          >
            <Radio className="h-5 w-5" />
            <span>敲击盲杖</span>
            <kbd className="hidden rounded border border-current/40 px-1.5 py-0.5 font-mono text-[11px] sm:inline">
              Space
            </kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
