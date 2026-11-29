import { useEffect, useRef } from 'react';

interface ArrivalEndingOverlayProps {
  isRemodeledRun: boolean;
  onComplete: () => void;
}

/**
 * 1.95s quiet documentary bookend when reaching the 24h Pharmacy door.
 * Floats directly over the live 3D rain & warm glowing green pharmacy entrance
 * before opening the Act II panoramic reveal.
 */
export function ArrivalEndingOverlay({
  isRemodeledRun,
  onComplete,
}: ArrivalEndingOverlayProps) {
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const timer = window.setTimeout(finishOnce, 1950);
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
      aria-label="已抵达 24 小时药店，轻点或按空格进入全景复盘"
      onClick={finishOnce}
      className="fixed inset-0 z-30 flex min-h-screen w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#03060c]/78 px-6 text-center backdrop-blur-[3px] select-none"
    >
      <div className="ink-fade-in relative z-10 max-w-xl space-y-5">
        <div className="flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-clear/40 bg-clear/12 px-3.5 py-1 font-art-serif text-xs tracking-[0.22em] text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-clear shadow-[0_0_8px_#38c98a]" />
            叮咚 · 24 小时药店自动门
          </span>
        </div>

        <h2 className="font-art-calligraphy text-4xl font-normal tracking-wider text-[#f4ecdd] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] sm:text-5xl">
          买好了。
        </h2>

        <p
          className={`font-art-serif text-lg leading-relaxed sm:text-2xl ${
            isRemodeledRun ? 'text-emerald-200/95' : 'text-[#dfd0ae]/95'
          }`}
        >
          {isRemodeledRun
            ? '干干净净的 300 米，回程也可以安心自己走回去。'
            : '这一趟 300 米，回程还有 300 米。'}
        </p>
      </div>

      <p className="pointer-events-none fixed bottom-16 z-10 text-[11px] tracking-widest text-slate-400">
        轻点画面或按空格进入全景复盘
      </p>
    </div>
  );
}
