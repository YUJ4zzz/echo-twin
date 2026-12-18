import type { TriggerRule } from './types';
import { clamp } from './util';

export interface TriggerHit {
  delta: number;
  tone: string;
  hits: TriggerRule[];
}

/** 一条消息可能命中多条规则；取权重最大的一条作为主语气，累加好感度变化 */
export function evaluateTriggers(text: string, rules: TriggerRule[]): TriggerHit {
  const hits = rules.filter(
    (rule) => rule.enabled && rule.keywords.some((keyword) => keyword.length > 0 && text.includes(keyword)),
  );
  const delta = hits.reduce((sum, rule) => sum + rule.delta, 0);
  const main =
    [...hits].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0]?.tone ?? 'neutral';
  return { delta, tone: main, hits };
}

export function applyAffinity(current: number, delta: number, max = 100): number {
  return clamp(Math.round((current + delta) * 10) / 10, 0, max);
}

export function affinityLabel(value: number): string {
  if (value >= 85) return '心动';
  if (value >= 70) return '亲近';
  if (value >= 55) return '熟悉';
  if (value >= 35) return '试探';
  if (value >= 18) return '疏离';
  return '冻结';
}

/** 好感度影响分身回复的温度，用来体现"聊到雷点会有反应" */
export function toneFromAffinity(affinity: number): string {
  if (affinity >= 80) return 'affectionate';
  if (affinity >= 60) return 'warm';
  if (affinity >= 40) return 'neutral';
  if (affinity >= 20) return 'guarded';
  return 'cold';
}
