import { BARRIER_CATALOG, BarrierId } from './accessibilityFacts';
import { RoleSwapPhase } from './roleSwap';
import { SimulationState } from './simulation';
import { getActiveBlockingObstacles, pxToMeters, WORLD_CONFIG } from './streetMap';
import { VisionModeId } from './visionModes';

export interface SpatialTelemetry {
  walkedMeters: number;
  remainingMeters: number;
  targetMeters: number;
  surface: SimulationState['player']['surface'];
  visionLabel: string;
  challengeMode: SimulationState['challengeMode'];
  nearestObstacle: {
    label: string;
    barrierId?: BarrierId;
    distanceMeters: number;
    clockDirection: string;
    recommendedDetour: '左侧' | '右侧';
  } | null;
  nearCrosswalk: boolean;
  onCrosswalk: boolean;
  crosswalkDistanceMeters: number;
  trafficPhase: 'red' | 'green';
  hasAudibleCrosswalk: boolean;
  activeCrosswalkCars: number;
  nearbyShop: string;
  isRemodeledRun: boolean;
}

export interface CompanionReply {
  text: string;
  source: 'dashscope' | 'local';
  model?: string;
}

export interface RoleSwapFreeReply {
  reply: string;
  accepted: boolean;
  coachingTip: string;
  source: 'dashscope' | 'local';
}

const STORAGE_KEY_API = 'echowalk_dashscope_api_key';
const STORAGE_KEY_ENDPOINT = 'echowalk_ai_endpoint';
const STORAGE_KEY_MODEL = 'echowalk_ai_model';

const DEFAULT_ENDPOINT = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_MODEL = 'qwen-flash';

const STREET_SHOPS: Array<{ x: number; name: string }> = [
  { x: 90, name: '阳光社区大门' },
  { x: 256, name: '24H 便利超市' },
  { x: 454, name: '老街早点铺' },
  { x: 662, name: '文具打印店' },
  { x: 1052, name: '巷口面馆' },
  { x: 1250, name: '街角手冲咖啡' },
  { x: 1490, name: '24H 社区大药房' },
];

export function getAiConfig(): {
  apiKey: string;
  endpoint: string;
  model: string;
  hasCustomKey: boolean;
  hasKey: boolean;
} {
  let savedKey = '';
  let savedEndpoint = '';
  let savedModel = '';
  if (typeof window !== 'undefined') {
    try {
      savedKey = (window.localStorage.getItem(STORAGE_KEY_API) ?? '').trim();
      savedEndpoint = (window.localStorage.getItem(STORAGE_KEY_ENDPOINT) ?? '').trim();
      savedModel = (window.localStorage.getItem(STORAGE_KEY_MODEL) ?? '').trim();
    } catch {
      // ignore storage errors in private mode
    }
  }
  const envKey = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_DASHSCOPE_API_KEY ?? ''
  ).trim();
  const envModel = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_DASHSCOPE_MODEL ?? ''
  ).trim();

  const apiKey = savedKey || envKey;
  return {
    apiKey,
    endpoint: savedEndpoint || DEFAULT_ENDPOINT,
    model: savedModel || envModel || DEFAULT_MODEL,
    hasCustomKey: savedKey.length > 0,
    hasKey: apiKey.length > 0,
  };
}

export function saveAiConfig(opts: { apiKey?: string; endpoint?: string; model?: string }): void {
  if (typeof window === 'undefined') return;
  try {
    if (opts.apiKey !== undefined) {
      const cleaned = opts.apiKey.trim();
      if (cleaned) window.localStorage.setItem(STORAGE_KEY_API, cleaned);
      else window.localStorage.removeItem(STORAGE_KEY_API);
    }
    if (opts.endpoint !== undefined) {
      const cleaned = opts.endpoint.trim();
      if (cleaned) window.localStorage.setItem(STORAGE_KEY_ENDPOINT, cleaned);
      else window.localStorage.removeItem(STORAGE_KEY_ENDPOINT);
    }
    if (opts.model !== undefined) {
      const cleaned = opts.model.trim();
      if (cleaned) window.localStorage.setItem(STORAGE_KEY_MODEL, cleaned);
      else window.localStorage.removeItem(STORAGE_KEY_MODEL);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Convert world delta vector (dx, dy) relative to player facing angle into an intuitive
 * Chinese orientation & mobility clock-face direction ("12点钟正前方", "2点钟右前方", etc.).
 */
export function vectorToClockDirection(dx: number, dy: number, facingAngle: number): string {
  const targetAngle = Math.atan2(dy, dx);
  let rel = targetAngle - facingAngle;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  // Positive rel is clockwise (rightward in +X east / +Y south coords)
  let hour = Math.round((rel / (Math.PI * 2)) * 12);
  if (hour <= 0) hour += 12;
  if (hour === 12) return '12 点钟（正前方）';
  if (hour === 1 || hour === 2) return `${hour} 点钟（右前方）`;
  if (hour === 3) return '3 点钟（正右侧）';
  if (hour === 10 || hour === 11) return `${hour} 点钟（左前方）`;
  if (hour === 9) return '9 点钟（正左侧）';
  return `${hour} 点钟方向`;
}

export function buildSpatialTelemetry(
  state: SimulationState,
  visionMode: VisionModeId,
): SpatialTelemetry {
  const px = state.player.x;
  const py = state.player.y;
  const angle = state.player.angle;
  const remainingPx = Math.hypot(state.goalPos.x - px, state.goalPos.y - py);
  const remainingMeters = Math.max(0, Math.round(pxToMeters(remainingPx)));
  const walkedMeters = Math.max(0, Math.round(pxToMeters(state.metrics.totalWalkedPx)));

  const obstacles = getActiveBlockingObstacles(state.remodel).filter(
    (o) => o.kind !== 'wall' && o.kind !== 'curb',
  );
  let nearest: SpatialTelemetry['nearestObstacle'] = null;
  let bestDistPx = 420;
  for (const obs of obstacles) {
    const cx = obs.rect.x + obs.rect.w / 2;
    const cy = obs.rect.y + obs.rect.h / 2;
    const dx = cx - px;
    const dy = cy - py;
    const distPx = Math.hypot(dx, dy);
    // Prioritize obstacles ahead within a ~130° forward cone
    const dot = Math.cos(angle) * (dx / Math.max(1, distPx)) + Math.sin(angle) * (dy / Math.max(1, distPx));
    if (dot > 0.15 && distPx < bestDistPx) {
      bestDistPx = distPx;
      const facingEast = Math.cos(angle) >= 0;
      const obsNorthOfCenter = cy <= 274;
      const recommendedDetour: '左侧' | '右侧' = facingEast
        ? obsNorthOfCenter
          ? '右侧'
          : '左侧'
        : obsNorthOfCenter
          ? '左侧'
          : '右侧';
      nearest = {
        label: obs.barrierId ? BARRIER_CATALOG[obs.barrierId].title : obs.label,
        barrierId: obs.barrierId,
        distanceMeters: Math.max(1, Math.round(pxToMeters(Math.max(0, distPx - obs.rect.w / 2)))),
        clockDirection: vectorToClockDirection(dx, dy, angle),
        recommendedDetour,
      };
    }
  }

  const cwCenterX = WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W / 2;
  const cwEdgeDistPx =
    px < WORLD_CONFIG.CROSSWALK_X
      ? WORLD_CONFIG.CROSSWALK_X - px
      : px > WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W
        ? px - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W)
        : 0;
  const onCrosswalk = state.player.surface === 'crosswalk' || cwEdgeDistPx === 0;
  const nearCrosswalk = Math.abs(px - cwCenterX) < 165;
  const activeCrosswalkCars = state.cars.filter((c) => c.axis === 'vertical').length;

  let nearbyShop = STREET_SHOPS[0].name;
  let bestShopDist = Infinity;
  for (const s of STREET_SHOPS) {
    const d = Math.abs(s.x - px);
    if (d < bestShopDist) {
      bestShopDist = d;
      nearbyShop = s.name;
    }
  }

  return {
    walkedMeters,
    remainingMeters,
    targetMeters: state.targetMeters,
    surface: state.player.surface,
    visionLabel: visionMode === 'light-perception' ? '真实全盲（仅微弱光感）' : '极度低视力（重度失焦）',
    challengeMode: state.challengeMode,
    nearestObstacle: nearest,
    nearCrosswalk,
    onCrosswalk,
    crosswalkDistanceMeters: Math.max(0, Math.round(pxToMeters(cwEdgeDistPx))),
    trafficPhase: state.trafficLight.phase,
    hasAudibleCrosswalk: state.remodel['silent-crosswalk'],
    activeCrosswalkCars,
    nearbyShop,
    isRemodeledRun: state.isRemodeledRun,
  };
}

/**
 * Deterministic real-time spatial AI companion fallback (100% offline, zero latency, grounded in live world state).
 */
export function generateLocalCompanionReply(
  question: string,
  tel: SpatialTelemetry,
): CompanionReply {
  const q = question.trim();

  // 1. Crosswalk / Traffic light query -> emphasize honest real-world AI safety boundary!
  if (/红绿灯|绿灯|红灯|过马路|斑马线|车|路口/.test(q)) {
    if (tel.nearCrosswalk || tel.onCrosswalk) {
      if (tel.hasAudibleCrosswalk) {
        return {
          text:
            tel.trafficPhase === 'green'
              ? '前方斑马线已装过街提示音，现在是绿灯且提示音正响，沿 12 点钟方向平稳直行即可。'
              : '现在是红灯，请先停在圆点提示砖处，等几秒绿灯过街提示音响起再迈步。',
          source: 'local',
        };
      }
      return {
        text: `前面是无声斑马线（距路口约 ${tel.crosswalkDistanceMeters} 米），当前${
          tel.activeCrosswalkCars > 0 ? '仍有车辆呼啸通过' : tel.trafficPhase === 'red' ? '疑似红灯' : '车流刚停顿'
        }。雨夜反光存在识别延迟，我不能替你做过街决策，请听清车流彻底停稳，或按 H 请身旁路人搭手肘带过。`,
        source: 'local',
      };
    }
    return {
      text: `目前离斑马线路口还有一段距离，你现在正经过${tel.nearbyShop}附近，沿脚下黄线保持 12 点方向直行即可。`,
      source: 'local',
    };
  }

  // 2. Obstacle / detour query
  if (/前面|挡|障碍|怎么绕|绕|单车|电线杆|围挡|撞|走/.test(q)) {
    if (tel.nearestObstacle) {
      const o = tel.nearestObstacle;
      return {
        text: `${o.clockDirection}约 ${o.distanceMeters} 米处有${o.label}占住了盲道。建议先停半步，向${o.recommendedDetour}轻绕 2 米，或按 H 请路人搭手肘带你绕回盲道。`,
        source: 'local',
      };
    }
    if (tel.surface === 'asphalt') {
      return {
        text: `脚下目前是普通石板，偏离盲道了。前方暂无紧贴障碍，可以轻敲空格扫杖找回黄色凸棱，或按 H 请路人带你踩回盲道。`,
        source: 'local',
      };
    }
    return {
      text: `正前方盲道暂时畅通，脚下是${
        tel.surface === 'tactile-dot' ? '圆点提示砖（留意转弯或路口）' : '4 毫米行进盲道'
      }，保持 12 点钟方向匀速前进，距终点还剩约 ${tel.remainingMeters} 米。`,
      source: 'local',
    };
  }

  // 3. Distance / Pharmacy / Surrounding shops
  if (/多远|药店|终点|位置|在哪|旁边|附近|店/.test(q)) {
    const goalName = tel.challengeMode === 'blind-return' ? '回程路口安全路缘' : '24H 社区大药房';
    return {
      text: `你正经过左手边的${tel.nearbyShop}附近，已走约 ${tel.walkedMeters} 米，距离${goalName}还有约 ${tel.remainingMeters} 米。${
        tel.nearestObstacle
          ? `前方 ${tel.nearestObstacle.distanceMeters} 米留意${tel.nearestObstacle.label}。`
          : '前方路况相对清楚。'
      }`,
      source: 'local',
    };
  }

  // 4. Emotional comfort / fear in darkness
  if (/怕|黑|看不见|难|慌|紧张|累|帮/.test(q)) {
    return {
      text: `别慌，听途一直都在你耳边。现在你在${tel.nearbyShop}外，${
        tel.surface === 'asphalt' ? '稍微偏离了盲道，' : '脚下正踩着盲道，'
      }随时可以按空格轻敲盲杖听回声，或者按 H 找路过的街坊搭把手，我们慢慢走。`,
      source: 'local',
    };
  }

  // 5. General live spatial briefing
  return {
    text: tel.nearestObstacle
      ? `收到。你在${tel.nearbyShop}附近，距终点约 ${tel.remainingMeters} 米；${tel.nearestObstacle.clockDirection} ${tel.nearestObstacle.distanceMeters} 米处有${tel.nearestObstacle.label}，建议向${tel.nearestObstacle.recommendedDetour}轻绕。`
      : `收到。你在${tel.nearbyShop}附近，脚下是${
          tel.surface === 'asphalt' ? '普通地面（可按空格找回盲道）' : '盲道'
        }，距终点还剩约 ${tel.remainingMeters} 米，沿 12 点钟方向稳步前进即可。`,
    source: 'local',
  };
}

/**
 * Ask the wearable AI visual-guide companion「听途 AI」using Alibaba Cloud DashScope (百炼)
 * with automatic zero-error fallback to the real-time spatial reasoning engine.
 */
export async function askAiCompanion(
  question: string,
  tel: SpatialTelemetry,
): Promise<CompanionReply> {
  const cfg = getAiConfig();
  if (!cfg.hasKey) {
    return generateLocalCompanionReply(question, tel);
  }

  const systemPrompt = [
    '你是「听途 AI」，一位佩戴在视障用户骨传导耳机里的实时公益助盲语音伙伴（类似 Be My AI）。',
    '要求：',
    '1. 严格依据下方实时街道态势 JSON 回答，绝不编造不存在的障碍或店名。',
    '2. 语气温暖、克制、像贴身陪伴的真实导盲助手，用中文回复，控制在 45~78 字以内，适合语音播报。',
    '3. 指引方向优先用时钟方位法（如“12 点钟正前方”“2 点钟右前方”）和估算米数。',
    '4. 诚实边界：如果在未改造的无声路口（nearCrosswalk=true 且 hasAudibleCrosswalk=false），必须诚实说明雨夜反光与车速延迟，不能替用户拍板过马路，建议听车流停稳或按 H 向身旁路人求助。',
  ].join('\n');

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 7500);

  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.45,
        max_tokens: 140,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `当前实时街道态势：${JSON.stringify(tel)}\n用户提问：${question}`,
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Empty LLM reply');
    }
    return { text: content, source: 'dashscope', model: cfg.model };
  } catch {
    return generateLocalCompanionReply(question, tel);
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Local rule-based evaluator for free-text passerby speech in「换你当路人」(offline fallback).
 */
export function evaluateLocalRoleSwapSpeech(
  phase: RoleSwapPhase,
  utterance: string,
): RoleSwapFreeReply {
  const u = utterance.trim();
  if (phase === 'ask') {
    if (/直接拉|拽|拖|别问|沉默|走开|不管/.test(u)) {
      return {
        reply: '“哎呀吓我一跳——不好意思，直接拉胳膊容易让我失去平衡。可以先轻轻问我一声需要帮忙吗？”',
        accepted: false,
        coachingTip: '助盲第一步「先询问」：走到侧前方轻声询问，把决定权交给对方。',
        source: 'local',
      };
    }
    if (/需要|帮忙|一起|过马路|您好|你好|请问|帮您|帮你|引路|带您|带你/.test(u)) {
      return {
        reply: '“太谢谢您了！正等着绿灯呢，这会儿声音有点杂，方便的话能带我过这个路口吗？”',
        accepted: true,
        coachingTip: '做得很好！先开口询问再伸出援手，是最尊重边界的第一步。',
        source: 'local',
      };
    }
    return {
      reply: '“嗯？您是在跟我说话吗？前面正好是路口，如果您顺路，方便问一句要不要一起过马路吗？”',
      accepted: false,
      coachingTip: '试着更明确地走到侧前方问一句：“您好，需要帮忙过马路吗？”',
      source: 'local',
    };
  }

  if (phase === 'guide') {
    if (/拉你|拽|推|抓着盲杖|拿你盲杖|夺|抱/.test(u)) {
      return {
        reply: '“别拉我盲杖或者推我背呀，那样我感知不到路缘台阶。让我轻轻搭着您的手肘就行。”',
        accepted: false,
        coachingTip: '助盲第二步「递手肘」：请对方轻搭你的手肘，你走前半步，切勿拉拽或碰盲杖。',
        source: 'local',
      };
    }
    if (/手肘|胳膊|挽|搭|扶我|前半步|牵着我肘|靠着我/.test(u)) {
      return {
        reply: '“好嘞，我轻轻搭着您手肘，跟着您步子走——绿灯响了，咱们稳稳过去。”',
        accepted: true,
        coachingTip: '非常专业！递手肘、走前半步，让视障者通过你的肩肘自然感知台阶与节奏。',
        source: 'local',
      };
    }
    return {
      reply: '“绿灯快响了，您方便让我轻轻搭一下您的手肘吗？这样我就能跟着您的节奏迈步。”',
      accepted: false,
      coachingTip: '试着主动说明：“您轻搭我手肘，我走前半步带您过。”',
      source: 'local',
    };
  }

  // phase === 'describe'
  if (/那边|这边|前面点|差不多|自己找/.test(u) && !/(点钟|米|左|右|直走|药店|盲道)/.test(u)) {
    return {
      reply: '“‘那边’我不太好判断方向呢——能告诉我往哪边转、大概直走多少米吗？”',
      accepted: false,
      coachingTip: '助盲第三步「说清方位」：避免“这边/那边”，改用时钟方位或左右+具体米数。',
      source: 'local',
    };
  }
  if (/点钟|正前|直走|左|右|米|步|药店|盲道/.test(u)) {
    return {
      reply: '“听得清清楚楚！沿脚下盲道直走过去，左手边就是 24 小时药房。今晚太感谢您了！”',
      accepted: true,
      coachingTip: '太棒了！清晰的左右/时钟方位与距离描述，能真正把独立行走的安全感还给对方。',
      source: 'local',
    };
  }
  return {
    reply: '“我脚下已经踩到盲道啦，能顺便告诉我药店在正前方大概多远、哪一侧吗？”',
    accepted: false,
    coachingTip: '试着说出明确方向与距离，例如：“沿盲道 12 点钟直走约 100 米，药店在左手边。”',
    source: 'local',
  };
}

/**
 * Role-Swap AI blind pedestrian「陈师傅」responding naturally to free-text user dialogue via DashScope 百炼
 * (falls back seamlessly to `evaluateLocalRoleSwapSpeech` when offline or no key).
 */
export async function talkToBlindPedestrian(
  phase: RoleSwapPhase,
  utterance: string,
): Promise<RoleSwapFreeReply> {
  const cfg = getAiConfig();
  if (!cfg.hasKey) {
    return evaluateLocalRoleSwapSpeech(phase, utterance);
  }

  const stageGoal =
    phase === 'ask'
      ? '当前场景（阶段1·先询问）：你拿着白盲杖停在斑马线路缘，第一次来这个路口，完全看不见红绿灯，正希望有路人帮忙带你过街。只有当路人礼貌开口询问是否需要帮助时 accepted 才为 true（你要欣然接受并感谢对方）；若路人直接拉拽、冷漠走开或语意不明，则 accepted=false。'
      : phase === 'guide'
        ? '当前场景（阶段2·递手肘）：过街绿灯响起，你看不见车流，最安全舒适的方式是你自己轻轻搭住路人的手肘或胳膊、走后半步。只有当路人主动递出手肘/胳膊让你轻搭着走时 accepted 才为 true；若对方拉你的盲杖、从背后推你或硬拽手腕，则 accepted=false 并温和说明原因。'
        : '当前场景（阶段3·说方位）：你已安全过街踩到对面盲道，正要去约 100 米外的 24 小时社区药房买药，但完全看不见招牌。只有当路人给出明确方向（如12点钟/正前方/左手边/右手边）或具体距离/盲道地标时 accepted 才为 true；若只说“那边/就在前面/看那儿”等模糊视觉词，则 accepted=false 并温和提醒你看不见手势。';

  const systemPrompt = [
    '你在无障碍公益互动体验《看不见的 300 米》中扮演一位手持白色盲杖的全盲市民「陈师傅」（温和、真诚、有尊严感）。',
    '核心铁律：你是全盲视障者，完全看不见红绿灯、手势或招牌，绝不能说出“我看得见/能看清红绿灯/我刚修好灯”等违背设定的话！',
    stageGoal,
    '请严格只输出一段合法 JSON，不要输出 markdown 代码块：',
    '{"reply":"陈师傅第一人称自然口语回应（30~60字，带中文引号）","accepted":true或false,"coachingTip":"一句话科学助盲点评（20~38字）"}',
  ].join('\n');

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 7500);

  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.35,
        max_tokens: 180,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `路人对你说：“${utterance}”` },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim() ?? '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Non-JSON LLM response');
    const parsed = JSON.parse(jsonMatch[0]) as {
      reply?: string;
      accepted?: boolean;
      coachingTip?: string;
    };
    if (!parsed.reply || typeof parsed.accepted !== 'boolean') {
      throw new Error('Malformed JSON fields');
    }
    return {
      reply: parsed.reply,
      accepted: parsed.accepted,
      coachingTip: parsed.coachingTip ?? '感谢你用尊重边界的方式伸出援手。',
      source: 'dashscope',
    };
  } catch {
    return evaluateLocalRoleSwapSpeech(phase, utterance);
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Lightweight browser Web Speech TTS readback for AI companion replies (zero extra bundle, respects mute).
 */
export function speakAiText(text: string, muted: boolean): void {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[“”"]/g, ''));
    utter.lang = 'zh-CN';
    utter.rate = 1.05;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech synthesis restrictions
  }
}

export function stopAiSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
