import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, Footprints } from 'lucide-react';
import { ChallengeMode } from '../core/simulation';
import { VisionModeId } from '../core/visionModes';

interface ArrivalEndingOverlayProps {
  isRemodeledRun: boolean;
  challengeMode: ChallengeMode;
  visionMode: VisionModeId;
  onStartBlindReturn: () => void;
  onContinueToReveal: () => void;
}

/**
 * Quiet documentary bookend on destination arrival:
 * - After Stage 1 (极度低视力 300m outbound): holds 1.2s on "买好了。这一趟 300 米，回程还有 300 米。"
 *   then gently presents the pushed Stage 2 progression ("进入回程 · 真实全盲挑战 120m") alongside
 *   an instant judge fast-path ("跳过全盲，直接拉亮全景去整改 →").
 * - After Stage 2 (真实全盲 120m return) OR manual remodeled rewalk: auto-advances cleanly to Reveal after 2.1s.
 */
export function ArrivalEndingOverlay({
  isRemodeledRun,
  challengeMode,
  visionMode,
  onStartBlindReturn,
  onContinueToReveal,
}: ArrivalEndingOverlayProps) {
  const shouldOfferBlindReturn =
    !isRemodeledRun && challengeMode === 'full-300m' && visionMode === 'low-vision';

  const [choicesVisible, setChoicesVisible] = useState(false);
  const finishedRef = useRef(false);

  const finishToRevealOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onContinueToReveal();
  };

  useEffect(() => {
    if (shouldOfferBlindReturn) {
      const revealChoicesTimer = window.setTimeout(() => setChoicesVisible(true), 1250);
      return () => window.clearTimeout(revealChoicesTimer);
    }

    const autoTimer = window.setTimeout(finishToRevealOnce, 2100);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        finishToRevealOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(autoTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shouldOfferBlindReturn]);

  const badgeLabel =
    challengeMode === 'blind-return'
      ? '回程安全路缘 · 全盲挑战完成'
      : '叮咚 · 24 小时药店自动门';

  const headline =
    challengeMode === 'blind-return' ? '安全穿过路口了。' : '买好了。';

  const subline =
    challengeMode === 'blind-return'
      ? '这短短 120 米全盲回程，是无数视障者每天反复面对的日常。现在，拉亮街区，亲手改好它。'
      : isRemodeledRun
        ? '干干净净的 300 米，回程也可以安心自己走回去。'
        : '这一趟 300 米，回程还有 300 米。';

  return (
    <div
      role={shouldOfferBlindReturn ? undefined : 'button'}
      tabIndex={shouldOfferBlindReturn ? undefined : 0}
      aria-label={shouldOfferBlindReturn ? undefined : '抵达终点，轻点或按空格进入全景复盘'}
      onClick={shouldOfferBlindReturn ? undefined : finishToRevealOnce}
      className={`fixed inset-0 z-30 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#03060c]/82 px-6 text-center backdrop-blur-[3px] select-none ${
        shouldOfferBlindReturn ? '' : 'cursor-pointer'
      }`}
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

        {shouldOfferBlindReturn && (
          <div
            className={`space-y-3 pt-4 transition-all duration-700 ${
              choicesVisible
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-2 opacity-0'
            }`}
          >
            <p className="font-art-serif text-xs tracking-[0.16em] text-slate-300/85 sm:text-sm">
              如果此刻眼前彻底沉入黑暗——你愿意试着走一段真正的全盲回程吗？
            </p>

            <div className="flex flex-col items-center justify-center gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onStartBlindReturn}
                className="group inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_24px_rgba(244,184,58,0.28)] transition-all hover:bg-amber-300 active:scale-[0.98]"
              >
                <Footprints className="h-4 w-4" />
                <span>进阶体验 · 回程真实全盲（120m）</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={finishToRevealOnce}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0b1220]/85 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-clear hover:text-clear"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>跳过全盲，直接拉亮全景去整改</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {!shouldOfferBlindReturn && (
        <p className="pointer-events-none fixed bottom-16 z-10 text-[11px] tracking-widest text-slate-400">
          轻点画面或按空格进入全景复盘
        </p>
      )}
    </div>
  );
}
