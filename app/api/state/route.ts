import { NextResponse } from 'next/server';
import { buildState } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = new URL(req.url).searchParams.get('userId');
  return NextResponse.json(await buildState(userId));
}
