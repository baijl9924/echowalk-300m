/**
 * 盲杖声呐：看不见的 300 米 — 权威人口统计、法律法规与国家标准常量
 *
 * 所有引用数字、法律条文与国家标准均集中定义于本文件，并附准确出处。
 */

export type BarrierId =
  | 'bike-cluster-1'
  | 'dead-end-pole'
  | 'construction-fence'
  | 'silent-crosswalk'
  | 'ebike-block'
  | 'broken-tactile'
  | 'bike-cluster-2';

export type BumpMaterial = 'metal-bike' | 'concrete-pole' | 'fence' | 'ebike' | 'car-horn';

export interface BarrierMeta {
  id: BarrierId;
  title: string;
  shortTag: string;
  material: BumpMaterial;
  collisionWhisper: string;
  realityNote: string;
  lawReference: string;
  remodelActionLabel: string;
  remodelResultNote: string;
  reportCategory: string;
}

/**
 * 中国视障人群宏观统计基准
 * 出处：第二次全国残疾人抽样调查数据，为中国残联、国家人权报告及多项国家级白皮书沿用基准。
 */
export const OFFICIAL_STATS = {
  CHINA_VISUALLY_IMPAIRED_COUNT: 17_310_000,
  CHINA_VISUALLY_IMPAIRED_LABEL: '1731 万',
  SIGHTED_WALK_METERS: 300,
  SIGHTED_WALK_SECONDS: 180, // 健全人按约 1.67 m/s 步行 300 米约需 3 分钟
  TACTILE_RIDGE_HEIGHT_MM: 4, // GB 50763-2012 3.2.1 盲道纹路凸出路面 4mm
} as const;

/**
 * 法律与国家标准条文出处
 * 1. 《中华人民共和国无障碍环境建设法》（2023年6月28日通过，2023年9月1日起施行）
 * 2. 《无障碍设计规范》（GB 50763-2012，2012年9月1日起实施）
 */
export const LAW_ARTICLES = {
  LAW_ART_21: {
    title: '《中华人民共和国无障碍环境建设法》第二十一条',
    summary:
      '城市主干路、主要商业区等无障碍需求比较集中的区域的人行道，应当按照标准设置盲道；城市中心区、残疾人集中就业单位和集中就读学校周边的人行横道的交通信号设施，应当按照标准安装过街音响提示装置。',
  },
  LAW_ART_28: {
    title: '《中华人民共和国无障碍环境建设法》第二十八条',
    summary:
      '任何单位和个人不得擅自改变无障碍设施的用途或者非法占用、损坏无障碍设施。因特殊情况临时占用无障碍设施的，应当公告并设置护栏、警示标志或者信号设施，同时采取必要的替代性措施。临时占用期满，应当及时恢复原状。',
  },
  GB_50763_TACTILE: {
    title: '国家标准《无障碍设计规范》（GB 50763-2012）第 2.0.3、2.0.4、3.2.1 条',
    summary:
      '行进盲道表面呈条状形，引导直行；提示盲道表面呈圆点形，提示转弯、起终点及危险位置。盲道铺设必须连续，应避开树木（穴）、电线杆、拉线等障碍物，严禁其他设施占用盲道。',
  },
} as const;

/**
 * 7 处典型现实城市盲道微障碍档案
 */
export const BARRIER_CATALOG: Record<BarrierId, BarrierMeta> = {
  'bike-cluster-1': {
    id: 'bike-cluster-1',
    title: '违停共享单车群占道',
    shortTag: '占道共享单车',
    material: 'metal-bike',
    collisionWhisper: '盲杖磕到了冰凉的车轮。三辆共享单车并排停在黄线上，街上没有人回头。',
    realityNote: '最常见的人为占道障碍：随手多推进半米的车轮，就能把整条盲道彻底锁死。',
    lawReference: LAW_ARTICLES.LAW_ART_28.title,
    remodelActionLabel: '挪入路边规范停车框',
    remodelResultNote: '划定电子围栏停放区，让盲道恢复 1.5 米以上净宽。',
    reportCategory: '共享单车/非机动车占用盲道',
  },
  'dead-end-pole': {
    id: 'dead-end-pole',
    title: '断头盲道直撞电线杆',
    shortTag: '断头盲道/电线杆',
    material: 'concrete-pole',
    collisionWhisper: '脚下的凸起条纹突然断了。盲杖抵住了一根冰冷的水泥电线杆，没有拐弯提示砖。',
    realityNote: '违反 GB 50763 第 3.2.1 条：盲道必须避开电线杆与树穴，并在绕行拐点铺设圆点提示盲道。',
    lawReference: LAW_ARTICLES.GB_50763_TACTILE.title,
    remodelActionLabel: '补铺圆点砖并绕杆连通',
    remodelResultNote: '按国标铺设转角提示圆点砖，顺畅引导绕过电线杆。',
    reportCategory: '盲道断头或直通电线杆/树穴',
  },
  'construction-fence': {
    id: 'construction-fence',
    title: '无替代通道的施工围挡',
    shortTag: '占道施工围挡',
    material: 'fence',
    collisionWhisper: '硬质施工围挡拦住了整条人行道，没有临时替代盲道，耳边只有车流轰鸣。',
    realityNote: '《无障碍环境建设法》第 28 条规定：临时占用必须公告、设护栏并采取替代措施。',
    lawReference: LAW_ARTICLES.LAW_ART_28.title,
    remodelActionLabel: '移开围挡并恢复净宽',
    remodelResultNote: '施工围挡收缩至合规边界，盲道连续畅通。',
    reportCategory: '占道施工未设置无障碍替代通道',
  },
  'silent-crosswalk': {
    id: 'silent-crosswalk',
    title: '缺少过街音响的无声红绿灯',
    shortTag: '无声红绿灯',
    material: 'car-horn',
    collisionWhisper: '路口没有过街提示音。风声与车轮声混在一起，只能站在路缘静静等车流停下。',
    realityNote: '《无障碍环境建设法》第 21 条明确要求重点区域人行横道安装过街音响提示装置。',
    lawReference: LAW_ARTICLES.LAW_ART_21.title,
    remodelActionLabel: '加装过街音响提示装置',
    remodelResultNote: '绿灯响起清脆双频节拍提示音，黑暗中也能安心确认放行时机。',
    reportCategory: '人行横道缺少过街音响提示装置',
  },
  'ebike-block': {
    id: 'ebike-block',
    title: '横占斑马线出口的外卖电动车',
    shortTag: '占道电动车',
    material: 'ebike',
    collisionWhisper: '刚迈出斑马线，盲杖就碰上了横停在坡道出口的外卖电动车，身后车声还在逼近。',
    realityNote: '路口缘石坡道与盲道衔接处一旦被电动车堵死，视障者极易滞留在车流边缘。',
    lawReference: LAW_ARTICLES.LAW_ART_28.title,
    remodelActionLabel: '清理路口斜坡违停车辆',
    remodelResultNote: '路口缘石坡道与盲道无缝衔接，安全步入人行道。',
    reportCategory: '电动车占用路口盲道或缘石坡道',
  },
  'broken-tactile': {
    id: 'broken-tactile',
    title: '断裂缺失盲道与外摆占道',
    shortTag: '盲道断裂/外摆',
    material: 'fence',
    collisionWhisper: '脚下突然变成一片陌生的平地。盲道消失了，商铺外摆围栏挡住了去路。',
    realityNote: '整段盲道缺失或被商铺外摆桌椅覆盖，会让视障者在几十米内彻底失去方向参照。',
    lawReference: LAW_ARTICLES.GB_50763_TACTILE.title,
    remodelActionLabel: '撤除占道外摆并补全盲道',
    remodelResultNote: '重新铺设 4mm 凸起条形行进盲道，连续通往前方街口。',
    reportCategory: '盲道破损缺失或商铺外摆占道',
  },
  'bike-cluster-2': {
    id: 'bike-cluster-2',
    title: '药店门口最后一排违停单车',
    shortTag: '门口违停单车',
    material: 'metal-bike',
    collisionWhisper: '离药店暖光只剩最后 20 米，又是一排把无障碍入口堵住的共享单车。',
    realityNote: '“最后 20 米”往往最容易功亏一篑——公共服务场所出入口的盲道必须与市政盲道顺畅衔接。',
    lawReference: LAW_ARTICLES.GB_50763_TACTILE.title,
    remodelActionLabel: '清空药店无障碍入口',
    remodelResultNote: '药店出入口圆点提示盲道清晰畅通，一路直达门前。',
    reportCategory: '公共场所出入口盲道被车辆堵塞',
  },
} as const;

export const ALL_BARRIER_IDS: readonly BarrierId[] = [
  'bike-cluster-1',
  'dead-end-pole',
  'construction-fence',
  'silent-crosswalk',
  'ebike-block',
  'broken-tactile',
  'bike-cluster-2',
] as const;

export const HONEST_BOUNDARIES = {
  NOT_NAVIGATION:
    '本作品是面向公众的城市无障碍共情体验与公益倡导应用，并非真实视障导航软件，不能替代盲杖与定向行走培训。',
  ARTISTIC_TRANSLATION:
    '画面中的声呐波纹是对听觉与盲杖触觉空间感知的艺术化视觉转译；所有行走距离、绕行倍数与碰撞记录均由你当次真实操作计算得出。',
  PRIVACY_OFFLINE: '纯前端浏览器本地运行，无需登录、零 API Key，加载后断网可用。',
} as const;
