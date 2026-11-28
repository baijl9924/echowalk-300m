import { useEffect, useRef } from 'react';
import { Eye, Headphones, Radio, Volume2 } from 'lucide-react';
import { HONEST_BOUNDARIES, OFFICIAL_STATS } from '../core/accessibilityFacts';
import { VisionModeId } from '../core/visionModes';

interface TitleScreenProps {
  selectedVisionMode: VisionModeId;
  onSelectVisionMode: (mode: VisionModeId) => void;
  onStartWalk: () => void;
  onStartCrosswalkHighlight: () => void;
  onSkipToReveal: () => void;
}

export function TitleScreen({
  selectedVisionMode,
  onSelectVisionMode,
  onStartWalk,
  onStartCrosswalkHighlight,
  onSkipToReveal,
}: TitleScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    const startTime = performance.now();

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
      const t = Math.max(0, (now - startTime) / 1000);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#04070d';
        ctx.fillRect(0, 0, w, h);

        // Faint distant light-perception halos in dark twilight rain
        const lights = [
          { x: w * 0.74, y: h * 0.30, r: 165, color: 'rgba(255, 210, 125, 0.09)' },
          { x: w * 0.86, y: h * 0.46, r: 130, color: 'rgba(56, 201, 138, 0.07)' },
        ];
        for (const l of lights) {
          const drift = Math.sin(t * 0.45 + l.x) * 12;
          const g = ctx.createRadialGradient(l.x + drift, l.y, 4, l.x + drift, l.y, l.r);
          g.addColorStop(0, l.color);
          g.addColorStop(1, 'rgba(4, 7, 13, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(l.x + drift, l.y, l.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Quiet single cane-tap ripple
        const ox = w > 768 ? w * 0.74 : w * 0.5;
        const oy = w > 768 ? h * 0.58 : h * 0.24;
        for (let k = 0; k < 2; k += 1) {
          const phase = (((t * 0.2 + k / 2) % 1) + 1) % 1;
          const r = Math.max(0.5, phase * Math.min(w, h) * 0.38);
          const alpha = Math.pow(1 - phase, 2.0) * 0.26;
          ctx.strokeStyle = `rgba(244, 184, 58, ${alpha})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const isTotalBlind = selectedVisionMode === 'light-perception';

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-void text-ivory">
      <canvas
        ref={bgCanvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      />
      <div className="sonar-vignette pointer-events-none fixed inset-0" aria-hidden="true" />

      {/* Top quiet utility bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-6 pt-6 sm:px-10">
        <div className="flex items-center gap-2.5 text-sm font-bold tracking-wide text-ivory/90">
          <Radio className="h-4 w-4 text-tactile" />
          <span>看不见的 300 米</span>
          <span className="text-slate-600">/</span>
          <span className="font-mono text-xs text-slate-500">EchoWalk 300m</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Headphones className="h-4 w-4 text-tactile" />
          <span className="hidden sm:inline">请戴上耳机 · 全程约 2 分钟</span>
          <span className="sm:hidden">请戴耳机 · 约 2 分钟</span>
        </div>
      </header>

      {/* Focused, stark documentary centerpiece */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-10 sm:px-10">
        <div className="max-w-xl space-y-7">
          <div className="flex items-center gap-3">
            <div className="tactile-stripe-bar h-2 w-12 rounded-sm" aria-hidden="true" />
            <span className="text-xs font-medium text-slate-400">
              傍晚微雨 · 一段下楼去 300 米外药店的日常路
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-6xl">
              看不见的 300 米
            </h1>
            <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
              中国约有 <strong className="font-extrabold text-tactile">{OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL}</strong> 位视障者。
              当眼前几乎沉入黑暗，城市却照常喧嚣——握紧盲杖，凭脚步下的盲道凹凸、微弱的车灯光影与四面车流声，独自走完这 300 米。
            </p>
          </div>

          {/* Primary action */}
          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <button
              type="button"
              onClick={onStartWalk}
              className="group inline-flex min-h-[54px] items-center gap-3 rounded-xl bg-tactile px-7 py-3.5 text-base font-extrabold text-void shadow-[0_0_28px_rgba(244,184,58,0.26)] transition-all hover:bg-amber-300 active:scale-[0.98]"
            >
              <Volume2 className="h-5 w-5 transition-transform group-hover:scale-110" />
              拿起盲杖，走完这 300 米
            </button>

            <button
              type="button"
              onClick={onSkipToReveal}
              className="inline-flex min-h-[54px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-5 py-3.5 text-sm font-semibold text-slate-300 backdrop-blur transition-colors hover:border-slate-600 hover:text-white"
            >
              <Eye className="h-4 w-4 text-slate-400" />
              直接看全景与改造
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <button
              type="button"
              onClick={onStartCrosswalkHighlight}
              className="text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-tactile hover:decoration-tactile"
            >
              时间紧张？直接体验 165m 无声路口过马路 →
            </button>
          </div>

          {/* Single understated mode switch (Default: Real Blind Light Perception; optional: Severe Low Vision) */}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-5 text-xs text-slate-400">
            <span>体验视角：</span>
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/80 p-0.5">
              <button
                type="button"
                onClick={() => onSelectVisionMode('light-perception')}
                className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  isTotalBlind
                    ? 'bg-slate-800 text-tactile'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                真实全盲（仅微弱光感）
              </button>
              <button
                type="button"
                onClick={() => onSelectVisionMode('low-vision')}
                className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  !isTotalBlind
                    ? 'bg-slate-800 text-tactile'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                极度低视力（重度模糊）
              </button>
            </div>
          </div>

          {/* Responsive controls hint: keyboard on desktop, touch gestures on mobile */}
          <div className="hidden flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500 md:flex">
            <span>
              <kbd className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 font-mono text-slate-300">
                W/↑
              </kbd>{' '}
              前进 ·{' '}
              <kbd className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 font-mono text-slate-300">
                A/D
              </kbd>{' '}
              或拖拽转头
            </span>
            <span>
              <kbd className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 font-mono text-slate-300">
                空格
              </kbd>{' '}
              或轻点画面敲击盲杖
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 md:hidden">
            <span>滑动屏幕转头 · 轻点画面敲杖 · 左下方向键前行</span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-6 pb-5 text-[11px] text-slate-600 sm:px-10">
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
