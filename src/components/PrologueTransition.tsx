import { useEffect, useRef } from 'react';
import { CollectiveChapter } from '../core/visionModes';

interface PrologueTransitionProps {
  chapter: CollectiveChapter;
  onComplete: () => void;
}

/**
 * Beat 2: 2.85s translucent nocturnal rain interlude floating directly over the live 3D rainy city!
 * As the notebook folds away and WebAudio rain rises, the chapter's artistic calligraphy line
 * breathes open and dissolves gently into the dark rainy street before handing control seamlessly to Act I.
 */
export function PrologueTransition({ chapter, onComplete }: PrologueTransitionProps) {
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const timer = window.setTimeout(finishOnce, 2850);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="序章过场，轻点或按空格跳过直接进入街道"
      onClick={finishOnce}
      className="fixed inset-0 z-20 flex min-h-screen w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#03060c]/50 via-[#03060c]/25 to-[#03060c]/60 px-6 text-center select-none"
    >
      <div className="relative z-10 max-w-2xl space-y-6">
        <div className="ink-dissolve-prologue flex flex-col items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded border border-[#c8a258]/40 bg-[#c8a258]/8 px-2.5 py-1 font-art-serif text-xs tracking-[0.28em] text-[#d9bc7a]">
            {chapter.volumeTag} · {chapter.sealChar}
          </span>

          <svg
            width="42"
            height="14"
            viewBox="0 0 42 14"
            aria-hidden="true"
            className="opacity-55"
          >
            <circle cx="5" cy="4" r="1.6" fill="#d9bc7a" />
            <circle cx="5" cy="10" r="1.6" fill="#d9bc7a" opacity="0.35" />
            <circle cx="13" cy="4" r="1.6" fill="#d9bc7a" opacity="0.35" />
            <circle cx="13" cy="10" r="1.6" fill="#d9bc7a" />
            <circle cx="29" cy="4" r="1.6" fill="#d9bc7a" />
            <circle cx="29" cy="10" r="1.6" fill="#d9bc7a" />
            <circle cx="37" cy="4" r="1.6" fill="#d9bc7a" opacity="0.35" />
            <circle cx="37" cy="10" r="1.6" fill="#d9bc7a" />
          </svg>
        </div>

        <div className="ink-dissolve-prologue space-y-3.5">
          <h2 className="font-art-calligraphy text-3xl font-normal leading-snug text-[#f4ecdd] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] sm:text-5xl">
            {chapter.prologueHeadline}
          </h2>
          <p className="font-art-serif text-lg font-normal leading-relaxed text-[#dfd0ae]/95 sm:text-2xl">
            {chapter.prologueSubline}
          </p>
        </div>

        <p className="ink-dissolve-prologue-delay pt-2 font-art-serif text-xs tracking-[0.18em] text-slate-300/80 sm:text-sm">
          {chapter.prologueFootnote}
        </p>
      </div>

      <p className="pointer-events-none fixed bottom-16 z-10 text-[11px] tracking-widest text-slate-400">
        轻点画面或按空格立即走入街道
      </p>
    </div>
  );
}
