import { NextResponse } from 'next/server';
import { buildState } from '@/lib/server';
import { getData, save } from '@/lib/store';
import type { CustomSticker, UserPhoto } from '@/lib/types';
import { uid } from '@/lib/util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_CHARS = 500_000;

interface AssetBody {
  userId?: string;
  /** 'sticker' | 'photo' | 'remove' */
  action?: string;
  image?: string;
  emoji?: string;
  label?: string;
  caption?: string;
  id?: string;
}

/** 用户上传图片生成自定义表情包 / 上传日常照片；数据只写本机 .data/db.json */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as AssetBody;
  const data = await getData();
  const user = data.users.find((item) => item.id === body.userId);
  if (!user) return NextResponse.json({ ok: false, error: '用户不存在' }, { status: 404 });

  user.stickers ??= [];
  user.photos ??= [];

  if (body.action === 'remove') {
    user.stickers = user.stickers.filter((item) => item.id !== body.id);
    user.photos = user.photos.filter((item) => item.id !== body.id);
    await save();
    return NextResponse.json({ ok: true, state: await buildState(user.id) });
  }

  const image = typeof body.image === 'string' ? body.image : '';
  if (image.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ ok: false, error: '图片太大，请选择更小的图片' }, { status: 413 });
  }

  if (body.action === 'sticker') {
    if (!image && !body.emoji) return NextResponse.json({ ok: false, error: '请选择图片或输入一个表情' }, { status: 400 });
    const sticker: CustomSticker = {
      id: uid('stk_'),
      label: (body.label ?? '自定义表情').slice(0, 20),
      image: image || undefined,
      emoji: image ? undefined : (body.emoji ?? '✨'),
      at: Date.now(),
    };
    user.stickers.push(sticker);
    await save();
    return NextResponse.json({ ok: true, sticker, state: await buildState(user.id) });
  }

  if (body.action === 'photo') {
    if (!image) return NextResponse.json({ ok: false, error: '请先选择图片' }, { status: 400 });
    const photo: UserPhoto = {
      id: uid('photo_'),
      caption: (body.caption ?? '随手拍的').slice(0, 60),
      image,
      at: Date.now(),
    };
    user.photos.push(photo);
    await save();
    return NextResponse.json({ ok: true, photo, state: await buildState(user.id) });
  }

  return NextResponse.json({ ok: false, error: '未知操作' }, { status: 400 });
}
