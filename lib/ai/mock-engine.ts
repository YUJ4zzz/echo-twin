import { STICKER_PACK } from '../config';
import type { RuntimeConfig, SceneTag, StyleProfile, User, MessageKind } from '../types';
import { pick, topKeys } from '../util';

export interface GeneratedReply {
  parts: string[];
  kind: MessageKind;
  sticker?: string;
}

const CALIBRATION_OPENERS = [
  '先随便聊聊吧～今天过得怎么样？',
  '不着急，我们从点小事开始：最近在忙什么？',
];

const CALIBRATION_PROMPTS: Record<SceneTag, string[]> = {
  daily: ['今天有没有什么小事想吐槽的？', '你一般这个点在干嘛呀', '最近日常节奏还顺吗'],
  low: ['有没有哪段时间觉得特别累、撑不太住？', '心情低的时候你一般怎么消化？', '最近有没有想找人说说话的时候'],
  share: ['最近有什么让你开心到想分享的事吗？', '有没有什么小确幸，说来听听', '最近发现什么宝藏没'],
  debate: ['有个事想听你怎么看：关系里"秒回"重要吗？', '你更相信感觉还是相处的细节？', '有没有什么观点你一直坚持'],
  other: ['再多跟我聊两句吧，我想听听你平时怎么说话', '随便说点什么都可以，我在慢慢熟悉你的语气'],
};

const OPENERS: Record<string, string[]> = {
  affectionate: ['刚好在想你，消息就来了', '跟你聊着挺安心的', '今天也想跟你说说话'],
  warm: ['嗯嗯我在听', '刚看到你发的', '你说这个我想到一件事'],
  engaged: ['这个我感兴趣！', '等等，展开讲讲', '哈哈哈这个必须聊'],
  neutral: ['刚忙完，看到消息了', '嗯，我这边也差不多', '说说看'],
  guarded: ['嗯，我看到了', '还好，你呢', '慢慢说'],
  cold: ['哦，知道了', '行吧', '先这样'],
  flat: ['嗯', '哦', '好'],
  respect: ['好，那我不问了', '明白，这个话题跳过', '收到，我注意分寸'],
  affectionate_extra: ['别太晚睡', '有我呢', '想听你多说一点'],
};

const BODY: Record<string, string[]> = {
  affectionate: ['感觉我们越来越熟了', '你今天说的我记住了', '跟你说话不用绷着'],
  warm: ['别太勉强自己', '慢慢来就好', '我陪你待一会儿', '你这么说我会有点在意'],
  engaged: ['然后呢？', '这个细节好有意思', '我也想试试'],
  neutral: ['今天也就那样', '刚吃了点东西', '窗外天气还行'],
  guarded: ['还行吧', '没什么特别的', '你先说'],
  cold: ['我这边先忙', '回头再说', '嗯，就这样'],
  flat: ['嗯', '好', '都行'],
  respect: ['我不追问了', '你舒服最重要'],
};

/** 把一句通用回复按用户画像"染色"：句长、语气词、表情、标点习惯 */
function stylize(text: string, style: StyleProfile): string {
  if (!style.messageCount) return text;
  let output = text;

  if (style.particles.length && Math.random() < 0.55) {
    output += pick(style.particles);
  }

  if ((style.emojis.length || style.stickers.length) && Math.random() < clamp01(style.emojiRate * 0.8 + 0.12)) {
    output += ` ${pick([...style.emojis, ...style.stickers])}`;
  }

  const exclamation = (style.punctuation['！'] ?? 0) + (style.punctuation['!'] ?? 0);
  const tilde = (style.punctuation['~'] ?? 0) + (style.punctuation['～'] ?? 0);
  if (exclamation > 2 && output.length < 20 && Math.random() < 0.3) output += '！';
  else if (tilde > 2 && Math.random() < 0.25) output += '～';
  else if (style.playfulness > 0.7 && output.length < 12 && Math.random() < 0.2) output += '哈哈';

  if (style.sentenceStyle === 'long' && Math.random() < 0.4) {
    output += `，${pick(['其实也没什么特别的', '就是突然想跟你说', '你别笑我', '说不上来为什么'])}`;
  }
  return output;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export function calibrationReply(user: User, text: string, config: RuntimeConfig): GeneratedReply {
  const count = user.style.messageCount;
  if (count <= 1) {
    return { parts: [pick(CALIBRATION_OPENERS)], kind: 'text' };
  }

  // 优先补覆盖不足的场景，让画像样本更均衡
  const scenes = user.style.scenes;
  const weakest = (Object.keys(scenes) as SceneTag[])
    .filter((scene) => scene !== 'other')
    .sort((a, b) => scenes[a] - scenes[b])[0];
  const question = pick(CALIBRATION_PROMPTS[weakest] ?? CALIBRATION_PROMPTS.other);
  const mirror = user.style.particles.length && Math.random() < 0.4 ? pick(user.style.particles) : '';
  const prefix = Math.random() < 0.5 ? pick(['嗯嗯', '我记下了', '好', '原来是这样']) + '，' : '';

  if (Math.random() < 0.12) return { parts: [pick(STICKER_PACK)], kind: 'sticker', sticker: pick(STICKER_PACK) };
  return { parts: [`${prefix}${question}${mirror}`], kind: 'text' };
}

export interface TwinContext {
  partner: User;
  tone: string;
  affinityTone: string;
  affinity: number;
  lastText: string;
  lastKind: MessageKind;
}

/** 用"对方"的画像生成回复：这是 AI 分身的核心，不是通用陪聊机器人 */
export function twinReply(ctx: TwinContext): GeneratedReply {
  const style = ctx.partner.style;
  const tone = ctx.tone !== 'neutral' ? ctx.tone : ctx.affinityTone;
  const bucket = OPENERS[tone] ? tone : 'neutral';
  const opener = pick(OPENERS[bucket]);
  const body = pick(BODY[bucket] ?? BODY.neutral);
  const topics = topKeys(style.topics, 4);
  const topicHint = topics.length && Math.random() < 0.35 ? `说到${pick(topics)}，` : '';

  // 对方发的是表情包/图片时，真人大概率也回一个表情包
  if (ctx.lastKind === 'sticker' || ctx.lastKind === 'image' || ctx.lastKind === 'video') {
    if (Math.random() < 0.7) {
      const sticker = style.stickers.length && Math.random() < 0.6 ? pick(style.stickers) : pick(STICKER_PACK);
      return { parts: [sticker], kind: 'sticker', sticker };
    }
  }

  const bodyChance = style.sentenceStyle === 'short' ? 0.3 : 0.65;
  const main = stylize(`${topicHint}${opener}${Math.random() < bodyChance ? `，${body}` : ''}`, style);
  const parts = [main];

  // 真人的"连发"：短句风格 + 高俏皮度时更容易拆成 2-3 条
  const multiChance =
    (style.sentenceStyle === 'short' ? 0.35 : 0.12) + (style.playfulness > 0.65 ? 0.18 : 0) - (tone === 'cold' || tone === 'flat' ? 0.3 : 0);
  if (Math.random() < multiChance) {
    parts.push(stylize(pick(['对', '真的', '你懂我意思吧', '嗯嗯', '就是这个感觉']), style));
  }

  // 表情使用率高的画像，偶尔单独补一发贴纸
  const sticker = style.emojiRate > 0.25 && Math.random() < 0.22 ? pick(STICKER_PACK) : undefined;
  return { parts, kind: 'text', sticker };
}

/** 生成一条"破冰"开场白，用匹配到的那个人的口吻 */
export function openingReply(partner: User, reasons: string[]): GeneratedReply {
  const reason = reasons.length ? pick(reasons) : '感觉挺聊得来';
  const text =
    partner.style.sentenceStyle === 'short'
      ? `嗨～我是${partner.nickname}`
      : `嗨，我是${partner.nickname}～系统说我们${reason}，就来看看你`;
  return { parts: [stylize(text, partner.style)], kind: 'text' };
}

