import type {
  CalibrationStatus,
  MessageKind,
  RuntimeConfig,
  SceneTag,
  StyleProfile,
  User,
} from './types';
import { clamp, round, topKeys } from './util';

export function emptyStyle(): StyleProfile {
  return {
    messageCount: 0,
    firstMessageAt: 0,
    lastMessageAt: 0,
    avgLength: 0,
    emojiRate: 0,
    emojis: [],
    stickers: [],
    particles: [],
    punctuation: {},
    sentenceStyle: 'balanced',
    warmth: 0.5,
    playfulness: 0.5,
    scenes: { daily: 0, low: 0, share: 0, debate: 0, other: 0 },
    topics: {},
    vocabulary: [],
    confidence: 0,
  };
}

const SCENE_KEYWORDS: Record<Exclude<SceneTag, 'other'>, string[]> = {
  low: ['难过', '累', '烦', 'emo', '崩溃', '孤独', '压力', '委屈', '哭', '失眠', '焦虑', '撑不住', '不想动'],
  share: ['开心', '哈哈', '爽', '成功', '惊喜', '太棒', '恭喜', '中奖', '好看', '宝藏', '好喜欢', '过了'],
  debate: ['觉得', '认为', '其实', '为什么', '不同意', '观点', '应该', '取决于', '不认同'],
  daily: ['今天', '刚', '吃', '下班', '上课', '天气', '睡', '起床', '通勤', '早上', '晚上'],
};

export function detectScene(text: string): SceneTag {
  const scores = Object.entries(SCENE_KEYWORDS).map(([scene, words]) => ({
    scene: scene as SceneTag,
    score: words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0),
  }));
  const best = scores.sort((a, b) => b.score - a.score)[0];
  return best && best.score > 0 ? best.scene : 'other';
}

const PARTICLES = ['哈哈哈', '呜呜', 'emmm', '啊', '呀', '嘛', '呢', '吧', '哦', '啦', '哈', '欸'];
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F600}-\u{1F64F}]/gu;
const PUNCTUATION = ['！', '!', '？', '?', '。', '，', ',', '~', '～', '…', '、'];
const TOPIC_WORDS = [
  '工作', '学习', '游戏', '音乐', '电影', '美食', '猫', '狗', '旅行', '天气', '家人', '朋友',
  '恋爱', '睡觉', '加班', '考试', '动漫', '运动', '拍照', '奶茶', '咖啡', '书', '周末',
  '做饭', '健身', '追剧', '综艺', '代码', '设计', '夜宵', '通勤', '毕业', '房租',
];

interface Analysis {
  length: number;
  emojis: string[];
  particles: string[];
  punctuation: string[];
  warmth: number;
  playfulness: number;
  words: string[];
  topics: string[];
}

export function analyze(text: string, kind: MessageKind): Analysis {
  const emojis = text.match(EMOJI_REGEX) ?? [];
  const punctuation = PUNCTUATION.filter((mark) => text.includes(mark));
  const particles = PARTICLES.filter((particle) => text.includes(particle));
  const lower = text.toLowerCase();
  const warmHits = ['谢谢', '抱抱', '辛苦', '陪你', '加油', '没事', '别怕', '想你', '在乎', '理解'].filter((w) =>
    lower.includes(w),
  ).length;
  const playfulHits =
    (text.match(/哈|嘿|嘻|嗷|呜|啦|呀|~/g) ?? []).length + emojis.length + (kind === 'sticker' ? 1 : 0);
  // 轻量"高频词"提取：中文连续片段按 2-4 字滑窗统计，够用于风格画像演示
  const words: string[] = [];
  const chunks = text.match(/[\u4e00-\u9fa5]{2,}/g) ?? [];
  for (const chunk of chunks) {
    if (chunk.length <= 4) words.push(chunk);
    else for (let i = 0; i + 2 <= chunk.length; i += 2) words.push(chunk.slice(i, i + 2));
  }

  return {
    length: [...text].length,
    emojis,
    particles,
    punctuation,
    warmth: clamp(0.5 + warmHits * 0.12 - (lower.includes('烦') ? 0.1 : 0), 0, 1),
    playfulness: clamp(0.4 + playfulHits * 0.08, 0, 1),
    words,
    topics: TOPIC_WORDS.filter((word) => text.includes(word)),
  };
}

const blend = (previous: number, next: number, count: number): number =>
  round(previous + (next - previous) / Math.min(count, 12), 3);

/** 每收到一条用户消息就增量更新画像，不做离线训练，方便实时观察置信度变化 */
export function updateStyle(style: StyleProfile, text: string, kind: MessageKind, at: number): StyleProfile {
  const a = analyze(text, kind);
  const count = style.messageCount + 1;
  const scene = detectScene(text);
  const scenes = { ...style.scenes, [scene]: style.scenes[scene] + 1 };
  const punctuation = { ...style.punctuation };
  a.punctuation.forEach((mark) => (punctuation[mark] = (punctuation[mark] ?? 0) + 1));
  const topics = { ...style.topics };
  a.topics.forEach((topic) => (topics[topic] = (topics[topic] ?? 0) + 1));
  const wordCounts: Record<string, number> = {};
  a.words.forEach((word) => (wordCounts[word] = (wordCounts[word] ?? 0) + 1));
  const mergedWords = { ...Object.fromEntries(style.vocabulary.map((w) => [w, 1])), ...wordCounts };

  const emojis = [...new Set([...style.emojis, ...a.emojis])].slice(0, 12);
  const stickers = kind === 'sticker' ? [...new Set([...style.stickers, text])].slice(0, 12) : style.stickers;
  const particles = [...new Set([...style.particles, ...a.particles])].slice(0, 10);
  const avgLength = blend(style.avgLength, a.length, count);
  const sceneCoverage = Object.values(scenes).filter((v) => v > 0).length;

  const next: StyleProfile = {
    messageCount: count,
    firstMessageAt: style.firstMessageAt || at,
    lastMessageAt: at,
    avgLength,
    emojiRate: blend(style.emojiRate, a.emojis.length > 0 || kind === 'sticker' ? 1 : 0, count),
    emojis,
    stickers,
    particles,
    punctuation,
    sentenceStyle: avgLength < 8 ? 'short' : avgLength > 28 ? 'long' : 'balanced',
    warmth: blend(style.warmth, a.warmth, count),
    playfulness: blend(style.playfulness, a.playfulness, count),
    scenes,
    topics,
    vocabulary: topKeys(mergedWords, 24),
    confidence: 0,
  };

  next.confidence = round(
    clamp(count / 150, 0, 1) * 0.45 +
      (sceneCoverage / 5) * 0.2 +
      clamp(next.vocabulary.length / 24, 0, 1) * 0.2 +
      clamp((next.emojis.length + next.stickers.length) / 8, 0, 1) * 0.15,
    3,
  );
  return next;
}

export function calibrationStatus(user: User, config: RuntimeConfig): CalibrationStatus {
  const daysElapsed = user.style.firstMessageAt
    ? round((Date.now() - user.style.firstMessageAt) / 86_400_000, 2)
    : 0;
  const scenesCovered = Object.values(user.style.scenes).filter((v) => v > 0).length;
  const days = config.calibrationDays;
  const messages = config.calibrationMinMessages;
  const scenes = config.calibrationMinScenes;
  const requiredConfidence = config.calibrationConfidence;
  const reqMessages = { current: user.style.messageCount, required: messages, met: user.style.messageCount >= messages };
  const reqScenes = { current: scenesCovered, required: scenes, met: scenesCovered >= scenes };
  const reqConfidence = {
    current: user.style.confidence,
    required: requiredConfidence,
    met: user.style.confidence >= requiredConfidence,
  };
  // 模仿语言风格看的是样本密度与场景覆盖，不是日历天数：
  // 置信度与样本量都达标时，允许置信度替代天数解锁匹配，避免"明明够像了却还要等 7 天"。
  const confidenceShortcut = reqConfidence.met && reqMessages.met;
  const reqDays = { current: daysElapsed, required: days, met: daysElapsed >= days || confidenceShortcut };
  return {
    ready: reqDays.met && reqMessages.met && reqScenes.met,
    messageCount: user.style.messageCount,
    daysElapsed,
    scenesCovered,
    confidence: user.style.confidence,
    requirements: { days: reqDays, messages: reqMessages, scenes: reqScenes, confidence: reqConfidence },
    confidenceShortcut: confidenceShortcut && daysElapsed < days,
  };
}

/** 把画像转成给 LLM 的 system prompt 描述（mock 引擎也用它选模板） */
export function describeStyle(style: StyleProfile): string {
  const sceneText = Object.entries(style.scenes)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}:${v}`)
    .join(' ');
  return [
    `消息样本 ${style.messageCount} 条，平均句长 ${style.avgLength} 字（${style.sentenceStyle}）`,
    `常用语气词：${style.particles.join('、') || '无明显口头禅'}`,
    `常用表情：${[...style.emojis, ...style.stickers].join(' ') || '很少用表情'}`,
    `表情使用率 ${Math.round(style.emojiRate * 100)}%，温暖度 ${style.warmth}，俏皮度 ${style.playfulness}`,
    `高频话题：${topKeys(style.topics, 5).join('、') || '暂未识别'}`,
    `场景分布 ${sceneText || '无'}，画像置信度 ${Math.round(style.confidence * 100)}%`,
  ].join('；');
}

