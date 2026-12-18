'use client';

import { useEffect, useRef, useState } from 'react';
import { affinityLabel } from '@/lib/affinity';
import { post, type SendResult } from '@/lib/client';
import type { ChatMessage, MessageKind } from '@/lib/types';
import { STICKERS, timeLabel, type CommonProps } from '@/lib/ui';
import MessageBubble, { type BubbleMessage } from './MessageBubble';

interface Props extends CommonProps {
  onMirror: (messages: ChatMessage[]) => void;
  onFallback: (reason: string) => void;
}

export default function ChatRoom({ state, refresh, notify, onMirror, onFallback }: Props) {
  const [text, setText] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<BubbleMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const user = state.user;
  const pair = state.pair;
  const partner = state.partner;
  const messages = state.messages;
  const affinity = pair && user ? (pair.userA === user.id ? pair.affinityAB : pair.affinityBA) : 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pending.length, busy]);

  const send = async (content: string, kind: MessageKind = 'text') => {
    if (!content.trim() || !user || !pair || busy) return;
    const optimistic: BubbleMessage = { id: `pending_${Date.now()}`, content, kind, at: Date.now() };
    setPending([optimistic]);
    setText('');
    setShowStickers(false);
    setBusy(true);
    try {
      const result = await post<SendResult>('/api/chat/send', {
        userId: user.id,
        pairId: pair.id,
        text: content,
        kind,
      });
      await refresh();
      onMirror(result.mirror ?? []);
      onFallback(result.fallbackReason ?? '');
    } catch (error) {
      notify(error instanceof Error ? error.message : '发送失败');
    } finally {
      setPending([]);
      setBusy(false);
    }
  };

  const sendMedia = (kind: MessageKind) => {
    const labels: Record<string, string> = {
      image: '[图片] 今天随手拍的',
      video: '[视频] 刚看到的一段',
      voice: '[语音] 说给你听',
    };
    send(labels[kind] ?? '[文件]', kind);
  };

  if (!pair || !partner || !user) {
    return <div className="card main"><div className="empty">还没有匹配对象，先去完成校准与匹配。</div></div>;
  }

  return (
    <div className="card main">
      <div className="chat-head">
        <div className="avatar">{partner.avatar}</div>
        <div>
          <div className="name">{partner.nickname}</div>
          <div className="sub">匹配分 {pair.score} · {partner.questionnaire.hometown || '资料未填'}</div>
        </div>
        <div className="right">
          <span className="twin-tag">AI 分身 · 按 TA 的语言习惯生成</span>
          <div className="affinity-wrap">
            <span>{affinityLabel(affinity)}</span>
            <div className="affinity-track">
              <div className={`affinity-fill ${affinity < 35 ? 'low' : ''}`} style={{ width: `${affinity}%` }} />
            </div>
            <span>{affinity}</span>
          </div>
        </div>
      </div>

      <div className="messages">
        <div className="time-sep">{messages.length ? timeLabel(messages[0].at) : ''}</div>
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            self={message.from === user.id && !message.fromTwin}
            avatar={message.from === user.id && !message.fromTwin ? user.avatar : partner.avatar}
            twin={message.fromTwin}
          />
        ))}
        {pending.map((message) => <MessageBubble key={message.id} message={message} self avatar={user.avatar} />)}
        {busy ? (
          <div className="msg-row">
            <div className="avatar small">{partner.avatar}</div>
            <div className="typing"><i /><i /><i /></div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {showStickers ? (
        <div className="sticker-panel">
          {STICKERS.map((sticker) => <button key={sticker} onClick={() => send(sticker, 'sticker')}>{sticker}</button>)}
        </div>
      ) : null}

      <div className="composer">
        <div className="tool-row">
          <button className="tool-btn" title="表情包" onClick={() => setShowStickers((v) => !v)}>😊</button>
          <button className="tool-btn" title="图片" onClick={() => sendMedia('image')}>🖼️</button>
          <button className="tool-btn" title="视频" onClick={() => sendMedia('video')}>🎬</button>
          <button className="tool-btn" title="语音" onClick={() => sendMedia('voice')}>🎙️</button>
          <span className="tool-hint">聊到雷点会降低好感度，参数可在调试面板调整</span>
        </div>
        <div className="input-row">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="说点什么…（Enter 发送，Shift+Enter 换行）"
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
