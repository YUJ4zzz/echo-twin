import { NextResponse } from 'next/server';
import { resetData } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 清空本地演示数据（不会删除任何代码文件） */
export async function POST() {
  await resetData();
  return NextResponse.json({ ok: true });
}
