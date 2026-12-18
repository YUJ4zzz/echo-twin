import { NextResponse } from 'next/server';
import { emptyStyle } from '@/lib/persona';
import { buildState } from '@/lib/server';
import { getData, save } from '@/lib/store';
import type { Questionnaire } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ProfileBody {
  nickname?: string;
  avatar?: string;
  consentDisclosed?: boolean;
  questionnaire?: Partial<Questionnaire>;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as ProfileBody;
  const nickname = (body.nickname ?? '').trim();
  if (!nickname) return NextResponse.json({ ok: false, error: '请填写昵称' }, { status: 400 });

  const q = body.questionnaire ?? {};
  const questionnaire: Questionnaire = {
    gender: q.gender || 'other',
    hometown: q.hometown || '',
    city: q.city || '',
    languages: q.languages?.length ? q.languages : ['中文'],
    expectedGenders: q.expectedGenders?.length ? q.expectedGenders : ['any'],
    age: Number(q.age) || 24,
    interests: q.interests ?? [],
    companionStyle: q.companionStyle ?? 'gentle',
    activeHours: q.activeHours ?? 'night',
    bio: q.bio ?? '',
    dealBreakers: q.dealBreakers ?? [],
    customTags: q.customTags ?? [],
    customAnswers: (q.customAnswers ?? []).map((item, index) => ({
      id: item.id || `ca_${index}`,
      question: (item.question ?? '').slice(0, 80),
      answer: (item.answer ?? '').slice(0, 300),
    })),
    socialLinks: q.socialLinks ?? [],
    sharePhotos: Boolean(q.sharePhotos),
    allowProactive: q.allowProactive !== false,
  };

  const data = await getData();
  let user = data.users.find((item) => !item.isDemo && item.nickname === nickname);
  if (!user) {
    user = {
      id: uid('u_'),
      nickname,
      avatar: body.avatar || '🙂',
      createdAt: Date.now(),
      questionnaire,
      style: emptyStyle(),
      calibrationMessages: [],
      consentDisclosed: Boolean(body.consentDisclosed),
      stickers: [],
      photos: [],
    };
    data.users.push(user);
    await save();
  } else {
    // 重填问卷时更新资料，方便调试自定义内容与图片素材
    user.questionnaire = questionnaire;
    if (body.avatar) user.avatar = body.avatar;
    if (body.consentDisclosed) user.consentDisclosed = true;
    await save();
  }

  return NextResponse.json({ ok: true, userId: user.id, state: await buildState(user.id) });
}
