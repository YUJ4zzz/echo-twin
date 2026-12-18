/**
 * 回复前的"理解层"：先判断对方这几句到底在讲什么、需要什么情绪价值，再决定怎么回。
 * 本地规则实现，零依赖；接 LLM 时把结果写进 system prompt，让真实模型也遵守同一套判断。
 */
import { CONCEPTS, conceptsOf } from '../semantic';
import { pick } from '../util';

export type Intent = 'vent' | 'comfort' | 'share' | 'question' | 'chitchat' | 'cold' | 'boundary' | 'farewell';
export type Emotion = 'low' | 'happy' | 'calm' | 'annoyed' | 'anxious';
export type Need = 'empathy' | 'company' | 'encouragement' | 'recognition' | 'cheer' | 'space' | 'answer' | 'listen';

export interface Insight {
  intent: Intent;
  emotion: Emotion;
  need: Need;
  /** 可回应的话题/概念，用于把回复挂在用户说的内容上 */
  topics: string[];
  /** 用户是否像是话没说完（此时应等待，不抢话） */
  unfinished: boolean;
  /** 用户最近几句里值得引用的片段 */
  echoes: string[];
  /** 给 LLM / 调试面板看的自然语言描述 */
  description: string;
}

const LOW = ['累', '难过', '烦', 'emo', '崩溃', '孤独', '压力', '委屈', '哭', '失眠', '焦虑', '撑不住', '不想动', '好惨', '难受', '低落', '被骂', '失败'];
const HAPPY = ['开心', '哈哈', '太棒', '成功', '惊喜', '好看', '宝藏', '好喜欢', '过了', '爽', '中奖', '终于', '好耶'];
const ANNOYED = ['烦死了', '闭嘴', '滚', '无聊', '别烦', '敷衍', '有完没完', '气死', '受不了'];
const ANXIOUS = ['紧张', '担心', '害怕', '不确定', '怎么办', '焦虑', '睡不着'];
const BOUNDARY = ['不想聊', '别问', '隐私', '不舒服', '适可而止', '别催', '查岗'];
const FAREWELL = ['晚安', '睡了', '先下了', '明天再聊', '拜拜', '回头说'];
const QUESTION = ['吗', '呢', '怎么', '为什么', '？', '?', '你觉得', '是不是', '有没有'];
const SHARE = ['给你看', '分享', '今天', '刚刚', '拍到', '发现', '听到', '路过', '照片', '视频'];
const VENT = ['加班', '被说', '搞砸', '吵架', '不顺', '太忙', '好累', '倒霉', '委屈'];
const COMFORT = ['没事吧', '抱抱', '别难过', '辛苦了', '加油', '陪你', '早点睡'];

const countHits = (text: string, words: string[]): number =>
  words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0);

/** 连接词/逗号结尾、或很短的半句，都视为"还在打字" */
function looksUnfinished(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (/[，,、；;：:]$/.test(t)) return true;
  if (/(然后|结果|因为|所以|但是|而且|还有|就是|其实|后来|突然|刚才|的时候)$/.test(t)) return true;
  if ([...t].length <= 5 && !/[。！？!?~～…]$/.test(t)) return true;
  return false;
}

export function understand(history: string[], lastText: string): Insight {
  const joined = history.join(' ');
  const recent = history.slice(-3).join(' ');
  const text = `${recent} ${lastText}`.toLowerCase();

  let emotion: Emotion = 'calm';
  if (countHits(text, ANNOYED) > 0) emotion = 'annoyed';
  else if (countHits(text, ANXIOUS) > 0) emotion = 'anxious';
  else if (countHits(text, LOW) > countHits(text, HAPPY)) emotion = 'low';
  else if (countHits(text, HAPPY) > 0) emotion = 'happy';

  let intent: Intent = 'chitchat';
  if (countHits(text, BOUNDARY) > 0) intent = 'boundary';
  else if (countHits(text, FAREWELL) > 0) intent = 'farewell';
  else if (countHits(text, COMFORT) > 0) intent = 'comfort';
  else if (countHits(text, VENT) > 0 || (emotion === 'low' && history.length > 1)) intent = 'vent';
  else if (countHits(text, SHARE) > 0) intent = 'share';
  else if (QUESTION.some((mark) => lastText.includes(mark))) intent = 'question';
  else if (emotion === 'annoyed' || (lastText.length <= 3 && countHits(text, HAPPY) === 0)) intent = 'cold';

  const need: Need =
    intent === 'boundary' ? 'space'
      : intent === 'farewell' ? 'space'
        : intent === 'vent' ? 'empathy'
          : intent === 'comfort' ? 'encouragement'
            : intent === 'share' ? 'recognition'
              : intent === 'question' ? 'answer'
                : emotion === 'low' || emotion === 'anxious' ? 'company'
                  : emotion === 'happy' ? 'cheer'
                    : intent === 'cold' ? 'space' : 'listen';

  // 概念命中 + 高频话题词，作为"回复要挂在什么上"
  const conceptHits = [...conceptsOf([joined, lastText])];
  const topics = conceptHits.slice(0, 5);
  if (!topics.length) {
    const fallback = Object.keys(CONCEPTS).filter((concept) =>
      CONCEPTS[concept].some((word) => lastText.toLowerCase().includes(word.toLowerCase())),
    );
    topics.push(...fallback.slice(0, 2));
  }

  // 挑一句最值得回应的原话片段（去掉过长的）
  const echoes = history
    .concat(lastText)
    .map((line) => line.trim())
    .filter((line) => line.length >= 4 && line.length <= 40)
    .slice(-3);

  const label: Record<Intent, string> = {
    vent: '在倾诉', comfort: '在安慰/求安慰', share: '在分享', question: '在提问',
    chitchat: '闲聊', cold: '有点冷淡', boundary: '在划边界', farewell: '在道别',
  };
  const needLabel: Record<Need, string> = {
    empathy: '被理解共情', company: '有人陪着', encouragement: '被鼓励', recognition: '被看见/被接住',
    cheer: '一起高兴', space: '别追问、给空间', answer: '得到回应', listen: '被听着',
  };
  const description = `${label[intent]}，情绪${emotion}，需要「${needLabel[need]}」${topics.length ? `；聊到：${topics.join('、')}` : ''}${looksUnfinished(lastText) ? '；这句像是还没说完' : ''}`;

  return { intent, emotion, need, topics, unfinished: looksUnfinished(lastText), echoes, description };
}

/** 主动话题池：分身找话题时按画像/问卷挑一个方向 */
export const PROACTIVE_TOPICS: { concept: string; prompts: string[] }[] = [
  { concept: '猫狗', prompts: ['刚刷到一只超肥的猫', '我家那位今天又拆家了'] },
  { concept: '美食', prompts: ['刚吃了碗热乎的', '今天发现一家小店，味道意外不错'] },
  { concept: '天气季节', prompts: ['外面突然下雨了', '今天风好舒服，适合出去走走'] },
  { concept: '音乐', prompts: ['刚听到一首歌，循环半天了', '耳机里随机到一首老歌'] },
  { concept: '电影', prompts: ['刚补完一部老电影', '看到个结尾留白的片子'] },
  { concept: '咖啡奶茶', prompts: ['今天这杯奶茶踩雷了', '路过咖啡店闻到香味就走不动'] },
  { concept: '拍照', prompts: ['随手拍了张天，颜色特别好看', '刚翻到之前拍的照片'] },
  { concept: '工作学业', prompts: ['今天总算把拖着的事做完了', '刚下班，整个人松下来'] },
  { concept: '睡眠', prompts: ['你今天睡得晚吗', '我这边准备慢慢收工了'] },
  { concept: '分享日常', prompts: ['刚遇到一件小事，想跟你说', '突然想跟你碎碎念两句'] },
];

export function pickProactiveTopic(preferred: string[]): { concept: string; prompt: string } {
  const matched = PROACTIVE_TOPICS.filter((item) => preferred.includes(item.concept));
  const pool = matched.length ? matched : PROACTIVE_TOPICS;
  const item = pick(pool);
  return { concept: item.concept, prompt: pick(item.prompts) };
}
