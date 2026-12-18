export type SceneTag = 'daily' | 'low' | 'share' | 'debate' | 'other';
export type MessageKind = 'text' | 'sticker' | 'image' | 'video' | 'voice';
export type CompanionStyle = 'gentle' | 'chatty' | 'quiet' | 'humorous';

/** 用户自己加的开放题：不参与硬偏好打分，只做低权重语义相似匹配 */
export interface CustomAnswer {
  id: string;
  question: string;
  answer: string;
}

export interface CustomSticker {
  id: string;
  label: string;
  /** 压缩后的 data URL；没有图片时退化为 emoji 文本 */
  image?: string;
  emoji?: string;
  at: number;
}

export interface UserPhoto {
  id: string;
  caption: string;
  /** 压缩后的 data URL */
  image: string;
  at: number;
}

export interface Questionnaire {
  gender: string;
  hometown: string;
  city: string;
  languages: string[];
  expectedGenders: string[];
  age: number;
  interests: string[];
  companionStyle: CompanionStyle;
  activeHours: string;
  bio: string;
  dealBreakers: string[];
  /** 自定义标签：自己写词，走低权重语义匹配 */
  customTags: string[];
  /** 自定义开放问答：题目与答案都由用户填写 */
  customAnswers: CustomAnswer[];
  /** 愿意关联的社交平台（仅意愿标记，原型不会真的抓取任何平台数据） */
  socialLinks: string[];
  /** 是否愿意让分身把 TA 的照片分享给你 */
  sharePhotos: boolean;
  /** 是否允许分身主动找话题 / 主动发消息 */
  allowProactive: boolean;
}

export interface StyleProfile {
  messageCount: number;
  firstMessageAt: number;
  lastMessageAt: number;
  avgLength: number;
  emojiRate: number;
  emojis: string[];
  stickers: string[];
  particles: string[];
  punctuation: Record<string, number>;
  sentenceStyle: 'short' | 'balanced' | 'long';
  warmth: number;
  playfulness: number;
  scenes: Record<SceneTag, number>;
  topics: Record<string, number>;
  vocabulary: string[];
  confidence: number;
}

export interface CalibrationMessage {
  id: string;
  role: 'user' | 'ai';
  content: string;
  kind: MessageKind;
  scene: SceneTag;
  at: number;
  /** 校准期也能发图片 / 自定义表情包，作为风格样本 */
  image?: string;
  caption?: string;
}

export interface User {
  id: string;
  nickname: string;
  avatar: string;
  createdAt: number;
  questionnaire: Questionnaire;
  style: StyleProfile;
  calibrationMessages: CalibrationMessage[];
  isDemo?: boolean;
  consentDisclosed: boolean;
  /** 用户上传、可生成自定义表情包的图片 */
  stickers: CustomSticker[];
  /** 用户上传、分身可主动分享的日常照片 */
  photos: UserPhoto[];
  /** 上一次主动发起话题的时间，用于节流 */
  lastProactiveAt?: number;
}

export interface ChatMessage {
  id: string;
  pairId: string;
  /** 该消息在界面上归属的用户；AI 分身代发时等于被模拟者的 id */
  from: string;
  fromTwin: boolean;
  content: string;
  kind: MessageKind;
  sticker?: string;
  /** 图片 / 自定义表情 / 分享的照片（压缩后的 data URL） */
  image?: string;
  caption?: string;
  /** 由分身主动发起，而非回复用户 */
  proactive?: boolean;
  at: number;
  affinityDelta?: number;
  triggeredRule?: string;
}

export interface Pair {
  id: string;
  userA: string;
  userB: string;
  score: number;
  reasons: string[];
  createdAt: number;
  affinityAB: number;
  affinityBA: number;
  status: 'active' | 'paused';
}

export interface TriggerRule {
  id: string;
  name: string;
  keywords: string[];
  delta: number;
  tone: string;
  enabled: boolean;
}

export interface RuntimeConfig {
  calibrationDays: number;
  calibrationMinMessages: number;
  calibrationMinScenes: number;
  /** 画像置信度达标时可代替"天数"解锁匹配：模仿风格看样本密度而非日历 */
  calibrationConfidence: number;
  affinityStart: number;
  affinityMax: number;
  /** 自定义内容的语义匹配最高加分（低权重） */
  semanticWeight: number;
  /** 分身"打字"基础延迟，毫秒；实际按回复字数浮动 */
  replyDelayMs: number;
  /** 用户连续说话时等待的停顿，毫秒；停顿后才回复，避免打断 */
  composeWaitMs: number;
  /** 分身主动找话题的间隔，毫秒 */
  proactiveIntervalMs: number;
  triggerRules: TriggerRule[];
}

export interface AppData {
  users: User[];
  pairs: Pair[];
  messages: ChatMessage[];
  config: RuntimeConfig;
}

export interface MatchResult {
  pair: Pair;
  partner: User;
  score: number;
  reasons: string[];
}

export interface CalibrationStatus {
  ready: boolean;
  messageCount: number;
  daysElapsed: number;
  scenesCovered: number;
  confidence: number;
  requirements: {
    days: { current: number; required: number; met: boolean };
    messages: { current: number; required: number; met: boolean };
    scenes: { current: number; required: number; met: boolean };
    confidence: { current: number; required: number; met: boolean };
  };
  /** 是否由置信度替代天数解锁，便于界面说明 */
  confidenceShortcut?: boolean;
}
