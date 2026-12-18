import { NextResponse } from 'next/server';
import { getData, save } from '@/lib/store';
import type { RuntimeConfig } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const data = await getData();
  return NextResponse.json({ ok: true, config: data.config });
}

/** 调试面板热改参数：校准阈值、好感度范围、雷点规则 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<RuntimeConfig>;
  const data = await getData();
  const config = data.config;

  const intFields = [
    'calibrationDays',
    'calibrationMinMessages',
    'calibrationMinScenes',
    'affinityStart',
    'affinityMax',
    'semanticWeight',
    'replyDelayMs',
    'composeWaitMs',
    'proactiveIntervalMs',
  ] as const;
  for (const field of intFields) {
    const value = body[field];
    if (typeof value === 'number' && Number.isFinite(value)) {
      (config[field] as number) = Math.max(0, Math.round(value));
    }
  }
  if (typeof body.calibrationConfidence === 'number' && Number.isFinite(body.calibrationConfidence)) {
    config.calibrationConfidence = Math.max(0, Math.min(1, body.calibrationConfidence));
  }
  if (Array.isArray(body.triggerRules)) {
    config.triggerRules = body.triggerRules.map((rule) => ({
      ...rule,
      keywords: Array.isArray(rule.keywords) ? rule.keywords : [],
      delta: Number(rule.delta) || 0,
    }));
  }

  await save();
  return NextResponse.json({ ok: true, config });
}
