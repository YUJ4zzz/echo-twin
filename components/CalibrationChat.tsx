'use client';

import { useEffect, useRef, useState } from 'react';
import { post, type CalibrationResult } from '@/lib/client';
import { pct, STICKERS, timeLabel, type CommonProps } from '@/lib/ui';
import MessageBubble, { type BubbleMessage } from './MessageBubble';

const SAMPLE_TEXTS = [
  '今天下班好早，终于能歇一会儿了',
  '刚刚看到一只超胖的橘猫，笑死我了哈哈哈',
  '其实我觉得相处还是细节比较重要',
  '最近有点累，事情堆在一起有点喘不过气',
  '给你看看我今天的晚饭～还挺好吃的',
  '谢谢你还愿意听我说这些',
  '周末打算出去走走，天气好像不错',
  '我不太喜欢被一直催，会有点烦',
  '刚听到一首歌，莫名有点想哭',
  '嗯嗯，你说的我记住啦',
];

export default function CalibrationChat({ state, refresh, notify, go }: CommonProps) {
  const [text, setText] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<BubbleMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const status = state.status;
  const style = state.user?.style;
  const messages = state.calibrationMessages;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pending.length, busy]);

  const send = async (content: string, kind: 'text' | 'sticker' = 'text') => {
    if (!content.trim() || !state.user || busy) return;
    const optimistic: BubbleMessage = {
      id: `pending_${Date.now()}`,
      content,
      kind,
      at: Date.now(),
    };
    setPending([optimistic]);
    setText('');
    setShowStickers(false);
    setBusy(true);
    try {
      await post<CalibrationResult>('/api/chat/calibration', {
        userId: state.user.id,
        text: content,
        kind,
      });
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : '发送失败');
    } finally {
      setPending([]);
      setBusy(false);
    }
  };

  const fillSamples = async () => {
    if (!state.user || busy) return;
    setBusy(true);
    try {
      await post('/api/calibration/batch', { userId: state.user.id, samples: SAMPLE_TEXTS });
      await refresh();
      notify(`已灌入 ${SAMPLE_TEXTS.length} 条演示样本，用于快速查看画像效果`);
    } catch (error) {
      notify(error instanceof Error ? error.message : '灌入失败');
    } finally {
      setBusy(false);
    }
  };

  const progress = (current: number, required: number) => Math.min(100, Math.round((current / Math.max(required, 1)) * 100));

  return (
    <div className="card main">
      <div className="chat-head">
        <div className="avatar">🤖</div>
        <div>
          <div className="name">风格引导助手</div>
          <div className="sub">聊得越多，分身越像你 · 画像置信度 {pct(style?.confidence ?? 0)}%</div>
        </div>
        <div className="right">
          {status?.ready ? <button className="btn primary sm" onClick={() => go('matching')}>进入匹配 →</button> : null}
        </div>
      </div>

      <div className="messages" style={{ flex: 'none', maxHeight: 168, overflowY: 'auto', padding: '14px 24px' }}>
        <div className="progress-grid">
          <div className="stat">
            <div className="label">消息样本</div>
            <div className="value">{status?.messageCount ?? 0} <small>/ {status?.requirements.messages.required ?? 0}</small></div>
            <div className="track"><span className={status?.requirements.messages.met ? 'done' : ''} style={{ width: `${progress(status?.messageCount ?? 0, status?.requirements.messages.required ?? 1)}%` }} /></div>
            <div className="hint">语气词、句长、表情包都从这里来</div>
          </div>
          <div className="stat">
            <div className="label">校准天数</div>
            <div className="value">{status?.daysElapsed ?? 0} <small>/ {status?.requirements.days.required ?? 0} 天</small></div>
            <div className="track"><span className={status?.requirements.days.met ? 'done' : ''} style={{ width: `${progress(status?.daysElapsed ?? 0, status?.requirements.days.required ?? 1)}%` }} /></div>
            <div className="hint">从第一条消息开始计时</div>
          </div>
          <div className="stat">
            <div className="label">场景覆盖</div>
            <div className="value">{status?.scenesCovered ?? 0} <small>/ {status?.requirements.scenes.required ?? 0}</small></div>
            <div className="track"><span className={status?.requirements.scenes.met ? 'done' : ''} style={{ width: `${progress(status?.scenesCovered ?? 0, status?.requirements.scenes.required ?? 1)}%` }} /></div>
            <div className="hint">日常 / 低谷 / 分享 / 观点 / 其他</div>
          </div>
        </div>
        {style && style.messageCount > 0 ? (
          <div className="profile-box" style={{ marginTop: 12 }}>
            句长 {style.avgLength} 字（{style.sentenceStyle}） · 语气词 {style.particles.join('、') || '—'} · 常用表情 {[...style.emojis, ...style.stickers].join(' ') || '—'}
            <br />
            高频话题 {Object.entries(style.topics).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k).join('、') || '—'} · 温暖度 {pct(style.warmth)}% · 俏皮度 {pct(style.playfulness)}%
          </div>
        ) : null}
      </div>

      <div className="messages" style={{ flex: 1 }}>
        {messages.length === 0 ? (
          <div className="empty">先随便说点什么吧，比如「今天好累」或者发个表情包。<br />引导助手会换着场景问你，慢慢记住你的说话方式。</div>
        ) : (
          <>
            <div className="time-sep">{timeLabel(messages[0].at)}</div>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                self={message.role === 'user'}
                avatar={message.role === 'user' ? (state.user?.avatar ?? '🙂') : '🤖'}
              />
            ))}
            {pending.map((message) => (
              <MessageBubble key={message.id} message={message} self avatar={state.user?.avatar ?? '🙂'} />
            ))}
            {busy ? <div className="msg-row"><div className="avatar small">🤖</div><div className="typing"><i /><i /><i /></div></div> : null}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {showStickers ? (
        <div className="sticker-panel">
          {STICKERS.map((sticker) => (
            <button key={sticker} onClick={() => send(sticker, 'sticker')}>{sticker}</button>
          ))}
        </div>
      ) : null}

      <div className="composer">
        <div className="tool-row">
          <button className="tool-btn" title="表情包" onClick={() => setShowStickers((v) => !v)}>😊</button>
          <button className="tool-btn" title="快速灌入演示样本" onClick={fillSamples}>⚡</button>
          <span className="tool-hint">⚡ 一键灌入演示样本，便于快速看效果（参数可在调试面板调低）</span>
        </div>
        <div className="input-row">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="和引导助手聊几句…（Enter 发送）"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); }
            }}
          />
          <button className="btn primary" disabled={busy} onClick={() => send(text)}>发送</button>
        </div>
      </div>
    </div>
  );
}
