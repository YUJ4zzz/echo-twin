import { PLACEHOLDER_PHOTOS, STICKER_PACK } from '../config';
import type { RuntimeConfig, SceneTag, StyleProfile, User, MessageKind } from '../types';
import { pick, topKeys } from '../util';
import type { Insight, Need } from './understanding';
import { pickProactiveTopic, understand } from './understanding';

export interface GeneratedReply {
  parts: string[];
  kind: MessageKind;
  sticker?: string;
  /** 主动分享的照片（压缩 data URL） */
  image?: string;
  caption?: string;
  proactive?: boolean;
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

/** 按"需要的情绪价值"选回应，而不是随机拼通用句子 */
const EMPATHY: Record<Need, string[]> = {
  empathy: ['听着就挺不好受的', '嗯，我听懂了', '这种时候真的会累', '换我估计也得缓一会儿'],
  company: ['我在这儿呢', '不急着回，我陪你待会儿', '先歇一会儿也没关系', '慢慢说，我不走'],
  encouragement: ['已经很不容易了', '其实你扛得比自己以为的多', '别太逼自己', '会过去的，慢慢来'],
  recognition: ['这个我记住了', '哈哈哈这个有意思', '你一说我都想看了', '等等，展开讲讲'],
  cheer: ['哈哈哈太好了', '替你开心', '这必须高兴一下', '听着就很爽'],
  space: ['好，我不问了', '那先不打扰你', '收到，我注意分寸', '你说了算'],
  answer: ['我想想啊', '这个嘛', '说实话我也不太确定', '嗯，我的感觉是'],
  listen: ['嗯嗯我在听', '刚看到你发的', '你说这个我想到一件事', '原来是这样'],
};

const FOLLOWUP: Record<Need, string[]> = {
  empathy: ['要不要说说后来怎么样了', '现在好点了吗'],
  company: ['想说的时候随时找我', '我就在这儿'],
  encouragement: ['我陪着你', '别一个人扛'],
  recognition: ['还有吗', '然后呢'],
  cheer: ['还有别的好事吗', '怎么发现的'],
  space: ['', ''],
  answer: ['你觉得呢', '你那边是什么情况'],
  listen: ['你接着说', '还有呢'],
};

/** 话题挂钩：把回复挂到用户实际聊到的概念上，避免各说各的 */
const TOPIC_HOOKS: Record<string, string[]> = {
  猫狗: ['说到猫', '毛孩子那部分'], 美食: ['说到吃的', '这个我馋了'],
  音乐: ['说到歌', '单曲循环那种'], 电影: ['说到片子', '那个结尾'],
  工作学业: ['说到上班', '这阵子确实忙'], 天气季节: ['说到天气', '外面这会儿'],
  旅行: ['说到出去玩', '路上那段时间'], 拍照: ['说到拍照', '那张照片'],
  咖啡奶茶: ['说到奶茶', '这家店'], 运动: ['说到运动', '这个节奏'],
  读书: ['说到书', '那本'], 二次元: ['说到番', '这一段'],
  睡眠: ['说到睡觉', '这个点'], 游戏: ['说到游戏', '这局'],
  夜猫子: ['这个点', '半夜那会儿'], 情绪陪伴: ['你说这个', '这种时候'],
  分享日常: ['你发的这个', '这种小事'], 慢节奏: ['慢慢来', '不急'],
  幽默: ['哈哈', '这个好笑'], 浪漫: ['这种时刻', '说来有点仪式感'],
};

const SELF_SHARE = [
  '我这边刚忙完，坐下来歇会儿', '刚才走神了半天', '今天也就那样，平平淡淡的',
  '刚给自己倒了杯水', '窗外安静得有点不习惯', '突然想跟你说两句',
];

/** 把一句通用回复按用户画像"染色"：句长、语气词、表情、标点习惯 */
export function stylize(text: string, style: StyleProfile, allowSadParticles = true): string {
  if (!style.messageCount) return text;
  let output = text;

  // "呜呜"这类委屈语气词不该出现在开心/主动分享的句子里
  const particles = allowSadParticles
    ? style.particles
    : style.particles.filter((particle) => !/呜|哭|唉/.test(particle));
  if (particles.length && Math.random() < 0.55) {
    output += pick(particles);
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

export function calibrationReply(user: User, text: string, _config: RuntimeConfig): GeneratedReply {
  const count = user.style.messageCount;
  if (count <= 1) return { parts: [pick(CALIBRATION_OPENERS)], kind: 'text' };

  // 先理解用户刚说了什么、需要什么情绪价值，再决定"接住"还是"换个角度问"
  const history = user.calibrationMessages.filter((item) => item.role === 'user').slice(-6).map((item) => item.content);
  const insight = understand(history, text);
  const recentAi = user.calibrationMessages.filter((item) => item.role === 'ai').slice(-10).map((item) => item.content);
  const hookOptions = (insight.topics ?? []).flatMap((topic) => TOPIC_HOOKS[topic] ?? []);
  const prefix = hookOptions.length && Math.random() < 0.5 ? `${pick(hookOptions)}，` : '';
  const ack = pick(EMPATHY[insight.need] ?? EMPATHY.listen);
  const mirror = user.style.particles.length && Math.random() < 0.35 ? pick(user.style.particles) : '';

  // 用户没说完 / 明确要空间时，只接住、不追问，避免抢话
  if (insight.need === 'space' || insight.unfinished) {
    return { parts: [`${prefix}${ack}${mirror}`], kind: 'text' };
  }

  // 按最薄弱场景挑问题，并排除最近问过的句子，杜绝来回问同一句
  const scenes = user.style.scenes;
  const weakest = (Object.keys(scenes) as SceneTag[])
    .filter((scene) => scene !== 'other')
    .sort((a, b) => scenes[a] - scenes[b])[0];
  const pool = CALIBRATION_PROMPTS[weakest] ?? CALIBRATION_PROMPTS.other;
  const fresh = pool.filter((question) => !recentAi.some((previous) => previous.includes(question)));
  const question = pick(fresh.length ? fresh : pool);

  if (Math.random() < 0.08) return { parts: [pick(STICKER_PACK)], kind: 'sticker', sticker: pick(STICKER_PACK) };
  return { parts: [`${prefix}${ack}，${question}${mirror}`], kind: 'text' };
}

export interface TwinContext {
  partner: User;
  tone: string;
  affinityTone: string;
  affinity: number;
  lastText: string;
  lastKind: MessageKind;
  /** 累积的上下文（用户连续几条消息），用于理解"到底在讲什么" */
  history?: string[];
  insight?: Insight;
}

/** 用"对方"的画像生成回复：先理解意图与情绪需求，再按语气与画像染色 */
export function twinReply(ctx: TwinContext): GeneratedReply {
  const style = ctx.partner.style;
  const tone = ctx.tone !== 'neutral' ? ctx.tone : ctx.affinityTone;
  const insight = ctx.insight;
  const need = insight?.need ?? 'listen';
  const cold = tone === 'cold' || tone === 'flat' || tone === 'respect' || need === 'space';

  // 对方发的是表情包/图片时，真人大概率也回一个表情包
  if (ctx.lastKind === 'sticker' || ctx.lastKind === 'image' || ctx.lastKind === 'video') {
    if (Math.random() < 0.7) {
      const custom = ctx.partner.stickers ?? [];
      if (custom.length && Math.random() < 0.35) {
        const sticker = pick(custom);
        return { parts: [sticker.image ? '' : (sticker.emoji ?? '✨')], kind: 'sticker', sticker: sticker.emoji, image: sticker.image };
      }
      const sticker = style.stickers.length && Math.random() < 0.6 ? pick(style.stickers) : pick(STICKER_PACK);
      return { parts: [sticker], kind: 'sticker', sticker };
    }
  }

  // 冷淡/边界时明显收短，不追问
  if (cold) {
    const short = stylize(pick(EMPATHY[need] ?? EMPATHY.space), style);
    return { parts: [short], kind: 'text' };
  }

  const hookOptions = (insight?.topics ?? []).flatMap((topic) => TOPIC_HOOKS[topic] ?? []);
  const hook = hookOptions.length && Math.random() < 0.65 ? `${pick(hookOptions)}，` : '';
  const upbeat = need === 'cheer' || need === 'recognition' || need === 'answer';
  const opener = stylize(`${hook}${pick(EMPATHY[need])}`, style, !upbeat);
  const parts = [opener];

  // 好感度高、或对方需要陪伴时，主动补一句自己的日常/关心（不是干等用户找话题）
  const engageChance = ctx.affinity >= 70 ? 0.55 : ctx.affinity >= 45 ? 0.35 : 0.15;
  if (Math.random() < engageChance) {
    const follow = pick(FOLLOWUP[need]);
    const selfShare = Math.random() < 0.5 ? pick(SELF_SHARE) : follow;
    if (selfShare) parts.push(stylize(selfShare, style));
  }

  // 真人的"连发"：短句风格 + 高俏皮度时更容易拆成多条
  const multiChance = (style.sentenceStyle === 'short' ? 0.3 : 0.1) + (style.playfulness > 0.65 ? 0.15 : 0);
  if (parts.length === 1 && Math.random() < multiChance) {
    parts.push(stylize(pick(['对', '真的', '你懂我意思吧', '嗯嗯', '就是这个感觉']), style));
  }

  const sticker = style.emojiRate > 0.25 && Math.random() < 0.22 ? pick(STICKER_PACK) : undefined;
  return { parts: parts.slice(0, 3), kind: 'text', sticker };
}

/** 分身主动找话题：从画像话题、问卷自定义内容与照片里挑一个方向 */
export function proactiveReply(ctx: TwinContext): GeneratedReply {
  const style = ctx.partner.style;
  const preferred = [
    ...topKeys(style.topics, 5),
    ...(ctx.partner.questionnaire.interests ?? []),
    ...(ctx.partner.questionnaire.customTags ?? []),
  ];
  const { prompt } = pickProactiveTopic(preferred);
  const photos = ctx.partner.photos ?? [];
  const linked = (ctx.partner.questionnaire.socialLinks ?? []).length > 0;
  // 勾选愿意关联平台时，即使还没上传照片，也用本地占位图演示"偶尔抛出图片分享"；
  // 关联平台只是意愿标记，绝不抓取第三方数据，占位图 caption 会明确标注。
  const photoPool: { caption: string; image: string }[] = photos.length ? photos : PLACEHOLDER_PHOTOS;
  const canSharePhoto = ctx.partner.questionnaire.sharePhotos !== false && (photos.length > 0 || linked);

  // 有照片 / 关联意愿且愿意分享时，用"照片 + 一句话"的形式主动分享日常
  if (canSharePhoto && Math.random() < (linked ? 0.8 : 0.55)) {
    const photo = pick(photoPool);
    const caption = photo.caption || '给你看看';
    return {
      parts: [stylize(prompt, style, false), stylize(caption, style, false)],
      kind: 'image',
      image: photo.image,
      caption,
      proactive: true,
    };
  }

  const parts = [stylize(prompt, style, false)];
  if (Math.random() < 0.5) parts.push(stylize(pick(['你今天怎么样', '在干嘛呀', '有空说说', '想听你讲两句']), style, false));
  return { parts, kind: 'text', proactive: true };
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
