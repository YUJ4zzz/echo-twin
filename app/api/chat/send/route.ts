import { NextResponse } from 'next/server';
import { generateTwin } from '@/lib/ai';
import { applyAffinity, evaluateTriggers, toneFromAffinity } from '@/lib/affinity';
import { affinityOf, partnerIdOf, setAffinity } from '@/lib/server';
import { getData, save } from '@/lib/store';
import type { ChatMessage, MessageKind } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SendBody {
  userId?: string;
  pairId?: string;
  text?: string;
  kind?: MessageKind;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as SendBody;
  const text = (body.text ?? '').trim();
  const kind: MessageKind = body.kind ?? 'text';
  if (!text) return NextResponse.json({ ok: false, error: '消息不能为空' }, { status: 400 });

  const data = await getData();
  const pair = data.pairs.find(
    (item) => item.id === body.pairId && (item.userA === body.userId || item.userB === body.userId),
  );
  if (!pair) return NextResponse.json({ ok: false, error: '会话不存在' }, { status: 404 });
  const user = data.users.find((item) => item.id === body.userId);
  const partner = data.users.find((item) => item.id === partnerIdOf(pair, body.userId!));
  if (!user || !partner) return NextResponse.json({ ok: false, error: '用户资料缺失' }, { status: 404 });

  const at = Date.now();
  const userMessage: ChatMessage = {
    id: uid('m_'),
    pairId: pair.id,
    from: user.id,
    fromTwin: false,
    content: text,
    kind,
    sticker: kind === 'sticker' ? text : undefined,
    at,
  };

  // 雷点 / 共情关键词 → 好感度变化 → 影响分身语气
  const hit = evaluateTriggers(text, data.config.triggerRules);
  const affinity = applyAffinity(affinityOf(pair, user.id), hit.delta, data.config.affinityMax);
  setAffinity(pair, user.id, affinity);
  userMessage.affinityDelta = hit.delta;
  userMessage.triggeredRule = hit.hits[0]?.name;
  data.messages.push(userMessage);

  const reply = await generateTwin({
    partner,
    tone: hit.tone,
    affinityTone: toneFromAffinity(affinity),
    affinity,
    lastText: text,
    lastKind: kind,
  });
  const twinMessages: ChatMessage[] = reply.parts.map((part, index) => ({
    id: uid('m_'),
    pairId: pair.id,
    from: partner.id,
    fromTwin: true,
    content: part,
    kind: 'text',
    at: at + 700 + index * 600,
  }));
  if (reply.sticker) {
    twinMessages.push({
      id: uid('m_'),
      pairId: pair.id,
      from: partner.id,
      fromTwin: true,
      content: reply.sticker,
      kind: 'sticker',
      sticker: reply.sticker,
      at: at + 700 + twinMessages.length * 600,
    });
  }
  data.messages.push(...twinMessages);

  // 双向分身：己方画像也在"对面"回话，仅返回给调试面板观察，不写进本会话
  const mirrorReply = await generateTwin({
    partner: user,
    tone: 'neutral',
    affinityTone: toneFromAffinity(affinityOf(pair, partner.id)),
    affinity: affinityOf(pair, partner.id),
    lastText: reply.parts[0] ?? text,
    lastKind: 'text',
  });
  const mirror = mirrorReply.parts.map((part) => ({
    id: uid('mirror_'),
    pairId: pair.id,
    from: user.id,
    fromTwin: true,
    content: part,
    kind: 'text' as MessageKind,
    at: at + 900,
  }));

  await save();
  return NextResponse.json({
    ok: true,
    messages: [userMessage, ...twinMessages],
    mirror,
    affinity,
    trigger: { name: hit.hits[0]?.name ?? '', delta: hit.delta, tone: hit.tone },
    engine: reply.engine,
    fallbackReason: reply.fallbackReason,
  });
}
