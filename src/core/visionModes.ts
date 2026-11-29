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

export interface StoryPersona {
  id: 'chen-shu' | 'lin-wan' | 'zhou-nainai';
  name: string;
  ageRole: string;
  visionMode: VisionModeId;
  visionBadge: string;
  quote: string;
  sightNote: string;
  openingWhisper: string;
  ctaLabel: string;
}

/**
 * Three grounded everyday Chinese neighbors walking the exact same 300m evening street
 * to the 24h community pharmacy — replacing cold clinical filter tabs with human empathy.
 */
export const STORY_PERSONAS: readonly StoryPersona[] = [
  {
    id: 'chen-shu',
    name: '陈叔',
    ageRole: '58 岁 · 盲人按摩师',
    visionMode: 'light-perception',
    visionBadge: '真实全盲 · 仅微弱光感',
    quote: '“后天失明十年。傍晚收工下着雨，只想去 300 米外药店给老伴买盒降压药。”',
    sightNote: '眼前几乎沉入黑暗，仅能察觉扫过的车灯光晕与盲杖脚前近身触感。',
    openingWhisper:
      '陈叔推开小区铁门，微雨落在脸上。敲击盲杖，听车流与脚下盲道，去 300 米外的药店买药。',
    ctaLabel: '以陈叔的视角，拿起盲杖出发',
  },
  {
    id: 'lin-wan',
    name: '林晚',
    ageRole: '22 岁 · 高校在读生',
    visionMode: 'low-vision',
    visionBadge: '极度低视力 · 重度眩光',
    quote: '“高度近视眼底病变。一到雨夜，所有车灯和路灯都会晕成一片刺眼白雾。”',
    sightNote: '重度散景模糊与畏光白雾，隐约可见脚下黄线，却难辨阴影与单车。',
    openingWhisper:
      '林晚走出社区大门，雨夜的车灯晕成一片白雾。顺着脚下模糊的黄线，去 300 米外的药店。',
    ctaLabel: '以林晚的视角，拿起盲杖出发',
  },
  {
    id: 'zhou-nainai',
    name: '周奶奶',
    ageRole: '71 岁 · 退休小学教师',
    visionMode: 'tunnel-vision',
    visionBadge: '青光眼 · 14° 管状视野',
    quote: '“视野一年比一年窄，像隔着细管看世界——最怕路边斜冲出来的车把和来车。”',
    sightNote: '四周 85% 视野被暗影吞没，仅剩正前方窄小孔洞，侧面风险毫无征兆。',
    openingWhisper:
      '周奶奶攥紧盲杖，四周已被暗影吞没，只剩正前方一小块视野。小心脚下与侧面来车，去 300 米外的药店。',
    ctaLabel: '以周奶奶的视角，拿起盲杖出发',
  },
] as const;

export function getPersonaByVisionMode(mode: VisionModeId): StoryPersona {
  return STORY_PERSONAS.find((p) => p.visionMode === mode) ?? STORY_PERSONAS[0];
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
