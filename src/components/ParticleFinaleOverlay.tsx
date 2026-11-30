import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Film,
  QrCode,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { HONEST_BOUNDARIES } from '../core/accessibilityFacts';
import { WalkReport } from '../core/reportBuilder';

type FinalePhase = 'cue' | 'video' | 'ending';

interface ParticleFinaleOverlayProps {
  report: WalkReport;
  bikeLiftedByPlayer: boolean;
  cityLightsCount: number;
  helpUsedCount: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenShareModal: () => void;
  onReplayWalk: () => void;
}

function getFinaleVideoUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const baseUrl = metaEnv?.BASE_URL ?? './';
  const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalized}video/light-path-finale.mp4`;
}

/**
 * Seamless theatrical finale triggered upon arriving at the 24H Pharmacy (300m):
 * 1) Brief black ink breath (`1.6s`) after the pharmacy door chime
 * 2) Full-screen golden-particle citizen-silhouette short film (`light-path-finale.mp4`)
 * 3) Poetic black-canvas closing screen with studio voiceover (`ending-light.mp3`):
 *    "这条路还没修完。但黑夜里，多了一盏灯。"
 */
export function ParticleFinaleOverlay({
  report,
  bikeLiftedByPlayer,
  cityLightsCount,
  helpUsedCount,
  muted,
  onToggleMute,
  onOpenShareModal,
  onReplayWalk,
}: ParticleFinaleOverlayProps) {
  const [phase, setPhase] = useState<FinalePhase>('cue');
  const [videoTimeSec, setVideoTimeSec] = useState<number>(0);
  const [videoReady, setVideoReady] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const endingVoicedRef = useRef<boolean>(false);

  const enterEnding = useCallback(() => {
    setPhase('ending');
  }, []);

  const enterVideo = useCallback(() => {
    setVideoTimeSec(0);
    setVideoReady(false);
    setPhase('video');
  }, []);

  // Phase 1: short 1.6s quiet arrival breath before golden-particle video begins
  useEffect(() => {
    if (phase !== 'cue') return;
    const tid = window.setTimeout(() => {
      enterVideo();
    }, 1650);
    return () => window.clearTimeout(tid);
  }, [phase, enterVideo]);

  // Phase 2: kick off video playback cleanly & guard against autoplay restrictions
  useEffect(() => {
    if (phase !== 'video') return;
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.currentTime = 0;

    const p = video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Fallback: retry muted if browser blocked unmuted video autoplay
        video.muted = true;
        void video.play().catch(() => {
          enterEnding();
        });
      });
    }
  }, [phase, enterEnding]);

  // Keep video audio in sync with global mute toggle while playing
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  // Phase 3: play warm piano tail + mastered studio closing voiceover once
  useEffect(() => {
    if (phase !== 'ending') {
      endingVoicedRef.current = false;
      return;
    }
    if (endingVoicedRef.current) return;
    endingVoicedRef.current = true;
    soundEngine.startFinaleWarmPad();
    const tid = window.setTimeout(() => {
      soundEngine.playVoiceClip('ending-light', 0.96);
    }, 360);
    return () => window.clearTimeout(tid);
  }, [phase]);

  // Keyboard shortcut: Space / Escape skips cue or video cleanly
  useEffect(() => {
    if (phase === 'ending') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        if (phase === 'cue') {
          enterVideo();
        } else {
          enterEnding();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, enterVideo, enterEnding]);

  const showBridgeCaption = phase === 'video' && videoTimeSec >= 5.6;

  return (
    <div
      className="fixed inset-0 z-40 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#020408] text-[#f3ece0] select-none"
      role="dialog"
      aria-modal="true"
      aria-label="微光终章"
    >
      {/* Top-right restrained gallery controls */}
      <div className="fixed right-5 top-5 z-50 flex items-center gap-2.5 sm:right-8 sm:top-7">
        {phase === 'video' && (
          <button
            type="button"
            onClick={enterEnding}
            className="inline-flex min-h-[36px] items-center gap-1.5 border border-white/15 bg-black/55 px-3.5 py-1.5 text-xs tracking-wider text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5 text-[#f4b83a]" />
            <span>跳过短片</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? '开启声音' : '静音'}
          className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/55 text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-slate-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#f4b83a]" />
          )}
        </button>
      </div>

      {/* Phase 1: Quiet ink breath after pharmacy arrival */}
      {phase === 'cue' && (
        <div
          onClick={enterVideo}
          className="cinema-caption-enter flex cursor-pointer flex-col items-center justify-center space-y-4 px-6 text-center"
        >
          <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.28em] text-[#f4b83a]/90">
            <Sparkles className="h-3.5 w-3.5" />
            <span>✦ {cityLightsCount} / 3 · 24H 社区大药房已抵达</span>
          </span>
          <h2 className="font-art-serif text-2xl font-normal tracking-[0.12em] text-[#f6efe2] sm:text-3xl">
            门铃叮咚响起。雨夜里，多了一点暖光。
          </h2>
        </div>
      )}

      {/* Phase 2: Full-screen golden-particle citizen-silhouette cinema film */}
      {phase === 'video' && (
        <div className="relative flex h-full w-full items-center justify-center bg-black">
          <video
            ref={videoRef}
            src={getFinaleVideoUrl()}
            playsInline
            preload="auto"
            onCanPlay={() => setVideoReady(true)}
            onTimeUpdate={(e) => setVideoTimeSec(e.currentTarget.currentTime)}
            onEnded={enterEnding}
            onError={enterEnding}
            className={`h-full w-full object-contain transition-opacity duration-700 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Subtle top/bottom feather vignette melting video edges seamlessly into black */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(0,0,0,0.68)_100%)]"
          />

          {/* Poetic bridge line entering in the final 4 seconds of the golden particle bloom */}
          <div
            className={`pointer-events-none fixed inset-x-6 bottom-12 z-30 flex justify-center text-center transition-all duration-1000 sm:bottom-16 ${
              showBridgeCaption
                ? 'translate-y-0 opacity-100 blur-0'
                : 'translate-y-2 opacity-0 blur-[4px]'
            }`}
          >
            <p
              className="max-w-2xl px-8 py-3 font-art-serif text-lg tracking-[0.14em] text-[#faeed8] drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] sm:text-2xl"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0) 75%)',
              }}
            >
              当街角每一个普通人，都顺手多推了那半米——
            </p>
          </div>
        </div>
      )}

      {/* Phase 3: Minimalist gallery closing canvas */}
      {phase === 'ending' && (
        <div className="cinema-caption-enter relative flex h-full w-full flex-col items-center justify-between overflow-y-auto px-6 py-12 sm:px-10 sm:py-14">
          {/* Subtle warm radial ember glow at the horizon */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(244,184,58,0.11)_0%,rgba(6,10,18,0.92)_56%,#020408_100%)]"
          />

          {/* Top Braille + Micro-light tally */}
          <div className="relative z-10 flex items-center gap-3 text-[11px] tracking-[0.26em] text-[#d6bb80]/80">
            <span>⠉ 看不见的 300 米</span>
            <span className="text-white/20">|</span>
            <span className="inline-flex items-center gap-1.5 text-[#f4b83a]">
              <Sparkles className="h-3 w-3" />
              <span>城市微光 ✦ {cityLightsCount} / 3</span>
            </span>
          </div>

          {/* Center Hero Couplet + Quiet Journey Recap */}
          <div className="relative z-10 my-auto flex w-full max-w-3xl flex-col items-center py-8 text-center">
            <div className="tactile-stripe-bar mb-7 h-1 w-14 opacity-80" aria-hidden="true" />

            <h1 className="font-art-serif text-3xl font-semibold leading-[1.6] tracking-[0.12em] text-[#faf4e8] sm:text-[46px]">
              这条路还没修完。
              <br />
              <span className="text-[#f4c96b]">但黑夜里，多了一盏灯。</span>
            </h1>

            <p className="mt-5 max-w-xl font-art-calligraphy text-base leading-relaxed text-[#d9ceba]/85 sm:text-lg">
              拦住脚步的往往不是恶意，只是赶时间多停出来的那半米。
              <br className="hidden sm:inline" />
              把盲道还给脚下，让每一次独行都不必提心吊胆。
            </p>

            {/* Hairline Journey Metrics Strip (zero bulky boxes) */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-y border-white/10 px-4 py-3 text-xs tracking-wide text-slate-300/90 sm:text-sm">
              <span>
                磕绊{' '}
                <strong className="tabular-nums-strict font-mono text-white">
                  {report.totalBumps}
                </strong>{' '}
                次
              </span>
              <span className="text-white/15">·</span>
              <span>
                08:42 蓝单车{' '}
                <strong className={bikeLiftedByPlayer ? 'text-[#38c98a]' : 'text-[#f4b83a]'}>
                  {bikeLiftedByPlayer ? '已亲手抬回白线' : '绕行经过'}
                </strong>
              </span>
              <span className="text-white/15">·</span>
              <span>
                路人搭肘{' '}
                <strong className="tabular-nums-strict font-mono text-white">
                  {helpUsedCount}
                </strong>{' '}
                次
              </span>
              <span className="text-white/15">·</span>
              <span>
                用时{' '}
                <strong className="tabular-nums-strict font-mono text-white">
                  {Math.max(1, Math.round(report.elapsedSec))}s
                </strong>
              </span>
            </div>

            {/* 3 Micro-Actions (ultra-clean hairline columns) */}
            <div className="mt-7 grid w-full max-w-2xl grid-cols-1 gap-4 border-b border-white/10 pb-7 text-left sm:grid-cols-3 sm:gap-6">
              <div className="space-y-1">
                <p className="font-mono text-[10px] tracking-[0.22em] text-[#f4b83a]/85">
                  01 · 停单车多推半米
                </p>
                <p className="text-xs leading-relaxed text-slate-300/85">
                  离车前低头看一眼，不让车轮压住黄色 4mm 盲道凸棱。
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-[10px] tracking-[0.22em] text-[#f4b83a]/85">
                  02 · 助盲先轻声询问
                </p>
                <p className="text-xs leading-relaxed text-slate-300/85">
                  征得同意后递出手肘，半步领先，绝不突然拉扯手臂或盲杖。
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-[10px] tracking-[0.22em] text-[#f4b83a]/85">
                  03 · 说清方向与距离
                </p>
                <p className="text-xs leading-relaxed text-slate-300/85">
                  用“十一点方向两米有台阶”替代含糊的“往那边走”。
                </p>
              </div>
            </div>

            {/* Clean Primary & Ghost Actions */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenShareModal}
                className="inline-flex min-h-[46px] items-center gap-2 bg-[#f4b83a] px-6 py-2.5 text-sm font-extrabold tracking-wide text-[#05080f] shadow-[0_0_28px_rgba(244,184,58,0.28)] transition-all hover:bg-[#fcd26d] active:scale-[0.98]"
              >
                <QrCode className="h-4 w-4" />
                <span>保存行动分享卡</span>
              </button>

              <button
                type="button"
                onClick={enterVideo}
                className="inline-flex min-h-[46px] items-center gap-2 border border-white/20 bg-white/[0.03] px-5 py-2.5 text-xs font-semibold tracking-wider text-slate-200 transition-colors hover:border-[#f4b83a]/60 hover:text-white"
              >
                <Film className="h-3.5 w-3.5 text-[#f4b83a]" />
                <span>重播微光短片</span>
              </button>

              <button
                type="button"
                onClick={onReplayWalk}
                className="inline-flex min-h-[46px] items-center gap-2 border border-white/15 bg-transparent px-5 py-2.5 text-xs font-semibold tracking-wider text-slate-300 transition-colors hover:border-white/40 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>再走一遍 300 米</span>
              </button>
            </div>
          </div>

          {/* Subtle bottom honesty disclaimer */}
          <p className="relative z-10 text-center text-[10px] tracking-wider text-slate-500">
            {HONEST_BOUNDARIES.NOT_NAVIGATION} · {HONEST_BOUNDARIES.PRIVACY_OFFLINE}
          </p>
        </div>
      )}
    </div>
  );
}
