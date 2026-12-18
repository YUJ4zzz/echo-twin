import { NextResponse } from 'next/server';
import { calibrationReply } from '@/lib/ai/mock-engine';
import { calibrationStatus, detectScene, updateStyle } from '@/lib/persona';
import { getData, save } from '@/lib/store';
import type { CalibrationMessage } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FALLBACK_SAMPLES = [
  '今天下班好早，终于能歇一会儿了',
  '刚刚看到一只超胖的橘猫，笑死我了哈哈哈',
  '其实我觉得相处还是细节比较重要',
  '最近有点累，事情堆在一起有点喘不过气',
  '给你看看我今天的晚饭～还挺好吃的',
  '谢谢你还愿意听我说这些',
];

/**
 * 演示用：批量灌入风格样本并均匀铺到过去若干天，方便一个人快速跑通全流程。
 * 刻意走本地 mock 引擎，不消耗任何 LLM 调用。
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    userId?: string;
    samples?: string[];
    /** 真实聊天记录导入：不重复填充、不伪造多天时间跨度、不插入假回复 */
    exact?: boolean;
  };
  const data = await getData();
  const user = data.users.find((item) => item.id === body.userId);
  if (!user) return NextResponse.json({ ok: false, error: '用户不存在' }, { status: 404 });

  const cleaned = body.samples?.map((text) => text.trim()).filter(Boolean);
  const base = cleaned?.length ? cleaned : FALLBACK_SAMPLES;
  const target = body.exact ? base.length : Math.max(base.length, Math.min(data.config.calibrationMinMessages, 160));
  const texts: string[] = [];
  for (let i = 0; i < target; i += 1) texts.push(body.exact ? base[i] : base[i % base.length]);

  // 演示样本铺到过去若干天；导入的真实记录只按原顺序铺在最近两小时，不伪造聊天天数
  const span = body.exact ? 2 * 3_600_000 : (data.config.calibrationDays + 1) * 86_400_000;
  const start = Date.now() - span;
  const step = span / (texts.length + 1);

  texts.forEach((text, index) => {
    const at = Math.round(start + step * (index + 1));
    user.calibrationMessages.push({
      id: uid('c_'), role: 'user', content: text, kind: 'text', scene: detectScene(text), at,
    });
    user.style = updateStyle(user.style, text, 'text', at);
    if (!body.exact && index % 3 === 2) {
      const reply = calibrationReply(user, text, data.config);
      user.calibrationMessages.push({
        id: uid('c_'), role: 'ai', content: reply.parts[0] ?? '嗯嗯',
        kind: 'text', scene: detectScene(reply.parts[0] ?? ''), at: at + 1000,
      });
    }
  });

  await save();
  return NextResponse.json({
    ok: true,
    inserted: texts.length,
    status: calibrationStatus(user, data.config),
  });
}
