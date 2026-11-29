import { useEffect, useRef } from 'react';
import { CheckCircle2, SkipForward, Sparkles, Wrench } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

export const TRANSFORM_CG_DURATION_SEC = 7.2;
const SHOT_DURATION_SEC = 1.8;

interface TransformShotMeta {
  index: number;
  beforeTitle: string;
  beforeTag: string;
  afterTitle: string;
  afterNote: string;
  lawTag: string;
}

const TRANSFORM_SHOTS: readonly TransformShotMeta[] = [
  {
    index: 0,
    beforeTitle: '11 辆违停共享单车锁死盲道',
    beforeTag: '整改 1 / 4 · 占道前',
    afterTitle: '挪入路边蓝牌规范停放区',
    afterNote: '盲道恢复 1.5 米以上净宽，单车整齐归框',
    lawTag: '《无障碍环境建设法》第二十八条',
  },
  {
    index: 1,
    beforeTitle: '断头盲道直直引向电线杆',
    beforeTag: '整改 2 / 4 · 改造前',
    afterTitle: '补铺 GB 50763 圆点绕行盲道',
    afterNote: '电线杆加装花坛护边，四处圆点砖平稳绕行',
    lawTag: '国标 GB 50763-2012',
  },
  {
    index: 2,
    beforeTitle: '无声红绿灯斑马线难以辨认时机',
    beforeTag: '整改 3 / 4 · 加装前',
    afterTitle: '路口双侧加装过街音响提示柱',
    afterNote: '绿灯亮起响起稳稳的“嘟—嘟”过街提示音',
    lawTag: '《无障碍环境建设法》第二十三条',
  },
  {
    index: 3,
    beforeTitle: '红白施工围挡截断人行道',
    beforeTag: '整改 4 / 4 · 整治前',
    afterTitle: '撤除围挡 · 全线新铺暖石盲道',
    afterNote: '雨停灯暖，步道灯柱与长椅就位，300 米全线打通',
    lawTag: '无障碍示范街区验收通过 · 100%',
  },
];

interface TransformCgOverlayProps {
  elapsedSec: number;
  onComplete: () => void;
}

/**
 * 7.2s Real-Time 3D "Before -> Golden Wipe -> After" Remodel Transformation CG Overlay.
 * Plays immediately upon reaching 4/4 fixes so judges experience visceral visual payoff
 * before seamlessly gliding into the Warm-Night 3D Finale Cruise & human narration!
 */
export function TransformCgOverlay({ elapsedSec, onComplete }: TransformCgOverlayProps) {
  const shotIdx = Math.min(3, Math.floor(Math.max(0, elapsedSec) / SHOT_DURATION_SEC));
  const localT = Math.max(0, elapsedSec - shotIdx * SHOT_DURATION_SEC);
  const isAfter = localT >= 0.82;
  const flashStrength = Math.max(0, 1 - Math.abs(localT - 0.84) / 0.16);

  const triggeredFlipRef = useRef<Set<number>>(new Set());
  const completedRef = useRef(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    if (elapsedSec < 0.15) {
      triggeredFlipRef.current.clear();
      completedRef.current = false;
    }
  }, [elapsedSec]);

  useEffect(() => {
    if (isAfter && !triggeredFlipRef.current.has(shotIdx)) {
      triggeredFlipRef.current.add(shotIdx);
      soundEngine.playTransformSweep(shotIdx);
      if (shotIdx === 2) {
        soundEngine.playCrosswalkChirp();
      }
    }
    if (elapsedSec >= TRANSFORM_CG_DURATION_SEC - 0.08) {
      finishOnce();
    }
  }, [elapsedSec, isAfter, shotIdx]);

  const shot = TRANSFORM_SHOTS[shotIdx];
  const progressPct = Math.min(100, Math.round((elapsedSec / TRANSFORM_CG_DURATION_SEC) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-4 pt-4 pb-16 sm:px-8 sm:pt-6 sm:pb-16 select-none">
      {/* Warm golden-emerald light sweep flash right at the 0.82s Before -> After cut! */}
      {flashStrength > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 bg-gradient-to-r from-amber-200/35 via-emerald-200/45 to-amber-200/35"
          style={{ opacity: flashStrength * 0.55 }}
          aria-hidden="true"
        />
      )}

      {/* Cinema vignette */}
      <div
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#04070e]/70 via-transparent to-[#04070e]/85"
        aria-hidden="true"
      />

      {/* Top CG Header + Skip */}
      <header className="relative z-10 flex items-center justify-between gap-3">
        <div className="pointer-events-auto inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-tactile/40 bg-[#090f19]/80 px-3.5 py-1.5 text-xs font-bold text-[#f4dfb0] backdrop-blur-md">
          <Wrench className="h-3.5 w-3.5 text-tactile" aria-hidden="true" />
          <span className="font-art-serif tracking-wider">
            街区整治<span className="hidden sm:inline"> 3D 变身实录</span>
          </span>
          <span className="font-mono text-[11px] text-clear">{shotIdx + 1} / 4</span>
        </div>

        <button
          type="button"
          onClick={finishOnce}
          className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-700/80 bg-[#090f19]/80 px-3.5 py-1.5 text-xs font-bold text-slate-200 backdrop-blur-md transition-colors hover:border-clear hover:text-clear"
        >
          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          <span>跳过</span>
        </button>
      </header>

      {/* Bottom Before / After Transformation Card */}
      <footer className="relative z-10 mx-auto w-full max-w-2xl space-y-3">
        <div
          key={`${shotIdx}-${isAfter ? 'after' : 'before'}`}
          className={`ink-fade-in rounded-2xl border px-5 py-4 backdrop-blur-md shadow-2xl transition-colors ${
            isAfter
              ? 'border-clear/60 bg-[#081a15]/85'
              : 'border-rose-500/45 bg-[#190c10]/85'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                isAfter
                  ? 'bg-clear/20 text-clear'
                  : 'bg-hazard/20 text-rose-200'
              }`}
            >
              {isAfter ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>整改完成 · 实景对比</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{shot.beforeTag}</span>
                </>
              )}
            </span>
            <span className="font-mono text-[11px] text-slate-300/85">{shot.lawTag}</span>
          </div>

          <h3 className="mt-2 font-art-serif text-xl font-bold text-white sm:text-2xl">
            {isAfter ? shot.afterTitle : shot.beforeTitle}
          </h3>
          {isAfter && (
            <p className="mt-1 text-xs text-emerald-100/90 sm:text-sm">{shot.afterNote}</p>
          )}
        </div>

        {/* 4-segment cut progress indicator */}
        <div className="mx-auto flex max-w-md items-center gap-2">
          {TRANSFORM_SHOTS.map((s) => {
            const done = s.index < shotIdx || (s.index === shotIdx && isAfter);
            const active = s.index === shotIdx;
            return (
              <div
                key={s.index}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  done ? 'bg-clear' : active ? 'bg-tactile' : 'bg-slate-800'
                }`}
              />
            );
          })}
          <span className="ml-1 font-mono text-[11px] text-slate-400">{progressPct}%</span>
        </div>
      </footer>
    </div>
  );
}
