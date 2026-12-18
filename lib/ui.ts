import { STICKER_GROUPS } from './config';
import type { StateResponse } from './api-types';

export { STICKER_GROUPS };

export type View = 'onboarding' | 'calibration' | 'matching' | 'chat' | 'debug';

export interface CommonProps {
  state: StateResponse;
  refresh: (userId?: string | null) => Promise<StateResponse>;
  notify: (message: string) => void;
  go: (view: View) => void;
}

export const STICKERS = ['🥺', '😭', '🤗', '😾', '🐱', '✨', '🍜', '🌙', '💤', '🫶', '🎧', '🧋', '😂', '🥰', '🍀'];
export const AVATARS = ['🙂', '🌙', '🎧', '🐱', '🍀', '🌊', '☕', '🧸', '🪐', '🎈'];
export const INTERESTS = ['音乐', '电影', '游戏', '美食', '猫', '狗', '旅行', '拍照', '运动', '读书', '咖啡', '奶茶', '动漫', '代码', '设计', '追剧', '做饭', '夜跑'];
export const LANGUAGES = ['中文', '英语', '日语', '韩语', '粤语', '四川话', '其他方言'];
export const GENDERS = [
  { value: 'male', label: '男' },
  { value: 'female', label: '女' },
  { value: 'other', label: '其他 / 不便说' },
];
export const EXPECTED = [
  { value: 'male', label: '男生' },
  { value: 'female', label: '女生' },
  { value: 'any', label: '不限' },
];
export const COMPANION = [
  { value: 'gentle', label: '温和慢热' },
  { value: 'chatty', label: '话多热闹' },
  { value: 'quiet', label: '安静陪伴' },
  { value: 'humorous', label: '幽默逗趣' },
];
export const HOURS = [
  { value: 'morning', label: '早鸟型' },
  { value: 'afternoon', label: '白天在线' },
  { value: 'night', label: '夜猫子' },
  { value: 'anytime', label: '随时都在' },
];

export const timeLabel = (at: number): string =>
  new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

export const dateLabel = (at: number): string =>
  new Date(at).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });

export const pct = (value: number): number => Math.round(value * 100);

export const SOCIAL_PLATFORMS = ['Instagram', '小红书', '微博', '朋友圈', '其他平台'];
export const SAMPLE_QUESTIONS = [
  '理想中的陪伴是什么样',
  '周末一般怎么过',
  '希望对方怎么接住我的情绪',
  '最近最想和人聊的一件事',
];

/** 浏览器端把上传图片压成小尺寸 data URL，避免本地 db.json 被撑爆 */
export function compressImage(file: File, maxSide = 360, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('浏览器不支持图片压缩'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
