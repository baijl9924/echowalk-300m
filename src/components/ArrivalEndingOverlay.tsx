import { useEffect, useRef } from 'react';
import { ChallengeMode } from '../core/simulation';

interface ArrivalEndingOverlayProps {
  isRemodeledRun: boolean;
  challengeMode: ChallengeMode;
  onContinueToReveal: () => void;
}

/**
 * Quiet 2.3s documentary bookend on destination arrival:
 * holds briefly on the pharmacy door chime & a single line, then glides smoothly into
 * the unified panoramic survey & remodel view without interrupting the main narrative flow.
 */
export function ArrivalEndingOverlay({
  isRemodeledRun,
  challengeMode,
  onContinueToReveal,
}: ArrivalEndingOverlayProps) {
  const finishedRef = useRef(false);

  const finishOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onContinueToReveal();
  };

  useEffect(() => {
    const autoTimer = window.setTimeout(finishOnce, 2300);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(autoTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const badgeLabel =
    challengeMode === 'blind-return'
      ? '回程安全路缘 · 全盲挑战完成'
      : '叮咚 · 24 小时药店自动门';

  const headline = challengeMode === 'blind-return' ? '安全穿过路口了。' : '买好了。';

  const subline =
    challengeMode === 'blind-return'
      ? '这短短 120 米全盲回程，是无数视障者每天反复面对的日常。'
      : isRemodeledRun
        ? '干干净净的 300 米，回程也可以安心自己走回去。'
        : '这一趟 300 米，回程还有 300 米。';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="抵达终点，轻点或按空格拉亮街区"
      onClick={finishOnce}
      className="fixed inset-0 z-30 flex min-h-screen w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#03060c]/82 px-6 text-center backdrop-blur-[3px] select-none"
    >
      <div className="ink-fade-in relative z-10 max-w-xl space-y-5">
        <div className="flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-clear/40 bg-clear/12 px-3.5 py-1 font-art-serif text-xs tracking-[0.22em] text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-clear shadow-[0_0_8px_#38c98a]" />
            {badgeLabel}
          </span>
        </div>

        <h2 className="font-art-calligraphy text-4xl font-normal tracking-wider text-[#f4ecdd] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] sm:text-5xl">
          {headline}
        </h2>

        <p
          className={`font-art-serif text-lg leading-relaxed sm:text-2xl ${
            isRemodeledRun ? 'text-emerald-200/95' : 'text-[#dfd0ae]/95'
          }`}
        >
          {subline}
        </p>
      </div>

      <p className="pointer-events-none fixed bottom-16 z-10 text-[11px] tracking-widest text-slate-400">
        轻点画面或按空格拉亮这条街
      </p>
    </div>
  );
}
