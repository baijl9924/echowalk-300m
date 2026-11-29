import { useEffect, useRef } from 'react';
import { CollectiveChapter } from '../core/visionModes';

interface PrologueTransitionProps {
  chapter: CollectiveChapter;
  onComplete: () => void;
}

/**
 * Beat 2: 2.8s dark nocturnal rain interlude.
 * As the open notebook dissolves into the wet evening, the chapter's artistic-typography
 * awareness sentence breathes open and gently dissolves into mist right as evening rain rises,
 * transitioning seamlessly into the first-person 3D street.
 * Tap anywhere or press any key to skip immediately.
 */
export function PrologueTransition({ chapter, onComplete }: PrologueTransitionProps) {
  const rainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const timer = window.setTimeout(finishOnce, 2850);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Delicate falling dusk rain lines across pitch-dark twilight void
  useEffect(() => {
    const canvas = rainCanvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    const start = performance.now();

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
      const t = Math.max(0, (now - start) / 1000);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#04070d';
        ctx.fillRect(0, 0, w, h);

        // Very faint distant amber & emerald rain-mist glow
        const g1 = ctx.createRadialGradient(w * 0.5, h * 0.48, 8, w * 0.5, h * 0.48, Math.min(w, h) * 0.42);
        g1.addColorStop(0, 'rgba(244, 184, 58, 0.055)');
        g1.addColorStop(1, 'rgba(4, 7, 13, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(176, 202, 228, 0.12)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 64; i += 1) {
          const rx = (i * 83.7) % w;
          const ry = ((i * 57.1 + t * 220) % (h + 30)) - 30;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 2.5, ry + 20);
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

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="序章过场，轻点或按任意键跳过直接进入街道"
      onClick={finishOnce}
      className="relative flex min-h-screen w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#04070d] px-6 text-center select-none"
    >
      <canvas
        ref={rainCanvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Centered Mist-Dissolve Artistic Typography */}
      <div className="relative z-10 max-w-2xl space-y-6">
        {/* Muted vertical chapter seal & embossed tactile dots */}
        <div className="ink-dissolve-prologue flex flex-col items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded border border-[#c8a258]/40 bg-[#c8a258]/5 px-2.5 py-1 font-art-serif text-xs tracking-[0.28em] text-[#d9bc7a]">
            {chapter.volumeTag} · {chapter.sealChar}
          </span>

          {/* Embossed Braille 6-dot tactile emblem */}
          <svg
            width="42"
            height="14"
            viewBox="0 0 42 14"
            aria-hidden="true"
            className="opacity-50"
          >
            <circle cx="5" cy="4" r="1.6" fill="#d9bc7a" />
            <circle cx="5" cy="10" r="1.6" fill="#d9bc7a" opacity="0.35" />
            <circle cx="13" cy="4" r="1.6" fill="#d9bc7a" opacity="0.35" />
            <circle cx="13" cy="10" r="1.6" fill="#d9bc7a" />
            <circle cx="29" cy="4" r="1.6" fill="#d9bc7a" />
            <circle cx="29" cy="10" r="1.6" fill="#d9bc7a" />
            <circle cx="37" cy="4" r="1.6" fill="#d9bc7a" opacity="0.35" />
            <circle cx="37" cy="10" r="1.6" fill="#d9bc7a" />
          </svg>
        </div>

        <div className="ink-dissolve-prologue space-y-3.5">
          <h2 className="font-art-calligraphy text-3xl font-normal leading-snug text-[#f2eadb] sm:text-5xl">
            {chapter.prologueHeadline}
          </h2>
          <p className="font-art-serif text-lg font-normal leading-relaxed text-[#d9c9a6]/90 sm:text-2xl">
            {chapter.prologueSubline}
          </p>
        </div>

        <p className="ink-dissolve-prologue-delay pt-2 font-art-serif text-xs tracking-[0.18em] text-slate-400/85 sm:text-sm">
          {chapter.prologueFootnote}
        </p>
      </div>

      {/* Quiet skip hint kept safely above Qoder bottom badge */}
      <p className="pointer-events-none fixed bottom-16 z-10 text-[11px] tracking-widest text-slate-500">
        轻点画面或按空格立即走入街道
      </p>
    </div>
  );
}
