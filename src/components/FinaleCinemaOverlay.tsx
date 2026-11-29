import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Map as MapIcon,
  Moon,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine, VoiceClipId } from '../audio/soundEngine';

export const FINALE_TOTAL_DURATION_SEC = 25.0;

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
    atSec: 6.5,
    clipId: 'finale-2',
    landmarkTag: 'GB 50763 绕行盲道 · 有声绿灯斑马线',
    caption: '单车退回白线框，断头路铺上绕行砖，无声路口也有了清脆的绿灯提示音。',
  },
  {
    atSec: 12.8,
    clipId: 'finale-3',
    landmarkTag: '畅通无阻人行道 · 暖灯照亮回程',
    caption: '但三百米能不能真正走通，光靠施工和整治，还不够。',
  },
  {
    atSec: 17.4,
    clipId: 'finale-4',
    landmarkTag: '温情常在 · 无障碍的最后半米',
    caption: '它还藏在把单车多推半米的善意里。温情常在，最后半米，需要你的力量。',
  },
];

interface FinaleCinemaOverlayProps {
  elapsedSec: number;
  muted: boolean;
  onToggleMute: () => void;
  onSkipToCard: () => void;
  onReplayCinema: () => void;
  onOpenShareModal: () => void;
  onRewalkManually: () => void;
  onBackToPanorama: () => void;
}

/**
 * Post-remodel 3D Warm-Night Auto-Cinema HUD + Closing Documentary Epilogue Card.
 * Synchronizes 4 real neural Chinese voice narration beats with the 3D camera gliding past
 * all 4 repaired street landmarks, then settles on a warm, restrained closing epilogue card.
 */
export function FinaleCinemaOverlay({
  elapsedSec,
  muted,
  onToggleMute,
  onSkipToCard,
  onReplayCinema,
  onOpenShareModal,
  onRewalkManually,
  onBackToPanorama,
}: FinaleCinemaOverlayProps) {
  const [epilogueOpen, setEpilogueOpen] = useState(false);
  const triggeredBeatsRef = useRef<Set<number>>(new Set());
  const chirpFiredRef = useRef(false);

  // Reset triggers when replaying from 0
  useEffect(() => {
    if (elapsedSec < 0.2) {
      triggeredBeatsRef.current.clear();
      chirpFiredRef.current = false;
      setEpilogueOpen(false);
    }
  }, [elapsedSec]);

  // Trigger timed real-human voice beats & green-light crosswalk chirp cleanly in sync with 3D camera!
  useEffect(() => {
    if (epilogueOpen) return;

    FINALE_BEATS.forEach((beat, idx) => {
      if (elapsedSec >= beat.atSec && !triggeredBeatsRef.current.has(idx)) {
        triggeredBeatsRef.current.add(idx);
        soundEngine.playVoiceClip(beat.clipId, 0.92);
      }
    });

    // Soft audible green-light chirp right as camera glides across the repaired crosswalk (~15.5s)!
    if (elapsedSec >= 15.6 && !chirpFiredRef.current) {
      chirpFiredRef.current = true;
      soundEngine.playCrosswalkChirp();
    }

    if (elapsedSec >= FINALE_TOTAL_DURATION_SEC - 0.15) {
      setEpilogueOpen(true);
    }
  }, [elapsedSec, epilogueOpen]);

  const progressPct = Math.min(100, Math.round((elapsedSec / FINALE_TOTAL_DURATION_SEC) * 100));
  const activeBeat =
    [...FINALE_BEATS].reverse().find((b) => elapsedSec >= b.atSec) ?? FINALE_BEATS[0];

  const handleSkip = () => {
    soundEngine.stopSpeech();
    setEpilogueOpen(true);
    onSkipToCard();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-4 pt-4 pb-16 sm:px-8 sm:pt-6 sm:pb-16 select-none">
      {/* Subtle cinema letterbox vignette */}
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#060a12]/65 via-transparent to-[#050911]/85"
        aria-hidden="true"
      />

      {/* Top Cinema Bar */}
      <header className="relative z-10 flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-amber-300/30 bg-[#0a101b]/75 px-3.5 py-1.5 text-xs font-semibold text-amber-100 backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-tactile" />
          <span className="font-art-serif tracking-wider">雨停暖夜 · 改造后实景巡游</span>
          <span className="hidden h-3 w-px bg-slate-700 sm:inline" />
          <span className="hidden text-[11px] text-emerald-300 sm:inline">
            {activeBeat.landmarkTag}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-slate-700/80 bg-[#0a101b]/75 px-3 py-1.5 text-xs text-slate-200 backdrop-blur-md hover:border-tactile"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-tactile" />
            )}
          </button>

          {!epilogueOpen && (
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#0a101b]/75 px-3.5 py-1.5 text-xs font-bold text-slate-200 backdrop-blur-md transition-colors hover:border-clear hover:text-clear"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>跳过巡游</span>
            </button>
          )}
        </div>
      </header>

      {/* Final Warm Documentary Epilogue Card (fades in smoothly when the 3D cruise arrives at the pharmacy!) */}
      {epilogueOpen ? (
        <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 items-center justify-center py-4">
          <section className="ink-paper-surface ink-fade-in pointer-events-auto w-full rounded-2xl border border-[#d6bb80]/35 bg-[#090f19]/88 p-6 text-center shadow-[0_24px_80px_rgba(0,0,0,0.82)] backdrop-blur-md sm:p-9">
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-clear/45 bg-clear/12 px-3.5 py-1 font-art-serif text-xs tracking-[0.2em] text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-clear shadow-[0_0_8px_#38c98a]" />
                雨停了 · 300 米盲道已全部打通
              </span>
            </div>

            <h2 className="mt-5 font-art-calligraphy text-2xl font-normal leading-snug text-[#f6efe0] sm:text-4xl">
              温情常在，无障碍的最后半米，需要你的力量。
            </h2>

            <p className="mx-auto mt-4 max-w-xl font-art-serif text-sm leading-relaxed text-[#dfd4be]/90 sm:text-base">
              近年来，《无障碍环境建设法》落地施行，各地持续推进盲道专项整治与无声路口改造。
              而真正让这 300 米每天都走得通的，还有每一次停共享单车时多往白线框里推半米、每一次在雨夜里轻声问一句“需要帮忙吗”的日常善意。
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenShareModal}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-lg hover:bg-amber-300"
              >
                <Download className="h-4 w-4" />
                <span>战报海报 &amp; 助盲三件事</span>
              </button>

              <button
                type="button"
                onClick={onRewalkManually}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-clear/60 bg-clear/15 px-4 py-2.5 text-xs font-extrabold text-clear hover:bg-clear hover:text-void sm:text-sm"
              >
                <Moon className="h-4 w-4" />
                <span>戴回视障视角，亲手重走对照</span>
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 border-t border-[#e9dfc9]/10 pt-3.5 text-xs text-slate-400">
              <button
                type="button"
                onClick={onReplayCinema}
                className="inline-flex items-center gap-1.5 transition-colors hover:text-tactile"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重播雨停暖夜实景</span>
              </button>
              <span className="text-slate-700">|</span>
              <button
                type="button"
                onClick={onBackToPanorama}
                className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>返回全景地图</span>
              </button>
            </div>
          </section>
        </main>
      ) : (
        /* Active Cruise Synchronized Subtitles + Warm Progress Bar */
        <footer className="relative z-10 mx-auto w-full max-w-2xl space-y-3 text-center">
          <p
            key={activeBeat.clipId}
            className="ink-fade-in rounded-2xl border border-[#d6bb80]/25 bg-[#080d16]/78 px-5 py-3.5 font-art-serif text-base leading-relaxed text-[#f4ecdd] shadow-2xl backdrop-blur-md sm:text-xl"
          >
            {activeBeat.caption}
          </p>

          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-tactile to-clear transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] text-slate-400">{progressPct}%</span>
          </div>
        </footer>
      )}
    </div>
  );
}
