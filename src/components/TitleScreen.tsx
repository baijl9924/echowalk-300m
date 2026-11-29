import { ArrowRight, BookOpen, Eye, Glasses, Headphones, Radio, Volume2 } from 'lucide-react';
import { HONEST_BOUNDARIES } from '../core/accessibilityFacts';
import {
  COLLECTIVE_CHAPTERS,
  getChapterByVisionMode,
  VisionModeId,
} from '../core/visionModes';

interface TitleScreenProps {
  selectedVisionMode: VisionModeId;
  peekingClear: boolean;
  liveClarityLabel: string;
  onSelectVisionMode: (mode: VisionModeId) => void;
  onSetPeekingClear: (peeking: boolean) => void;
  onStartWalk: () => void;
  onStartCrosswalkHighlight: () => void;
  onSkipToReveal: () => void;
}

/** Subtle embossed Braille 6-dot strip on dark handmade book leaf */
function BrailleEmbossStrip() {
  const dots = [
    [4, 4, 0.75], [4, 11, 0.28], [11, 4, 0.28], [11, 11, 0.75],
    [24, 4, 0.75], [24, 11, 0.75], [31, 4, 0.28], [31, 11, 0.75],
    [44, 4, 0.75], [44, 11, 0.28], [51, 4, 0.75], [51, 11, 0.28],
    [64, 4, 0.28], [64, 11, 0.75], [71, 4, 0.75], [71, 11, 0.75],
  ];
  return (
    <svg width="76" height="16" viewBox="0 0 76 16" aria-hidden="true" className="opacity-65">
      {dots.map(([cx, cy, op], i) => (
        <circle key={i} cx={cx} cy={cy} r="1.7" fill="#d6bb80" fillOpacity={op} />
      ))}
    </svg>
  );
}

/**
 * Full-bleed cinema overlay TitleScreen:
 * Sits transparently over the LIVE 60fps 100vw x 100vh 3D rainy Chinese evening street!
 * Kept ruthlessly concise — a single translucent dark-ink notebook leaf anchored bottom-left,
 * leaving the majority of the viewport completely open to showcase the living rainy city,
 * lit high-rises, walking umbrellas, headlights, and 11 shared bikes blocking the blind path.
 */
export function TitleScreen({
  selectedVisionMode,
  peekingClear,
  liveClarityLabel,
  onSelectVisionMode,
  onSetPeekingClear,
  onStartWalk,
  onStartCrosswalkHighlight,
  onSkipToReveal,
}: TitleScreenProps) {
  const activeChapter = getChapterByVisionMode(selectedVisionMode);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex min-h-screen w-full flex-col justify-between overflow-x-hidden">
      {/* Soft edge gradient so typography reads crisply while 70% of the live 3D city breathes unobstructed */}
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-tr from-[#03060c]/92 via-[#04070e]/42 to-transparent"
        aria-hidden="true"
      />

      {/* Quiet Top Bar + Live Full-Screen Sighted Compare Pill */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 pt-4 sm:px-8 sm:pt-6">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-800/70 bg-void/60 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-md sm:text-sm">
          <Radio className="h-3.5 w-3.5 text-tactile" />
          <span className="font-art-serif text-[#f0e8d8]">看不见的 300 米</span>
          <span className="hidden text-slate-700 sm:inline">/</span>
          <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
            {liveClarityLabel}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onSetPeekingClear(true)}
            onPointerUp={() => onSetPeekingClear(false)}
            onPointerLeave={() => onSetPeekingClear(false)}
            onPointerCancel={() => onSetPeekingClear(false)}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                onSetPeekingClear(true);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') onSetPeekingClear(false);
            }}
            onBlur={() => onSetPeekingClear(false)}
            aria-pressed={peekingClear}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold backdrop-blur-md transition-colors ${
              peekingClear
                ? 'border-clear bg-clear text-void'
                : 'border-slate-700/80 bg-void/65 text-slate-200 hover:border-sonar hover:text-white'
            }`}
          >
            <Glasses className="h-3.5 w-3.5" />
            <span>{peekingClear ? '正在看清晰街景' : '按住看清晰街景'}</span>
          </button>

          <div className="hidden items-center gap-1.5 rounded-full border border-slate-800/70 bg-void/55 px-3 py-1.5 text-xs text-slate-300 backdrop-blur-md md:flex">
            <Headphones className="h-3.5 w-3.5 text-tactile" />
            <span>请戴耳机 · 约 3 分钟</span>
          </div>
        </div>
      </header>

      {/* Bottom-Left Floating Translucent Dark-Ink Handmade Book Leaf */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-end px-4 pb-6 pt-10 sm:px-8 sm:pb-10">
        <div className="pointer-events-auto w-full max-w-[520px]">
          {/* Prominent 2-Column Perspective Tabs for the 2 Anonymous Collective Views */}
          <div className="grid grid-cols-2 gap-2 px-0.5" role="group" aria-label="选择体验视角">
            {COLLECTIVE_CHAPTERS.map((ch) => {
              const active = activeChapter.id === ch.id;
              const isLowVision = ch.visionMode === 'low-vision';
              return (
                <button
                  key={ch.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectVisionMode(ch.visionMode)}
                  className={`flex min-h-[54px] flex-col items-start justify-center rounded-t-xl border border-b-0 px-3.5 py-2.5 text-left backdrop-blur-md transition-all sm:px-4 ${
                    active
                      ? 'border-[#d6bb80]/70 bg-[#0b1220]/95 text-[#f7e7be] shadow-[0_-4px_20px_rgba(244,184,58,0.12)]'
                      : 'border-slate-700/80 bg-[#080e1a]/85 text-slate-200 hover:border-[#c8a258]/55 hover:bg-[#0d1626]/90 hover:text-white'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-art-serif text-sm font-bold tracking-wide sm:text-[15px]">
                      <BookOpen
                        className={`h-4 w-4 shrink-0 ${active ? 'text-tactile' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span>{ch.tabLabel}</span>
                    </span>
                    {active && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-tactile shadow-[0_0_8px_#f4b83a]" />
                    )}
                  </div>
                  <span
                    className={`mt-0.5 pl-6 text-[11px] sm:text-xs ${
                      active ? 'text-[#d9bc7a]/90' : 'text-slate-400'
                    }`}
                  >
                    {isLowVision ? '推荐 · 重度失焦与暗雾' : '进阶 · 仅微弱光感与盲杖'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Floating Dark-Ink Book Leaf (compact, zero prose bloat!) */}
          <section
            key={activeChapter.id}
            className="ink-paper-surface page-turn-enter relative overflow-hidden rounded-2xl rounded-t-none border border-[#c8a258]/35 bg-[#080d16]/85 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.78)] backdrop-blur-md sm:p-7"
          >
            {/* Inner delicate ink margin + left book binding stitches */}
            <div
              className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#e9dfc9]/[0.07]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-y-6 left-1.5 flex flex-col justify-between"
              aria-hidden="true"
            >
              <span className="h-2.5 w-[2.5px] rounded-full bg-[#c8a258]/45" />
              <span className="h-2.5 w-[2.5px] rounded-full bg-[#c8a258]/45" />
              <span className="h-2.5 w-[2.5px] rounded-full bg-[#c8a258]/45" />
            </div>

            <div className="relative z-10 space-y-4">
              {/* Top embossed Braille & vertical chapter seal */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="tactile-stripe-bar h-1.5 w-9 rounded-sm" aria-hidden="true" />
                    <span className="font-art-serif text-[11px] tracking-[0.18em] text-[#c8a258]/90">
                      傍晚微雨 · 300 米无名群像手记
                    </span>
                  </div>
                  <BrailleEmbossStrip />
                </div>

                <div className="vertical-seal flex items-center justify-center rounded border border-[#c8a258]/35 bg-[#c8a258]/[0.07] px-1.5 py-1.5 font-art-serif text-[11px] tracking-[0.22em] text-[#d9bc7a]">
                  {activeChapter.volumeTag}·{activeChapter.sealChar}
                </div>
              </div>

              {/* Crisp Title + Single Cutting Artistic-Calligraphy Line */}
              <div className="space-y-2.5">
                <h1 className="font-art-serif text-3xl font-bold leading-tight tracking-[0.06em] text-[#f4ede0] sm:text-[42px]">
                  看不见的 300 米
                </h1>

                <p className="ink-fade-in border-l-2 border-[#c8a258]/60 pl-3.5 font-art-calligraphy text-[15px] leading-relaxed text-[#e8dcc4] sm:text-[17px]">
                  {activeChapter.prologueHeadline}——{activeChapter.prologueSubline}。
                </p>
              </div>

              {/* Clean Action Row */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onStartWalk}
                  className="group inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void shadow-[0_0_24px_rgba(244,184,58,0.28)] transition-all hover:bg-amber-300 active:scale-[0.98]"
                >
                  <Volume2 className="h-4 w-4 transition-transform group-hover:scale-110" />
                  <span>{activeChapter.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>

                <button
                  type="button"
                  onClick={onSkipToReveal}
                  className="inline-flex min-h-[48px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-[#0c1322]/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
                >
                  <Eye className="h-3.5 w-3.5 text-slate-400" />
                  3D 街头改造
                </button>
              </div>

              {/* Single quiet utility link */}
              <div className="flex items-center justify-between gap-3 border-t border-[#e9dfc9]/[0.08] pt-3 text-xs sm:text-[13px]">
                <button
                  type="button"
                  onClick={onStartCrosswalkHighlight}
                  className="font-semibold text-slate-200 underline decoration-slate-500 underline-offset-4 transition-colors hover:text-tactile hover:decoration-tactile"
                >
                  直接体验 170m 无声路口过马路 →
                </button>
                <span className="font-mono text-xs text-slate-400">1731 万人的日常</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Whisper-quiet bottom legal boundary */}
      <footer className="relative z-10 mx-auto hidden w-full max-w-7xl items-center justify-between gap-2 px-8 pb-3 text-[10px] text-slate-500/80 sm:flex">
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
