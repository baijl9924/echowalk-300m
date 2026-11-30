import {
  ArrowRight,
  Eye,
  Film,
  Glasses,
  Headphones,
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
  onOpeningOverlayClick: () => void;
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

/** Subtle embossed Braille 6-dot strip */
function BrailleMicroStrip() {
  const dots = [
    [3, 3, 0.85], [3, 9, 0.25], [9, 3, 0.25], [9, 9, 0.85],
    [20, 3, 0.85], [20, 9, 0.85], [26, 3, 0.25], [26, 9, 0.85],
    [37, 3, 0.85], [37, 9, 0.25], [43, 3, 0.85], [43, 9, 0.25],
    [54, 3, 0.25], [54, 9, 0.85], [60, 3, 0.85], [60, 9, 0.85],
  ];
  return (
    <svg width="64" height="12" viewBox="0 0 64 12" aria-hidden="true" className="opacity-75">
      {dots.map(([cx, cy, op], i) => (
        <circle key={i} cx={cx} cy={cy} r="1.45" fill="#f4b83a" fillOpacity={op} />
      ))}
    </svg>
  );
}

/**
 * Full-bleed Gallery-Editorial TitleScreen (preserving the complete 5-act story, 卷壹/卷贰 tabs,
 * 3D 街头改造 & 170m 无声路口 shortcuts, while stripping bulky SaaS card borders for exhibition restraint!).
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
  onOpeningOverlayClick,
  onSkipIntro,
  onReplayIntro,
  onStartWalk,
  onStartCrosswalkHighlight,
  onSkipToReveal,
}: TitleScreenProps) {
  const activeChapter = getChapterByVisionMode(selectedVisionMode);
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
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 h-[8vh] min-h-[42px] max-h-[68px] bg-[#020408] transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showLetterbox ? 'translate-y-0' : '-translate-y-full'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[8vh] min-h-[42px] max-h-[68px] bg-[#020408] transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showLetterbox ? 'translate-y-0' : 'translate-y-full'
        }`}
      />

      {/* Documentary Blind-Science Narrated Opening Overlay */}
      {keepIntroLayer && (
        <div
          onClick={captionVisible ? onOpeningOverlayClick : undefined}
          role="region"
          aria-label="视障科普电影开篇"
          aria-hidden={!captionVisible}
          className={`fixed inset-0 z-20 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-1000 ease-out ${
            captionVisible
              ? 'pointer-events-auto cursor-pointer opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(2,5,10,0.62)_0%,rgba(2,5,10,0.24)_50%,rgba(2,5,10,0.48)_100%)]"
          />

          <div
            className={`fixed right-5 top-[calc(8vh+14px)] z-40 flex items-center gap-2.5 transition-all duration-700 sm:right-8 ${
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
                className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#f4b83a]/70 bg-[#f4b83a]/15 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#faeac6] shadow-[0_0_18px_rgba(244,184,58,0.22)] backdrop-blur-md transition-colors hover:bg-[#f4b83a]/25 hover:text-white"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#f4b83a]" />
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
              className="inline-flex min-h-[36px] items-center gap-1.5 border border-white/20 bg-black/55 px-3.5 py-1.5 text-xs tracking-wider text-[#efe4cf] backdrop-blur-md transition-colors hover:border-[#f4b83a]/70 hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5 text-[#f4b83a]" />
              <span>跳过开篇 · 直接进入</span>
            </button>
          </div>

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
                  'radial-gradient(ellipse at center, rgba(2,5,10,0.68) 0%, rgba(2,5,10,0.34) 48%, rgba(2,5,10,0) 76%)',
              }}
            >
              <div className="inline-flex items-center gap-3 text-[11px] font-medium tracking-[0.24em] text-[#e6c785]">
                <span className="tactile-stripe-bar h-1 w-7" aria-hidden="true" />
                <span>{activeScienceBeat.tag}</span>
              </div>

              <h2 className="font-art-serif text-2xl font-bold leading-snug tracking-[0.07em] text-[#faf4e8] drop-shadow-[0_4px_26px_rgba(0,0,0,0.9)] sm:text-4xl">
                {activeScienceBeat.headline}
              </h2>

              <p className="mx-auto max-w-xl font-art-calligraphy text-base leading-relaxed text-[#eae0cc]/95 drop-shadow-[0_2px_18px_rgba(0,0,0,0.92)] sm:text-[19px]">
                {activeScienceBeat.subline}
              </p>

              {openingAudioBlocked && (
                <div className="pt-3">
                  <button
                    type="button"
                    tabIndex={captionVisible ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEnableOpeningAudio();
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 border border-[#f4b83a]/80 bg-[#050912]/80 px-5 py-2 text-xs font-semibold tracking-[0.16em] text-[#faeac6] shadow-[0_0_24px_rgba(244,184,58,0.28)] backdrop-blur-md transition-colors hover:bg-[#f4b83a] hover:text-[#05080f]"
                  >
                    <Volume2 className="h-4 w-4 animate-pulse text-[#f4b83a]" />
                    <span>轻点开启雨夜配音与原声</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div
            className={`fixed bottom-[calc(8vh+18px)] z-30 flex items-center gap-3 text-[11px] tracking-[0.18em] text-slate-300/80 transition-opacity duration-700 ${
              captionVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span
              className={`h-[2px] transition-all duration-500 ${
                introBeat === 0 ? 'w-9 bg-[#f4b83a] shadow-[0_0_8px_#f4b83a]' : 'w-3 bg-white/25'
              }`}
            />
            <span
              className={`h-[2px] transition-all duration-500 ${
                introBeat === 1 ? 'w-9 bg-[#f4b83a] shadow-[0_0_8px_#f4b83a]' : 'w-3 bg-white/25'
              }`}
            />
            <span className="ml-1 text-[10px] text-slate-300">
              {openingAudioBlocked
                ? '轻点任意处或按空格开启配音'
                : '轻点任意处或按空格键进入主页'}
            </span>
          </div>
        </div>
      )}

      {/* Feathered asymmetric corner ink scrim (zero heavy box; >80% live rainy 3D city breathes unobstructed!) */}
      <div
        className={`pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_12%_86%,rgba(2,5,11,0.88)_0%,rgba(3,6,12,0.44)_44%,transparent_76%)] transition-opacity duration-[1300ms] ease-out ${
          homeVisible ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Quiet Gallery Hairline Top Bar */}
      <header
        className={`relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-5 pt-5 transition-all duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-9 sm:pt-7 ${
          homeVisible ? 'translate-y-0 opacity-100 blur-0' : '-translate-y-3 opacity-0 blur-[3px]'
        }`}
      >
        <div
          className={`flex items-center gap-3 text-xs tracking-[0.15em] text-[#f2eadb] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] ${
            homeVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <BrailleMicroStrip />
          <span className="hidden text-white/25 sm:inline">/</span>
          <span className="hidden font-mono text-[11px] tracking-[0.1em] text-slate-300/90 sm:inline">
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
            className="hidden min-h-[36px] items-center gap-1.5 border border-white/15 bg-black/35 px-3 py-1.5 text-xs tracking-wider text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white sm:inline-flex"
          >
            <Film className="h-3.5 w-3.5 text-[#f4b83a]" />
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
            className={`inline-flex min-h-[36px] items-center gap-1.5 border px-3.5 py-1.5 text-xs font-semibold tracking-wider backdrop-blur-md transition-colors ${
              peekingClear
                ? 'border-[#38c98a] bg-[#38c98a] text-[#04070d]'
                : 'border-white/20 bg-black/35 text-slate-100 hover:border-[#3cd3e0]/75 hover:text-white'
            }`}
          >
            <Glasses className="h-3.5 w-3.5" />
            <span>{peekingClear ? '正在看清晰街景' : '按住看清晰街景'}</span>
          </button>

          <div className="hidden items-center gap-1.5 border border-white/10 bg-black/25 px-3 py-1.5 text-[11px] tracking-wider text-slate-300 backdrop-blur-sm md:flex">
            <Headphones className="h-3.5 w-3.5 text-[#f4b83a]" />
            <span>请戴耳机 · 约 3 分钟</span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启背景音乐与音效' : '静音'}
            title={muted ? '开启声音' : '静音'}
            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/35 text-slate-200 backdrop-blur-md transition-colors hover:border-[#f4b83a]/60 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#f4b83a]" />
            )}
          </button>
        </div>
      </header>

      {/* Bottom-Left Floating Exhibition Editorial Typography (zero thick card box; preserves 卷壹/卷贰 + all shortcuts!) */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-end px-5 pb-7 pt-10 sm:px-9 sm:pb-11">
        <div
          className={`w-full max-w-[540px] space-y-5 transition-all duration-[1350ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            homeVisible
              ? 'pointer-events-auto translate-y-0 opacity-100 blur-0 delay-200'
              : 'pointer-events-none translate-y-5 opacity-0 blur-[4px] delay-0'
          }`}
        >
          {/* Architectural Hairline Perspective Tabs (卷壹 ↔ 卷贰 with 2.0s smooth optical glide!) */}
          <div
            className="flex items-end gap-6 border-b border-white/15"
            role="group"
            aria-label="选择体验视角"
          >
            {COLLECTIVE_CHAPTERS.map((ch) => {
              const active = activeChapter.id === ch.id;
              const isLowVision = ch.visionMode === 'low-vision';
              return (
                <button
                  key={ch.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectVisionMode(ch.visionMode)}
                  className={`relative pb-3 text-left transition-colors ${
                    active ? 'text-[#faf4e8]' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 rounded-full transition-colors ${
                        active ? 'bg-[#f4b83a] shadow-[0_0_8px_#f4b83a]' : 'bg-white/25'
                      }`}
                    />
                    <span className="font-art-serif text-sm font-bold tracking-[0.12em] sm:text-[15px]">
                      {ch.tabLabel}
                    </span>
                  </div>
                  <p
                    className={`mt-1 pl-3.5 text-[11px] tracking-wider ${
                      active ? 'text-[#e6c785]/90' : 'text-slate-400/80'
                    }`}
                  >
                    {isLowVision ? '推荐 · 重度失焦与暗雾' : '进阶 · 仅微弱光感与盲杖'}
                  </p>

                  {/* Crisp gold active hairline */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-[#f4b83a]"
                    />
                  )}
                  {active && chapterMorphing && (
                    <span
                      key={chapterMorphKey}
                      aria-hidden="true"
                      className="chapter-morph-bar pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-[#fde68a] shadow-[0_0_10px_#f4b83a]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Open Floating Editorial Content */}
          <div key={activeChapter.id} className="ink-fade-in space-y-4">
            <div className="flex items-center gap-3">
              <span className="tactile-stripe-bar h-1.5 w-9" aria-hidden="true" />
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#e6c785]">
                傍晚微雨 · 300 米无名群像手记 · {activeChapter.volumeTag}
              </span>
            </div>

            <h1 className="font-art-serif text-4xl font-bold leading-[1.12] tracking-[0.08em] text-[#faf4e8] drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] sm:text-[52px]">
              看不见的 300 米
            </h1>

            <p className="max-w-lg border-l border-[#f4b83a]/70 pl-4 font-art-calligraphy text-[16px] leading-relaxed text-[#ece1cd]/95 drop-shadow-[0_2px_16px_rgba(0,0,0,0.92)] sm:text-[18px]">
              {activeChapter.prologueHeadline}——{activeChapter.prologueSubline}。
            </p>

            {/* Primary & Secondary Gallery Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartWalk}
                className="group inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap bg-[#f4b83a] px-6 py-2.5 text-sm font-extrabold tracking-[0.08em] text-[#05080f] shadow-[0_0_28px_rgba(244,184,58,0.3)] transition-all hover:bg-[#fcd26d] active:scale-[0.98]"
              >
                <Volume2 className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span>{activeChapter.ctaLabel}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={onSkipToReveal}
                className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap border border-white/20 bg-black/40 px-4 py-2.5 text-xs font-semibold tracking-wider text-slate-100 backdrop-blur-md transition-colors hover:border-[#f4b83a]/70 hover:text-white"
              >
                <Eye className="h-3.5 w-3.5 text-[#f4b83a]" />
                <span>3D 街头改造</span>
              </button>
            </div>

            {/* Quiet Shortcut Footer Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5 text-xs sm:text-[13px]">
              <button
                type="button"
                onClick={onStartCrosswalkHighlight}
                className="font-medium tracking-wider text-slate-200 underline decoration-white/30 underline-offset-4 transition-colors hover:text-[#f4b83a] hover:decoration-[#f4b83a]"
              >
                直接体验 170m 无声路口过马路 →
              </button>
              <span className="font-mono text-[11px] tracking-[0.14em] text-slate-400">
                1731 万人的日常
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Whisper-quiet bottom legal boundary (right-padded to clear hosted corner badges) */}
      <footer
        className={`relative z-10 mx-auto hidden w-full max-w-7xl items-center justify-between gap-2 px-9 pb-3.5 pr-44 text-[10px] tracking-wider text-slate-400/70 transition-opacity duration-1000 sm:flex ${
          homeVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
