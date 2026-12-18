import { NextResponse } from 'next/server';
import { generateTwin } from '@/lib/ai';
import { applyAffinity, evaluateTriggers, toneFromAffinity } from '@/lib/affinity';
import { understand } from '@/lib/ai/understanding';
import { affinityOf, partnerIdOf, setAffinity } from '@/lib/server';
import { getData, save } from '@/lib/store';
import type { ChatMessage, MessageKind } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface BatchItem {
  text?: string;
  kind?: MessageKind;
  image?: string;
  caption?: string;
}

interface SendBody {
  userId?: string;
  pairId?: string;
  text?: string;
  kind?: MessageKind;
  image?: string;
  caption?: string;
  /** 前端"等用户说完"缓冲后一次送来的多条连续消息 */
  batch?: BatchItem[];
}

const MAX_IMAGE_CHARS = 500_000;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as SendBody;
  const kind: MessageKind = body.kind ?? 'text';
  const items: BatchItem[] = body.batch?.length
    ? body.batch
    : [{ text: body.text ?? '', kind, image: body.image, caption: body.caption }];
  const clean = items
    .map((item) => ({
      text: (item.text ?? '').trim(),
      kind: item.kind ?? 'text',
      image: typeof item.image === 'string' && item.image.length <= MAX_IMAGE_CHARS ? item.image : undefined,
      caption: item.caption,
    }))
    .filter((item) => item.text || item.image);
  if (!clean.length) return NextResponse.json({ ok: false, error: '消息不能为空' }, { status: 400 });

  const data = await getData();
  const pair = data.pairs.find(
    (item) => item.id === body.pairId && (item.userA === body.userId || item.userB === body.userId),
  );
  if (!pair) return NextResponse.json({ ok: false, error: '会话不存在' }, { status: 404 });
  const user = data.users.find((item) => item.id === body.userId);
  const partner = data.users.find((item) => item.id === partnerIdOf(pair, body.userId!));
  if (!user || !partner) return NextResponse.json({ ok: false, error: '用户资料缺失' }, { status: 404 });

  const at = Date.now();
  // 用户连续发来的每一条都入库展示，但只整体理解一次、只回一次，避免"话没说完就回复"
  const userMessages: ChatMessage[] = clean.map((item, index) => ({
    id: uid('m_'),
    pairId: pair.id,
    from: user.id,
    fromTwin: false,
    content: item.text || (item.kind === 'image' ? '[图片]' : '[表情包]'),
    kind: item.kind,
    sticker: item.kind === 'sticker' ? item.text : undefined,
    image: item.image,
    caption: item.caption,
    at: at + index,
  }));

  const mergedText = clean.map((item) => item.text).filter(Boolean).join(' ');
  const pastUserTexts = data.messages
    .filter((message) => message.pairId === pair.id && message.from === user.id && !message.fromTwin)
    .slice(-8)
    .map((message) => message.content);
  const insight = understand(pastUserTexts, mergedText || clean.at(-1)?.text || '');

  const hit = evaluateTriggers(mergedText, data.config.triggerRules);
  const affinity = applyAffinity(affinityOf(pair, user.id), hit.delta, data.config.affinityMax);
  setAffinity(pair, user.id, affinity);
  userMessages.at(-1)!.affinityDelta = hit.delta;
  userMessages.at(-1)!.triggeredRule = hit.hits[0]?.name;
  data.messages.push(...userMessages);

  const reply = await generateTwin(
    {
      partner,
      tone: hit.tone,
      affinityTone: toneFromAffinity(affinity),
      affinity,
      lastText: mergedText || clean.at(-1)?.text || '',
      lastKind: clean.at(-1)?.kind ?? 'text',
      history: [...pastUserTexts, ...clean.map((item) => item.text).filter(Boolean)],
    },
    insight,
  );

  const twinMessages: ChatMessage[] = reply.parts
    .filter((part) => part.trim())
    .map((part, index) => ({
      id: uid('m_'),
      pairId: pair.id,
      from: partner.id,
      fromTwin: true,
      content: part,
      kind: 'text',
      at: at + 100 + index * 400,
    }));
  if (reply.image || reply.sticker) {
    const isSticker = reply.kind === 'sticker' && !reply.image;
    twinMessages.push({
      id: uid('m_'),
      pairId: pair.id,
      from: partner.id,
      fromTwin: true,
      content: isSticker ? (reply.sticker ?? '') : (reply.caption ?? '[图片]'),
      kind: isSticker ? 'sticker' : 'image',
      sticker: isSticker ? (reply.sticker ?? '') : undefined,
      image: reply.image,
      caption: reply.caption,
      proactive: reply.proactive,
      at: at + 100 + twinMessages.length * 400,
    });
  }
  data.messages.push(...twinMessages);

  // 双向分身：己方画像也在"对面"回话，仅返回给调试面板观察，不写进本会话
  const mirrorReply = await generateTwin({
    partner: user,
    tone: 'neutral',
    affinityTone: toneFromAffinity(affinityOf(pair, partner.id)),
    affinity: affinityOf(pair, partner.id),
    lastText: reply.parts[0] ?? mergedText,
    lastKind: 'text',
    history: [mergedText],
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
    messages: [...userMessages, ...twinMessages],
    mirror,
    affinity,
    trigger: { name: hit.hits[0]?.name ?? '', delta: hit.delta, tone: hit.tone },
    insight: insight.description,
    waited: userMessages.length,
    engine: reply.engine,
    fallbackReason: reply.fallbackReason,
  });
}
