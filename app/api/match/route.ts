import { NextResponse } from 'next/server';
import { generateOpening } from '@/lib/ai';
import { makeDemoUser } from '@/lib/demo';
import { createPair, findBestMatch } from '@/lib/matching';
import { calibrationStatus } from '@/lib/persona';
import { buildState } from '@/lib/server';
import { getData, save } from '@/lib/store';
import type { ChatMessage } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { userId?: string; force?: boolean };
  const data = await getData();
  const user = data.users.find((item) => item.id === body.userId);
  if (!user) return NextResponse.json({ ok: false, error: '用户不存在' }, { status: 404 });

  const status = calibrationStatus(user, data.config);
  // force 是给调试用的显式跳过：不受天数/样本/场景阈值约束，方便直接进匹配与聊天界面
  if (!status.ready && !body.force) {
    return NextResponse.json(
      { ok: false, error: '风格校准尚未完成，还需要多聊几天（调试面板可直接跳过）', status },
      { status: 403 },
    );
  }
  const existing = data.pairs.find(
    (pair) => pair.status === 'active' && (pair.userA === user.id || pair.userB === user.id),
  );
  if (existing) {
    return NextResponse.json({ ok: true, alreadyMatched: true, state: await buildState(user.id) });
  }

  let candidate = findBestMatch(user, data.users, data.pairs, data.config.semanticWeight);
  if (!candidate) {
    // 单人体验兜底：自动补一位带画像的演示用户
    const demoCount = data.users.filter((item) => item.isDemo).length;
    const demo = makeDemoUser(demoCount);
    data.users.push(demo);
    candidate = findBestMatch(user, data.users, data.pairs, data.config.semanticWeight);
  }
  if (!candidate) return NextResponse.json({ ok: false, error: '暂时没有可匹配的人' }, { status: 409 });

  const pair = createPair(user, candidate, data.config.affinityStart);
  data.pairs.push(pair);

  const opening = await generateOpening(candidate.user, pair.reasons);
  const at = Date.now();
  const messages: ChatMessage[] = opening.parts.map((part, index) => ({
    id: uid('m_'),
    pairId: pair.id,
    from: candidate.user.id,
    fromTwin: true,
    content: part,
    kind: 'text',
    at: at + index * 500,
  }));
  if (opening.sticker) {
    messages.push({
      id: uid('m_'),
      pairId: pair.id,
      from: candidate.user.id,
      fromTwin: true,
      content: opening.sticker,
      kind: 'sticker',
      sticker: opening.sticker,
      at: at + messages.length * 500,
    });
  }
  data.messages.push(...messages);
  await save();

  return NextResponse.json({
    ok: true,
    pair,
    partner: { ...candidate.user, calibrationMessages: [] },
    reasons: pair.reasons,
    score: pair.score,
    messages,
    engine: opening.engine,
    state: await buildState(user.id),
  });
}
