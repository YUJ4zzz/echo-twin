'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { affinityLabel } from '@/lib/affinity';
import { post, type SendResult } from '@/lib/client';
import type { ChatMessage, MessageKind } from '@/lib/types';
import { STICKER_GROUPS, compressImage, timeLabel, type CommonProps } from '@/lib/ui';
import MessageBubble, { type BubbleMessage } from './MessageBubble';

interface Props extends CommonProps {
  onMirror: (messages: ChatMessage[]) => void;
  onFallback: (reason: string) => void;
  onInsight: (text: string) => void;
}

interface BatchItem {
  text: string;
  kind: MessageKind;
  image?: string;
  caption?: string;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export default function ChatRoom({ state, refresh, notify, onMirror, onFallback, onInsight }: Props) {
  const [text, setText] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [pending, setPending] = useState<BubbleMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const outbox = useRef<BatchItem[]>([]);
  const flushTimer = useRef<number | null>(null);
  const activityRef = useRef(Date.now());
  const busyRef = useRef(false);
  const flushRef = useRef<() => void>(() => {});
  const latest = useRef({ state, refresh, onMirror, onFallback, onInsight, notify });
  latest.current = { state, refresh, onMirror, onFallback, onInsight, notify };

  const user = state.user;
  const pair = state.pair;
  const partner = state.partner;
  const messages = state.messages;
  const config = state.config;
  const affinity = pair && user ? (pair.userA === user.id ? pair.affinityAB : pair.affinityBA) : 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pending.length, typing]);

  /** 按回复字数模拟真人打字速度，基础约 2 秒 */
  const typingDelay = useCallback((parts: string[]): number => {
    const chars = parts.join('').length;
    return clamp(Math.round(config.replyDelayMs * 0.55 + chars * 65), 1100, 4600);
  }, [config.replyDelayMs]);

  const revealAfterTyping = useCallback((parts: string[], onDone?: () => void) => {
    setTyping(true);
    window.setTimeout(async () => {
      await latest.current.refresh();
      onDone?.();
      setTyping(false);
      setPending([]);
    }, typingDelay(parts));
  }, [typingDelay]);

  /** 停顿结束后，把用户连续说的几条一次性送去理解，只回复一次 */
  const flush = useCallback(async () => {
    if (busyRef.current) {
      window.setTimeout(() => flushRef.current(), 300);
      return;
    }
    const current = latest.current;
    const { user: me, pair: currentPair } = current.state;
    if (!me || !currentPair) return;
    if (outbox.current.length === 0) return;
    const batch = outbox.current.splice(0);
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await post<SendResult>('/api/chat/send', {
        userId: me.id,
        pairId: currentPair.id,
        batch,
      });
      current.onMirror(result.mirror ?? []);
      current.onFallback(result.fallbackReason ?? '');
      current.onInsight(result.insight ?? '');
      const replyParts = result.messages.filter((item) => item.fromTwin).map((item) => item.content);
      revealAfterTyping(replyParts);
    } catch (error) {
      current.notify(error instanceof Error ? error.message : '发送失败');
      setPending([]);
      setTyping(false);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [revealAfterTyping]);
  flushRef.current = () => { void flush(); };

  /** 每条消息都先乐观上屏，再重置"等你说完"的计时器 */
  const send = (content: string, kind: MessageKind = 'text', image?: string, caption?: string) => {
    if (!content.trim() && !image) return;
    if (!user || !pair) return;
    activityRef.current = Date.now();
    const optimistic: BubbleMessage = {
      id: `pending_${Date.now()}_${Math.random()}`,
      content: content || (kind === 'image' ? '[图片]' : '[表情包]'),
      kind,
      image,
      caption,
      at: Date.now(),
    };
    setPending((previous) => [...previous, optimistic]);
    outbox.current.push({ text: content, kind, image, caption });
    setText('');
    setShowStickers(false);
    if (flushTimer.current) window.clearTimeout(flushTimer.current);
    flushTimer.current = window.setTimeout(() => { void flush(); }, Math.max(400, config.composeWaitMs));
  };

  useEffect(() => () => {
    if (flushTimer.current) window.clearTimeout(flushTimer.current);
  }, []);

  /** 分身主动找话题 / 分享照片；手动按钮与空闲定时器共用 */
  const requestProactive = useCallback(async (force = false) => {
    const current = latest.current;
    const targetPair = current.state.pair;
    if (!targetPair) return;
    try {
      const result = await post<{ ok: boolean; messages?: ChatMessage[]; skipped?: string }>('/api/chat/proactive', {
        userId: current.state.user?.id,
        pairId: targetPair.id,
        force,
      });
      if (!result.ok || !result.messages?.length) {
        if (force && result.skipped) current.notify(result.skipped);
        return;
      }
      activityRef.current = Date.now();
      revealAfterTyping(result.messages.map((item) => item.content));
    } catch {
      // 主动消息失败不影响正常聊天
    }
  }, [revealAfterTyping]);

  /** 用户安静一段时间后自动触发 */
  useEffect(() => {
    if (!pair || !partner || partner.questionnaire.allowProactive === false) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - activityRef.current < 15_000) return;
      if (outbox.current.length) return;
      void requestProactive(false);
    }, Math.max(15_000, config.proactiveIntervalMs));
    return () => window.clearInterval(id);
  }, [pair?.id, partner?.id, config.proactiveIntervalMs, requestProactive]);

  const sendMedia = (kind: MessageKind) => {
    const labels: Record<string, string> = {
      video: '[视频] 刚看到的一段',
      voice: '[语音] 说给你听',
    };
    send(labels[kind] ?? '[文件]', kind);
  };

  const onImagePick = async (file?: File, asSticker = false) => {
    if (!file || !user) return;
    try {
      const image = await compressImage(file, asSticker ? 240 : 360);
      const label = file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '随手拍的';
      if (asSticker) {
        const result = await post<{ ok: boolean }>('/api/assets', {
          userId: user.id, action: 'sticker', image, label,
        });
        if (result.ok) { await refresh(); notify('已加入自定义表情包'); }
      } else {
        send('', 'image', image, label);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : '图片处理失败');
    }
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
          <div className={`sub ${typing ? 'typing-label' : ''}`}>
            {typing ? '对方正在输入中......' : `匹配分 ${pair.score} · ${partner.questionnaire.hometown || '资料未填'}`}
          </div>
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
        {typing ? (
          <div className="msg-row">
            <div className="avatar small">{partner.avatar}</div>
            <div className="typing"><i /><i /><i /></div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {showStickers ? (
        <div className="sticker-panel">
          <div className="sticker-cats">
            {STICKER_GROUPS.map((group) => (
              <div key={group.name} className="sticker-cat">
                <div className="sticker-cat-name">{group.name}</div>
                <div className="sticker-grid">
                  {group.items.map((sticker) => (
                    <button key={sticker} onClick={() => send(sticker, 'sticker')}>{sticker}</button>
                  ))}
                </div>
              </div>
            ))}
            <div className="sticker-cat">
              <div className="sticker-cat-name">我的表情包</div>
              <div className="sticker-grid">
                {user.stickers.map((sticker) => (
                  <button key={sticker.id} title={sticker.label} onClick={() => send(sticker.emoji ?? '', 'sticker', sticker.image)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {sticker.image ? <img src={sticker.image} alt={sticker.label} /> : (sticker.emoji ?? '✨')}
                  </button>
                ))}
                <label className="upload-sticker" title="上传图片生成表情包">
                  ＋
                  <input type="file" accept="image/*" onChange={(e) => { void onImagePick(e.target.files?.[0], true); e.target.value = ''; }} />
                </label>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="composer">
        <div className="tool-row">
          <button className="tool-btn" title="表情包（可上传图片生成）" onClick={() => setShowStickers((v) => !v)}>😊</button>
          <label className="tool-btn" title="发送图片">
            🖼️
            <input type="file" accept="image/*" hidden onChange={(e) => { void onImagePick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <button className="tool-btn" title="视频" onClick={() => sendMedia('video')}>🎬</button>
          <button className="tool-btn" title="让 TA 主动找话题" onClick={() => void requestProactive(true)}>✨</button>
          <button className="tool-btn" title="语音" onClick={() => sendMedia('voice')}>🎙️</button>
          <span className="tool-hint">
            {pending.length ? `等你把话说完…（已缓冲 ${pending.length} 条）` : '连续发几条会等你说完再回 · 分身也会主动找话题'}
          </span>
        </div>
        <div className="input-row">
          <textarea
            value={text}
            onChange={(e) => { setText(e.target.value); activityRef.current = Date.now(); }}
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
