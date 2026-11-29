import { useEffect, useRef, useState } from 'react';
import { Headphones, Loader2, Send, Settings2, Sparkles, X } from 'lucide-react';
import {
  askAiCompanion,
  buildSpatialTelemetry,
  getAiConfig,
  saveAiConfig,
  speakAiText,
  stopAiSpeech,
} from '../core/aiCompanion';
import { SimulationState } from '../core/simulation';
import { VisionModeId } from '../core/visionModes';

interface AiMessage {
  id: number;
  role: 'user' | 'ai';
  text: string;
  source?: 'dashscope' | 'local';
}

interface AiCompanionDrawerProps {
  open: boolean;
  onClose: () => void;
  simState: SimulationState;
  visionMode: VisionModeId;
  muted: boolean;
}

const QUICK_PROMPTS = [
  '前面挡路的是什么？怎么绕？',
  '现在能过马路吗？红绿灯什么状态？',
  '附近有什么店，离药店还有多远？',
];

/**
 * Compact dark-ink wearable AI bone-conduction voice companion ("听途 AI") for Walk mode:
 * reads live 3D street telemetry (clock direction, obstacles, shops, crosswalk state),
 * connects to Alibaba Cloud DashScope (百炼 Qwen) when configured, and degrades seamlessly
 * to the zero-latency local spatial reasoning engine offline or without a key.
 */
export function AiCompanionDrawer({
  open,
  onClose,
  simState,
  visionMode,
  muted,
}: AiCompanionDrawerProps) {
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      id: 0,
      role: 'ai',
      text: '你好，我是随身骨传导语音伙伴「听途 AI」。随时问我前方障碍、商铺或方位——但在无声路口我不会替你拍板过马路。',
      source: 'local',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('qwen-turbo');
  const [cfgVersion, setCfgVersion] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const msgIdRef = useRef(1);

  const cfg = getAiConfig();
  void cfgVersion;

  useEffect(() => {
    if (!open) {
      stopAiSpeech();
      return;
    }
    setModelInput(cfg.model);
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  if (!open) return null;

  const submitQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    setDraft('');
    const userId = msgIdRef.current++;
    setMessages((prev) => [...prev.slice(-5), { id: userId, role: 'user', text: q }]);
    setLoading(true);
    try {
      const tel = buildSpatialTelemetry(simState, visionMode);
      const reply = await askAiCompanion(q, tel);
      const aiId = msgIdRef.current++;
      setMessages((prev) => [
        ...prev.slice(-5),
        { id: aiId, role: 'ai', text: reply.text, source: reply.source },
      ]);
      speakAiText(reply.text, muted);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="听途 AI 助盲语音伙伴"
      onPointerDown={(e) => e.stopPropagation()}
      className="ink-fade-in pointer-events-auto mb-2.5 ml-auto w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#d6bb80]/35 bg-[#080d16]/95 shadow-[0_20px_60px_rgba(0,0,0,0.82)] backdrop-blur-md"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-sonar/40 bg-sonar/15 text-sonar">
            <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-[#f5ebd6]">听途 AI · 随身助盲助手</p>
            <p className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  cfg.hasKey ? 'bg-clear shadow-[0_0_6px_#38c98a]' : 'bg-sonar'
                }`}
              />
              <span>{cfg.hasKey ? `百炼 ${cfg.model} 已连接` : '本地空间态势推理（可填百炼 Key）'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="配置大模型 API Key"
            title="配置百炼 / OpenAI 兼容 API Key"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-slate-300 transition-colors ${
              settingsOpen
                ? 'border-tactile bg-tactile/15 text-tactile'
                : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起听途 AI"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Optional BYOK Settings Popover (localStorage only — never sent anywhere except user's chosen endpoint) */}
      {settingsOpen && (
        <div className="space-y-2 border-b border-slate-800/90 bg-[#0b1322] px-3.5 py-2.5 text-xs">
          <p className="text-[11px] text-slate-300">
            自定义百炼 API Key（仅存本机浏览器 <code className="text-tactile">localStorage</code>，不上传第三方）：
          </p>
          <div className="flex gap-1.5">
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={cfg.hasKey ? '已配置密钥（留空点清除可恢复默认）' : 'sk-...'}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-void/90 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sonar focus:outline-none"
            />
            <input
              type="text"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              placeholder="qwen-flash"
              className="w-24 rounded-lg border border-slate-700 bg-void/90 px-2 py-1.5 font-mono text-[11px] text-slate-200 focus:border-sonar focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            {cfg.hasCustomKey && (
              <button
                type="button"
                onClick={() => {
                  saveAiConfig({ apiKey: '' });
                  setKeyInput('');
                  setCfgVersion((v) => v + 1);
                }}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                清除自定义 Key
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                saveAiConfig({ apiKey: keyInput || undefined, model: modelInput });
                setKeyInput('');
                setSettingsOpen(false);
                setCfgVersion((v) => v + 1);
              }}
              className="rounded-lg bg-tactile px-3 py-1 text-[11px] font-extrabold text-void hover:bg-amber-300"
            >
              保存
            </button>
          </div>
        </div>
      )}

      {/* Conversation Feed */}
      <div ref={listRef} className="max-h-44 space-y-2 overflow-y-auto px-3.5 py-2.5 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-xl px-3 py-2 leading-relaxed ${
                m.role === 'user'
                  ? 'border border-tactile/35 bg-tactile/15 text-[#f7ebd0]'
                  : 'border border-slate-700/80 bg-[#0e1726]/95 text-slate-100'
              }`}
            >
              {m.text}
            </div>
            {m.role === 'ai' && m.source && (
              <span className="mt-0.5 px-1 text-[10px] text-slate-500">
                {m.source === 'dashscope' ? '听途 AI · 实时百炼大模型' : '听途 AI · 本地空间态势'}
              </span>
            )}
          </div>
        ))}
        {loading && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0e1726] px-3 py-1.5 text-[11px] text-sonar">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>正在感知前方街景…</span>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5 border-t border-slate-800/80 px-3 py-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            disabled={loading}
            onClick={() => void submitQuestion(qp)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-[11px] text-slate-200 transition-colors hover:border-sonar hover:text-sonar disabled:opacity-50"
          >
            <Sparkles className="h-2.5 w-2.5 text-tactile" aria-hidden="true" />
            <span>{qp}</span>
          </button>
        ))}
      </div>

      {/* Free Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(draft);
        }}
        className="flex items-center gap-1.5 border-t border-slate-800/80 bg-[#060a12] px-3 py-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder="问听途 AI：前面是什么？怎么绕？"
          className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-[#0d1524] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sonar focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !draft.trim()}
          aria-label="发送给听途 AI"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sonar text-void transition-colors hover:bg-cyan-300 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
