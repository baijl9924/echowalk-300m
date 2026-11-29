import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Eye, Glasses, Headphones, Radio, Volume2 } from 'lucide-react';
import { HONEST_BOUNDARIES, OFFICIAL_STATS } from '../core/accessibilityFacts';
import {
  COLLECTIVE_CHAPTERS,
  getChapterByVisionMode,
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
 * Draw the crisp twilight rainy Chinese street scene onto an offscreen canvas,
 * then apply the chosen collective optical experience in real time on the right book leaf.
 */
function drawStreetBaseScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#070c15');
  sky.addColorStop(1, '#121c2c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant lit Chinese residential apartment towers
  const towers = [
    { x: 0.0, w: 0.22, top: 0.04, seed: 1 },
    { x: 0.21, w: 0.16, top: 0.12, seed: 2 },
    { x: 0.65, w: 0.18, top: 0.1, seed: 3 },
    { x: 0.82, w: 0.2, top: 0.03, seed: 4 },
  ];
  for (const tw of towers) {
    const bx = tw.x * w;
    const bw = tw.w * w;
    const by = tw.top * h;
    const bh = h * 0.54 - by;
    ctx.fillStyle = '#0f1724';
    ctx.fillRect(bx, by, bw, bh);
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

  // Lit Chinese shopfront on left
  ctx.fillStyle = '#1d2738';
  ctx.fillRect(0, h * 0.34, w * 0.3, h * 0.22);
  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(w * 0.02, h * 0.38, w * 0.26, h * 0.065);
  ctx.fillStyle = '#fef3c7';
  ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('老街早点铺', w * 0.055, h * 0.425);
  ctx.fillStyle = 'rgba(254, 215, 170, 0.42)';
  ctx.fillRect(w * 0.03, h * 0.46, w * 0.23, h * 0.09);

  // Distant glowing green 24H Pharmacy Cross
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

  // Warm amber streetlamps
  const lamps = [
    { x: w * 0.78, y: h * 0.3, r: 46 },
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

  // Wet evening sidewalk & perspective asphalt
  const ground = ctx.createLinearGradient(0, h * 0.52, 0, h);
  ground.addColorStop(0, '#161f2d');
  ground.addColorStop(1, '#222d3e');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.52, w, h * 0.48);

  // Perspective GB 50763 Yellow Tactile Paving Strip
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

  ctx.strokeStyle = 'rgba(120, 76, 12, 0.45)';
  ctx.lineWidth = 1.2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * (0.5 + i * 0.018), h * 0.53);
    ctx.lineTo(w * (0.5 + i * 0.088), h);
    ctx.stroke();
  }

  // Dense tangled shared bikes blocking the yellow tactile path
  const bikePositions = [0.24, 0.34, 0.43, 0.5, 0.58, 0.67, 0.76];
  const bikeColors = ['#facc15', '#38bdf8', '#22c55e', '#facc15', '#38bdf8', '#22c55e', '#facc15'];
  bikePositions.forEach((bxFrac, idx) => {
    const bx = w * bxFrac;
    const by = h * 0.64 + (idx % 2) * 5;
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bx - 11, by, 8.5, 0, Math.PI * 2);
    ctx.arc(bx + 11, by, 8.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = bikeColors[idx];
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by);
    ctx.lineTo(bx - 2, by - 12);
    ctx.lineTo(bx + 9, by - 12);
    ctx.lineTo(bx + 11, by);
    ctx.stroke();
  });

  // Sweeping oncoming car headlight across intersection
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

  // Falling evening rain streaks
  ctx.strokeStyle = 'rgba(186, 212, 240, 0.24)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 42; i += 1) {
    const rx = (i * 53.7) % w;
    const ry = ((i * 39.1 + t * 240) % (h + 24)) - 24;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 2, ry + 14);
    ctx.stroke();
  }
}

/** Subtle embossed Braille 6-dot strip (decorative tactile motif on dark paper corner) */
function BrailleEmbossStrip() {
  const dots = [
    [4, 4, 0.7], [4, 11, 0.25], [11, 4, 0.25], [11, 11, 0.7],
    [24, 4, 0.7], [24, 11, 0.7], [31, 4, 0.25], [31, 11, 0.7],
    [44, 4, 0.7], [44, 11, 0.25], [51, 4, 0.7], [51, 11, 0.25],
    [64, 4, 0.25], [64, 11, 0.7], [71, 4, 0.7], [71, 11, 0.7],
  ];
  return (
    <svg width="76" height="16" viewBox="0 0 76 16" aria-hidden="true" className="opacity-65">
      {dots.map(([cx, cy, op], i) => (
        <circle key={i} cx={cx} cy={cy} r="1.7" fill="#d6bb80" fillOpacity={op} />
      ))}
    </svg>
  );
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

  // 1. Subtle nocturnal rain background behind the open handmade notebook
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
        grad.addColorStop(0, '#03060c');
        grad.addColorStop(0.5, '#060a13');
        grad.addColorStop(1, '#080e19');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Delicate ambient rain across background
        ctx.strokeStyle = 'rgba(165, 194, 224, 0.065)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 44; i += 1) {
          const rx = (i * 97.3) % w;
          const ry = ((i * 61.9 + t * 140) % (h + 28)) - 28;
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

  // 2. Live 60fps Interactive Right-Page Photographic Optical Plate
  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();
    const offscreen = document.createElement('canvas');

    const drawPreview = (now: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(drawPreview);
        return;
      }
      const t = Math.max(0, (now - startTime) / 1000);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(220, Math.floor(rect.width));
      const cssH = Math.max(170, Math.floor(rect.height));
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
        } else if (mode === 'low-vision') {
          // 卷贰 · 极度低视力 + 雨夜强眩光
          ctx.save();
          ctx.filter = 'blur(13px) contrast(0.68) brightness(0.9)';
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();

          const glare = ctx.createRadialGradient(
            cssW * 0.56,
            cssH * 0.45,
            8,
            cssW * 0.56,
            cssH * 0.45,
            cssW * 0.54,
          );
          glare.addColorStop(0, 'rgba(235, 240, 248, 0.28)');
          glare.addColorStop(1, 'rgba(7, 10, 18, 0.58)');
          ctx.fillStyle = glare;
          ctx.fillRect(0, 0, cssW, cssH);
        } else {
          // 卷壹 · 真实全盲（仅存微弱光感与盲杖脚前近身触觉）
          ctx.fillStyle = '#030509';
          ctx.fillRect(0, 0, cssW, cssH);

          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.filter = 'blur(18px) contrast(2.1) brightness(0.62)';
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();

          ctx.fillStyle = 'rgba(3, 5, 9, 0.64)';
          ctx.fillRect(0, 0, cssW, cssH);

          const pulse = (((t * 0.4) % 1) + 1) % 1;
          const r = Math.max(2, pulse * Math.min(cssW, cssH) * 0.44);
          const alpha = Math.pow(1 - pulse, 1.75) * 0.52;
          ctx.strokeStyle = `rgba(224, 210, 178, ${alpha})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cssW * 0.5, cssH * 0.92, r, Math.PI, Math.PI * 2);
          ctx.stroke();

          ctx.save();
          ctx.beginPath();
          ctx.arc(cssW * 0.5, cssH * 0.96, Math.max(4, cssH * 0.22), Math.PI, Math.PI * 2);
          ctx.clip();
          ctx.globalAlpha = 0.26 + Math.pow(1 - pulse, 2) * 0.34;
          ctx.filter = 'grayscale(0.8) contrast(1.4)';
          ctx.drawImage(offscreen, 0, 0, cssW, cssH);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(drawPreview);
    };

    rafId = requestAnimationFrame(drawPreview);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const activeChapter = getChapterByVisionMode(selectedVisionMode);

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-void text-ivory">
      <canvas
        ref={bgCanvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      />
      <div className="sonar-vignette pointer-events-none fixed inset-0" aria-hidden="true" />

      {/* Quiet top bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-4 sm:px-8 sm:pt-6">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-300 sm:text-sm">
          <Radio className="h-4 w-4 text-tactile" />
          <span className="font-art-serif text-[#f0e8d8]">看不见的 300 米</span>
          <span className="text-slate-700">/</span>
          <span className="font-mono text-[11px] text-slate-500">EchoWalk 300m</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Headphones className="h-3.5 w-3.5 text-tactile" />
          <span className="hidden sm:inline">请佩戴耳机 · 完整体验约 2 分钟</span>
          <span className="sm:hidden">请戴耳机 · 约 2 分钟</span>
        </div>
      </header>

      {/* Main Centerpiece: Open 2-Page Dark Nocturnal Rainy Notebook */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-5 sm:px-8 sm:py-7">
        {/* Top Linen Ribbon Bookmarks — Switch between the 2 Anonymous Collective Perspectives */}
        <div className="mx-auto flex w-full max-w-5xl items-end justify-between gap-2 px-1 sm:px-3">
          <div className="flex items-end gap-1.5 sm:gap-2">
            {COLLECTIVE_CHAPTERS.map((ch) => {
              const active = activeChapter.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectVisionMode(ch.visionMode)}
                  className={`group relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-xl border border-b-0 px-3 py-2 text-[11px] font-bold transition-all sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm ${
                    active
                      ? 'border-[#c8a258]/45 bg-[#0c121e] text-[#f4dfb0] shadow-[0_-6px_22px_rgba(244,184,58,0.08)]'
                      : 'border-slate-800/80 bg-[#070b13]/85 text-slate-400 hover:bg-[#0b101c] hover:text-slate-200'
                  }`}
                >
                  <BookOpen
                    className={`h-3.5 w-3.5 ${
                      active ? 'text-[#d9bc7a]' : 'text-slate-600 group-hover:text-slate-400'
                    }`}
                  />
                  <span className="font-art-serif tracking-wide">{ch.tabLabel}</span>
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-tactile shadow-[0_0_8px_#f4b83a]" />
                  )}
                </button>
              );
            })}
          </div>
          <span className="hidden pb-2 font-art-serif text-[11px] tracking-[0.22em] text-slate-500 md:inline">
            暗墨雨夜手记 · 点击书签翻页切换群像视角
          </span>
        </div>

        {/* Open 2-Page Book Container (kept stably mounted so live right-page canvas never drops a frame!) */}
        <section
          className="relative mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl rounded-tl-none border border-[#c8a258]/25 bg-[#0a0f18] shadow-[0_28px_90px_rgba(0,0,0,0.82)] lg:grid-cols-12"
        >
          {/* Decorative Muted-Gold Center Binding Spine (Desktop 2-page spread) */}
          <div
            className="pointer-events-none absolute inset-y-4 left-[58.333%] z-20 hidden w-px -translate-x-1/2 flex-col items-center justify-between lg:flex"
            aria-hidden="true"
          >
            <div className="h-full w-px bg-gradient-to-b from-transparent via-[#c8a258]/35 to-transparent" />
            <div className="absolute top-[18%] h-3 w-[3px] rounded-full bg-[#c8a258]/45" />
            <div className="absolute top-1/2 h-3 w-[3px] -translate-y-1/2 rounded-full bg-[#c8a258]/45" />
            <div className="absolute bottom-[18%] h-3 w-[3px] rounded-full bg-[#c8a258]/45" />
          </div>

          {/* LEFT LEAF: Anonymous Collective Prologue, Embossed Braille & Beat-1 Ink-Fade Science Note */}
          <div
            key={activeChapter.id}
            className="ink-paper-surface book-spine-left page-turn-enter relative flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-7 lg:p-10"
          >
            {/* Subtle Inner Paper Margin Frame */}
            <div
              className="pointer-events-none absolute inset-3 rounded-xl border border-[#e9dfc9]/[0.06]"
              aria-hidden="true"
            />

            <div className="relative z-10 space-y-5">
              {/* Page Top Header: Embossed Braille + Vertical Volume Seal */}
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="tactile-stripe-bar h-1.5 w-10 rounded-sm" aria-hidden="true" />
                    <span className="font-art-serif text-xs tracking-[0.18em] text-[#c8a258]/85">
                      傍晚微雨 · 300 米无名群像手记
                    </span>
                  </div>
                  <BrailleEmbossStrip />
                </div>

                <div className="vertical-seal flex items-center justify-center rounded border border-[#c8a258]/35 bg-[#c8a258]/[0.06] px-1.5 py-2 font-art-serif text-[11px] tracking-[0.25em] text-[#d9bc7a]">
                  {activeChapter.volumeTag}·{activeChapter.sealChar}
                </div>
              </div>

              {/* Editorial Serif Book Title */}
              <div className="space-y-3">
                <h1 className="font-art-serif text-3xl font-bold leading-[1.16] tracking-[0.06em] text-[#f3ecde] sm:text-5xl">
                  看不见的 300 米
                </h1>
                <p className="text-sm leading-relaxed text-[#cfc6b6] sm:text-[15px]">
                  {activeChapter.crowdLine}
                </p>
              </div>

              {/* Beat 1: Artistic Typography Ink-Bloom Science Note inside the Open Page */}
              <div className="ink-fade-in relative rounded-xl border-l-2 border-[#c8a258]/60 bg-[#060a12]/65 px-4 py-3.5">
                <p className="font-art-calligraphy text-[15px] leading-relaxed text-[#e8dcc4] sm:text-base">
                  {activeChapter.scienceNote}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  中国视障群体宏观基准：{OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL} · 当前书页视角：{activeChapter.title}
                </p>
              </div>
            </div>

            {/* Action Cluster at Bottom of Left Leaf */}
            <div className="relative z-10 space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onStartWalk}
                  className="group inline-flex min-h-[52px] items-center gap-2 whitespace-nowrap rounded-xl bg-tactile px-5 py-3 text-[13px] font-extrabold text-void shadow-[0_0_26px_rgba(244,184,58,0.24)] transition-all hover:bg-amber-300 active:scale-[0.98] sm:gap-2.5 sm:px-6 sm:text-[15px]"
                >
                  <Volume2 className="h-4 w-4 transition-transform group-hover:scale-110 sm:h-5 sm:w-5" />
                  <span>{activeChapter.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>

                <button
                  type="button"
                  onClick={onSkipToReveal}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-slate-800 bg-[#0d1422]/85 px-4 py-3 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-white sm:px-5 sm:text-sm"
                >
                  <Eye className="h-4 w-4 text-slate-400" />
                  直接看全景与改造
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#e9dfc9]/[0.07] pt-3 text-xs">
                <button
                  type="button"
                  onClick={onStartCrosswalkHighlight}
                  className="text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-tactile hover:decoration-tactile"
                >
                  时间紧张？直接体验 165m 无声路口过马路 →
                </button>

                <div className="hidden items-center gap-2 text-[11px] text-slate-500 md:flex">
                  <kbd className="rounded border border-slate-800 bg-slate-900/90 px-1.5 py-0.5 font-mono text-slate-300">
                    W/↑
                  </kbd>
                  <span>前进</span>
                  <span>·</span>
                  <kbd className="rounded border border-slate-800 bg-slate-900/90 px-1.5 py-0.5 font-mono text-slate-300">
                    空格
                  </kbd>
                  <span>敲杖</span>
                  <span>·</span>
                  <kbd className="rounded border border-slate-800 bg-slate-900/90 px-1.5 py-0.5 font-mono text-slate-300">
                    H
                  </kbd>
                  <span>求助路人</span>
                </div>
                <div className="text-[11px] text-slate-500 md:hidden">
                  滑动转头 · 轻点敲杖 · 遇阻可点「求助路人」
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT LEAF: Tipped-In Photographic Optical Plate of the Wet Evening Street */}
          <div className="ink-paper-surface book-spine-right relative flex flex-col justify-between gap-4 border-t border-[#c8a258]/15 p-5 sm:p-7 lg:col-span-5 lg:border-l lg:border-t-0 lg:p-8">
            <div
              className="pointer-events-none absolute inset-3 rounded-xl border border-[#e9dfc9]/[0.06]"
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-art-serif text-xs tracking-[0.14em] text-[#d9bc7a]">
                  {peekingPreview ? '图版对照 · 健视实景' : `图版 · ${activeChapter.shortLabel}`}
                </p>
                <p className="text-[11px] text-slate-500">傍晚 20:30 · 同一条雨夜社区街</p>
              </div>
              <button
                type="button"
                onPointerDown={() => setPeekingPreview(true)}
                onPointerUp={() => setPeekingPreview(false)}
                onPointerLeave={() => setPeekingPreview(false)}
                onPointerCancel={() => setPeekingPreview(false)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  peekingPreview
                    ? 'border-clear bg-clear text-void'
                    : 'border-slate-700/90 bg-[#0d1422] text-slate-300 hover:border-sonar hover:text-white'
                }`}
              >
                <Glasses className="h-3.5 w-3.5" />
                <span>{peekingPreview ? '正在对照健视' : '按住对照健视'}</span>
              </button>
            </div>

            {/* Mounted Live Optical Plate */}
            <div className="relative z-10 overflow-hidden rounded-xl border border-[#e9dfc9]/15 bg-[#030509] shadow-inner">
              <div className="relative aspect-[4/3] w-full lg:aspect-[4/4.2]">
                <canvas
                  ref={previewCanvasRef}
                  className="block h-full w-full"
                  aria-label={`${activeChapter.shortLabel}实时雨夜街景预览`}
                />
              </div>
            </div>

            {/* Handwritten-feel Plate Footer */}
            <div className="relative z-10 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="font-mono text-slate-500">0m 社区大门 ──── 300m 药房</span>
              <span className="font-art-serif text-[#d9bc7a]/90">{activeChapter.volumeTag} / 贰</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pb-4 text-[11px] text-slate-600 sm:px-8 sm:pb-5">
        <span>{HONEST_BOUNDARIES.NOT_NAVIGATION}</span>
        <span>{HONEST_BOUNDARIES.PRIVACY_OFFLINE}</span>
      </footer>
    </div>
  );
}
