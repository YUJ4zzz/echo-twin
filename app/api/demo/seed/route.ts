import { NextResponse } from 'next/server';
import { DEMO_COUNT, makeDemoUser } from '@/lib/demo';
import { buildState } from '@/lib/server';
import { getData, save } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 生成带预置风格画像的演示用户，方便一个人跑通"匹配→分身聊天"全流程 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { userId?: string; all?: boolean };
  const data = await getData();
  const existing = data.users.filter((user) => user.isDemo).length;
  const target = body.all ? DEMO_COUNT : Math.min(existing + 1, DEMO_COUNT);
  const created = [];
  for (let i = existing; i < target; i += 1) {
    const demo = makeDemoUser(i);
    data.users.push(demo);
    created.push({ id: demo.id, nickname: demo.nickname, avatar: demo.avatar });
  }
  await save();
  return NextResponse.json({ ok: true, created, state: await buildState(body.userId) });
}
