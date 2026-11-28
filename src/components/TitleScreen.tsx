import { useEffect, useRef } from 'react';
import { Eye, Headphones, Radio, Volume2 } from 'lucide-react';
import { HONEST_BOUNDARIES, OFFICIAL_STATS } from '../core/accessibilityFacts';
import { VISION_MODE_ORDER, VISION_MODES, VisionModeId } from '../core/visionModes';

interface TitleScreenProps {
  selectedVisionMode: VisionModeId;
  onSelectVisionMode: (mode: VisionModeId) => void;
  onStartWalk: () => void;
  onSkipToReveal: () => void;
}

export function TitleScreen({
  selectedVisionMode,
  onSelectVisionMode,
  onStartWalk,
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
        ctx.fillStyle = '#050912';
        ctx.fillRect(0, 0, w, h);

        // Soft dusk streetlamp bokeh & distant pharmacy green haze (authentic low-vision mood!)
        const lights = [
          { x: w * 0.72, y: h * 0.28, r: 170, color: 'rgba(255, 200, 100, 0.14)' },
          { x: w * 0.85, y: h * 0.44, r: 140, color: 'rgba(56, 201, 138, 0.12)' },
          { x: w * 0.62, y: h * 0.62, r: 150, color: 'rgba(239, 83, 80, 0.10)' },
        ];
        for (const l of lights) {
          const drift = Math.sin(t * 0.6 + l.x) * 14;
          const g = ctx.createRadialGradient(l.x + drift, l.y, 4, l.x + drift, l.y, l.r);
          g.addColorStop(0, l.color);
          g.addColorStop(1, 'rgba(5, 9, 18, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(l.x + drift, l.y, l.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle rhythmic golden tactile cane ripple on right
        const ox = w > 768 ? w * 0.72 : w * 0.5;
        const oy = w > 768 ? h * 0.56 : h * 0.26;
        for (let k = 0; k < 2; k += 1) {
          const phase = (((t * 0.24 + k / 2) % 1) + 1) % 1;
          const r = Math.max(0.5, phase * Math.min(w, h) * 0.42);
          const alpha = Math.pow(1 - phase, 1.8) * 0.36;
          ctx.strokeStyle = `rgba(244, 184, 58, ${alpha})`;
          ctx.lineWidth = 1.6;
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

  const activeProfile = VISION_MODES[selectedVisionMode];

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
          <Radio className="h-4 w-4 text-tactile" />
          <span>看不见的 300 米</span>
          <span className="text-slate-600">/</span>
          <span className="font-mono text-xs text-slate-400">EchoWalk 300m</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Headphones className="h-4 w-4 text-tactile" />
          <span className="hidden sm:inline">建议开启声音体验立体声车流与盲杖敲击</span>
          <span className="sm:hidden">建议开声</span>
        </div>
      </header>

      {/* Main editorial centerpiece */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-10 sm:px-10">
        <div className="max-w-2xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="tactile-stripe-bar h-2 w-14 rounded-sm" aria-hidden="true" />
            <span className="text-xs font-semibold text-tactile">
              超过 80% 的视障者并非“眼前纯黑”，而是严重模糊、眩光与视野缺损
            </span>
          </div>

          <div className="space-y-3.5">
            <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-6xl">
              看不见的 300 米
            </h1>
            <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
              中国约有 <strong className="font-extrabold text-tactile">{OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL}</strong> 位视障者。
              下楼去 300 米外药店的路，在他们真实眼中是一片被车灯眩光冲散的模糊街景——盲道上横停的共享单车、断头电线杆和无声红绿灯，每一步都暗藏惊险。
            </p>
          </div>

          {/* 4 Authentic Visual Impairment Perspective Selector */}
          <div className="space-y-2.5 rounded-2xl border border-slate-800/90 bg-slate-950/75 p-4 backdrop-blur-md">
            <p className="text-xs font-bold text-slate-300">选择你要戴上的真实视障视角（行走中也可随时切换）：</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {VISION_MODE_ORDER.map((id) => {
                const m = VISION_MODES[id];
                const active = selectedVisionMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectVisionMode(id)}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-left text-xs font-extrabold transition-all ${
                      active
                        ? 'border-tactile bg-tactile/15 text-tactile ring-1 ring-tactile/40'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {m.shortName}
                  </button>
                );
              })}
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              <strong className="text-ivory">{activeProfile.zhName}</strong>（{activeProfile.medicalBasis}）：
              {activeProfile.experienceDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <button
              type="button"
              onClick={onStartWalk}
              className="group inline-flex min-h-[54px] items-center gap-3 rounded-xl bg-tactile px-7 py-3.5 text-base font-extrabold text-void shadow-[0_0_32px_rgba(244,184,58,0.32)] transition-all hover:bg-amber-300 active:scale-[0.98]"
            >
              <Volume2 className="h-5 w-5 transition-transform group-hover:scale-110" />
              戴上第一人称视角，走完这 300 米
            </button>

            <button
              type="button"
              onClick={onSkipToReveal}
              className="inline-flex min-h-[54px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-5 py-3.5 text-sm font-bold text-slate-200 backdrop-blur transition-colors hover:border-sonar hover:text-white"
            >
              <Eye className="h-4 w-4 text-sonar" />
              直接看全景地图与改造
            </button>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-800/90 pt-4 text-xs text-slate-400">
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-ivory">
                W/↑
              </kbd>{' '}
              前进 ·{' '}
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-ivory">
                A/D
              </kbd>{' '}
              或拖拽转头
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-ivory">
                空格
              </kbd>{' '}
              或轻点画面：敲击盲杖探路
            </span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-6 pb-5 text-[11px] text-slate-500 sm:px-10">
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
