'use client';

import { useState } from 'react';
import { post } from '@/lib/client';
import type { StateResponse } from '@/lib/api-types';
import type { UserPhoto } from '@/lib/types';
import {
  AVATARS, COMPANION, EXPECTED, GENDERS, HOURS, INTERESTS, LANGUAGES,
  SAMPLE_QUESTIONS, SOCIAL_PLATFORMS, compressImage, type CommonProps,
} from '@/lib/ui';

const toggle = (arr: string[], value: string): string[] =>
  arr.includes(value) ? arr.filter((item) => item !== value) : [...arr, value];

export default function Onboarding({ state, refresh, notify, go }: CommonProps) {
  const existing = state.user;
  const [step, setStep] = useState(1);
  const [consent, setConsent] = useState(Boolean(existing?.consentDisclosed));
  const [busy, setBusy] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [photoFiles, setPhotoFiles] = useState<UserPhoto[]>([]);
  const [form, setForm] = useState<{
    nickname: string; avatar: string; gender: string; age: string; hometown: string; city: string;
    languages: string[]; expectedGenders: string[]; interests: string[];
    companionStyle: string; activeHours: string; bio: string; dealBreakers: string;
    customTags: string[]; customAnswers: { question: string; answer: string }[];
    socialLinks: string[]; sharePhotos: boolean; allowProactive: boolean;
  }>({
    nickname: existing?.nickname ?? '',
    avatar: existing?.avatar ?? '🙂',
    gender: existing?.questionnaire.gender ?? 'other',
    age: String(existing?.questionnaire.age ?? 24),
    hometown: existing?.questionnaire.hometown ?? '',
    city: existing?.questionnaire.city ?? '',
    languages: existing?.questionnaire.languages ?? ['中文'],
    expectedGenders: existing?.questionnaire.expectedGenders ?? ['any'],
    interests: existing?.questionnaire.interests ?? [],
    companionStyle: existing?.questionnaire.companionStyle ?? 'gentle',
    activeHours: existing?.questionnaire.activeHours ?? 'night',
    bio: existing?.questionnaire.bio ?? '',
    dealBreakers: existing?.questionnaire.dealBreakers.join('、') ?? '',
    customTags: existing?.questionnaire.customTags ?? [],
    customAnswers: (existing?.questionnaire.customAnswers ?? []).map((item) => ({ question: item.question, answer: item.answer })),
    socialLinks: existing?.questionnaire.socialLinks ?? [],
    sharePhotos: existing?.questionnaire.sharePhotos ?? false,
    allowProactive: existing?.questionnaire.allowProactive ?? true,
  });

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const addTag = () => {
    const tag = tagInput.trim().slice(0, 24);
    if (!tag) return;
    if (!form.customTags.includes(tag)) set('customTags', [...form.customTags, tag]);
    setTagInput('');
  };

  const updateAnswer = (index: number, patch: Partial<{ question: string; answer: string }>) =>
    setForm((previous) => ({
      ...previous,
      customAnswers: previous.customAnswers.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));

  const onPhotoPick = async (file?: File) => {
    if (!file) return;
    try {
      const image = await compressImage(file);
      setPhotoFiles((previous) => [
        ...previous,
        { id: `local_${Date.now()}`, image, caption: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || '随手拍的', at: Date.now() },
      ]);
    } catch (error) {
      notify(error instanceof Error ? error.message : '图片处理失败');
    }
  };

  const submit = async () => {
    if (!form.nickname.trim()) return notify('先给自己起个昵称吧');
    if (!consent) return notify('需要先确认知情说明');
    setBusy(true);
    try {
      const res = await post<{ ok: boolean; userId: string; state: StateResponse }>('/api/profile', {
        nickname: form.nickname.trim(),
        avatar: form.avatar,
        consentDisclosed: consent,
        questionnaire: {
          gender: form.gender,
          age: Number(form.age) || 24,
          hometown: form.hometown.trim(),
          city: form.city.trim(),
          languages: form.languages,
          expectedGenders: form.expectedGenders,
          interests: form.interests,
          companionStyle: form.companionStyle,
          activeHours: form.activeHours,
          bio: form.bio.trim(),
          dealBreakers: form.dealBreakers.split(/[,，、\s]+/).filter(Boolean),
          customTags: form.customTags,
          customAnswers: form.customAnswers.filter((item) => item.answer.trim()),
          socialLinks: form.socialLinks,
          sharePhotos: form.sharePhotos,
          allowProactive: form.allowProactive,
        },
      });
      localStorage.setItem('echotwin.userId', res.userId);
      for (const photo of photoFiles) {
        await post('/api/assets', { userId: res.userId, action: 'photo', image: photo.image, caption: photo.caption });
      }
      await refresh(res.userId);
      notify('资料已保存，接下来和 AI 聊几天，让它熟悉你的说话方式');
      go('calibration');
    } catch (error) {
      notify(error instanceof Error ? error.message : '提交失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card main">
      <div className="scroll-pane">
        <div className="pane">
          <h1>{step === 1 ? '第一步 · 建立你的资料' : '第二步 · 关于 AI 分身'}</h1>
          <p className="lead">
            这些信息只用于匹配打分与风格画像，全部保存在本地 <code>.data/db.json</code>，不会上传到任何服务器。
          </p>

          {step === 1 ? (
            <>
              <div className="section-title">基本信息</div>
              <div className="grid2">
                <div className="field">
                  <label>昵称</label>
                  <input value={form.nickname} onChange={(e) => set('nickname', e.target.value)} placeholder="想让对方怎么称呼你" />
                </div>
                <div className="field">
                  <label>年龄</label>
                  <input type="number" min={16} max={99} value={form.age} onChange={(e) => set('age', e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>选个头像</label>
                <div className="chips">
                  {AVATARS.map((item) => (
                    <button key={item} className={`chip ${form.avatar === item ? 'on' : ''}`} onClick={() => set('avatar', item)}>
                      {item}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid2">
                <div className="field">
                  <label>你的性别</label>
                  <div className="chips">
                    {GENDERS.map((item) => (
                      <button key={item.value} className={`chip ${form.gender === item.value ? 'on' : ''}`} onClick={() => set('gender', item.value)}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>期望对象的性别</label>
                  <div className="chips">
                    {EXPECTED.map((item) => (
                      <button key={item.value} className={`chip ${form.expectedGenders.includes(item.value) ? 'on' : ''}`} onClick={() => set('expectedGenders', toggle(form.expectedGenders, item.value))}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="section-title">地域与语言</div>
              <div className="grid2">
                <div className="field">
                  <label>家乡</label>
                  <input value={form.hometown} onChange={(e) => set('hometown', e.target.value)} placeholder="如：浙江杭州" />
                </div>
                <div className="field">
                  <label>现居城市</label>
                  <input value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="如：上海" />
                </div>
              </div>
              <div className="field">
                <label>会说的语言（可多选）</label>
                <div className="chips">
                  {LANGUAGES.map((item) => (
                    <button key={item} className={`chip ${form.languages.includes(item) ? 'on' : ''}`} onClick={() => set('languages', toggle(form.languages, item))}>
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="section-title">相处偏好</div>
              <div className="grid2">
                <div className="field">
                  <label>陪伴风格</label>
                  <select value={form.companionStyle} onChange={(e) => set('companionStyle', e.target.value)}>
                    {COMPANION.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>活跃时段</label>
                  <select value={form.activeHours} onChange={(e) => set('activeHours', e.target.value)}>
                    {HOURS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>兴趣标签（可多选）</label>
                <div className="chips">
                  {INTERESTS.map((item) => (
                    <button key={item} className={`chip ${form.interests.includes(item) ? 'on' : ''}`} onClick={() => set('interests', toggle(form.interests, item))}>
                      {item}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>自我介绍</label>
                <textarea value={form.bio} onChange={(e) => set('bio', e.target.value)} placeholder="随便写几句，会用于匹配理由和分身开场白" />
              </div>
              <div className="field">
                <label>你的雷点关键词（逗号分隔，命中会降低对方好感度）</label>
                <input value={form.dealBreakers} onChange={(e) => set('dealBreakers', e.target.value)} placeholder="如：催促、查岗、已读不回" />
              </div>

              <div className="section-title">自定义内容 · 自己写，系统理解大概意思</div>
              <div className="notice">
                预设选项不够用就自己写。自定义内容会做<b>语义相似匹配</b>（把"看电影/追剧""撸猫/猫奴"归为同一类意思），
                但权重刻意压得很低，只作为加分项，不会盖过性别、语言、地域这些硬偏好。
              </div>
              <div className="field">
                <label>自定义标签（回车添加，最多 12 个）</label>
                <div className="chips">
                  {form.customTags.map((tag) => (
                    <button key={tag} className="chip on" onClick={() => set('customTags', form.customTags.filter((t) => t !== tag))}>
                      {tag} ×
                    </button>
                  ))}
                </div>
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                  placeholder="如：喜欢半夜拍猫、情绪价值比道理重要"
                />
                <button className="btn sm" style={{ marginTop: 8 }} onClick={addTag}>＋ 添加标签</button>
              </div>
              <div className="field">
                <label>开放问答（题目和答案都由你写，可点击示例快速加一题）</label>
                {form.customAnswers.map((item, index) => (
                  <div className="grid2" key={index} style={{ marginBottom: 8 }}>
                    <input value={item.question} onChange={(e) => updateAnswer(index, { question: e.target.value })} placeholder="题目，如：理想中的陪伴" />
                    <input value={item.answer} onChange={(e) => updateAnswer(index, { answer: e.target.value })} placeholder="你的回答" />
                  </div>
                ))}
                <div className="chips">
                  {SAMPLE_QUESTIONS.map((question) => (
                    <button key={question} className="chip" onClick={() => set('customAnswers', [...form.customAnswers, { question, answer: '' }])}>＋ {question}</button>
                  ))}
                  <button className="chip" onClick={() => set('customAnswers', [...form.customAnswers, { question: '', answer: '' }])}>＋ 自定义题目</button>
                </div>
              </div>

              <div className="section-title">照片与社交平台（可选）</div>
              <div className="field">
                <label>愿意关联的平台（仅作意愿标记，原型不会真的抓取任何平台数据）</label>
                <div className="chips">
                  {SOCIAL_PLATFORMS.map((item) => (
                    <button key={item} className={`chip ${form.socialLinks.includes(item) ? 'on' : ''}`} onClick={() => set('socialLinks', toggle(form.socialLinks, item))}>{item}</button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>上传自己的照片（分身会把它当作 TA 的日常照片主动分享给你）</label>
                <input type="file" accept="image/*" onChange={(e) => onPhotoPick(e.target.files?.[0])} />
                {photoFiles.length ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    {photoFiles.map((photo) => (
                      <div key={photo.id} style={{ position: 'relative' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo.image} alt={photo.caption} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8 }} />
                        <button className="btn sm" style={{ marginTop: 4 }} onClick={() => setPhotoFiles(photoFiles.filter((p) => p.id !== photo.id))}>移除</button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
              <label className="chips" style={{ marginBottom: 8 }}>
                <input type="checkbox" checked={form.sharePhotos} onChange={(e) => set('sharePhotos', e.target.checked)} />
                <span style={{ fontSize: 12 }}>愿意让分身分享 TA 的照片给我</span>
              </label>
              <label className="chips">
                <input type="checkbox" checked={form.allowProactive} onChange={(e) => set('allowProactive', e.target.checked)} />
                <span style={{ fontSize: 12 }}>允许分身主动找话题、分享日常（不勾就只在你发言后回复）</span>
              </label>

              <div className="actions">
                <button className="btn primary" onClick={() => setStep(2)}>下一步</button>
              </div>
            </>
          ) : (
            <>
              <div className="notice">
                <b>请先了解这个原型在做什么。</b>
                <br />
                你会先和引导 AI 聊上几天，系统从你的句子长度、语气词、表情包、话题与场景里提取一份「风格画像」。
                匹配成功后，与你聊天的不是另一个真人，而是<b>按对方画像生成的 AI 分身</b>；同时你的分身也会用你的口吻在对方那边回话。
                界面会明确标注「AI 分身」，双方知情同意是默认前提。风格画像可以随时导出或删除，聊天数据只存在本机。
              </div>
              <div className="divider" />
              <div className="section-title">问卷 recap</div>
              <div className="profile-box">
                昵称：{form.nickname || '（未填）'} · {GENDERS.find((g) => g.value === form.gender)?.label} · {form.age} 岁
                <br />
                家乡：{form.hometown || '未填'} · 现居：{form.city || '未填'} · 语言：{form.languages.join('、')}
                <br />
                期望：{EXPECTED.filter((g) => form.expectedGenders.includes(g.value)).map((g) => g.label).join('、') || '不限'} · 陪伴：{COMPANION.find((c) => c.value === form.companionStyle)?.label}
                <br />
                兴趣：{form.interests.join('、') || '未选'} · 雷点：{form.dealBreakers || '未填'}
                <br />
                自定义标签：{form.customTags.join('、') || '未填'} · 开放问答：{form.customAnswers.filter((i) => i.answer.trim()).length} 题
                <br />
                关联意愿：{form.socialLinks.join('、') || '未选'} · 待上传照片 {photoFiles.length} 张 · 主动找话题 {form.allowProactive ? '开' : '关'}
              </div>
              <label className="chips" style={{ marginTop: 20 }}>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>我已阅读并理解：聊天对象是 AI 分身，且数据仅存本地</span>
              </label>
              <div className="actions">
                <button className="btn" onClick={() => setStep(1)}>返回修改</button>
                <button className="btn primary" disabled={busy} onClick={submit}>{busy ? '保存中…' : '确认并进入校准期'}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
