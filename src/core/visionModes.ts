/**
 * 真实视障光学体验模式定义 & 科学助盲礼仪
 *
 * 出处参考：
 * - WHO World Report on Vision (2019) / 国际防盲协会 (IAPB)：
 *   全球及国内绝大多数视力残疾人（超过 80%）并非完全无光感的全黑状态，
 *   而是表现为不同程度的低视力模糊、畏光眩光、视野缺损（管状视野）或中心暗点。
 * - 中国盲人协会《助盲出行基本礼仪指引》：导盲引路“先询问、搭手肘、不抓盲杖”。
 */

export type VisionModeId =
  | 'low-vision'
  | 'tunnel-vision'
  | 'central-scotoma'
  | 'light-perception';

export interface VisionModeProfile {
  id: VisionModeId;
  shaderCode: number;
  zhName: string;
  shortName: string;
  medicalBasis: string;
  experienceDesc: string;
}

export const VISION_MODES: Record<VisionModeId, VisionModeProfile> = {
  'low-vision': {
    id: 'low-vision',
    shaderCode: 0,
    zhName: '重度低视力 + 畏光眩光',
    shortName: '重度低视力',
    medicalBasis: '最常见（如高度近视眼底病变、白内障等，占视障群体大多数）',
    experienceDesc:
      '眼前并非纯黑，而是极度模糊的色块与刺眼眩光：车灯与路灯会晕开成一片白雾，隐约能见脚下黄线，却分不清前方是阴影还是共享单车。',
  },
  'tunnel-vision': {
    id: 'tunnel-vision',
    shaderCode: 1,
    zhName: '管状视野（周边视野丧失）',
    shortName: '管状视野',
    medicalBasis: '常见于晚期青光眼、视网膜色素变性（RP）',
    experienceDesc:
      '四周 85% 视野被浓黑吞噬，只能透过极窄的“针孔”看到正前方一小块——路边横出的车把与路口侧面冲来的车辆极具压迫感。',
  },
  'central-scotoma': {
    id: 'central-scotoma',
    shaderCode: 2,
    zhName: '中心暗点（黄斑视野缺损）',
    shortName: '中心暗点',
    medicalBasis: '常见于年龄相关性黄斑变性（AMD）等眼底黄斑病变',
    experienceDesc:
      '余光尚存，但视线正中央有一团扭曲暗斑：你越想盯紧眼前的路牌、红绿灯或障碍物，它越会被正中心的黑斑吞掉，只能用余光摸索。',
  },
  'light-perception': {
    id: 'light-perception',
    shaderCode: 3,
    zhName: '全盲 · 仅存微弱光感',
    shortName: '全盲光感',
    medicalBasis: '一级盲 / 仅存光感（仍能隐约感受强车灯与路灯明暗方向）',
    experienceDesc:
      '近乎完全黑暗，只能隐约察觉路灯、车灯和药店门头的微弱光晕，必须完全依赖盲杖敲击声、脚下盲道触感与车流立体声辨认方向。',
  },
} as const;

export const VISION_MODE_ORDER: readonly VisionModeId[] = [
  'low-vision',
  'tunnel-vision',
  'central-scotoma',
  'light-perception',
] as const;

export interface CollectiveChapter {
  id: 'vol-blind' | 'vol-low-vision';
  volumeTag: string;
  sealChar: string;
  visionMode: VisionModeId;
  title: string;
  shortLabel: string;
  tabLabel: string;
  crowdLine: string;
  scienceNote: string;
  prologueHeadline: string;
  prologueSubline: string;
  prologueFootnote: string;
  openingWhisper: string;
  ctaLabel: string;
}

/**
 * Anonymous collective documentary chapters ("无名群像", zero named fictional characters).
 * Focused strictly on the 2 primary optical experiences: Total Blindness (Light Perception)
 * and Severe Low Vision (Heavy Glare/Blur).
 */
export const COLLECTIVE_CHAPTERS: readonly CollectiveChapter[] = [
  {
    id: 'vol-low-vision',
    volumeTag: '卷壹',
    sealChar: '雾',
    visionMode: 'low-vision',
    title: '极度低视力 · 雨夜重度眩光',
    shortLabel: '极度低视力视角',
    tabLabel: '卷壹 · 极度低视力',
    crowdLine:
      '超过八成视障者的世界并非一片纯黑——一到雨夜，车灯与路灯会在眼前晕成浑浊白雾，只能勉强辨出脚下模糊黄线，却分不清阴影与占道单车。',
    scienceNote:
      'WHO《世界视力报告》指出，超过八成视障人士并非眼前全黑，而是长期生活在高度失焦、低对比与夜间强畏光之中。',
    prologueHeadline: '超过八成视障者的世界，并非一片纯黑',
    prologueSubline: '而是一场被车灯冲散、却少有人停步的模糊雨夜',
    prologueFootnote: 'WHO《世界视力报告》 · 低视力与强畏光占视障群体绝大多数',
    openingWhisper:
      '傍晚微雨落下。视线沉入一片浑浊暗雾，勉强辨着脚下模糊的黄线，敲击盲杖前往 300 米外的药店。',
    ctaLabel: '翻过这一页，走入雨夜 300 米',
  },
  {
    id: 'vol-blind',
    volumeTag: '卷贰',
    sealChar: '盲',
    visionMode: 'light-perception',
    title: '真实全盲 · 仅存微弱光感',
    shortLabel: '真实全盲视角',
    tabLabel: '卷贰 · 真实全盲',
    crowdLine:
      '傍晚收工后独自归家的人群里，眼前的街巷近乎沉入黑暗，只剩路口扫过的微弱车灯光晕，与盲杖探在脚前两米的触感。',
    scienceNote:
      '全国约有 1731 万视力残疾人。对重度失明者而言，脚下 4 毫米凸起的盲道，是连接家门与外部世界最细的一条线。',
    prologueHeadline: '拦住他们的，往往不是黑暗',
    prologueSubline: '而是盲道上被随手占用的最后半米',
    prologueFootnote: '全国约 1731 万视障者 · 每一回停步，都发生在我们习以为常的街头',
    openingWhisper:
      '傍晚微雨落下。眼前一片昏暗，按空格或轻点画面敲击盲杖，听车流与脚下盲道，走完这 300 米去药店的路。',
    ctaLabel: '翻过这一页，步入全盲 300 米',
  },
] as const;

export function getChapterByVisionMode(mode: VisionModeId): CollectiveChapter {
  return COLLECTIVE_CHAPTERS.find((c) => c.visionMode === mode) ?? COLLECTIVE_CHAPTERS[0];
}

export interface EtiquetteTip {
  id: string;
  title: string;
  wrongWay: string;
  rightWay: string;
}

/**
 * 真正能在日常生活中立刻做到的 3 件助盲小事（替代生硬的举报表单）
 */
export const BLIND_ETIQUETTE_TIPS: readonly EtiquetteTip[] = [
  {
    id: 'park-bike',
    title: '停共享单车时，多往白线框里推半米',
    wrongWay: '随手把车停在黄色盲道边上，车尾或车把斜压在盲道线上。',
    rightWay: '确认整辆车完全离开黄色盲道至少半米——这半米，就是视障者不用走上机动车道的安全距离。',
  },
  {
    id: 'guide-elbow',
    title: '主动引路时：先出声询问，让对方搭你的手肘',
    wrongWay: '不打招呼直接去抓对方的盲杖，或双手拽着胳膊/肩膀往前硬推。',
    rightWay: '先轻拍手背并轻声问“请问需要帮忙吗？”。对方同意后，让ta轻搭你的手肘上方，你走在前侧半步，遇到台阶提前说“前方上/下台阶”。',
  },
  {
    id: 'voice-crossing',
    title: '在路口或商店门口，用具体方位词代替“那边”',
    wrongWay: '指着方向说“药店就在那边，前面拐个弯小心点”。',
    rightWay: '说出具体钟点方向与距离，例如“绿灯亮了，斑马线在你正前方 12 点方向，宽约 10 米”，清晰的声音就是最好的盲道。',
  },
] as const;
