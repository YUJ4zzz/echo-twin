import type { RuntimeConfig, TriggerRule } from './types';

/** 雷点与好感度规则：关键词命中即触发，参数可在调试面板热改 */
export const DEFAULT_TRIGGER_RULES: TriggerRule[] = [
  {
    id: 'warmth',
    name: '关心与共情',
    keywords: ['辛苦', '谢谢', '抱抱', '没事吧', '早点睡', '加油', '想你', '注意身体', '别累', '陪你'],
    delta: 6,
    tone: 'warm',
    enabled: true,
  },
  {
    id: 'sharing',
    name: '主动分享',
    keywords: ['今天', '给你看', '分享', '刚刚', '照片', '视频', '发现', '听到一首', '路过'],
    delta: 4,
    tone: 'engaged',
    enabled: true,
  },
  {
    id: 'rude',
    name: '冒犯与催促',
    keywords: ['烦死了', '闭嘴', '滚', '无聊', '别烦', '敷衍', '懒得说', '有完没完'],
    delta: -8,
    tone: 'cold',
    enabled: true,
  },
  {
    id: 'cold',
    name: '冷淡应付',
    keywords: ['嗯', '哦', '随便', '都行', '无所谓', '不聊了'],
    delta: -2,
    tone: 'flat',
    enabled: true,
  },
  {
    id: 'boundary',
    name: '触碰边界',
    keywords: ['不想聊', '别问', '隐私', '不舒服', '适可而止'],
    delta: -5,
    tone: 'respect',
    enabled: true,
  },
];

const envInt = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function buildDefaultConfig(): RuntimeConfig {
  return {
    calibrationDays: envInt('CALIBRATION_DAYS', 7),
    calibrationMinMessages: envInt('CALIBRATION_MIN_MESSAGES', 150),
    calibrationMinScenes: envInt('CALIBRATION_MIN_SCENES', 3),
    calibrationConfidence: Number.parseFloat(process.env.CALIBRATION_CONFIDENCE ?? '0.75') || 0.75,
    affinityStart: envInt('AFFINITY_START', 50),
    affinityMax: envInt('AFFINITY_MAX', 100),
    semanticWeight: envInt('SEMANTIC_WEIGHT', 6),
    replyDelayMs: envInt('REPLY_DELAY_MS', 2000),
    composeWaitMs: envInt('COMPOSE_WAIT_MS', 1600),
    proactiveIntervalMs: envInt('PROACTIVE_INTERVAL_MS', 45000),
    triggerRules: DEFAULT_TRIGGER_RULES.map((rule) => ({ ...rule, keywords: [...rule.keywords] })),
  };
}

export const SCENE_LABELS: Record<string, string> = {
  daily: '日常闲聊',
  low: '情绪低谷',
  share: '分享喜悦',
  debate: '观点交流',
  other: '其他',
};

/** 内置表情包按场景分组，前端面板分组展示，也用于分身按画像挑贴纸 */
export const STICKER_GROUPS: { name: string; items: string[] }[] = [
  { name: '日常', items: ['🙂', '😌', '🤔', '😶', '🫠', '😪', '🥱', '🤗', '🫶', '👋', '✨', '🌙'] },
  { name: '开心', items: ['😂', '🥰', '😆', '🤭', '🎉', '🍀', '🫶', '😎', '🥳', '💃'] },
  { name: '委屈', items: ['🥺', '😭', '😿', '💔', '😞', '🥲', '🫥', '😣'] },
  { name: '猫狗', items: ['🐱', '🐶', '🐾', '😾', '🐰', '🐻', '🦊', '🐼'] },
  { name: '吃喝', items: ['🍜', '🧋', '☕', '🍰', '🍚', '🍉', '🍺', '🍿'] },
  { name: '陪伴', items: ['💤', '🎧', '🧸', '📷', '🌊', '☔', '📚', '🪐', '🎈'] },
];
export const STICKER_PACK = STICKER_GROUPS.flatMap((group) => group.items);

/**
 * 本地生成的"日常照片"占位图：仅在用户勾选了愿意关联社交平台、但还没上传自己的照片时使用，
 * 用来演示"分身偶尔抛出图片分享"的交互。不会抓取任何第三方平台数据，caption 会明确标注占位。
 */
const placeholderSvg = (bg: string, accent: string): string =>
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240">` +
      `<rect width="320" height="240" fill="${bg}"/>` +
      `<circle cx="238" cy="66" r="32" fill="${accent}"/>` +
      `<path d="M0 206 L86 132 L158 182 L232 124 L320 194 L320 240 L0 240 Z" fill="${accent}" opacity="0.6"/>` +
      `</svg>`,
  );

export const PLACEHOLDER_PHOTOS: { caption: string; image: string }[] = [
  { caption: '[原型占位图] 刚刷到这一幕，给你看看', image: placeholderSvg('#dbe7f3', '#8fb3d9') },
  { caption: '[原型占位图] 今天路过拍的，随手分享', image: placeholderSvg('#f3e4db', '#d9a88f') },
  { caption: '[原型占位图] 这种天气看着就很舒服', image: placeholderSvg('#e0efe6', '#8fc7a8') },
];
export const EMOJI_POOL = ['😂', '🥰', '😭', '🥺', '✨', '🫠', '🤔', '😴', '🫶', '🍀', '🫠', '🥲', '🤭', '😌'];
