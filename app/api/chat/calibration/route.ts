import { NextResponse } from 'next/server';
import { generateCalibration } from '@/lib/ai';
import { calibrationStatus, detectScene, updateStyle } from '@/lib/persona';
import { getData, save } from '@/lib/store';
import type { CalibrationMessage, MessageKind } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CalibrationBody {
  userId?: string;
  text?: string;
  kind?: MessageKind;
  image?: string;
  caption?: string;
  /** 用用户自己的口吻回话，而不是引导助手腔 */
  mirror?: boolean;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as CalibrationBody;
  const text = (body.text ?? '').trim();
  const kind: MessageKind = body.kind ?? 'text';
  const content = text || body.caption || '[图片]';
  if (!text && !body.image) return NextResponse.json({ ok: false, error: '消息不能为空' }, { status: 400 });

  const data = await getData();
  const user = data.users.find((item) => item.id === body.userId);
  if (!user) return NextResponse.json({ ok: false, error: '用户不存在，请先填写资料' }, { status: 404 });

  const at = Date.now();
  const userMessage: CalibrationMessage = {
    id: uid('c_'),
    role: 'user',
    content,
    kind,
    scene: detectScene(content),
    image: body.image,
    caption: body.caption,
    at,
  };
  user.calibrationMessages.push(userMessage);
  user.style = updateStyle(user.style, content, kind, at);

  const reply = await generateCalibration(user, content, data.config, Boolean(body.mirror));
  const aiMessages: CalibrationMessage[] = reply.parts.map((part, index) => ({
    id: uid('c_'),
    role: 'ai',
    content: part,
    kind: 'text',
    scene: detectScene(part),
    at: at + 300 + index * 400,
  }));
  if (reply.sticker) {
    aiMessages.push({
      id: uid('c_'),
      role: 'ai',
      content: reply.sticker,
      kind: 'sticker',
      scene: 'other',
      at: at + 300 + aiMessages.length * 400,
    });
  }
  user.calibrationMessages.push(...aiMessages);
  await save();

  return NextResponse.json({
    ok: true,
    user,
    messages: [userMessage, ...aiMessages],
    calibrationMessages: user.calibrationMessages,
    status: calibrationStatus(user, data.config),
    engine: reply.engine,
    fallbackReason: reply.fallbackReason,
  });
}
