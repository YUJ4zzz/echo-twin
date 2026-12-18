export type SceneTag = 'daily' | 'low' | 'share' | 'debate' | 'other';
export type MessageKind = 'text' | 'sticker' | 'image' | 'video' | 'voice';
export type CompanionStyle = 'gentle' | 'chatty' | 'quiet' | 'humorous';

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
  affinityStart: number;
  affinityMax: number;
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
  };
}
