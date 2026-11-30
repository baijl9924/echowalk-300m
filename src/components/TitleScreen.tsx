import {
  ArrowRight,
  BookOpen,
  Eye,
  Film,
  Glasses,
  Headphones,
  Radio,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HONEST_BOUNDARIES } from '../core/accessibilityFacts';
import {
  COLLECTIVE_CHAPTERS,
  getChapterByVisionMode,
  VisionModeId,
} from '../core/visionModes';

export type TitleIntroBeat = 0 | 1 | 2 | 3;

interface TitleScreenProps {
  selectedVisionMode: VisionModeId;
  peekingClear: boolean;
  liveClarityLabel: string;
  introActive: boolean;
  introBeat: TitleIntroBeat;
  openingAudioBlocked: boolean;
  muted: boolean;
  chapterMorphKey: number;
  chapterMorphing: boolean;
  onSelectVisionMode: (mode: VisionModeId) => void;
  onSetPeekingClear: (peeking: boolean) => void;
  onToggleMute: () => void;
  onEnableOpeningAudio: () => void;
  onSkipIntro: () => void;
  onReplayIntro: () => void;
  onStartWalk: () => void;
  onStartCrosswalkHighlight: () => void;
  onSkipToReveal: () => void;
}

const INTRO_SCIENCE_BEATS: ReadonlyArray<{
  tag: string;
  headline: string;
  subline: string;
}> = [
  {
    tag: '01 / 02 · 认识视障世界',
    headline: '在中国，有 1731 万视障者。',
    subline:
      '超过八成并非生活在纯黑之中——他们面对的是重度失焦、视野缩窄，与雨夜里刺眼的车灯眩光。',
  },
  {
    tag: '02 / 02 · 脚下的眼睛',
    headline: '4 毫米高的盲道凸棱与盲杖回声，是他们独行的坐标。',
    subline:
      '条状砖指引直行，圆点砖警示转弯与路口；可真正拦住脚步的，往往是盲道上被随手占用的最后半米。',
  },
];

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
 * 1) Opens with a 2-beat documentary blind-science sequence over the live 60fps 3D rainy Chinese street
 *    (clear wet boulevard -> 2s live optical dissolve into low-vision haze -> homepage reveal).
 * 2) Reveals a translucent dark-ink notebook leaf bottom-left with instant 2.0s smooth chapter morphing
 *    between 卷壹 (极度低视力) and 卷贰 (真实全盲).
 */
export function TitleScreen({
  selectedVisionMode,
  peekingClear,
  liveClarityLabel,
  introActive,
  introBeat,
  openingAudioBlocked,
  muted,
  chapterMorphKey,
  chapterMorphing,
  onSelectVisionMode,
  onSetPeekingClear,
  onToggleMute,
  onEnableOpeningAudio,
  onSkipIntro,
  onReplayIntro,
  onStartWalk,
  onStartCrosswalkHighlight,
  onSkipToReveal,
}: TitleScreenProps) {
  const activeChapter = getChapterByVisionMode(selectedVisionMode);
  // Beat 0..1: science captions + letterbox active; Beat 2: 1.0s dissolve-out & curtain open; Beat 3: homepage settles in
  const showLetterbox = introActive && introBeat < 2;
  const captionVisible = introActive && introBeat < 2;
  const keepIntroLayer = introActive;
  const homeVisible = !introActive || introBeat >= 3;
  const activeScienceBeat = INTRO_SCIENCE_BEATS[Math.min(introBeat, 1)];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex min-h-screen w-full flex-col justify-between overflow-hidden">
      {/* Cinema 2.35:1 letterbox bars gliding slowly off-screen during Beat 2 curtain-open */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 h-[8vh] min-h-[42px] max-h-[68px] bg-[#03050a] transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showLetterbox ? 'translate-y-0' : '-translate-y-full'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[8vh] min-h-[42px] max-h-[68px] bg-[#03050a] transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showLetterbox ? 'translate-y-0' : 'translate-y-full'
        }`}
      />

      {/* Documentary Blind-Science Opening Overlay — stays mounted through Beat 2 so it dissolves out like film ink instead of popping off! */}
      {keepIntroLayer && (
        <div
          onClick={captionVisible ? onSkipIntro : undefined}
          role="region"
          aria-label="视障科普电影开篇"
          aria-hidden={!captionVisible}
          className={`fixed inset-0 z-20 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-1000 ease-out ${
            captionVisible
              ? 'pointer-events-auto cursor-pointer opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          {/* Soft radial scrim behind centered film titles so the live rainy 3D city breathes around the edges */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(3,6,12,0.72)_0%,rgba(3,6,12,0.34)_48%,rgba(3,6,12,0.52)_100%)]"
          />

          {/* Top-right film controls tucked cleanly below top letterbox bar */}
          <div
            className={`fixed right-5 top-[calc(8vh+14px)] z-40 flex items-center gap-2 transition-all duration-700 sm:right-8 ${
              captionVisible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
            }`}
          >
            {openingAudioBlocked && (
              <button
                type="button"
                tabIndex={captionVisible ? 0 : -1}
                onClick={(e) => {
                  e.stopPropagation();
                  onEnableOpeningAudio();
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-tactile/70 bg-tactile/15 px-3.5 py-1.5 text-xs font-bold text-[#f7e7be] shadow-[0_0_16px_rgba(244,184,58,0.22)] backdrop-blur-md transition-colors hover:bg-tactile/25 hover:text-white"
              >
                <Volume2 className="h-3.5 w-3.5 text-tactile" />
                <span>开启电影配音</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={captionVisible ? 0 : -1}
              onClick={(e) => {
                e.stopPropagation();
                onSkipIntro();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#d6bb80]/35 bg-[#070c16]/80 px-3.5 py-1.5 text-xs font-semibold text-[#efe4cf] backdrop-blur-md transition-colors hover:border-tactile hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5 text-tactile" />
              <span>跳过开篇 · 直接进入</span>
            </button>
          </div>

          {/* Centered minimal documentary film caption with feather-soft radial vignette + gentle mist dissolve-out */}
          <div
            className={`transition-all duration-1000 ease-out ${
              captionVisible
                ? 'translate-y-0 scale-100 opacity-100 blur-0'
                : '-translate-y-3 scale-[1.015] opacity-0 blur-[6px]'
            }`}
          >
            <div
              key={Math.min(introBeat, 1)}
              className="cinema-caption-enter relative z-10 max-w-2xl space-y-4 px-8 py-10 sm:px-14 sm:py-12"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(3,6,12,0.72) 0%, rgba(3,6,12,0.42) 48%, rgba(3,6,12,0) 76%)',
              }}
            >
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[#c8a258]/35 bg-[#070c16]/75 px-3.5 py-1 text-[11px] font-semibold tracking-[0.2em] text-[#e0c487] backdrop-blur-sm">
                <span className="tactile-stripe-bar h-1.5 w-6 rounded-sm" aria-hidden="true" />
                <span>{activeScienceBeat.tag}</span>
              </div>

              <h2 className="font-art-serif text-2xl font-bold leading-snug tracking-[0.06em] text-[#f7f1e5] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] sm:text-4xl">
                {activeScienceBeat.headline}
              </h2>

              <p className="mx-auto max-w-xl font-art-calligraphy text-base leading-relaxed text-[#e6dac3]/95 drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)] sm:text-lg">
                {activeScienceBeat.subline}
              </p>
            </div>
          </div>

          {/* Subtle progress indicator above bottom letterbox bar */}
          <div
            className={`fixed bottom-[calc(8vh+18px)] z-30 flex items-center gap-3 text-[11px] tracking-[0.16em] text-slate-300/80 transition-opacity duration-700 ${
              captionVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span
              className={`h-1.5 rounded-full transition-all duration-500 ${
                introBeat === 0 ? 'w-7 bg-tactile shadow-[0_0_8px_#f4b83a]' : 'w-2 bg-slate-500/70'
              }`}
            />
            <span
              className={`h-1.5 rounded-full transition-all duration-500 ${
                introBeat === 1 ? 'w-7 bg-tactile shadow-[0_0_8px_#f4b83a]' : 'w-2 bg-slate-500/70'
              }`}
            />
            <span className="ml-1 hidden text-[10px] text-slate-400 sm:inline">
              轻点任意处或按空格键进入主页
            </span>
          </div>
        </div>
      )}

      {/* Soft edge gradient breathing in smoothly ahead of the book-leaf */}
      <div
        className={`pointer-events-none fixed inset-0 bg-gradient-to-tr from-[#03060c]/85 via-[#04070e]/35 to-transparent transition-opacity duration-[1300ms] ease-out ${
          homeVisible ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Quiet Top Bar + Live Full-Screen Sighted Compare Pill + Opening Replay */}
      <header
        className={`relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 pt-4 transition-all duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-8 sm:pt-6 ${
          homeVisible ? 'translate-y-0 opacity-100 blur-0' : '-translate-y-3 opacity-0 blur-[3px]'
        }`}
      >
        <div
          className={`flex items-center gap-2 rounded-full border border-slate-800/70 bg-void/65 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-md sm:text-sm ${
            homeVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <Radio className="h-3.5 w-3.5 text-tactile" />
          <span className="font-art-serif text-[#f0e8d8]">看不见的 300 米</span>
          <span className="hidden text-slate-700 sm:inline">/</span>
          <span className="hidden font-mono text-[11px] text-slate-300 sm:inline">
            {liveClarityLabel}
          </span>
        </div>

        <div
          className={`flex items-center gap-2 ${
            homeVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={onReplayIntro}
            title="重播盲人科普电影开篇"
            className="hidden min-h-[38px] items-center gap-1.5 rounded-full border border-slate-700/80 bg-void/65 px-3 py-1.5 text-xs font-medium text-slate-300 backdrop-blur-md transition-colors hover:border-[#d6bb80]/60 hover:text-[#f5ebd6] sm:inline-flex"
          >
            <Film className="h-3.5 w-3.5 text-[#d6bb80]" />
            <span>重播开篇</span>
          </button>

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

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启背景音乐与音效' : '静音'}
            title={muted ? '开启声音' : '静音'}
            className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-slate-700/80 bg-void/65 px-3 py-1.5 text-xs text-slate-200 backdrop-blur-md transition-colors hover:border-tactile hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-tactile" />
            )}
          </button>
        </div>
      </header>

      {/* Bottom-Left Floating Translucent Dark-Ink Handmade Book Leaf (staggered 200ms after curtain opens for film-grade continuity) */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-end px-4 pb-6 pt-10 sm:px-8 sm:pb-10">
        <div
          className={`w-full max-w-[520px] transition-all duration-[1350ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            homeVisible
              ? 'pointer-events-auto translate-y-0 scale-100 opacity-100 blur-0 delay-200'
              : 'pointer-events-none translate-y-5 scale-[0.985] opacity-0 blur-[4px] delay-0'
          }`}
        >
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
                  className={`relative flex min-h-[54px] flex-col items-start justify-center overflow-hidden rounded-t-xl border border-b-0 px-3.5 py-2.5 text-left backdrop-blur-md transition-all sm:px-4 ${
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

                  {/* Subtle 2.0s golden glide bar synchronized with the live 3D optical background transition */}
                  {active && chapterMorphing && (
                    <span
                      key={chapterMorphKey}
                      aria-hidden="true"
                      className="chapter-morph-bar pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#f4b83a]/40 via-[#f4b83a] to-[#fde68a]"
                    />
                  )}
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
      <footer
        className={`relative z-10 mx-auto hidden w-full max-w-7xl items-center justify-between gap-2 px-8 pb-3 text-[10px] text-slate-500/80 transition-opacity duration-1000 sm:flex ${
          homeVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
