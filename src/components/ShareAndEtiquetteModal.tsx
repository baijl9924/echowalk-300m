import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileImage,
  HeartHandshake,
  X,
  XCircle,
} from 'lucide-react';
import { HONEST_BOUNDARIES, LAW_ARTICLES } from '../core/accessibilityFacts';
import { WalkReport } from '../core/reportBuilder';
import { SimulationState } from '../core/simulation';
import { BLIND_ETIQUETTE_TIPS } from '../core/visionModes';
import {
  renderEtiquetteCardPng,
  renderTrajectoryPosterPng,
} from '../utils/posterExporter';

interface ShareAndEtiquetteModalProps {
  open: boolean;
  onClose: () => void;
  simState: SimulationState;
  report: WalkReport;
}

function triggerDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function ShareAndEtiquetteModal({
  open,
  onClose,
  simState,
  report,
}: ShareAndEtiquetteModalProps) {
  const [tab, setTab] = useState<'poster' | 'etiquette'>('poster');

  const posterDataUrl = useMemo(() => {
    if (!open) return '';
    return renderTrajectoryPosterPng(simState, report);
  }, [open, simState, report]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#0B111E] p-5 text-ivory shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 id="share-modal-title" className="text-lg font-extrabold text-white">
              带走这份体验：真实轨迹战报 &amp; 助盲 3 件事
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              不需要宏大口号——记住这 3 个日常细节，就能真正帮到身边的视障朋友
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('poster')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl text-xs font-extrabold transition-colors ${
              tab === 'poster'
                ? 'bg-tactile text-void'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <FileImage className="h-4 w-4" />
            真实轨迹战报 PNG
          </button>
          <button
            type="button"
            onClick={() => setTab('etiquette')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl text-xs font-extrabold transition-colors ${
              tab === 'etiquette'
                ? 'bg-clear text-void'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <HeartHandshake className="h-4 w-4" />
            每个人明天就能做的 3 件助盲小事
          </button>
        </div>

        {tab === 'poster' ? (
          <div className="mt-4 space-y-4">
            {posterDataUrl && (
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-void">
                <img
                  src={posterDataUrl}
                  alt="看不见的 300 米真实行走轨迹战报预览"
                  className="block h-auto w-full"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                海报由你的当次真实轨迹与碰撞数据纯本地实时绘制，可保存分享给身边的同学和朋友。
              </p>
              <button
                type="button"
                onClick={() => triggerDownload(posterDataUrl, '看不见的300米-真实轨迹战报.png')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void hover:bg-amber-300"
              >
                <Download className="h-4 w-4" />
                下载高清轨迹战报 PNG
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {BLIND_ETIQUETTE_TIPS.map((tip, idx) => (
              <div
                key={tip.id}
                className="rounded-xl border border-slate-800 bg-void/80 p-4 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tactile font-mono text-xs font-extrabold text-void">
                    {idx + 1}
                  </span>
                  <h3 className="text-sm font-extrabold text-white">{tip.title}</h3>
                </div>
                <p className="flex items-start gap-2 text-xs text-slate-400">
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hazard" />
                  <span>常见好心办坏事：{tip.wrongWay}</span>
                </p>
                <p className="flex items-start gap-2 text-xs text-slate-200">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-clear" />
                  <span>正确做法：{tip.rightWay}</span>
                </p>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-400">
                依据中国盲人协会出行礼仪指引与《无障碍环境建设法》整理。
              </p>
              <button
                type="button"
                onClick={() => {
                  const url = renderEtiquetteCardPng();
                  if (url) triggerDownload(url, '科学助盲三件事-出行礼仪卡.png');
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-clear px-4 py-2 text-xs font-extrabold text-void hover:bg-emerald-300"
              >
                <Download className="h-4 w-4" />
                保存《助盲三件事》科普海报 PNG
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 space-y-1.5 border-t border-slate-800 pt-4 text-[11px] leading-relaxed text-slate-400">
          <p>
            <strong className="text-slate-300">权威参考：</strong>
            WHO《世界视力报告》；{LAW_ARTICLES.LAW_ART_23.title}；{LAW_ARTICLES.LAW_ART_28.title}；
            {LAW_ARTICLES.GB_50763_TACTILE.title}。
          </p>
          <p>{HONEST_BOUNDARIES.NOT_NAVIGATION}</p>
        </div>
      </div>
    </div>
  );
}
