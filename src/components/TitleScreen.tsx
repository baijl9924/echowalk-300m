import { useEffect, useRef } from 'react';
import { Eye, Headphones, Radio, Volume2 } from 'lucide-react';
import { HONEST_BOUNDARIES, OFFICIAL_STATS } from '../core/accessibilityFacts';

interface TitleScreenProps {
  onStartWalk: () => void;
  onSkipToReveal: () => void;
}

/**
 * Full-bleed atmospheric Title Theater.
 * Renders a live 60fps ambient sonar pulse across darkness behind the editorial Chinese typography,
 * immediately setting the sensory tone in the very first second.
 */
export function TitleScreen({ onStartWalk, onSkipToReveal }: TitleScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let startTime = performance.now();

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      const t = (now - startTime) / 1000;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#03060C';
        ctx.fillRect(0, 0, w, h);

        // Origin off-center right for dramatic balance behind left-aligned headline
        const ox = w > 768 ? w * 0.68 : w * 0.5;
        const oy = w > 768 ? h * 0.5 : h * 0.34;
        const maxR = Math.max(w, h) * 0.52;

        // 3 rhythmic acoustic sonar rings
        for (let k = 0; k < 3; k += 1) {
          const phase = ((t * 0.28 + k / 3) % 1);
          const r = phase * maxR;
          const alpha = Math.pow(1 - phase, 1.7) * 0.52;

          ctx.strokeStyle = `rgba(60, 211, 224, ${alpha * 0.35})`;
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(60, 211, 224, ${alpha})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.stroke();

          // Illuminate phantom tactile yellow tiles & a hazard cluster as the ring sweeps across them!
          const tileDist = 110;
          if (Math.abs(r - tileDist) < 90) {
            const tileAlpha = Math.max(0, 1 - Math.abs(r - tileDist) / 90) * 0.72;
            ctx.fillStyle = `rgba(244, 184, 58, ${tileAlpha})`;
            for (let tx = -120; tx <= 140; tx += 22) {
              ctx.fillRect(ox + tx, oy + 54, 14, 3);
              ctx.fillRect(ox + tx, oy + 62, 14, 3);
            }
          }

          const bikeDist = 205;
          if (Math.abs(r - bikeDist) < 85) {
            const hazAlpha = Math.max(0, 1 - Math.abs(r - bikeDist) / 85) * 0.85;
            ctx.fillStyle = `rgba(239, 83, 80, ${hazAlpha})`;
            for (let d = 0; d < 7; d += 1) {
              const bx = ox + 178 + (d % 3) * 14;
              const by = oy - 36 + d * 15;
              ctx.beginPath();
              ctx.moveTo(bx, by - 4);
              ctx.lineTo(bx + 4, by);
              ctx.lineTo(bx, by + 4);
              ctx.lineTo(bx - 4, by);
              ctx.closePath();
              ctx.fill();
            }
          }
        }

        // Cane tip origin flare
        ctx.fillStyle = '#E8EEF5';
        ctx.beginPath();
        ctx.arc(ox, oy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-void text-ivory">
      <canvas
        ref={bgCanvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      />
      <div className="sonar-vignette pointer-events-none fixed inset-0" aria-hidden="true" />

      {/* Top quiet utility bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 pt-6 sm:px-10">
        <div className="flex items-center gap-2.5 text-sm font-bold tracking-wide text-ivory/90">
          <Radio className="h-4 w-4 text-sonar" />
          <span>盲杖声呐</span>
          <span className="text-slate-600">/</span>
          <span className="font-mono text-xs text-slate-400">EchoWalk 300m</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Headphones className="h-4 w-4 text-tactile" />
          <span className="hidden sm:inline">建议开启声音体验双声道盲杖敲击与车流</span>
          <span className="sm:hidden">建议开声</span>
        </div>
      </header>

      {/* Main editorial centerpiece */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-12 sm:px-10">
        <div className="max-w-xl space-y-7">
          {/* Physical 4mm GB 50763 tactile bar emblem */}
          <div className="flex items-center gap-3">
            <div className="tactile-stripe-bar h-2 w-14 rounded-sm" aria-hidden="true" />
            <span className="text-xs font-semibold text-tactile">
              国标 GB 50763 盲道凸起高度：4 毫米
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-6xl">
              看不见的 300 米
            </h1>
            <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
              中国约有 <strong className="font-extrabold text-tactile">{OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL}</strong> 位视障者。
              健全人 3 分钟就能走完的下楼买药路，在黑暗里却藏着横停的共享单车、直撞电线杆的断头盲道，和没有提示音的红绿灯。
            </p>
            <p className="text-sm leading-relaxed text-slate-400">
              接下来屏幕将陷入漆黑。敲击盲杖发出声呐回声，亲手摸索走完这 300 米——抵达后拉亮黑幕，看看你绕了多少路。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onStartWalk}
              className="group inline-flex min-h-[54px] items-center gap-3 rounded-xl bg-tactile px-7 py-3.5 text-base font-extrabold text-void shadow-[0_0_32px_rgba(244,184,58,0.32)] transition-all hover:bg-amber-300 active:scale-[0.98]"
            >
              <Volume2 className="h-5 w-5 transition-transform group-hover:scale-110" />
              拿起盲杖，走完这 300 米
            </button>

            <button
              type="button"
              onClick={onSkipToReveal}
              className="inline-flex min-h-[54px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-5 py-3.5 text-sm font-bold text-slate-200 backdrop-blur transition-colors hover:border-sonar hover:text-white"
            >
              <Eye className="h-4 w-4 text-sonar" />
              直接拉亮街区全景
            </button>
          </div>

          {/* Crisp control guide */}
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-800/90 pt-5 text-xs text-slate-400">
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-ivory">
                空格
              </kbd>{' '}
              或点击画面：敲击盲杖发射声呐
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-ivory">
                WASD / 方向键
              </kbd>{' '}
              或直接点按方向行走
            </span>
          </div>
        </div>
      </main>

      {/* Honest boundary footer line */}
      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-6 pb-5 text-[11px] text-slate-500 sm:px-10">
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
