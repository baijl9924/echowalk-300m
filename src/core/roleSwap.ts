/**
 * 角色互换 · 「换你当路人」
 *
 * 走完黑暗中的 300 米后，玩家换成看得见的路人，在有声路口遇到一位第一次来这条街的视障者。
 * 三道情境选择题对应《科学助盲三件事》（见 visionModes.ts 中的 BLIND_ETIQUETTE_TIPS）：
 *   1. 先出声询问，而不是直接上手；
 *   2. 让对方搭你的手肘，你走在前侧半步；
 *   3. 用具体方位与距离代替“那边”。
 * 选错不会扣分，只会给出“为什么”的反馈并允许重选——目的是记住，而不是考试。
 */

export type RoleSwapQuestionId = 'ask' | 'guide' | 'describe';
export type RoleSwapPhase = RoleSwapQuestionId | 'crossing' | 'thanks';

export interface RoleSwapOption {
  id: string;
  label: string;
  correct: boolean;
  /** 选中后的反馈：错误选项解释后果，正确选项解释原因 */
  feedback: string;
}

export interface RoleSwapQuestion {
  id: RoleSwapQuestionId;
  /** 情境描述（玩家看到了什么） */
  situation: string;
  prompt: string;
  options: readonly RoleSwapOption[];
  /** 对应《助盲三件事》的序号（1-based） */
  etiquetteIndex: number;
  /** 收尾卡上的一句话要点 */
  takeaway: string;
}

export const ROLE_SWAP_QUESTIONS: readonly RoleSwapQuestion[] = [
  {
    id: 'ask',
    situation: '路口红灯。一位拿白色盲杖的男士在路缘停下，杖尖左右点着，像是第一次来这里。',
    prompt: '你会怎么做？',
    etiquetteIndex: 2,
    takeaway: '先出声询问，再伸手帮忙',
    options: [
      {
        id: 'grab-arm',
        label: '直接上前拉住他的胳膊，带他过去',
        correct: false,
        feedback:
          '突然被陌生人抓住，会让人失去平衡、吓一大跳——就像你刚才在黑暗里撞上单车的那一下。',
      },
      {
        id: 'ask-first',
        label: '走到他侧前方，轻声问：“您好，需要帮忙过马路吗？”',
        correct: true,
        feedback: '先出声、再帮忙。他可能需要，也可能不需要——被拒绝也完全没关系。',
      },
      {
        id: 'walk-away',
        label: '默默走开，他应该自己能行',
        correct: false,
        feedback:
          '很多视障者确实能独立过街。但问一句不会打扰任何人，而他此刻正好不熟悉这个路口。',
      },
    ],
  },
  {
    id: 'guide',
    situation: '他笑了笑：“好的，谢谢。”绿灯亮了，过街提示音“嘟—嘟”响起。',
    prompt: '怎么带他走？',
    etiquetteIndex: 2,
    takeaway: '递出手肘让对方搭着，你走在前侧半步',
    options: [
      {
        id: 'push-back',
        label: '站到他身后，扶着他的后背往前推',
        correct: false,
        feedback: '被人从后面推着走，脚下的路完全不可预期，这比自己摸索还让人害怕。',
      },
      {
        id: 'offer-elbow',
        label: '把手肘递到他手边，让他搭着，你走在前侧半步',
        correct: true,
        feedback: '他能从你手肘的起伏和停顿里感知方向、快慢和台阶，主动权仍在他自己手里。',
      },
      {
        id: 'pull-cane',
        label: '握住他的盲杖，牵着盲杖往前走',
        correct: false,
        feedback: '盲杖是他的“眼睛”。抓走盲杖，等于蒙住了他仅有的感知。',
      },
    ],
  },
  {
    id: 'describe',
    situation: '安全走到对面。他说要去 24 小时药店，想自己走过去。',
    prompt: '你怎么告诉他方向？',
    etiquetteIndex: 3,
    takeaway: '说清方位、距离和参照物，不说“那边”',
    options: [
      {
        id: 'over-there',
        label: '指一指：“就在那边，往前拐一下就到。”',
        correct: false,
        feedback: '“那边”“这儿”对看不见的人没有意义，手势他也看不到。',
      },
      {
        id: 'clock-direction',
        label: '“脚下就是盲道，沿着它往正前方 12 点方向走约 110 米，药店门在左手边。”',
        correct: true,
        feedback: '具体的方位、距离和参照物，就是一条用声音铺成的盲道。',
      },
      {
        id: 'silent-leave',
        label: '松开手肘，什么也不说就离开',
        correct: false,
        feedback: '突然松手、不告而别，他甚至不知道你已经走了。分开前说一声“我先走了”。',
      },
    ],
  },
] as const;

export interface RoleSwapState {
  phase: RoleSwapPhase;
  /** 当前题目里已经选过的选项（按选择顺序） */
  pickedIds: string[];
  /** 当前题目是否已经选中正确答案 */
  solved: boolean;
  /** 第一次就选对的题目数 */
  firstTryCorrect: number;
  /** 选错的总次数（只用于展示，不扣分） */
  wrongPicks: number;
}

export function createRoleSwapState(): RoleSwapState {
  return { phase: 'ask', pickedIds: [], solved: false, firstTryCorrect: 0, wrongPicks: 0 };
}

export function getQuestion(phase: RoleSwapPhase): RoleSwapQuestion | null {
  return ROLE_SWAP_QUESTIONS.find((q) => q.id === phase) ?? null;
}

export function isQuestionPhase(phase: RoleSwapPhase): phase is RoleSwapQuestionId {
  return phase === 'ask' || phase === 'guide' || phase === 'describe';
}

/** 选择一个选项。已解出 / 重复选择 / 非题目阶段时原样返回。 */
export function pickRoleSwapOption(state: RoleSwapState, optionId: string): RoleSwapState {
  const q = getQuestion(state.phase);
  if (!q || state.solved || state.pickedIds.includes(optionId)) return state;
  const opt = q.options.find((o) => o.id === optionId);
  if (!opt) return state;
  const isFirstPick = state.pickedIds.length === 0;
  return {
    ...state,
    pickedIds: [...state.pickedIds, optionId],
    solved: opt.correct,
    firstTryCorrect: state.firstTryCorrect + (opt.correct && isFirstPick ? 1 : 0),
    wrongPicks: state.wrongPicks + (opt.correct ? 0 : 1),
  };
}

/** 玩家通过自由语音/文字对话赢得陈师傅认可时，直接标记当前步完成。 */
export function solveRoleSwapBySpeech(state: RoleSwapState): RoleSwapState {
  const q = getQuestion(state.phase);
  if (!q || state.solved) return state;
  const correctOpt = q.options.find((o) => o.correct);
  const isFirstTry = state.pickedIds.length === 0;
  return {
    ...state,
    pickedIds: correctOpt ? [...state.pickedIds, correctOpt.id] : state.pickedIds,
    solved: true,
    firstTryCorrect: state.firstTryCorrect + (isFirstTry ? 1 : 0),
  };
}

const NEXT_PHASE: Record<RoleSwapPhase, RoleSwapPhase> = {
  ask: 'guide',
  guide: 'crossing',
  crossing: 'describe',
  describe: 'thanks',
  thanks: 'thanks',
};

/** 进入下一阶段：题目阶段必须先选对；过街动画阶段可直接推进。 */
export function advanceRoleSwap(state: RoleSwapState): RoleSwapState {
  if (isQuestionPhase(state.phase) && !state.solved) return state;
  if (state.phase === 'thanks') return state;
  return { ...state, phase: NEXT_PHASE[state.phase], pickedIds: [], solved: false };
}

export function getLastPickedOption(state: RoleSwapState): RoleSwapOption | null {
  const q = getQuestion(state.phase);
  const lastId = state.pickedIds[state.pickedIds.length - 1];
  if (!q || !lastId) return null;
  return q.options.find((o) => o.id === lastId) ?? null;
}

/** 过街动画时长（秒） */
export const ROLE_SWAP_CROSSING_SEC = 5.2;
