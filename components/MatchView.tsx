'use client';

import { useState } from 'react';
import { post } from '@/lib/client';
import { pct, type CommonProps } from '@/lib/ui';

interface MatchResult {
  ok: boolean;
  score: number;
  reasons: string[];
  error?: string;
  state?: unknown;
}

export default function MatchView({ state, refresh, notify, go }: CommonProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<MatchResult | null>(null);
  const style = state.user?.style;
  const partner = state.partner;

  const runMatch = async () => {
    if (!state.user || busy) return;
    setBusy(true);
    try {
      const data = await post<MatchResult>('/api/match', { userId: state.user.id });
      setResult(data);
      await refresh();
      notify('匹配完成，对方的分身已经发来开场白');
    } catch (error) {
      notify(error instanceof Error ? error.message : '匹配失败');
    } finally {
      setBusy(false);
    }
  };

  if (state.pair && partner) {
    return (
      <div className="card main">
        <div className="scroll-pane">
          <div className="pane">
            <h1>匹配成功</h1>
            <p className="lead">接下来与你聊天的是按 TA 的语言习惯生成的 AI 分身，界面会一直标注这一点。</p>
            <div className="match-card">
              <div className="avatar">{partner.avatar}</div>
              <div>
                <h3>{partner.nickname} <span className="twin-tag" style={{ marginLeft: 6 }}>AI 分身</span></h3>
                <p>{partner.questionnaire.bio || '这个人还没写自我介绍'}<br />{partner.questionnaire.hometown} · {partner.questionnaire.interests.slice(0, 4).join('、')}</p>
              </div>
              <div className="score-badge"><b>{state.pair.score}</b><span>匹配分</span></div>
            </div>
            <div className="reason-list">
              {(result?.reasons ?? state.pair.reasons).map((reason) => <span key={reason}>{reason}</span>)}
              {!(result?.reasons ?? state.pair.reasons).length ? <span>等待更多资料</span> : null}
            </div>
            <div className="actions">
              <button className="btn primary" onClick={() => go('chat')}>进入聊天 →</button>
              <button className="btn ghost" onClick={() => go('debug')}>调整雷点与好感度参数</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card main">
      <div className="scroll-pane">
        <div className="pane">
          <h1>风格校准完成，可以匹配了</h1>
          <p className="lead">
            匹配引擎会先按问卷的硬偏好打分（性别期望、语言、地域、兴趣、陪伴风格、年龄与作息），
            再把你们的风格画像相似度作为小幅加权。分数最高的一位成为你的聊天对象。
          </p>

          <div className="section-title">你的风格画像</div>
          <div className="profile-box">
            消息样本 {style?.messageCount ?? 0} 条 · 平均句长 {style?.avgLength ?? 0} 字（{style?.sentenceStyle ?? '—'}） · 画像置信度 {pct(style?.confidence ?? 0)}%
            <br />
            语气词：{style?.particles.join('、') || '暂未识别'} · 表情：{[...(style?.emojis ?? []), ...(style?.stickers ?? [])].join(' ') || '较少'}
            <br />
            温暖度 {pct(style?.warmth ?? 0)}% · 俏皮度 {pct(style?.playfulness ?? 0)}% · 表情使用率 {pct(style?.emojiRate ?? 0)}%
          </div>

          <div className="section-title">匹配权重</div>
          <div className="progress-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            {[
              ['期望性别互配', 20], ['兴趣重合', 20], ['语言 / 地域', 30], ['陪伴风格', 12], ['年龄与作息', 13], ['画像相似度', 5],
            ].map(([label, weight]) => (
              <div className="stat" key={String(label)}>
                <div className="label">{label}</div>
                <div className="value">{weight} <small>分</small></div>
                <div className="track"><span style={{ width: `${Number(weight) * 4}%` }} /></div>
              </div>
            ))}
          </div>

          <div className="notice" style={{ marginTop: 22 }}>
            若目前库里没有其他真人用户，系统会自动补一位带预置风格画像的演示用户，保证你一个人也能跑通「匹配 → 分身聊天」全流程。
          </div>

          <div className="actions">
            <button className="btn primary" disabled={busy} onClick={runMatch}>{busy ? '匹配中…' : '开始匹配'}</button>
            <button className="btn" onClick={() => go('calibration')}>再聊几句</button>
            <button className="btn ghost" onClick={() => go('debug')}>调低校准阈值</button>
          </div>
        </div>
      </div>
    </div>
  );
}
