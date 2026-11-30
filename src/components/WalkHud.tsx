import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Compass,
  Eye,
  Glasses,
  HeartHandshake,
  Radio,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  onChangeVisionMode: (mode: VisionModeId) => void;
  onSetPeekingClear: (peeking: boolean) => void;
  onToggleView3D: () => void;
  onToggleMute: () => void;
  onToggleShake: () => void;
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
      label: '脚下 · 4mm 条形盲道（凸棱稳行）',
      dotColor: 'bg-[#f4b83a]',
      textColor: 'text-[#f4d180]',
    };
  }
  if (surface === 'tactile-dot') {
    return {
      label: '脚下 · 圆点提示砖（转弯 / 路口）',
      dotColor: 'bg-[#f4b83a]',
      textColor: 'text-[#fde68a]',
    };
  }
  if (surface === 'crosswalk') {
    return {
      label: audibleCrosswalk
        ? lightPhase === 'green'
          ? '斑马线 · 绿灯提示音已响（可通行）'
          : '斑马线 · 红灯等待中'
        : '无声斑马线 · 听清车流声再走',
      dotColor: audibleCrosswalk && lightPhase === 'green' ? 'bg-[#38c98a]' : 'bg-[#3cd3e0]',
      textColor: audibleCrosswalk && lightPhase === 'green' ? 'text-[#38c98a]' : 'text-[#8ceaf2]',
    };
  }
  const nearest = getNearestTactilePoint(playerX, playerY, remodel);
  const vx = nearest.x - playerX;
  const vy = nearest.y - playerY;
  const distM = Math.max(1, Math.round(Math.hypot(vx, vy) / WORLD_CONFIG.PIXELS_PER_METER));
  const sideCross = Math.cos(playerAngle) * vy - Math.sin(playerAngle) * vx;
  const side = sideCross > 0 ? '右侧' : '左侧';
  return {
    label: `已偏离盲道 · 盲道在${side}约 ${distM}m`,
    dotColor: 'bg-[#ef5350]',
    textColor: 'text-[#fca5a5]',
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
  const dest = simState.challengeMode === 'blind-return' ? '回程安全路缘' : '24H 药房';

  if (Math.abs(deg) <= 18) return { text: `${dest} · 正前方`, degOffset: deg };
  if (deg > 18 && deg < 115) return { text: `${dest} · 右前方`, degOffset: deg };
  if (deg < -18 && deg > -115) return { text: `${dest} · 左前方`, degOffset: deg };
  return { text: `${dest} · 身后（请转身）`, degOffset: deg };
}

export function WalkHud({
  simState,
  visionMode,
  peekingClear,
  soundCaption,
  view3D,
  muted,
  onSetPeekingClear,
  onToggleMute,
  onTriggerSonar,
  onRequestHelp,
  onTriggerReveal,
  onFpPad,
}: WalkHudProps) {
  const chapter = getChapterByVisionMode(visionMode);
  const isBlindReturn = simState.challengeMode === 'blind-return';
  const [hasPeeked, setHasPeeked] = useState(false);
  useEffect(() => {
    if (peekingClear) setHasPeeked(true);
  }, [peekingClear]);

  const showPeekNudge =
    view3D && !hasPeeked && !simState.isRemodeledRun && simState.metrics.bumps.length > 0;
  const targetM = simState.targetMeters || 300;
  const rawProgressPx = isBlindReturn
    ? simState.startPos.x - simState.player.x
    : simState.player.x - WORLD_CONFIG.START_POS.x;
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
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-4 pt-4 pb-6 sm:px-8 sm:pt-6 sm:pb-8">
      {/* Minimal Gallery Top Edge Anchors (zero bulky boxes!) */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
        {/* Top-Left: Floating Typography Distance & Underfoot Surface */}
        <div className="pointer-events-auto space-y-2 drop-shadow-[0_2px_14px_rgba(0,0,0,0.92)]">
          <div className="flex items-center gap-2.5 text-[10px] tracking-[0.2em] text-[#e6c785]/90">
            <span>⠉ 傍晚微雨</span>
            <span className="text-white/25">|</span>
            {simState.isRemodeledRun ? (
              <span className="text-[#38c98a]">改造后重走</span>
            ) : isBlindReturn ? (
              <span className="text-[#f4b83a]">回程 · 真实全盲</span>
            ) : (
              <span>{chapter.shortLabel}</span>
            )}
          </div>

          <div className="flex items-baseline gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="tabular-nums-strict font-mono text-2xl font-bold tracking-tight text-[#faf4e8] sm:text-3xl">
                {progressMeters}
              </span>
              <span className="font-mono text-xs text-slate-300/75">/ {targetM} m</span>
            </div>
            {simState.metrics.bumps.length > 0 && (
              <span className="tabular-nums-strict font-mono text-xs text-[#fca5a5]/95">
                磕绊 {simState.metrics.bumps.length} 次
              </span>
            )}
          </div>

          <div className="h-[2px] w-40 bg-white/15 sm:w-48">
            <div
              className="h-full bg-[#f4b83a] shadow-[0_0_8px_rgba(244,184,58,0.55)] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center gap-2 text-xs tracking-wide">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${surfaceInfo.dotColor}`} />
            <span className={`font-medium ${surfaceInfo.textColor}`}>{surfaceInfo.label}</span>
          </div>
        </div>

        {/* Top-Center: Floating Spatial Orientation */}
        <div className="pointer-events-none hidden items-center gap-2 pt-1 text-xs tracking-[0.12em] text-slate-200/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] lg:flex">
          <Compass
            className="h-3.5 w-3.5 text-[#38c98a] transition-transform duration-150"
            style={{ transform: `rotate(${compass.degOffset}deg)` }}
          />
          <span>{compass.text}</span>
          <span className="text-white/25">·</span>
          <span className="tabular-nums-strict font-mono text-slate-300/80">
            剩 {Math.max(0, targetM - progressMeters)}m
          </span>
        </div>

        {/* Top-Right: Crisp Hairline Controls (Peek Reality + Reveal/Remodel + Sound) */}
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
                className={`inline-flex min-h-[38px] items-center gap-1.5 border px-3.5 py-1.5 text-xs font-semibold tracking-wider backdrop-blur-md transition-colors ${
                  peekingClear
                    ? 'border-[#38c98a] bg-[#38c98a] text-[#04070d]'
                    : showPeekNudge
                      ? 'border-[#3cd3e0] bg-[#3cd3e0]/20 text-white shadow-[0_0_22px_rgba(60,211,224,0.42)]'
                      : 'border-white/20 bg-black/45 text-slate-100 hover:border-[#3cd3e0]/75 hover:text-white'
                }`}
              >
                <Glasses className="h-3.5 w-3.5" />
                <span>{peekingClear ? '正在睁眼对照' : '按住睁眼对照'}</span>
              </button>
              {showPeekNudge && (
                <div
                  id="peek-nudge"
                  role="status"
                  className="ink-fade-in absolute right-0 top-full mt-2 w-max max-w-[230px] border border-[#3cd3e0]/60 bg-[#051418]/90 px-3 py-2 text-xs font-medium leading-relaxed text-cyan-100 shadow-[0_0_24px_rgba(60,211,224,0.28)] backdrop-blur-md"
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
            className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#f4b83a]/60 bg-[#f4b83a]/15 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#faeed8] backdrop-blur-md transition-colors hover:bg-[#f4b83a] hover:text-[#04070d]"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{isBlindReturn ? '跳过直接整改' : '拉亮复盘'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex h-[38px] w-[38px] items-center justify-center border border-white/15 bg-black/45 text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#f4b83a]" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom Area: Feathered Sound Caption + Inner Voice + Clean Action Edge */}
      <div className="relative z-10 space-y-2.5">
        {soundCaption && (
          <div className="mx-auto flex justify-center">
            <p
              className={`inline-flex items-center gap-1.5 px-3 py-0.5 text-[11px] tracking-[0.12em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] ${
                soundCaption.tone === 'clear'
                  ? 'text-[#6ee7b7]'
                  : soundCaption.tone === 'traffic'
                    ? 'text-[#fcd34d]'
                    : 'text-slate-300/85'
              }`}
            >
              <Volume2 className="h-3 w-3 shrink-0 opacity-80" />
              <span>[ {soundCaption.text} ]</span>
            </p>
          </div>
        )}

        {simState.whisperTimer > 0 && simState.activeWhisper && (
          <div className="mx-auto max-w-2xl text-center">
            <p
              className={`inline-block px-7 py-2.5 font-art-serif text-sm leading-relaxed tracking-[0.06em] drop-shadow-[0_2px_16px_rgba(0,0,0,0.98)] sm:text-[16px] ${
                isHelperWhisper
                  ? 'text-[#d1fae5]'
                  : isHazardWhisper
                    ? 'text-[#fecdd3]'
                    : 'text-[#f6efe2]'
              }`}
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(2,5,10,0.76) 0%, rgba(2,5,10,0.38) 58%, rgba(2,5,10,0) 84%)',
              }}
            >
              {simState.activeWhisper}
            </p>
          </div>
        )}

        <div className="flex items-end justify-between gap-3">
          {/* Touch D-pad on mobile/tablet (< lg) */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1 sm:gap-1.5 lg:hidden">
            <div />
            <button
              type="button"
              aria-label="向前走"
              onPointerDown={() => onFpPad(1, 0)}
              onPointerUp={() => onFpPad(0, 0)}
              onPointerLeave={() => onFpPad(0, 0)}
              onPointerCancel={() => onFpPad(0, 0)}
              className="flex h-11 w-11 items-center justify-center border border-white/15 bg-black/55 text-slate-200 backdrop-blur-sm active:bg-[#f4b83a] active:text-[#04070d]"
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
              className="flex h-11 w-11 items-center justify-center border border-white/15 bg-black/55 text-slate-200 backdrop-blur-sm active:bg-[#f4b83a] active:text-[#04070d]"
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
              className="flex h-11 w-11 items-center justify-center border border-white/15 bg-black/55 text-slate-200 backdrop-blur-sm active:bg-[#f4b83a] active:text-[#04070d]"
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
              className="flex h-11 w-11 items-center justify-center border border-white/15 bg-black/55 text-slate-200 backdrop-blur-sm active:bg-[#f4b83a] active:text-[#04070d]"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          <p
            className={`hidden text-[11px] tracking-wider text-slate-300/75 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] transition-opacity duration-700 lg:block ${
              progressMeters >= 8 ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <kbd className="font-mono text-[#f4e4bf]">W/↑</kbd> 前进 ·{' '}
            <kbd className="font-mono text-[#f4e4bf]">A/D</kbd> 转头 ·{' '}
            <kbd className="font-mono text-[#f4e4bf]">Space</kbd> 敲杖 ·{' '}
            <kbd className="font-mono text-[#f4e4bf]">H</kbd> 求助 ·{' '}
            <kbd className="font-mono text-[#f4e4bf]">按住 F</kbd> 睁眼
          </p>

          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              disabled={isGuiding}
              onPointerDown={(e) => {
                e.stopPropagation();
                onRequestHelp();
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap border px-4 py-2 text-xs font-semibold tracking-wider backdrop-blur-md transition-all active:scale-95 sm:text-sm ${
                isGuiding
                  ? 'border-[#38c98a]/70 bg-[#38c98a]/20 text-emerald-100'
                  : shouldHighlightHelp
                    ? 'border-[#38c98a]/80 bg-[#38c98a]/15 text-[#6ee7b7] shadow-[0_0_20px_rgba(56,201,138,0.24)] hover:bg-[#38c98a] hover:text-[#04070d]'
                    : 'border-white/20 bg-black/45 text-slate-200 hover:border-[#38c98a]/70 hover:text-white'
              }`}
            >
              <HeartHandshake className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{isGuiding ? '路人引路中' : '向路人求助'}</span>
              <span className="sm:hidden">{isGuiding ? '引路中' : '求助路人'}</span>
              {!isGuiding && (
                <kbd className="hidden font-mono text-[10px] opacity-75 sm:inline">[H]</kbd>
              )}
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTriggerSonar();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap border border-[#f4b83a]/65 bg-[#f4b83a]/15 px-4 py-2 text-xs font-semibold tracking-wider text-[#faeed8] backdrop-blur-md transition-all hover:bg-[#f4b83a] hover:text-[#04070d] active:scale-95 sm:px-5 sm:text-sm"
            >
              <Radio className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">扫杖探路</span>
              <span className="sm:hidden">扫杖</span>
              <kbd className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
