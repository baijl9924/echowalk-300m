import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileImage,
  Megaphone,
  Scale,
  X,
} from 'lucide-react';
import {
  ALL_BARRIER_IDS,
  BARRIER_CATALOG,
  BarrierId,
  HONEST_BOUNDARIES,
  LAW_ARTICLES,
} from '../core/accessibilityFacts';
import { build12345FeedbackText, WalkReport } from '../core/reportBuilder';
import { SimulationState } from '../core/simulation';
import {
  render12345CardPng,
  renderTrajectoryPosterPng,
} from '../utils/posterExporter';

interface Action12345ModalProps {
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

export function Action12345Modal({
  open,
  onClose,
  simState,
  report,
}: Action12345ModalProps) {
  const [tab, setTab] = useState<'poster' | 'feedback'>('poster');
  const [cityOrDistrict, setCityOrDistrict] = useState('');
  const [streetLocation, setStreetLocation] = useState('');
  const [barrierId, setBarrierId] = useState<BarrierId>(
    report.uniqueBarriersHit[0] ?? 'bike-cluster-1',
  );
  const [extraNote, setExtraNote] = useState('');
  const [copied, setCopied] = useState(false);

  const posterDataUrl = useMemo(() => {
    if (!open) return '';
    return renderTrajectoryPosterPng(simState, report);
  }, [open, simState, report]);

  const feedbackText = useMemo(
    () =>
      build12345FeedbackText({
        cityOrDistrict,
        streetLocation,
        barrierId,
        extraNote,
      }),
    [cityOrDistrict, streetLocation, barrierId, extraNote],
  );

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(feedbackText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = feedbackText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload12345Card = () => {
    const url = render12345CardPng({
      cityOrDistrict,
      streetLocation,
      barrierId,
      feedbackText,
    });
    if (url) triggerDownload(url, `12345盲道无障碍反馈卡-${barrierId}.png`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#0B111E] p-5 text-ivory shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 id="action-modal-title" className="text-lg font-extrabold text-white">
              把这 300 米的震撼变成真实行动
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              保存你的真实轨迹战报，或直接生成带《无障碍环境建设法》法条的 12345 盲道反馈卡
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

        {/* Mode Switcher */}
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
            onClick={() => setTab('feedback')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl text-xs font-extrabold transition-colors ${
              tab === 'feedback'
                ? 'bg-sonar text-void'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Megaphone className="h-4 w-4" />
            12345 盲道障碍反馈卡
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
                海报直接由你的真实行走轨迹与碰撞数据渲染，纯本地生成。
              </p>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(posterDataUrl, `盲杖声呐-300米轨迹战报.png`)
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-tactile px-5 py-2.5 text-sm font-extrabold text-void hover:bg-amber-300"
              >
                <Download className="h-4 w-4" />
                下载高清轨迹战报 PNG
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="city-input"
                  className="mb-1 block text-xs font-bold text-slate-300"
                >
                  城市 / 区县
                </label>
                <input
                  id="city-input"
                  type="text"
                  value={cityOrDistrict}
                  onChange={(e) => setCityOrDistrict(e.target.value)}
                  placeholder="例如：杭州市西湖区 / 校门周边"
                  className="w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sonar"
                />
              </div>
              <div>
                <label
                  htmlFor="loc-input"
                  className="mb-1 block text-xs font-bold text-slate-300"
                >
                  具体道路 / 参照点
                </label>
                <input
                  id="loc-input"
                  type="text"
                  value={streetLocation}
                  onChange={(e) => setStreetLocation(e.target.value)}
                  placeholder="例如：南门东侧 50 米人行道盲道"
                  className="w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sonar"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="barrier-select"
                  className="mb-1 block text-xs font-bold text-slate-300"
                >
                  遇到的障碍类型
                </label>
                <select
                  id="barrier-select"
                  value={barrierId}
                  onChange={(e) => setBarrierId(e.target.value as BarrierId)}
                  className="w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 text-sm text-white focus:border-sonar"
                >
                  {ALL_BARRIER_IDS.map((id) => (
                    <option key={id} value={id}>
                      {BARRIER_CATALOG[id].title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="note-input"
                  className="mb-1 block text-xs font-bold text-slate-300"
                >
                  补充现场情况（选填）
                </label>
                <input
                  id="note-input"
                  type="text"
                  value={extraNote}
                  onChange={(e) => setExtraNote(e.target.value)}
                  placeholder="例如：长期有十余辆共享单车横停"
                  className="w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sonar"
                />
              </div>
            </div>

            {/* Generated Law-Cited 12345 Message */}
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-tactile">
                <Scale className="h-3.5 w-3.5" />
                已自动匹配 2023《中华人民共和国无障碍环境建设法》与 GB 50763 条文：
              </p>
              <pre className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-void p-4 font-sans text-xs leading-relaxed text-slate-200">
                {feedbackText}
              </pre>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-sonar/60 bg-sonar/15 px-4 py-2 text-xs font-extrabold text-sonar hover:bg-sonar hover:text-void"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? '已复制，可直接发往 12345 小程序' : '一键复制 12345 反馈文案'}
              </button>
              <button
                type="button"
                onClick={handleDownload12345Card}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-tactile px-4 py-2 text-xs font-extrabold text-void hover:bg-amber-300"
              >
                <Download className="h-4 w-4" />
                导出反馈卡片 PNG
              </button>
            </div>
          </div>
        )}

        {/* Legal references & honest disclaimer */}
        <div className="mt-5 space-y-1.5 border-t border-slate-800 pt-4 text-[11px] leading-relaxed text-slate-400">
          <p>
            <strong className="text-slate-300">权威出处：</strong>
            {LAW_ARTICLES.LAW_ART_21.title}；{LAW_ARTICLES.LAW_ART_28.title}；
            {LAW_ARTICLES.GB_50763_TACTILE.title}。
          </p>
          <p>{HONEST_BOUNDARIES.NOT_NAVIGATION}</p>
        </div>
      </div>
    </div>
  );
}
