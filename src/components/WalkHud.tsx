import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Compass,
  Eye,
  Footprints,
  Glasses,
  Headphones,
  HeartHandshake,
  Radio,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AiCompanionDrawer } from './AiCompanionDrawer';
import { SimulationState } from '../core/simulation';
import {
  getNearestTactilePoint,
  pxToMeters,
  RemodelState,
  SurfaceType,
  WORLD_CONFIG,
} from '../core/streetMap';
import { getChapterByVisionMode, VisionModeId } from '../core/visionModes';

interface WalkHudProps {
  simState: SimulationState;
  visionMode: VisionModeId;
  peekingClear: boolean;
  soundCaption: { text: string; tone: 'ambient' | 'traffic' | 'clear' } | null;
  view3D: boolean;
  webglAvailable: boolean;
  muted: boolean;
  shakeEnabled: boolean;
  aiOpen: boolean;
  onChangeVisionMode: (mode: VisionModeId) => void;
  onSetPeekingClear: (peeking: boolean) => void;
  onToggleView3D: () => void;
  onToggleMute: () => void;
  onToggleShake: () => void;
  onToggleAi: () => void;
  onTriggerSonar: () => void;
  onRequestHelp: () => void;
  onTriggerReveal: () => void;
  onFpPad: (forward: number, turn: number) => void;
}

function getSurfaceReadout(
  surface: SurfaceType,
  audibleCrosswalk: boolean,
  lightPhase: 'red' | 'green',
  playerX: number,
  playerY: number,
  playerAngle: number,
  remodel: RemodelState,
) {
  if (surface === 'tactile-line') {
    return {
      label: '脚下：4mm 条形盲道（凸棱稳行）',
      dotColor: 'bg-tactile',
      textColor: 'text-tactile',
    };
  }
  if (surface === 'tactile-dot') {
    return {
      label: '脚下：圆点提示砖（转弯 / 路口）',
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
        : '无声斑马线 · 听清车流声再走',
      dotColor: audibleCrosswalk && lightPhase === 'green' ? 'bg-clear' : 'bg-sonar',
      textColor: audibleCrosswalk && lightPhase === 'green' ? 'text-clear' : 'text-sonar',
    };
  }
  const nearest = getNearestTactilePoint(playerX, playerY, remodel);
  const vx = nearest.x - playerX;
  const vy = nearest.y - playerY;
  const distM = Math.max(1, Math.round(Math.hypot(vx, vy) / WORLD_CONFIG.PIXELS_PER_METER));
  const sideCross = Math.cos(playerAngle) * vy - Math.sin(playerAngle) * vx;
  const side = sideCross > 0 ? '右侧' : '左侧';
  return {
    label: `已偏离盲道 · 易偏航（盲道在${side}约 ${distM}m）`,
    dotColor: 'bg-hazard',
    textColor: 'text-hazard',
  };
}

function getGoalDirectionLabel(simState: SimulationState): { text: string; degOffset: number } {
  const toGoal = Math.atan2(
    simState.goalPos.y - simState.player.y,
    simState.goalPos.x - simState.player.x,
  );
  let diff = toGoal - simState.player.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const deg = Math.round((diff * 180) / Math.PI);
  const dest = simState.challengeMode === 'blind-return' ? '回程安全路缘' : '药店';

  if (Math.abs(deg) <= 18) return { text: `${dest}在正前方`, degOffset: deg };
  if (deg > 18 && deg < 115) return { text: `${dest}在右前方`, degOffset: deg };
  if (deg < -18 && deg > -115) return { text: `${dest}在左前方`, degOffset: deg };
  return { text: `${dest}在身后（请转身）`, degOffset: deg };
}

export function WalkHud({
  simState,
  visionMode,
  peekingClear,
  soundCaption,
  view3D,
  muted,
  aiOpen,
  onSetPeekingClear,
  onToggleMute,
  onToggleAi,
  onTriggerSonar,
  onRequestHelp,
  onTriggerReveal,
  onFpPad,
}: WalkHudProps) {
  const chapter = getChapterByVisionMode(visionMode);
  const isBlindReturn = simState.challengeMode === 'blind-return';
  // After the very first bump, nudge the player to "open their eyes" and see what they hit.
  const [hasPeeked, setHasPeeked] = useState(false);
  useEffect(() => {
    if (peekingClear) setHasPeeked(true);
  }, [peekingClear]);
  const showPeekNudge =
    view3D && !hasPeeked && !simState.isRemodeledRun && simState.metrics.bumps.length > 0;
  const targetM = simState.targetMeters || 300;
  const rawProgressPx = isBlindReturn
    ? simState.startPos.x - simState.player.x
    : simState.player.x - simState.startPos.x;
  const progressMeters = Math.min(
    targetM,
    Math.max(0, Math.round(pxToMeters(rawProgressPx))),
  );
  const progressPct = Math.min(100, Math.round((progressMeters / targetM) * 100));
  const surfaceInfo = getSurfaceReadout(
    simState.player.surface,
    simState.remodel['silent-crosswalk'],
    simState.trafficLight.phase,
    simState.player.x,
    simState.player.y,
    simState.player.angle,
    simState.remodel,
  );
  const isOffTactile = simState.player.surface === 'asphalt';
  const compass = getGoalDirectionLabel(simState);
  const isGuiding = simState.guideAssist.active;
  const shouldHighlightHelp =
    !isGuiding &&
    (simState.player.surface === 'asphalt' ||
      simState.metrics.bumps.length > 0 ||
      (simState.player.x >= 750 && simState.player.x <= 955 && !simState.remodel['silent-crosswalk']));

  const isHelperWhisper =
    simState.activeWhisper.includes('手肘') ||
    simState.activeWhisper.includes('一把伞') ||
    simState.activeWhisper.includes('慢点走') ||
    simState.activeWhisper.includes('绿灯亮了') ||
    simState.activeWhisper.includes('擦肩') ||
    simState.activeWhisper.includes('绕开点') ||
    simState.activeWhisper.includes('重新踩回');

  const isCaneDetectWhisper =
    simState.activeWhisper.includes('杖尖「') ||
    simState.activeWhisper.includes('杖尖探到') ||
    simState.activeWhisper.includes('杖尖前方沾到') ||
    simState.activeWhisper.includes('脚下圆点提示砖');

  const isHazardWhisper =
    simState.activeWhisper.includes('磕到了') ||
    simState.activeWhisper.includes('突然断了') ||
    simState.activeWhisper.includes('拦住了') ||
    simState.activeWhisper.includes('碰上了') ||
    simState.activeWhisper.includes('急刹车') ||
    simState.activeWhisper.includes('堵住') ||
    simState.activeWhisper.includes('消失') ||
    simState.activeWhisper.includes('马路牙子') ||
    simState.activeWhisper.includes('商铺墙面');

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-3 pt-3 pb-16 sm:px-5 sm:pt-5 sm:pb-16">
      {/* Minimal Top Edge Anchors — quiet & uncluttered */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-2.5">
        {/* Top-Left: Distance & Underfoot Tactile Readout */}
        <div
          className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 backdrop-blur-md transition-colors ${
            isOffTactile
              ? 'border-hazard/60 bg-[#1a0e11]/82'
              : 'border-slate-800/80 bg-void/75'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="tabular-nums-strict font-mono text-xl font-extrabold text-white sm:text-2xl">
                {progressMeters}
              </span>
              <span className="font-mono text-xs text-slate-400">/ {targetM} m</span>
            </div>
            <span className="h-3.5 w-px bg-slate-800" />
            <div className="flex items-center gap-1.5 text-xs">
              <AlertTriangle
                className={`h-3.5 w-3.5 ${
                  simState.metrics.bumps.length > 0 ? 'text-hazard' : 'text-slate-600'
                }`}
              />
              <span className="tabular-nums-strict font-semibold text-slate-300">
                磕绊 {simState.metrics.bumps.length} 次
              </span>
            </div>
            {simState.isRemodeledRun ? (
              <span className="rounded bg-clear/20 px-1.5 py-0.5 text-[11px] font-bold text-clear">
                改造后重走
              </span>
            ) : isBlindReturn ? (
              <span className="rounded border border-tactile/45 bg-tactile/15 px-1.5 py-0.5 text-[10px] font-bold text-tactile">
                回程 · 真实全盲
              </span>
            ) : (
              <span className="hidden rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 sm:inline">
                {chapter.shortLabel}
              </span>
            )}
          </div>

          <div className="mt-2 h-1 w-44 overflow-hidden rounded-full bg-slate-800/90 sm:w-56">
            <div
              className="h-full rounded-full bg-tactile/90 transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center gap-2 text-xs">
            <Footprints className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${surfaceInfo.dotColor}`} />
            <span className={`font-semibold ${surfaceInfo.textColor}`}>{surfaceInfo.label}</span>
          </div>
        </div>

        {/* Top-Center: Quiet Spatial Orientation */}
        <div className="pointer-events-none hidden items-center gap-2 rounded-full border border-slate-800/70 bg-void/70 px-3.5 py-1.5 text-xs font-semibold text-slate-300 backdrop-blur-md lg:flex">
          <Compass
            className="h-3.5 w-3.5 text-clear transition-transform duration-150"
            style={{ transform: `rotate(${compass.degOffset}deg)` }}
          />
          <span>{compass.text}</span>
          <span className="text-slate-700">|</span>
          <span className="font-mono text-slate-400">剩 {Math.max(0, targetM - progressMeters)}m</span>
        </div>

        {/* Top-Right: Only 3 Essential Controls (Peek Reality + Reveal/Remodel + Sound) */}
        <div className="pointer-events-auto flex items-center gap-2">
          {view3D && (
            <div className="relative">
              <button
                type="button"
                onPointerDown={() => onSetPeekingClear(true)}
                onPointerUp={() => onSetPeekingClear(false)}
                onPointerLeave={() => onSetPeekingClear(false)}
                onPointerCancel={() => onSetPeekingClear(false)}
                aria-describedby={showPeekNudge ? 'peek-nudge' : undefined}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold backdrop-blur-md transition-colors ${
                  peekingClear
                    ? 'border-clear bg-clear text-void'
                    : showPeekNudge
                      ? 'border-sonar bg-sonar/20 text-white shadow-[0_0_22px_rgba(60,211,224,0.45)]'
                      : 'border-slate-700/90 bg-void/75 text-slate-200 hover:border-sonar hover:text-white'
                }`}
              >
                <Glasses className="h-4 w-4" />
                <span>{peekingClear ? '正在睁眼对照' : '按住睁眼对照'}</span>
              </button>
              {showPeekNudge && (
                <div
                  id="peek-nudge"
                  role="status"
                  className="ink-fade-in absolute right-0 top-full mt-2 w-max max-w-[230px] rounded-xl border border-sonar/60 bg-[#071a1d]/92 px-3 py-2 text-xs font-bold leading-relaxed text-cyan-100 shadow-[0_0_24px_rgba(60,211,224,0.3)]"
                >
                  ↑ 刚才撞到了什么？按住看一眼
                  <span className="hidden lg:inline">（或按住 F）</span>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onTriggerReveal}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-tactile/50 bg-tactile/15 px-3 py-2 text-xs font-bold text-tactile backdrop-blur-md transition-colors hover:bg-tactile hover:text-void"
          >
            <Eye className="h-4 w-4" />
            <span>{isBlindReturn ? '跳过直接整改' : '拉亮复盘'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-800 bg-void/75 px-3 py-2 text-xs font-bold text-slate-300 backdrop-blur-md hover:border-slate-600 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-tactile" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom Area: AI Companion Drawer + Quiet Ambient Sound Caption + Documentary Whisper + Controls */}
      <div className="relative z-10 space-y-2.5">
        <AiCompanionDrawer
          open={aiOpen}
          onClose={onToggleAi}
          simState={simState}
          visionMode={visionMode}
          muted={muted}
        />

        {soundCaption && (
          <div className="mx-auto flex justify-center">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide backdrop-blur-md transition-opacity ${
                soundCaption.tone === 'clear'
                  ? 'border-clear/40 bg-clear/10 text-clear'
                  : soundCaption.tone === 'traffic'
                    ? 'border-amber-500/35 bg-void/75 text-amber-200/90'
                    : 'border-slate-800/80 bg-void/65 text-slate-400'
              }`}
            >
              <Volume2 className="h-3 w-3 shrink-0 opacity-75" />
              <span>[ {soundCaption.text} ]</span>
            </div>
          </div>
        )}

        {simState.whisperTimer > 0 && simState.activeWhisper && (
          <div className="mx-auto max-w-xl">
            <div
              className={`rounded-xl border px-4 py-2.5 text-center text-sm font-medium leading-relaxed backdrop-blur-md shadow-2xl ${
                isHelperWhisper
                  ? 'border-clear/55 bg-[#091c16]/90 text-emerald-100'
                  : isCaneDetectWhisper
                    ? 'border-tactile/60 bg-[#1a150b]/90 text-amber-100'
                    : isHazardWhisper
                      ? 'border-rose-900/70 bg-[#1a0d10]/85 text-rose-100'
                      : 'border-slate-800/80 bg-void/85 text-slate-200'
              }`}
            >
              {simState.activeWhisper}
            </div>
          </div>
        )}

        <div className="flex items-end justify-between gap-3">
          {/* Touch D-pad shown ONLY on touch/mobile/tablet screens (< lg) so desktop has ZERO duplicate direction controls! */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1 sm:gap-1.5 lg:hidden">
            <div />
            <button
              type="button"
              aria-label="向前走"
              onPointerDown={() => onFpPad(1, 0)}
              onPointerUp={() => onFpPad(0, 0)}
              onPointerLeave={() => onFpPad(0, 0)}
              onPointerCancel={() => onFpPad(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-void/80 text-slate-200 active:bg-tactile active:text-void"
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
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-void/80 text-slate-200 active:bg-tactile active:text-void"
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
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-void/80 text-slate-200 active:bg-tactile active:text-void"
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
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-void/80 text-slate-200 active:bg-tactile active:text-void"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          {/* Single understated desktop keyboard cue that gently fades away once you've walked 8 meters */}
          <p
            className={`hidden rounded-lg border border-slate-800/70 bg-void/65 px-3.5 py-2 text-xs text-slate-400 backdrop-blur transition-opacity duration-700 lg:block ${
              progressMeters >= 8 ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-200">W/↑</kbd> 前进 ·{' '}
            <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-200">A/D</kbd> 转头 ·{' '}
            <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-200">空格</kbd> 敲杖 ·{' '}
            <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-200">H</kbd> 求助 ·{' '}
            <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-200">V</kbd> 问 AI ·{' '}
            <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-200">按住 F</kbd> 睁眼
          </p>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              aria-pressed={aiOpen}
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleAi();
              }}
              className={`inline-flex min-h-[52px] items-center gap-1.5 whitespace-nowrap rounded-2xl border px-3 py-3 text-xs font-extrabold backdrop-blur-md transition-all active:scale-95 sm:px-3.5 sm:text-sm ${
                aiOpen
                  ? 'border-sonar bg-sonar/20 text-cyan-100 shadow-[0_0_20px_rgba(60,211,224,0.28)]'
                  : 'border-slate-700/80 bg-void/80 text-slate-200 hover:border-sonar hover:text-sonar'
              }`}
            >
              <Headphones className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
              <span>听途 AI</span>
              <kbd className="hidden rounded border border-current/35 px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                V
              </kbd>
            </button>

            <button
              type="button"
              disabled={isGuiding}
              onPointerDown={(e) => {
                e.stopPropagation();
                onRequestHelp();
              }}
              className={`inline-flex min-h-[52px] items-center gap-1.5 whitespace-nowrap rounded-2xl border px-3.5 py-3 text-xs font-extrabold backdrop-blur-md transition-all active:scale-95 sm:px-4 sm:text-sm ${
                isGuiding
                  ? 'border-clear/70 bg-clear/25 text-emerald-100'
                  : shouldHighlightHelp
                    ? 'border-clear/75 bg-clear/20 text-clear shadow-[0_0_20px_rgba(56,201,138,0.28)] hover:bg-clear hover:text-void'
                    : 'border-slate-700/80 bg-void/80 text-slate-200 hover:border-clear hover:text-clear'
              }`}
            >
              <HeartHandshake className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
              <span className="hidden sm:inline">{isGuiding ? '路人引路中' : '向路人求助'}</span>
              <span className="sm:hidden">{isGuiding ? '引路中' : '求助路人'}</span>
              {!isGuiding && (
                <kbd className="hidden rounded border border-current/35 px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                  H
                </kbd>
              )}
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTriggerSonar();
              }}
              className="inline-flex min-h-[52px] items-center gap-1.5 whitespace-nowrap rounded-2xl border border-tactile/60 bg-tactile/15 px-3.5 py-3 text-xs font-extrabold text-ivory shadow-[0_0_20px_rgba(244,184,58,0.18)] backdrop-blur-md transition-transform active:scale-95 hover:bg-tactile hover:text-void sm:gap-2 sm:px-5 sm:text-sm"
            >
              <Radio className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
              <span className="hidden sm:inline">扫杖探路</span>
              <span className="sm:hidden">扫杖</span>
              <kbd className="hidden rounded border border-current/40 px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                Space
              </kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
