import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Compass,
  Eye,
  Footprints,
  Glasses,
  Radio,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SimulationState } from '../core/simulation';
import { pxToMeters, SurfaceType, WORLD_CONFIG } from '../core/streetMap';
import { VISION_MODE_ORDER, VISION_MODES, VisionModeId } from '../core/visionModes';

interface WalkHudProps {
  simState: SimulationState;
  visionMode: VisionModeId;
  peekingClear: boolean;
  view3D: boolean;
  webglAvailable: boolean;
  muted: boolean;
  shakeEnabled: boolean;
  onChangeVisionMode: (mode: VisionModeId) => void;
  onSetPeekingClear: (peeking: boolean) => void;
  onToggleView3D: () => void;
  onToggleMute: () => void;
  onToggleShake: () => void;
  onTriggerSonar: () => void;
  onTriggerReveal: () => void;
  onFpPad: (forward: number, turn: number) => void;
}

function getSurfaceReadout(
  surface: SurfaceType,
  audibleCrosswalk: boolean,
  lightPhase: 'red' | 'green',
) {
  if (surface === 'tactile-line') {
    return {
      label: '条形行进盲道（直行）',
      dotColor: 'bg-tactile',
      textColor: 'text-tactile',
    };
  }
  if (surface === 'tactile-dot') {
    return {
      label: '圆点提示盲道（前方转弯 / 路口）',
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
        : '无声斑马线 · 听车流声判断！',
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

function getGoalDirectionLabel(simState: SimulationState): { text: string; degOffset: number } {
  const toGoal = Math.atan2(
    WORLD_CONFIG.GOAL_POS.y - simState.player.y,
    WORLD_CONFIG.GOAL_POS.x - simState.player.x,
  );
  let diff = toGoal - simState.player.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const deg = Math.round((diff * 180) / Math.PI);

  if (Math.abs(deg) <= 18) return { text: '药店在正前方', degOffset: deg };
  if (deg > 18 && deg < 115) return { text: '药店在右前方', degOffset: deg };
  if (deg < -18 && deg > -115) return { text: '药店在左前方', degOffset: deg };
  return { text: '药店在身后（请转身）', degOffset: deg };
}

export function WalkHud({
  simState,
  visionMode,
  peekingClear,
  view3D,
  webglAvailable,
  muted,
  shakeEnabled,
  onChangeVisionMode,
  onSetPeekingClear,
  onToggleView3D,
  onToggleMute,
  onToggleShake,
  onTriggerSonar,
  onTriggerReveal,
  onFpPad,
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
  const compass = getGoalDirectionLabel(simState);

  const isHazardWhisper =
    simState.activeWhisper.includes('磕到了') ||
    simState.activeWhisper.includes('突然断了') ||
    simState.activeWhisper.includes('拦住了') ||
    simState.activeWhisper.includes('碰上了') ||
    simState.activeWhisper.includes('急刹车') ||
    simState.activeWhisper.includes('堵住') ||
    simState.activeWhisper.includes('消失');

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Edge Anchors */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-2.5">
        {/* Top-Left: Distance & Underfoot Tactile Readout */}
        <div className="pointer-events-auto rounded-xl border border-slate-800/90 bg-void/80 px-3.5 py-2.5 backdrop-blur-md shadow-xl">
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

          <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-slate-800 sm:w-60">
            <div
              className="h-full rounded-full bg-tactile transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center gap-2 text-xs">
            <Footprints className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className={`h-2 w-2 shrink-0 rounded-full ${surfaceInfo.dotColor}`} />
            <span className={`font-bold ${surfaceInfo.textColor}`}>{surfaceInfo.label}</span>
          </div>
        </div>

        {/* Top-Center: Live 4-Mode Blind Vision Switcher + Spatial Compass */}
        <div className="pointer-events-auto hidden flex-col items-center gap-1.5 lg:flex">
          {view3D && (
            <div className="flex items-center gap-1 rounded-xl border border-slate-800/90 bg-void/80 p-1 backdrop-blur-md">
              {VISION_MODE_ORDER.map((id) => {
                const m = VISION_MODES[id];
                const active = visionMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeVisionMode(id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-tactile text-void'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {m.shortName}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-2 rounded-full border border-slate-800/80 bg-void/75 px-3.5 py-1 text-[11px] font-bold text-slate-200 backdrop-blur-md">
            <Compass
              className="h-3.5 w-3.5 text-clear transition-transform duration-150"
              style={{ transform: `rotate(${compass.degOffset}deg)` }}
            />
            <span>{compass.text}</span>
            <span className="text-slate-600">|</span>
            <span className="font-mono text-sonar">剩 {Math.max(0, 300 - progressMeters)}m</span>
          </div>
        </div>

        {/* Top-Right: Hold-to-Peek Sighted Reality + Panoramic Reveal + Sound/Shake */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {view3D && (
            <button
              type="button"
              onPointerDown={() => onSetPeekingClear(true)}
              onPointerUp={() => onSetPeekingClear(false)}
              onPointerLeave={() => onSetPeekingClear(false)}
              onPointerCancel={() => onSetPeekingClear(false)}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold backdrop-blur-md transition-colors ${
                peekingClear
                  ? 'border-clear bg-clear text-void'
                  : 'border-sonar/60 bg-sonar/15 text-sonar hover:bg-sonar/25'
              }`}
            >
              <Glasses className="h-4 w-4" />
              <span>{peekingClear ? '正在看健视实景' : '按住对照健视'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onTriggerReveal}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-tactile/60 bg-tactile/15 px-3.5 py-2 text-xs font-extrabold text-tactile backdrop-blur-md transition-colors hover:bg-tactile hover:text-void"
          >
            <Eye className="h-4 w-4" />
            拉亮全景与改造
          </button>

          {webglAvailable && (
            <button
              type="button"
              onClick={onToggleView3D}
              className="hidden min-h-[42px] items-center gap-1 rounded-xl border border-slate-700 bg-void/80 px-2.5 py-2 text-[11px] font-bold text-slate-300 backdrop-blur-md hover:border-sonar xl:inline-flex"
            >
              {view3D ? '3D' : '2D'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-700 bg-void/80 px-3 py-2 text-xs font-bold text-slate-200 backdrop-blur-md hover:border-sonar"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-sonar" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleShake}
            aria-label={shakeEnabled ? '减弱震动' : '恢复震动'}
            className={`inline-flex min-h-[42px] items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold backdrop-blur-md ${
              shakeEnabled
                ? 'border-slate-700 bg-void/80 text-slate-200 hover:border-sonar'
                : 'border-clear/50 bg-clear/15 text-clear'
            }`}
          >
            <Activity className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Area: Whisper Subtitles + First-Person Steering Pad + Cane Tap */}
      <div className="relative z-10 space-y-2.5">
        {/* Compact mobile vision switcher bar */}
        {view3D && (
          <div className="pointer-events-auto flex justify-center gap-1 lg:hidden">
            {VISION_MODE_ORDER.map((id) => {
              const m = VISION_MODES[id];
              const active = visionMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeVisionMode(id)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold backdrop-blur ${
                    active ? 'bg-tactile text-void' : 'bg-void/75 text-slate-300'
                  }`}
                >
                  {m.shortName}
                </button>
              );
            })}
          </div>
        )}

        {simState.whisperTimer > 0 && simState.activeWhisper && (
          <div className="mx-auto max-w-xl">
            <div
              className={`rounded-xl border px-4 py-2.5 text-center text-sm font-bold backdrop-blur-md shadow-2xl ${
                isHazardWhisper
                  ? 'border-hazard/80 bg-hazard/25 text-white'
                  : 'border-slate-700/80 bg-void/85 text-ivory'
              }`}
            >
              {simState.activeWhisper}
            </div>
          </div>
        )}

        <div className="flex items-end justify-between gap-3">
          {/* Tactile First-Person Movement & Turn Pad */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1 sm:gap-1.5">
            <div />
            <button
              type="button"
              aria-label="向前走"
              onPointerDown={() => onFpPad(1, 0)}
              onPointerUp={() => onFpPad(0, 0)}
              onPointerLeave={() => onFpPad(0, 0)}
              onPointerCancel={() => onFpPad(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/85 text-ivory active:bg-tactile active:text-void"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
            <div />
            <button
              type="button"
              aria-label="向左转身"
              onPointerDown={() => onFpPad(0, -1)}
              onPointerUp={() => onFpPad(0, 0)}
              onPointerLeave={() => onFpPad(0, 0)}
              onPointerCancel={() => onFpPad(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/85 text-ivory active:bg-tactile active:text-void"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="向后退"
              onPointerDown={() => onFpPad(-1, 0)}
              onPointerUp={() => onFpPad(0, 0)}
              onPointerLeave={() => onFpPad(0, 0)}
              onPointerCancel={() => onFpPad(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/85 text-ivory active:bg-tactile active:text-void"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="向右转身"
              onPointerDown={() => onFpPad(0, 1)}
              onPointerUp={() => onFpPad(0, 0)}
              onPointerLeave={() => onFpPad(0, 0)}
              onPointerCancel={() => onFpPad(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-void/85 text-ivory active:bg-tactile active:text-void"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          <p className="hidden rounded-lg border border-slate-800/80 bg-void/75 px-3.5 py-2 text-xs text-slate-300 backdrop-blur md:block">
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-ivory">W/↑</kbd> 前进 ·{' '}
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-ivory">A/D</kbd> 或拖拽转头 ·{' '}
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-ivory">空格</kbd> / 轻点画面敲杖探路
          </p>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTriggerSonar();
            }}
            className="pointer-events-auto inline-flex min-h-[54px] items-center gap-2 rounded-2xl border border-tactile/70 bg-tactile/20 px-5 py-3 text-sm font-extrabold text-white shadow-[0_0_24px_rgba(244,184,58,0.28)] backdrop-blur-md transition-transform active:scale-95 hover:bg-tactile hover:text-void"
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
