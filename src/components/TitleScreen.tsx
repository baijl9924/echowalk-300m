import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, Glasses, Headphones, Radio, User, Volume2 } from 'lucide-react';
import { HONEST_BOUNDARIES, OFFICIAL_STATS } from '../core/accessibilityFacts';
import {
  getPersonaByVisionMode,
  STORY_PERSONAS,
  VisionModeId,
} from '../core/visionModes';

interface TitleScreenProps {
  selectedVisionMode: VisionModeId;
  onSelectVisionMode: (mode: VisionModeId) => void;
  onStartWalk: () => void;
  onStartCrosswalkHighlight: () => void;
  onSkipToReveal: () => void;
}

/**
 * Draw the crisp twilight rainy Chinese street scene onto an offscreen/target 2D canvas,
 * then apply the chosen person's authentic optical impairment in real time so visitors
 * immediately see & feel the emotional contrast on the landing page itself!
 */
function drawStreetBaseScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
) {
  // Twilight evening sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#070c15');
  sky.addColorStop(1, '#121c2c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant lit Chinese residential apartment towers (left & right skyline)
  const towers = [
    { x: 0.0, w: 0.22, top: 0.04, seed: 1 },
    { x: 0.21, w: 0.16, top: 0.12, seed: 2 },
    { x: 0.65, w: 0.18, top: 0.10, seed: 3 },
    { x: 0.82, w: 0.20, top: 0.03, seed: 4 },
  ];
  for (const tw of towers) {
    const bx = tw.x * w;
    const bw = tw.w * w;
    const by = tw.top * h;
    const bh = h * 0.54 - by;
    ctx.fillStyle = '#0f1724';
    ctx.fillRect(bx, by, bw, bh);
    // Warm & cool lit apartment windows
    const cols = 4;
    const rows = 7;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const hash = Math.sin((r * 13.7 + c * 9.1 + tw.seed * 17.3) * 12.9898) * 43758.5453;
        const v = hash - Math.floor(hash);
        if (v < 0.45) continue;
        ctx.fillStyle =
          v > 0.78
            ? 'rgba(255, 214, 138, 0.72)'
            : v > 0.62
              ? 'rgba(253, 224, 165, 0.38)'
              : 'rgba(186, 220, 255, 0.35)';
        const wx = bx + 6 + c * ((bw - 12) / cols);
        const wy = by + 8 + r * ((bh - 16) / rows);
        ctx.fillRect(wx, wy, (bw - 24) / cols, Math.max(4, (bh - 34) / rows));
      }
    }
  }

  // Lit Chinese shopfront on left ("老街早点铺") & distant 24H pharmacy cross ahead-right
  ctx.fillStyle = '#1d2738';
  ctx.fillRect(0, h * 0.34, w * 0.30, h * 0.22);
  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(w * 0.02, h * 0.38, w * 0.26, h * 0.065);
  ctx.fillStyle = '#fef3c7';
  ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('老街早点铺', w * 0.055, h * 0.425);
  ctx.fillStyle = 'rgba(254, 215, 170, 0.42)';
  ctx.fillRect(w * 0.03, h * 0.46, w * 0.23, h * 0.09);

  // Distant glowing green 24H Pharmacy Cross near vanishing point
  const px = w * 0.56;
  const py = h * 0.42;
  const pharmGlow = ctx.createRadialGradient(px, py, 2, px, py, 44);
  pharmGlow.addColorStop(0, 'rgba(56, 201, 138, 0.85)');
  pharmGlow.addColorStop(1, 'rgba(56, 201, 138, 0)');
  ctx.fillStyle = pharmGlow;
  ctx.beginPath();
  ctx.arc(px, py, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38c98a';
  ctx.fillRect(px - 2.5, py - 8, 5, 16);
  ctx.fillRect(px - 8, py - 2.5, 16, 5);

  // Warm amber streetlamps along right curb
  const lamps = [
    { x: w * 0.78, y: h * 0.30, r: 46 },
    { x: w * 0.65, y: h * 0.39, r: 28 },
  ];
  for (const l of lamps) {
    const lg = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
    lg.addColorStop(0, 'rgba(255, 220, 145, 0.92)');
    lg.addColorStop(0.35, 'rgba(255, 196, 95, 0.34)');
    lg.addColorStop(1, 'rgba(255, 196, 95, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wet evening sidewalk & perspective asphalt road
  const ground = ctx.createLinearGradient(0, h * 0.52, 0, h);
  ground.addColorStop(0, '#161f2d');
  ground.addColorStop(1, '#222d3e');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.52, w, h * 0.48);

  // Subtle wet pavement reflection of streetlamp & pharmacy
  const wetRefl = ctx.createLinearGradient(0, h * 0.52, 0, h * 0.85);
  wetRefl.addColorStop(0, 'rgba(255, 200, 110, 0.14)');
  wetRefl.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = wetRefl;
  ctx.fillRect(w * 0.62, h * 0.52, w * 0.24, h * 0.36);

  // Perspective GB 50763 Yellow Tactile Paving Strip converging toward horizon
  ctx.beginPath();
  ctx.moveTo(w * 0.455, h * 0.53);
  ctx.lineTo(w * 0.545, h * 0.53);
  ctx.lineTo(w * 0.72, h);
  ctx.lineTo(w * 0.28, h);
  ctx.closePath();
  const tileGrad = ctx.createLinearGradient(0, h * 0.53, 0, h);
  tileGrad.addColorStop(0, '#a1741d');
  tileGrad.addColorStop(0.5, '#d99e28');
  tileGrad.addColorStop(1, '#f4b83a');
  ctx.fillStyle = tileGrad;
  ctx.fill();

  // Tactile longitudinal groove lines
  ctx.strokeStyle = 'rgba(120, 76, 12, 0.45)';
  ctx.lineWidth = 1.2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * (0.5 + i * 0.018), h * 0.53);
    ctx.lineTo(w * (0.5 + i * 0.088), h);
    ctx.stroke();
  }

  // Tangled shared bike silhouettes blocking the yellow tactile line mid-distance
  const bikePositions = [0.34, 0.43, 0.50, 0.58, 0.66];
  const bikeColors = ['#facc15', '#38bdf8', '#22c55e', '#facc15', '#38bdf8'];
  bikePositions.forEach((bxFrac, idx) => {
    const bx = w * bxFrac;
    const by = h * 0.64 + (idx % 2) * 5;
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(bx - 12, by, 9, 0, Math.PI * 2);
    ctx.arc(bx + 12, by, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = bikeColors[idx];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(bx - 12, by);
    ctx.lineTo(bx - 2, by - 13);
    ctx.lineTo(bx + 10, by - 13);
    ctx.lineTo(bx + 12, by);
    ctx.stroke();
  });

  // Sweeping oncoming car headlight across intersection every ~5.5s (high drama!)
  const carPhase = (t * 0.24) % 1;
  if (carPhase < 0.55) {
    const p = carPhase / 0.55;
    const cx = w * (0.95 - p * 0.85);
    const cy = h * 0.53;
    const hl = ctx.createRadialGradient(cx, cy, 3, cx, cy, 95);
    hl.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
    hl.addColorStop(0.32, 'rgba(255, 232, 175, 0.45)');
    hl.addColorStop(1, 'rgba(255, 232, 175, 0)');
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.arc(cx, cy, 95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Falling fine twilight rain streaks
  ctx.strokeStyle = 'rgba(186, 212, 240, 0.24)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 42; i += 1) {
    const rx = ((i * 53.7) % w);
    const ry = ((i * 39.1 + t * 240) % (h + 24)) - 24;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 2, ry + 14);
    ctx.stroke();
  }
}

export function TitleScreen({
  selectedVisionMode,
  onSelectVisionMode,
  onStartWalk,
  onStartCrosswalkHighlight,
  onSkipToReveal,
}: TitleScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [peekingPreview, setPeekingPreview] = useState(false);
  const visionModeRef = useRef<VisionModeId>(selectedVisionMode);
  const peekingRef = useRef<boolean>(false);

  useEffect(() => {
    visionModeRef.current = selectedVisionMode;
  }, [selectedVisionMode]);

  useEffect(() => {
    peekingRef.current = peekingPreview;
  }, [peekingPreview]);

  // 1. Subtle atmospheric full-screen dusk rain backdrop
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

    const drawBg = (now: number) => {
      const t = Math.max(0, (now - startTime) / 1000);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#04070d');
        grad.addColorStop(0.55, '#070c16');
        grad.addColorStop(1, '#09101c');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Soft distant warm bokeh & emerald pharmacy haze
        const glows = [
          { x: w * 0.76, y: h * 0.26, r: 220, c: 'rgba(244, 184, 58, 0.08)' },
          { x: w * 0.84, y: h * 0.62, r: 190, c: 'rgba(56, 201, 138, 0.06)' },
        ];
        for (const g of glows) {
          const dx = Math.sin(t * 0.4 + g.x) * 14;
          const rg = ctx.createRadialGradient(g.x + dx, g.y, 4, g.x + dx, g.y, g.r);
          rg.addColorStop(0, g.c);
          rg.addColorStop(1, 'rgba(4,7,13,0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(g.x + dx, g.y, g.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Delicate ambient rain streaks across background
        ctx.strokeStyle = 'rgba(165, 194, 224, 0.07)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 48; i += 1) {
          const rx = (i * 97.3) % w;
          const ry = ((i * 61.9 + t * 145) % (h + 28)) - 28;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 2, ry + 18);
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(drawBg);
    };

    rafId = requestAnimationFrame(drawBg);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // 2. Live 60fps Interactive "TA 眼中的傍晚 300 米" Optical Preview Window!
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    const startTime = performance.now();

    // Offscreen crisp street buffer so we can apply real-time optical filters cleanly
    const offscreen = document.createElement('canvas');

    const drawPreview = (now: number) => {
      const t = Math.max(0, (now - startTime) / 1000);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(240, Math.floor(rect.width));
      const cssH = Math.max(180, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      if (offscreen.width !== cssW || offscreen.height !== cssH) {
        offscreen.width = cssW;
        offscreen.height = cssH;
      }

      const octx = offscreen.getContext('2d');
      const ctx = canvas.getContext('2d');
      if (octx && ctx) {
        drawStreetBaseScene(octx, cssW, cssH, t);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const mode = visionModeRef.current;
        const peek = peekingRef.current;

        if (peek) {
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
        } else if (mode === 'light-perception') {
          // 陈叔: Near-total darkness + faint sweeping headlight/pharmacy light perception + subtle cane tap ripple
          ctx.fillStyle = '#030509';
          ctx.fillRect(0, 0, cssW, cssH);

          // Extract only intense bright light halos (headlight sweep & pharmacy glow) softly
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.filter = 'blur(18px) contrast(2.1) brightness(0.65)';
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();

          // Dim dark overlay so pavement stays hidden in darkness
          ctx.fillStyle = 'rgba(3, 5, 9, 0.62)';
          ctx.fillRect(0, 0, cssW, cssH);

          // Rhythmic intimate cane-tip tactile ring at bottom foreground
          const pulse = (((t * 0.42) % 1) + 1) % 1;
          const r = Math.max(2, pulse * Math.min(cssW, cssH) * 0.46);
          const alpha = Math.pow(1 - pulse, 1.7) * 0.55;
          ctx.strokeStyle = `rgba(226, 214, 186, ${alpha})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cssW * 0.5, cssH * 0.92, r, Math.PI, Math.PI * 2);
          ctx.stroke();

          // Subtle tactile ridges right under feet when cane strikes
          ctx.save();
          ctx.beginPath();
          ctx.arc(cssW * 0.5, cssH * 0.96, Math.max(4, cssH * 0.24), Math.PI, Math.PI * 2);
          ctx.clip();
          ctx.globalAlpha = 0.28 + Math.pow(1 - pulse, 2) * 0.35;
          ctx.filter = 'grayscale(0.75) contrast(1.4)';
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();
        } else if (mode === 'low-vision') {
          // 林晚: Heavy bokeh blur + blinding milky photophobia glare
          ctx.save();
          ctx.filter = 'blur(12px) contrast(0.72) brightness(0.95)';
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();

          // Milky cataract/glare haze + peripheral vignette
          const glare = ctx.createRadialGradient(
            cssW * 0.58,
            cssH * 0.46,
            10,
            cssW * 0.58,
            cssH * 0.46,
            cssW * 0.55,
          );
          glare.addColorStop(0, 'rgba(235, 240, 248, 0.26)');
          glare.addColorStop(1, 'rgba(8, 12, 20, 0.52)');
          ctx.fillStyle = glare;
          ctx.fillRect(0, 0, cssW, cssH);
        } else {
          // 周奶奶: 14° Tunnel vision keyhole swallowed by peripheral darkness
          ctx.fillStyle = '#03050a';
          ctx.fillRect(0, 0, cssW, cssH);

          const swayX = Math.sin(t * 0.8) * 6;
          const swayY = Math.cos(t * 0.6) * 4;
          const cx = cssW * 0.5 + swayX;
          const cy = cssH * 0.58 + swayY;
          const tunnelR = Math.min(cssW, cssH) * 0.26;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, tunnelR, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();

          // Soft dark feathered tunnel rim
          const rim = ctx.createRadialGradient(cx, cy, tunnelR * 0.52, cx, cy, tunnelR * 1.04);
          rim.addColorStop(0, 'rgba(3,5,10,0)');
          rim.addColorStop(0.78, 'rgba(3,5,10,0.75)');
          rim.addColorStop(1, 'rgba(3,5,10,1)');
          ctx.fillStyle = rim;
          ctx.fillRect(0, 0, cssW, cssH);
        }
      }

      rafId = requestAnimationFrame(drawPreview);
    };

    rafId = requestAnimationFrame(drawPreview);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const activePersona = getPersonaByVisionMode(selectedVisionMode);

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-void text-ivory">
      <canvas
        ref={bgCanvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      />
      <div className="sonar-vignette pointer-events-none fixed inset-0" aria-hidden="true" />

      {/* Top quiet header */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5 sm:px-10 sm:pt-6">
        <div className="flex items-center gap-2.5 text-sm font-bold tracking-wide text-ivory/90">
          <Radio className="h-4 w-4 text-tactile" />
          <span>看不见的 300 米</span>
          <span className="text-slate-700">/</span>
          <span className="font-mono text-xs text-slate-500">EchoWalk 300m</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Headphones className="h-4 w-4 text-tactile" />
          <span className="hidden sm:inline">建议佩戴耳机 · 完整体验约 2 分钟</span>
          <span className="sm:hidden">建议戴耳机 · 约 2 分钟</span>
        </div>
      </header>

      {/* Editorial 2-Column Documentary Hero */}
      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 px-5 py-7 sm:px-10 lg:grid-cols-12 lg:gap-10 lg:py-8">
        {/* Left Column: Title, Story Framing & 3 Human Entry Personas */}
        <div className="space-y-6 lg:col-span-7">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="tactile-stripe-bar h-2 w-12 rounded-sm" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-400">
                傍晚微雨 · 同一条下楼去 300 米外药店的路
              </span>
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl xl:text-6xl">
              看不见的 300 米
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              中国约有 <strong className="font-extrabold text-tactile">{OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL}</strong> 位视障者。
              选择一位傍晚出门买药的邻里，走进 TA 真实的眼帘与嘈杂街声里，亲身走完这 300 米。
            </p>
          </div>

          {/* 3 Human Story Perspective Cards */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-400">选择导入人物视角（点击切换右侧实时眼帘画面）：</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {STORY_PERSONAS.map((p) => {
                const active = activePersona.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectVisionMode(p.visionMode)}
                    className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-tactile/80 bg-tactile/10 shadow-[0_0_24px_rgba(244,184,58,0.12)]'
                        : 'border-slate-800/90 bg-slate-950/65 hover:border-slate-700 hover:bg-slate-900/70'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-extrabold text-white">
                          <User
                            className={`h-3.5 w-3.5 ${
                              active ? 'text-tactile' : 'text-slate-500 group-hover:text-slate-300'
                            }`}
                          />
                          {p.name}
                        </span>
                        {active && (
                          <span className="h-2 w-2 rounded-full bg-tactile shadow-[0_0_8px_#f4b83a]" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">{p.ageRole}</p>
                    </div>

                    <div className="mt-3 border-t border-slate-800/80 pt-2">
                      <span
                        className={`inline-block text-[11px] font-bold ${
                          active ? 'text-tactile' : 'text-slate-300'
                        }`}
                      >
                        {p.visionBadge}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected persona's human voice quote */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 px-4 py-3 backdrop-blur">
              <p className="text-xs leading-relaxed text-slate-200 sm:text-sm">
                {activePersona.quote}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                眼中画面：{activePersona.sightNote}
              </p>
            </div>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartWalk}
                className="group inline-flex min-h-[54px] items-center gap-2.5 rounded-xl bg-tactile px-6 py-3.5 text-sm font-extrabold text-void shadow-[0_0_28px_rgba(244,184,58,0.28)] transition-all hover:bg-amber-300 active:scale-[0.98] sm:px-7 sm:text-base"
              >
                <Volume2 className="h-5 w-5 transition-transform group-hover:scale-110" />
                <span>{activePersona.ctaLabel}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={onSkipToReveal}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/65 px-5 py-3.5 text-sm font-semibold text-slate-300 backdrop-blur transition-colors hover:border-slate-600 hover:text-white"
              >
                <Eye className="h-4 w-4 text-slate-400" />
                直接看全景与改造
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs">
              <button
                type="button"
                onClick={onStartCrosswalkHighlight}
                className="text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-tactile hover:decoration-tactile"
              >
                时间紧张？直接体验 165m 无声路口过马路 →
              </button>

              {/* Responsive controls hint */}
              <div className="hidden items-center gap-3 text-slate-500 md:flex">
                <span>
                  <kbd className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 font-mono text-slate-300">
                    W/↑
                  </kbd>{' '}
                  前进 ·{' '}
                  <kbd className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 font-mono text-slate-300">
                    空格
                  </kbd>{' '}
                  敲杖 ·{' '}
                  <kbd className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 font-mono text-slate-300">
                    H
                  </kbd>{' '}
                  求助路人
                </span>
              </div>
              <div className="text-slate-500 md:hidden">
                滑动屏幕转头 · 轻点画面敲杖 · 遇阻可点「求助路人」
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live 60fps Interactive Cinema Optical Viewport */}
        <div className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-[#050810] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
            {/* Viewport Top Documentary Label Bar */}
            <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-950/90 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-tactile/90" />
                <span className="text-xs font-bold text-slate-200">
                  {peekingPreview
                    ? '健视实景 · 傍晚 20:30 同一条街'
                    : `${activePersona.name}眼中的傍晚街头`}
                </span>
              </div>
              <button
                type="button"
                onPointerDown={() => setPeekingPreview(true)}
                onPointerUp={() => setPeekingPreview(false)}
                onPointerLeave={() => setPeekingPreview(false)}
                onPointerCancel={() => setPeekingPreview(false)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  peekingPreview
                    ? 'border-clear bg-clear text-void'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sonar hover:text-white'
                }`}
              >
                <Glasses className="h-3.5 w-3.5" />
                <span>{peekingPreview ? '正在对照健视' : '按住对照健视'}</span>
              </button>
            </div>

            {/* Live Animated Optical Canvas */}
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-void sm:aspect-[16/11] lg:aspect-[4/4.3]">
              <canvas
                ref={previewCanvasRef}
                className="block h-full w-full"
                aria-label={`${activePersona.name}视角下的实时傍晚街头预览`}
              />

              {/* Subtle bottom gradient caption inside viewport */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-3.5 pt-10">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-slate-400">
                    0m 阳光社区 ────── 300m 24H药房
                  </span>
                  <span className="rounded bg-slate-900/85 px-2 py-0.5 font-semibold text-tactile">
                    {activePersona.visionBadge}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-5 pb-5 text-[11px] text-slate-600 sm:px-10">
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
