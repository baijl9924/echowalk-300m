import {
  ArrowRight,
  Film,
  Glasses,
  Headphones,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HONEST_BOUNDARIES } from '../core/accessibilityFacts';

export type TitleIntroBeat = 0 | 1 | 2 | 3;

interface TitleScreenProps {
  peekingClear: boolean;
  liveClarityLabel: string;
  introActive: boolean;
  introBeat: TitleIntroBeat;
  openingAudioBlocked: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onSetPeekingClear: (peeking: boolean) => void;
  onEnableOpeningAudio: () => void;
  onSkipIntro: () => void;
  onReplayIntro: () => void;
  onStartWalk: () => void;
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
      '他们中超过八成，并非生活在纯黑之中——而是重度失焦、视野缩窄，与雨夜刺眼的车灯眩光。',
  },
  {
    tag: '02 / 02 · 脚下的坐标',
    headline: '脚下 4 毫米高的盲道凸棱，与手中白盲杖的回声。',
    subline:
      '这是他们独行的坐标。可真正拦住脚步的，往往是被随手占用的最后半米。',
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
 * Gallery-minimalist Single-Scene TitleScreen:
 * 1) Opens with a 2-beat narrated documentary intro (`intro-1.mp3` & `intro-2.mp3`) over the HDR-bloomed
 *    3D rainy Chinese street, dissolving live into severe low-vision optical haze.
 * 2) Settles into an uncluttered exhibition frame (>85% unobstructed 3D rainy viewport, zero bulky card boxes,
 *    zero multi-mode tabs) with one focused invitation: "走入雨夜".
 */
export function TitleScreen({
  peekingClear,
  liveClarityLabel,
  introActive,
  introBeat,
  openingAudioBlocked,
  muted,
  onToggleMute,
  onSetPeekingClear,
  onEnableOpeningAudio,
  onSkipIntro,
  onReplayIntro,
  onStartWalk,
}: TitleScreenProps) {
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
          {/* Soft radial scrim behind centered film titles so the live HDR rainy 3D city breathes around edges */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(2,5,10,0.62)_0%,rgba(2,5,10,0.24)_50%,rgba(2,5,10,0.48)_100%)]"
          />

          {/* Top-right film controls tucked cleanly below top letterbox bar */}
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
              <span>跳过开篇</span>
            </button>
          </div>

          {/* Centered minimal documentary film caption */}
          <div
            className={`transition-all duration-1000 ease-out ${
              captionVisible
                ? 'translate-y-0 scale-100 opacity-100 blur-0'
                : '-translate-y-3 scale-[1.015] opacity-0 blur-[6px]'
            }`}
          >
            <div
              key={Math.min(introBeat, 1)}
              className="cinema-caption-enter relative z-10 max-w-2xl space-y-5 px-8 py-10 sm:px-14 sm:py-12"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(2,5,10,0.68) 0%, rgba(2,5,10,0.34) 48%, rgba(2,5,10,0) 76%)',
              }}
            >
              <div className="inline-flex items-center gap-3 text-[11px] font-medium tracking-[0.26em] text-[#e6c785]">
                <span className="tactile-stripe-bar h-1 w-7" aria-hidden="true" />
                <span>{activeScienceBeat.tag}</span>
              </div>

              <h2 className="font-art-serif text-2xl font-bold leading-snug tracking-[0.08em] text-[#faf4e8] drop-shadow-[0_4px_26px_rgba(0,0,0,0.9)] sm:text-4xl">
                {activeScienceBeat.headline}
              </h2>

              <p className="mx-auto max-w-xl font-art-calligraphy text-base leading-relaxed text-[#eae0cc]/95 drop-shadow-[0_2px_18px_rgba(0,0,0,0.92)] sm:text-[19px]">
                {activeScienceBeat.subline}
              </p>
            </div>
          </div>

          {/* Subtle progress hairlines above bottom letterbox bar */}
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
            <span className="ml-1 hidden text-[10px] text-slate-400 sm:inline">
              轻点任意处或按空格键进入
            </span>
          </div>
        </div>
      )}

      {/* Soft asymmetric corner ink scrim (leaves >85% of the live rainy 3D street open & luminous!) */}
      <div
        className={`pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_12%_88%,rgba(2,5,11,0.82)_0%,rgba(3,6,12,0.34)_42%,transparent_72%)] transition-opacity duration-[1300ms] ease-out ${
          homeVisible ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Minimalist Gallery Top Hairline Bar */}
      <header
        className={`relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-5 pt-5 transition-all duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-9 sm:pt-7 ${
          homeVisible ? 'translate-y-0 opacity-100 blur-0' : '-translate-y-3 opacity-0 blur-[3px]'
        }`}
      >
        <div
          className={`flex items-center gap-3 text-xs tracking-[0.16em] text-[#f2eadb] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] ${
            homeVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <BrailleMicroStrip />
          <span className="hidden text-white/25 sm:inline">/</span>
          <span className="hidden font-mono text-[11px] tracking-[0.12em] text-slate-300/90 sm:inline">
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
            <span>{peekingClear ? '正在透视清晰街景' : '按住透视街景'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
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

      {/* Bottom-Left Floating Exhibition Typography (NO bulky card box, pure gallery craft!) */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-end px-5 pb-8 pt-10 sm:px-9 sm:pb-12">
        <div
          className={`max-w-[540px] space-y-5 transition-all duration-[1350ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            homeVisible
              ? 'pointer-events-auto translate-y-0 opacity-100 blur-0 delay-200'
              : 'pointer-events-none translate-y-5 opacity-0 blur-[4px] delay-0'
          }`}
        >
          {/* Micro Eyebrow */}
          <div className="flex items-center gap-3">
            <span className="tactile-stripe-bar h-1.5 w-9" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-[0.24em] text-[#e6c785]">
              傍晚 18:15 · 雨夜重度低视力体验
            </span>
          </div>

          {/* Monumental Editorial Title */}
          <h1 className="font-art-serif text-4xl font-bold leading-[1.12] tracking-[0.08em] text-[#faf4e8] drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)] sm:text-[54px]">
            看不见的 300 米
          </h1>

          {/* One Cutting Human Line */}
          <p className="max-w-md border-l border-[#f4b83a]/65 pl-4 font-art-calligraphy text-[16px] leading-relaxed text-[#ece1cd]/95 drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)] sm:text-[18px]">
            这一趟只需走到街尾 24H 药房。可那半米被占用的盲道，要靠脚底与白盲杖一寸一寸找回去。
          </p>

          {/* Single Focused Amber CTA + Headphone Whisper */}
          <div className="flex flex-wrap items-center gap-5 pt-2">
            <button
              type="button"
              onClick={onStartWalk}
              className="group inline-flex min-h-[50px] items-center gap-2.5 bg-[#f4b83a] px-7 py-3 text-sm font-extrabold tracking-[0.12em] text-[#05080f] shadow-[0_0_32px_rgba(244,184,58,0.32)] transition-all hover:bg-[#fcd26d] active:scale-[0.98]"
            >
              <span>走入雨夜</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>

            <span className="inline-flex items-center gap-2 text-xs tracking-wider text-slate-300/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              <Headphones className="h-3.5 w-3.5 text-[#f4b83a]" />
              <span>建议佩戴耳机 · 约 2 分钟</span>
            </span>
          </div>

          {/* Quiet Hairline Controls Legend */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-3.5 text-[11px] tracking-wider text-slate-300/75">
            <span>
              <kbd className="font-mono text-[#f4e4bf]">W/↑</kbd> 前行
            </span>
            <span className="text-white/20">·</span>
            <span>
              <kbd className="font-mono text-[#f4e4bf]">A/D</kbd> 转头
            </span>
            <span className="text-white/20">·</span>
            <span>
              <kbd className="font-mono text-[#f4e4bf]">Space</kbd> 敲杖
            </span>
            <span className="text-white/20">·</span>
            <span>
              <kbd className="font-mono text-[#f4e4bf]">长按 E</kbd> 抬车
            </span>
            <span className="text-white/20">·</span>
            <span>
              <kbd className="font-mono text-[#f4e4bf]">H</kbd> 求助
            </span>
            <span className="text-white/20">·</span>
            <span>
              <kbd className="font-mono text-[#f4e4bf]">按住 F</kbd> 透视
            </span>
          </div>
        </div>
      </main>

      {/* Whisper-quiet bottom boundary */}
      <footer
        className={`relative z-10 mx-auto hidden w-full max-w-7xl items-center justify-between gap-2 px-9 pb-3.5 text-[10px] tracking-wider text-slate-400/70 transition-opacity duration-1000 sm:flex ${
          homeVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
