import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Download,
  Footprints,
  HandHeart,
  Map as MapIcon,
  Moon,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine, VoiceClipId } from '../audio/soundEngine';
import { WalkReport } from '../core/reportBuilder';

/** Full warm-night post-remodel 3D cruise synced with all 4 voice narration beats. */
export const FINALE_TOTAL_DURATION_SEC = 25.0;
export const FINALE_CRUISE_START_U = 0;

interface FinaleBeat {
  atSec: number;
  clipId: VoiceClipId;
  landmarkTag: string;
  caption: string;
}

const FINALE_BEATS: readonly FinaleBeat[] = [
  {
    atSec: 0.4,
    clipId: 'finale-1',
    landmarkTag: '规范单车停放区 · 盲道恢复净宽',
    caption: '雨停了。近年来，《无障碍环境建设法》落地，越来越多城市的盲道正在被重新整治。',
  },
  {
    atSec: 6.6,
    clipId: 'finale-2',
    landmarkTag: 'GB 50763 绕行盲道 · 有声绿灯斑马线',
    caption: '单车退回白线框，断头路铺上绕行砖，无声路口也有了清脆的绿灯提示音。',
  },
  {
    atSec: 13.0,
    clipId: 'finale-3',
    landmarkTag: '畅通无阻人行道 · 暖灯照亮回程',
    caption: '但三百米能不能真正走通，光靠施工和整治，还不够。',
  },
  {
    atSec: 17.6,
    clipId: 'finale-4',
    landmarkTag: '温情常在 · 无障碍的最后半米',
    caption: '它还藏在把单车多推半米的善意里。温情常在，最后半米，需要你的力量。',
  },
];

interface FinaleCinemaOverlayProps {
  elapsedSec: number;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: () => void;
}

/**
 * Post-remodel 3D Warm-Night Auto-Cinema HUD (feathered gallery subtitle + hairline progress).
 */
export function FinaleCinemaOverlay({
  elapsedSec,
  muted,
  onToggleMute,
  onComplete,
}: FinaleCinemaOverlayProps) {
  const triggeredBeatsRef = useRef<Set<number>>(new Set());
  const chirpFiredRef = useRef(false);
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    soundEngine.stopSpeech();
    onComplete();
  };

  useEffect(() => {
    if (elapsedSec < 0.2) {
      triggeredBeatsRef.current.clear();
      chirpFiredRef.current = false;
      completedRef.current = false;
    }
  }, [elapsedSec]);

  useEffect(() => {
    FINALE_BEATS.forEach((beat, idx) => {
      if (elapsedSec >= beat.atSec && !triggeredBeatsRef.current.has(idx)) {
        triggeredBeatsRef.current.add(idx);
        soundEngine.playVoiceClip(beat.clipId, 0.92);
      }
    });

    if (elapsedSec >= 12.55 && !chirpFiredRef.current) {
      chirpFiredRef.current = true;
      soundEngine.playCrosswalkChirp();
    }

    if (elapsedSec >= FINALE_TOTAL_DURATION_SEC - 0.12) {
      finishOnce();
    }
  }, [elapsedSec]);

  const progressPct = Math.min(100, Math.round((elapsedSec / FINALE_TOTAL_DURATION_SEC) * 100));
  const activeBeat =
    [...FINALE_BEATS].reverse().find((b) => elapsedSec >= b.atSec) ?? FINALE_BEATS[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-5 pt-5 pb-8 sm:px-9 sm:pt-7 sm:pb-10 select-none">
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#02050a]/55 via-transparent to-[#02050a]/85"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-3 text-xs tracking-[0.15em] text-[#faeed8] drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          <Sparkles className="h-3.5 w-3.5 text-[#f4b83a]" aria-hidden="true" />
          <span className="font-art-serif font-semibold">雨停暖夜 · 改造后实景巡游</span>
          <span className="hidden text-white/25 sm:inline">|</span>
          <span className="hidden text-[11px] text-[#6ee7b7] sm:inline">
            {activeBeat.landmarkTag}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/40 text-slate-200 backdrop-blur-md hover:border-[#f4b83a]/60 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#f4b83a]" />
            )}
          </button>

          <button
            type="button"
            onClick={finishOnce}
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-white/15 bg-black/40 px-3.5 py-1.5 text-xs tracking-wider text-slate-200 backdrop-blur-md transition-colors hover:border-[#38c98a]/70 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>跳过巡游</span>
          </button>
        </div>
      </header>

      <footer className="relative z-10 mx-auto w-full max-w-2xl space-y-3.5 text-center">
        <p
          key={activeBeat.clipId}
          className="cinema-caption-enter px-7 py-3 font-art-serif text-base leading-relaxed tracking-[0.06em] text-[#faf4e8] drop-shadow-[0_3px_20px_rgba(0,0,0,0.96)] sm:text-xl"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(2,5,10,0.78) 0%, rgba(2,5,10,0.34) 58%, rgba(2,5,10,0) 82%)',
          }}
        >
          {activeBeat.caption}
        </p>

        <div className="mx-auto flex max-w-md items-center gap-3">
          <div className="h-[2px] flex-1 bg-white/15">
            <div
              className="h-full bg-gradient-to-r from-[#f4b83a] to-[#38c98a] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="font-mono text-[11px] text-slate-300/80">{progressPct}%</span>
        </div>
      </footer>
    </div>
  );
}

interface EpilogueOverlayProps {
  muted: boolean;
  baselineReport: WalkReport | null;
  roleSwapScore: number | null;
  onToggleMute: () => void;
  onOpenShareModal: () => void;
  onRewalkManually: () => void;
  onStartBlindReturn: () => void;
  onReplayRoleSwap: () => void;
  onReplayCinema: () => void;
  onBackToPanorama: () => void;
}

/**
 * Poetic Gallery Closing Epilogue resting over the illuminated warm-night 24H Pharmacy entrance:
 * visually harmonizes with `ending-light.mp3` ("这条路还没修完。但黑夜里，多了一盏灯。") while keeping
 * every measured stat, QR share card CTA, rewalk comparison, and 120m true-blind return challenge intact!
 */
export function EpilogueOverlay({
  muted,
  baselineReport,
  roleSwapScore,
  onToggleMute,
  onOpenShareModal,
  onRewalkManually,
  onStartBlindReturn,
  onReplayRoleSwap,
  onReplayCinema,
  onBackToPanorama,
}: EpilogueOverlayProps) {
  useEffect(() => {
    const tid = window.setTimeout(() => {
      soundEngine.playVoiceClip('ending-light', 0.94);
    }, 450);
    return () => window.clearTimeout(tid);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto px-5 pt-5 pb-8 sm:px-9 sm:pt-7 sm:pb-10 select-none">
      {/* Subtle warm radial ember vignette melting over the HDR warm-night 3D pharmacy street */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_center,rgba(4,8,16,0.72)_0%,rgba(3,6,12,0.84)_62%,rgba(2,4,8,0.94)_100%)]"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-2.5 text-xs tracking-[0.2em] text-[#e6c785]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#38c98a] shadow-[0_0_8px_#38c98a]" />
          <span className="font-art-serif">看不见的 300 米 · 终章</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? '开启声音' : '静音'}
          className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/45 text-slate-200 backdrop-blur-md hover:border-[#f4b83a]/60 hover:text-white"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-slate-500" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#f4b83a]" />
          )}
        </button>
      </header>

      <main className="relative z-10 mx-auto my-auto flex w-full max-w-2xl flex-col items-center py-6 text-center">
        <div className="cinema-caption-enter pointer-events-auto w-full space-y-6">
          <div className="flex flex-col items-center gap-3">
            <span className="tactile-stripe-bar h-1 w-14 opacity-85" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-[0.26em] text-[#6ee7b7]">
              雨停了 · 300 米盲道已全部打通
            </span>
          </div>

          <h2 className="font-art-serif text-3xl font-semibold leading-[1.52] tracking-[0.1em] text-[#faf4e8] drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] sm:text-[42px]">
            这条路还没修完。
            <br />
            <span className="text-[#f4c96b]">但黑夜里，多了一盏灯。</span>
          </h2>

          <p className="mx-auto max-w-xl font-art-calligraphy text-base leading-relaxed text-[#e4d9c5]/90 sm:text-lg">
            温情常在，无障碍的最后半米，需要你的力量——停单车时多推的那半米，和路口那一句“需要帮忙吗？”。
          </p>

          {(baselineReport || roleSwapScore !== null) && (
            <div className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-x-5 gap-y-2 border-y border-white/15 py-3 text-xs tracking-wider text-slate-200">
              {baselineReport && baselineReport.actualMeters > 5 && (
                <>
                  <span>
                    黑暗里磕绊{' '}
                    <strong className="tabular-nums-strict font-mono text-[#fca5a5]">
                      {baselineReport.totalBumps}
                    </strong>{' '}
                    次
                  </span>
                  <span className="text-white/20">·</span>
                  <span>
                    向路人求助{' '}
                    <strong className="tabular-nums-strict font-mono text-[#8ceaf2]">
                      {baselineReport.helpRequests}
                    </strong>{' '}
                    次
                  </span>
                </>
              )}
              {roleSwapScore !== null && (
                <>
                  {baselineReport && baselineReport.actualMeters > 5 && (
                    <span className="text-white/20">·</span>
                  )}
                  <span>
                    助盲三问一次答对{' '}
                    <strong className="tabular-nums-strict font-mono text-[#38c98a]">
                      {roleSwapScore} / 3
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenShareModal}
              className="inline-flex min-h-[46px] items-center gap-2 bg-[#f4b83a] px-6 py-2.5 text-sm font-extrabold tracking-wider text-[#05080f] shadow-[0_0_28px_rgba(244,184,58,0.3)] transition-all hover:bg-[#fcd26d] active:scale-[0.98]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>生成我的分享卡</span>
            </button>

            <button
              type="button"
              onClick={onRewalkManually}
              className="inline-flex min-h-[46px] items-center gap-2 border border-[#38c98a]/65 bg-[#38c98a]/15 px-5 py-2.5 text-xs font-semibold tracking-wider text-[#6ee7b7] backdrop-blur-md transition-colors hover:bg-[#38c98a] hover:text-[#04070d] sm:text-sm"
            >
              <Moon className="h-4 w-4" aria-hidden="true" />
              <span>戴回视障视角，重走改造后 300m</span>
            </button>
          </div>

          {/* Hairline Bonus Challenge Strip: 120m True-Blind Return */}
          <button
            type="button"
            onClick={onStartBlindReturn}
            className="group mx-auto flex w-full max-w-lg items-center justify-between gap-3 border border-[#f4b83a]/40 bg-black/45 px-4 py-3 text-left backdrop-blur-md transition-all hover:border-[#f4b83a] hover:bg-[#f4b83a]/10"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#f4b83a]/40 bg-[#f4b83a]/10 text-[#f4b83a]">
                <Footprints className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-art-serif text-sm font-bold tracking-wide text-[#faf4e8]">
                  进阶玩法 · 回程真实全盲挑战（120m）
                </p>
                <p className="mt-0.5 text-xs text-slate-300/85">
                  关掉微弱余光，仅凭盲杖触觉与车流声逆行穿越围挡与无声路口
                </p>
              </div>
            </div>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[#f4b83a] transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-white/10 pt-4 text-xs tracking-wider text-slate-300/85">
            <button
              type="button"
              onClick={onReplayRoleSwap}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#f4b83a]"
            >
              <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>重玩「换你当路人」</span>
            </button>
            <button
              type="button"
              onClick={onReplayCinema}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#f4b83a]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>重播暖夜巡游</span>
            </button>
            <button
              type="button"
              onClick={onBackToPanorama}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#6ee7b7]"
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>回到街头勘察</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
