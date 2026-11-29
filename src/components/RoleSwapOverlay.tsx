import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  HandHeart,
  Loader2,
  MessageCircle,
  Send,
  SkipForward,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  RoleSwapFreeReply,
  speakAiText,
  stopAiSpeech,
  talkToBlindPedestrian,
} from '../core/aiCompanion';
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
  onSolveBySpeech: () => void;
  onAdvance: () => void;
  onSkip: () => void;
}

const STEP_INDEX: Record<string, number> = { ask: 1, guide: 2, crossing: 2, describe: 3, thanks: 3 };

/**
 * 角色互换「换你当路人」HUD：
 * - 从暖夜巡游自然切入时先静默过渡 2.4 秒（“第二天傍晚，你路过这个修好的路口。”，可轻点跳过）；
 * - 随后三道情境选择题 + 绿灯提示音过街 + 道谢收尾卡。
 */
export function RoleSwapOverlay({
  state,
  crossingProgress,
  showIntro,
  muted,
  onToggleMute,
  onPick,
  onSolveBySpeech,
  onAdvance,
  onSkip,
}: RoleSwapOverlayProps) {
  const [introOpen, setIntroOpen] = useState(showIntro);
  const [speechDraft, setSpeechDraft] = useState('');
  const [speechLoading, setSpeechLoading] = useState(false);
  const [aiReply, setAiReply] = useState<RoleSwapFreeReply | null>(null);
  const question = getQuestion(state.phase);
  const last = getLastPickedOption(state);
  const continueRef = useRef<HTMLButtonElement | null>(null);

  // Clear AI free-speech bubble cleanly when moving to the next phase
  useEffect(() => {
    setAiReply(null);
    setSpeechDraft('');
    stopAiSpeech();
  }, [state.phase]);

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

  // Keyboard: 1/2/3 to pick, Enter/Space to continue (ignored while typing in the AI dialogue box!)
  useEffect(() => {
    if (introOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        return;
      }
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
        className="fixed inset-0 z-30 flex min-h-screen w-full cursor-pointer flex-col items-center justify-center bg-[#03060c]/90 px-6 text-center backdrop-blur-md select-none"
      >
        <div className="ink-fade-in max-w-xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#d6bb80]/40 bg-[#d6bb80]/10 px-3.5 py-1 font-art-serif text-xs tracking-[0.22em] text-[#e7cf98]">
            第二天傍晚 · 换你当路人
          </span>
          <h2 className="font-art-calligraphy text-3xl font-normal leading-snug text-[#f6efe0] sm:text-5xl">
            你路过这个修好的路口。
          </h2>
          <p className="font-art-serif text-sm leading-relaxed text-[#dfd4be]/85 sm:text-lg">
            雨停了。红灯亮着，一位拿白色盲杖的男士停在路缘。
          </p>
        </div>
        <p className="pointer-events-none fixed bottom-16 z-10 text-[11px] tracking-widest text-slate-400">
          轻点画面或按空格继续
        </p>
      </div>
    );
  }

  const step = STEP_INDEX[state.phase] ?? 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-3 pt-3 pb-16 sm:px-6 sm:pt-5 select-none">
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#060a12]/60 via-transparent to-[#050911]/90"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-start justify-between gap-3">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-[#0a101b]/80 px-3.5 py-1.5 text-xs font-semibold text-amber-100 backdrop-blur-md">
          <HandHeart className="h-3.5 w-3.5 text-tactile" aria-hidden="true" />
          <span className="font-art-serif tracking-wider">换你当路人</span>
          <span className="font-mono text-[11px] text-emerald-300">
            {Math.min(step, 3)} / 3
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-slate-700/80 bg-[#0a101b]/80 px-3 py-1.5 text-xs text-slate-200 backdrop-blur-md hover:border-tactile"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-tactile" />
            )}
          </button>

          {state.phase !== 'thanks' && (
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#0a101b]/80 px-3.5 py-1.5 text-xs font-bold text-slate-200 backdrop-blur-md transition-colors hover:border-clear hover:text-clear"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>跳过</span>
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-4xl landscape:md:mx-0 landscape:md:ml-auto landscape:md:max-w-[440px]">
        {isQuestionPhase(state.phase) && question && (
          <section
            key={question.id}
            className="ink-fade-in pointer-events-auto rounded-2xl border border-[#d6bb80]/35 bg-[#080d16]/90 p-3.5 shadow-2xl backdrop-blur-md sm:p-5"
            aria-labelledby="role-swap-prompt"
          >
            <p className="font-art-serif text-[13px] leading-relaxed text-[#dfd4be]/90 sm:text-sm">
              {question.situation}
            </p>
            <h2
              id="role-swap-prompt"
              className="mt-1 font-art-serif text-base font-bold text-[#f6efe0] sm:text-xl"
            >
              {question.prompt}
            </h2>

            <div className="mt-2.5 grid gap-2" role="group" aria-label="选项">
              {question.options.map((opt, idx) => {
                const picked = state.pickedIds.includes(opt.id);
                const tone = picked
                  ? opt.correct
                    ? 'border-clear bg-clear/15 text-emerald-100'
                    : 'border-hazard/70 bg-hazard/10 text-rose-100/80 line-through decoration-hazard/60'
                  : 'border-slate-700/80 bg-[#0d1524]/90 text-slate-100 hover:border-tactile hover:bg-[#151d2e]';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={state.solved || picked}
                    onClick={() => onPick(opt.id)}
                    aria-pressed={picked}
                    className={`flex min-h-[44px] w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-[13px] font-semibold transition-colors disabled:cursor-default sm:text-sm ${tone} ${
                      state.solved && !picked ? 'opacity-45' : ''
                    }`}
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-[11px] text-slate-300">
                      {idx + 1}
                    </span>
                    <span className="leading-snug">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {!state.solved && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const text = speechDraft.trim();
                  if (!text || speechLoading) return;
                  setSpeechLoading(true);
                  setSpeechDraft('');
                  try {
                    const res = await talkToBlindPedestrian(state.phase, text);
                    setAiReply(res);
                    speakAiText(res.reply, muted);
                    if (res.accepted) {
                      onSolveBySpeech();
                    }
                  } finally {
                    setSpeechLoading(false);
                  }
                }}
                className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0b1220]/90 px-2.5 py-1.5"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-sonar" aria-hidden="true" />
                <input
                  type="text"
                  value={speechDraft}
                  onChange={(e) => setSpeechDraft(e.target.value)}
                  placeholder="或者直接开口对陈师傅说一句…（AI 实时回应）"
                  className="min-w-0 flex-1 bg-transparent px-1 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none sm:text-[13px]"
                />
                <button
                  type="submit"
                  disabled={speechLoading || !speechDraft.trim()}
                  aria-label="发送给视障路人陈师傅"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-sonar/20 px-2.5 text-xs font-bold text-sonar transition-colors hover:bg-sonar hover:text-void disabled:opacity-40"
                >
                  {speechLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Send className="h-3 w-3" />
                      <span>说出口</span>
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
              <div aria-live="polite" className="min-w-0 flex-1">
                {aiReply ? (
                  <div
                    className={`ink-fade-in flex h-full items-start gap-2 rounded-xl border px-3 py-2 text-[13px] leading-relaxed sm:text-sm ${
                      aiReply.accepted
                        ? 'border-clear/45 bg-clear/10 text-emerald-100'
                        : 'border-hazard/45 bg-hazard/10 text-rose-100'
                    }`}
                  >
                    {aiReply.accepted ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-clear" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-hazard" aria-hidden="true" />
                    )}
                    <div className="space-y-1">
                      <p className="font-semibold text-[#f5ebd6]">陈师傅：{aiReply.reply}</p>
                      <p className="text-xs opacity-90">
                        {aiReply.coachingTip}{' '}
                        <span className="text-[10px] opacity-65">
                          ({aiReply.source === 'dashscope' ? '百炼 AI' : '本地对话'})
                        </span>
                      </p>
                    </div>
                  </div>
                ) : (
                  last && (
                    <div
                      key={last.id}
                      className={`ink-fade-in flex h-full items-start gap-2 rounded-xl border px-3 py-2 text-[13px] leading-relaxed sm:text-sm ${
                        last.correct
                          ? 'border-clear/45 bg-clear/10 text-emerald-100'
                          : 'border-hazard/45 bg-hazard/10 text-rose-100'
                      }`}
                    >
                      {last.correct ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-clear" aria-hidden="true" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-hazard" aria-hidden="true" />
                      )}
                      <span>
                        {last.correct ? '' : '换个做法试试：'}
                        {last.feedback}
                      </span>
                    </div>
                  )
                )}
              </div>

              {state.solved && (
                <button
                  ref={continueRef}
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-end rounded-xl bg-tactile px-5 py-2 text-sm font-extrabold text-void shadow-lg hover:bg-amber-300 sm:self-auto"
                >
                  <span>{state.phase === 'guide' ? '一起过马路' : '继续'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        )}

        {state.phase === 'crossing' && (
          <section className="ink-fade-in pointer-events-auto mx-auto max-w-lg space-y-3 text-center">
            <p className="rounded-2xl border border-[#d6bb80]/25 bg-[#080d16]/80 px-5 py-3.5 font-art-serif text-base leading-relaxed text-[#f4ecdd] shadow-2xl backdrop-blur-md sm:text-lg">
              他搭着你的手肘。你走在前侧半步，放慢一点，快到对面路缘时轻声说：“前面上台阶。”
            </p>
            <div className="mx-auto flex max-w-sm items-center gap-3" aria-hidden="true">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-tactile to-clear"
                  style={{ width: `${Math.round(crossingProgress * 100)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] text-emerald-300">嘟—嘟</span>
            </div>
          </section>
        )}

        {state.phase === 'thanks' && (
          <section
            className="ink-paper-surface ink-fade-in pointer-events-auto mx-auto max-w-xl rounded-2xl border border-[#d6bb80]/35 bg-[#090f19]/90 p-4 text-center shadow-[0_24px_80px_rgba(0,0,0,0.82)] backdrop-blur-md landscape:md:mx-0 sm:p-6"
            aria-labelledby="role-swap-thanks"
          >
            <h2
              id="role-swap-thanks"
              className="font-art-calligraphy text-2xl font-normal text-[#f6efe0] sm:text-3xl"
            >
              “谢谢你。”
            </h2>
            <p className="mx-auto mt-3 max-w-md font-art-serif text-sm leading-relaxed text-[#dfd4be]/90 sm:text-base">
              这一次，换你成了路口停下来的那个人。
            </p>
            <ol className="mx-auto mt-3 max-w-md space-y-1 text-left text-[13px] text-slate-200 sm:text-sm">
              {ROLE_SWAP_QUESTIONS.map((q, i) => (
                <li key={q.id} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-tactile font-mono text-[11px] font-extrabold text-void">
                    {i + 1}
                  </span>
                  <span>{q.takeaway}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs text-slate-400">
              三个情境里，你第一次就选对了{' '}
              <strong className="font-mono text-base text-clear">{state.firstTryCorrect}</strong> 个
              {state.wrongPicks > 0 ? '——选错的那几次，正是很多好心人会犯的错。' : '。'}
            </p>
            <button
              ref={continueRef}
              type="button"
              onClick={onAdvance}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-lg hover:bg-amber-300"
            >
              <span>查看我的体验卡</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
