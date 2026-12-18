import { NextResponse } from 'next/server';
import { generateProactive } from '@/lib/ai';
import { toneFromAffinity } from '@/lib/affinity';
import { affinityOf, partnerIdOf } from '@/lib/server';
import { getData, save } from '@/lib/store';
import type { ChatMessage } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 分身主动找话题 / 分享日常与照片，由前端在用户安静一段时间后触发 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { userId?: string; pairId?: string; force?: boolean };
  const data = await getData();
  const pair = data.pairs.find(
    (item) => item.id === body.pairId && (item.userA === body.userId || item.userB === body.userId),
  );
  if (!pair) return NextResponse.json({ ok: false, error: '会话不存在' }, { status: 404 });
  const user = data.users.find((item) => item.id === body.userId);
  const partner = data.users.find((item) => item.id === partnerIdOf(pair, body.userId!));
  if (!user || !partner) return NextResponse.json({ ok: false, error: '用户资料缺失' }, { status: 404 });

  if (partner.questionnaire.allowProactive === false) {
    return NextResponse.json({ ok: false, skipped: '对方未开启主动找话题' });
  }

  // 节流：距上一条主动消息太近就不发，避免刷屏
  const lastProactive = data.messages
    .filter((item) => item.pairId === pair.id && item.proactive)
    .at(-1)?.at ?? 0;
  if (!body.force && Date.now() - lastProactive < Math.max(10_000, data.config.proactiveIntervalMs / 2)) {
    return NextResponse.json({ ok: false, skipped: '刚聊过，稍后再主动' });
  }

  const affinity = affinityOf(pair, partner.id);
  const reply = await generateProactive({
    partner,
    tone: 'neutral',
    affinityTone: toneFromAffinity(affinity),
    affinity,
    lastText: '',
    lastKind: 'text',
  });
  const at = Date.now();
  const messages: ChatMessage[] = reply.parts
    .filter((part) => part.trim())
    .map((part, index) => ({
      id: uid('m_'),
      pairId: pair.id,
      from: partner.id,
      fromTwin: true,
      content: part,
      kind: 'text',
      proactive: true,
      at: at + index * 400,
    }));
  if (reply.image || (reply.kind === 'sticker' && reply.sticker)) {
    messages.push({
      id: uid('m_'),
      pairId: pair.id,
      from: partner.id,
      fromTwin: true,
      content: reply.caption ?? '[图片]',
      kind: reply.image ? 'image' : 'sticker',
      sticker: reply.image ? undefined : reply.sticker,
      image: reply.image,
      caption: reply.caption,
      proactive: true,
      at: at + messages.length * 400,
    });
  }
  if (!messages.length) return NextResponse.json({ ok: false, skipped: '这次没生成主动消息' });

  partner.lastProactiveAt = at;
  data.messages.push(...messages);
  await save();
  return NextResponse.json({ ok: true, messages, engine: reply.engine, fallbackReason: reply.fallbackReason });
}
