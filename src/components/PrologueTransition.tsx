import { useEffect, useRef } from 'react';

interface PrologueTransitionProps {
  onComplete: () => void;
}

/**
 * 2.4s translucent nocturnal rain interlude floating directly over the live 3D camera dive-in
 * before handing full first-person control to the 300m wet rainy-night street.
 */
export function PrologueTransition({ onComplete }: PrologueTransitionProps) {
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const timer = window.setTimeout(finishOnce, 2400);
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
      className="fixed inset-0 z-20 flex min-h-screen w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#02050a]/55 via-[#02050a]/25 to-[#02050a]/60 px-6 text-center select-none"
    >
      <div className="relative z-10 max-w-2xl space-y-5">
        <div className="ink-dissolve-prologue flex flex-col items-center gap-2.5">
          <span className="font-mono text-[11px] tracking-[0.28em] text-[#e6c785]/90">
            ⠉ 傍晚 18:15 · 雨夜盲道
          </span>
        </div>

        <div className="ink-dissolve-prologue space-y-3">
          <h2 className="font-art-calligraphy text-3xl font-normal leading-snug text-[#f6efe2] drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] sm:text-5xl">
            光影碎了，世界只剩模糊的色块。
          </h2>
          <p className="font-art-serif text-base font-normal tracking-[0.12em] text-[#e6d5b2]/95 sm:text-xl">
            踩稳脚下四毫米盲道，听着盲杖回声，走向 300 米外的 24H 药房。
          </p>
        </div>
      </div>

      <p className="pointer-events-none fixed bottom-12 z-10 text-[11px] tracking-[0.2em] text-slate-400">
        轻点画面或按空格立即起步
      </p>
    </div>
  );
}
