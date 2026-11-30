import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  HandHeart,
  SkipForward,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  getLastPickedOption,
  getQuestion,
  isQuestionPhase,
  ROLE_SWAP_QUESTIONS,
  RoleSwapState,
} from '../core/roleSwap';

interface RoleSwapOverlayProps {
  state: RoleSwapState;
  crossingProgress: number;
  showIntro: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPick: (optionId: string) => void;
  onAdvance: () => void;
  onSkip: () => void;
}

const STEP_INDEX: Record<string, number> = { ask: 1, guide: 2, crossing: 2, describe: 3, thanks: 3 };

/**
 * 角色互换「换你当路人」画廊细线交互 HUD：
 * 保留完整的 3 题交互、数字键 1/2/3、过马路进度与道谢页，去掉厚重圆角表单弹窗感，让陈师傅与暖夜路口成为视觉主角。
 */
export function RoleSwapOverlay({
  state,
  crossingProgress,
  showIntro,
  muted,
  onToggleMute,
  onPick,
  onAdvance,
  onSkip,
}: RoleSwapOverlayProps) {
  const [introOpen, setIntroOpen] = useState(showIntro);
  const question = getQuestion(state.phase);
  const last = getLastPickedOption(state);
  const continueRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!introOpen) return;
    const t = window.setTimeout(() => setIntroOpen(false), 2400);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        setIntroOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [introOpen]);

  useEffect(() => {
    if (introOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (question && !state.solved && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
        const idx = Number(e.code.slice(-1)) - 1;
        const opt = question.options[idx];
        if (opt) {
          e.preventDefault();
          onPick(opt.id);
        }
        return;
      }
      if ((e.code === 'Enter' || e.code === 'Space') && (state.solved || state.phase === 'thanks')) {
        if (
          document.activeElement instanceof HTMLButtonElement &&
          document.activeElement !== continueRef.current
        ) {
          return;
        }
        e.preventDefault();
        onAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [introOpen, question, state.solved, state.phase, onPick, onAdvance]);

  useEffect(() => {
    if (!introOpen && (state.solved || state.phase === 'thanks')) {
      continueRef.current?.focus({ preventScroll: true });
    }
  }, [introOpen, state.solved, state.phase]);

  if (introOpen) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label="第二天傍晚，你路过这个修好的路口。轻点或按空格继续"
        onClick={() => setIntroOpen(false)}
        className="fixed inset-0 z-30 flex min-h-screen w-full cursor-pointer flex-col items-center justify-center bg-[#020408]/90 px-6 text-center backdrop-blur-md select-none"
      >
        <div className="cinema-caption-enter max-w-xl space-y-5">
          <div className="inline-flex items-center gap-3 text-[11px] tracking-[0.24em] text-[#e6c785]">
            <span className="tactile-stripe-bar h-1 w-7" aria-hidden="true" />
            <span>第二天傍晚 · 换你当路人</span>
          </div>
          <h2 className="font-art-calligraphy text-3xl font-normal leading-snug text-[#faf4e8] sm:text-5xl">
            你路过这个修好的路口。
          </h2>
          <p className="font-art-serif text-sm leading-relaxed text-[#e3d8c4]/85 sm:text-lg">
            雨停了。红灯亮着，一位拿白色盲杖的男士停在路缘。
          </p>
        </div>
        <p className="pointer-events-none fixed bottom-14 z-10 text-[11px] tracking-[0.2em] text-slate-400">
          轻点画面或按空格继续
        </p>
      </div>
    );
  }

  const step = STEP_INDEX[state.phase] ?? 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-4 pt-4 pb-6 sm:px-8 sm:pt-6 sm:pb-8 select-none">
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#02050a]/55 via-transparent to-[#02050a]/80"
        aria-hidden="true"
      />

      {/* Quiet Gallery Hairline Top Bar */}
      <header className="relative z-10 flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-3 text-xs tracking-[0.16em] text-[#faf4e8] drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          <HandHeart className="h-3.5 w-3.5 text-[#f4b83a]" aria-hidden="true" />
          <span className="font-art-serif font-semibold">换你当路人</span>
          <span className="text-white/25">|</span>
          <span className="font-mono text-[11px] text-[#38c98a]">
            0{Math.min(step, 3)} / 03
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/40 text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#f4b83a]" />
            )}
          </button>

          {state.phase !== 'thanks' && (
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex min-h-[36px] items-center gap-1.5 border border-white/15 bg-black/40 px-3.5 py-1.5 text-xs tracking-wider text-slate-200 backdrop-blur-md transition-colors hover:border-[#38c98a]/70 hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>跳过</span>
            </button>
          )}
        </div>
      </header>

      {/* Right-Docked Hairline Editorial Dialogue Panel (leaves Chen Shifu & crosswalk open on left!) */}
      <main className="relative z-10 mx-auto w-full max-w-4xl landscape:md:mx-0 landscape:md:ml-auto landscape:md:max-w-[430px]">
        {isQuestionPhase(state.phase) && question && (
          <section
            key={question.id}
            className="cinema-caption-enter pointer-events-auto border border-white/15 border-l-2 border-l-[#f4b83a] bg-[#050912]/90 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.68)] backdrop-blur-md sm:p-5"
            aria-labelledby="role-swap-prompt"
          >
            <p className="font-art-serif text-[13px] leading-relaxed text-[#e6dac3]/90 sm:text-sm">
              {question.situation}
            </p>
            <h2
              id="role-swap-prompt"
              className="mt-1.5 font-art-serif text-base font-bold tracking-wide text-[#faf4e8] sm:text-xl"
            >
              {question.prompt}
            </h2>

            <div className="mt-3 space-y-2" role="group" aria-label="选项">
              {question.options.map((opt, idx) => {
                const picked = state.pickedIds.includes(opt.id);
                const tone = picked
                  ? opt.correct
                    ? 'border-[#38c98a] bg-[#38c98a]/15 text-emerald-100'
                    : 'border-[#ef5350]/65 bg-[#ef5350]/10 text-rose-100/75 line-through decoration-[#ef5350]/60'
                  : 'border-white/20 bg-[#0b1322]/90 text-slate-100 hover:border-[#f4b83a]/80 hover:bg-[#131e33]';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={state.solved || picked}
                    onClick={() => onPick(opt.id)}
                    aria-pressed={picked}
                    className={`flex min-h-[44px] w-full items-start gap-2.5 border px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors disabled:cursor-default sm:text-sm ${tone} ${
                      state.solved && !picked ? 'opacity-40' : ''
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-[#f4b83a]">
                      0{idx + 1}
                    </span>
                    <span className="leading-snug">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
              <div aria-live="polite" className="min-w-0 flex-1">
                {last && (
                  <div
                    key={last.id}
                    className={`ink-fade-in flex h-full items-start gap-2 border-l-2 bg-black/35 px-3 py-2 text-[13px] leading-relaxed sm:text-sm ${
                      last.correct
                        ? 'border-l-[#38c98a] text-emerald-100'
                        : 'border-l-[#ef5350] text-rose-100'
                    }`}
                  >
                    {last.correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#38c98a]" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ef5350]" aria-hidden="true" />
                    )}
                    <span>
                      {last.correct ? '' : '换个做法试试：'}
                      {last.feedback}
                    </span>
                  </div>
                )}
              </div>

              {state.solved && (
                <button
                  ref={continueRef}
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 self-end bg-[#f4b83a] px-5 py-2 text-sm font-extrabold tracking-wider text-[#05080f] shadow-[0_0_24px_rgba(244,184,58,0.28)] transition-colors hover:bg-[#fcd26d] sm:self-auto"
                >
                  <span>{state.phase === 'guide' ? '一起过马路' : '继续'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        )}

        {state.phase === 'crossing' && (
          <section className="cinema-caption-enter pointer-events-auto mx-auto max-w-lg space-y-3 text-center">
            <p
              className="px-6 py-3 font-art-serif text-base leading-relaxed text-[#faf4e8] drop-shadow-[0_2px_16px_rgba(0,0,0,0.95)] sm:text-lg"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(2,5,10,0.78) 0%, rgba(2,5,10,0) 78%)',
              }}
            >
              他搭着你的手肘。你走在前侧半步，放慢一点，快到对面路缘时轻声说：“前面上台阶。”
            </p>
            <div className="mx-auto flex max-w-sm items-center gap-3" aria-hidden="true">
              <div className="h-[2px] flex-1 bg-white/15">
                <div
                  className="h-full bg-gradient-to-r from-[#f4b83a] to-[#38c98a]"
                  style={{ width: `${Math.round(crossingProgress * 100)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] text-[#38c98a]">嘟—嘟</span>
            </div>
          </section>
        )}

        {state.phase === 'thanks' && (
          <section
            className="cinema-caption-enter pointer-events-auto mx-auto max-w-xl border border-white/15 border-t-2 border-t-[#f4b83a] bg-[#040811]/90 p-5 text-center backdrop-blur-md landscape:md:mx-0 sm:p-6"
            aria-labelledby="role-swap-thanks"
          >
            <h2
              id="role-swap-thanks"
              className="font-art-calligraphy text-3xl font-normal text-[#faf4e8] sm:text-4xl"
            >
              “谢谢你。”
            </h2>
            <p className="mx-auto mt-2.5 max-w-md font-art-serif text-sm leading-relaxed text-[#e3d8c4]/90 sm:text-base">
              这一次，换你成了路口停下来的那个人。
            </p>
            <ol className="mx-auto mt-4 max-w-md space-y-2 border-y border-white/10 py-3.5 text-left text-[13px] text-slate-200 sm:text-sm">
              {ROLE_SWAP_QUESTIONS.map((q, i) => (
                <li key={q.id} className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-[#f4b83a]">
                    0{i + 1}
                  </span>
                  <span>{q.takeaway}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3.5 text-xs text-slate-300/85">
              三个情境里，你第一次就选对了{' '}
              <strong className="font-mono text-base text-[#38c98a]">{state.firstTryCorrect}</strong> 个
              {state.wrongPicks > 0 ? '——选错的那几次，正是很多好心人会犯的错。' : '。'}
            </p>
            <button
              ref={continueRef}
              type="button"
              onClick={onAdvance}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 bg-[#f4b83a] px-6 py-2.5 text-sm font-extrabold tracking-wider text-[#05080f] shadow-[0_0_24px_rgba(244,184,58,0.28)] hover:bg-[#fcd26d]"
            >
              <span>查看终章与体验卡</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
