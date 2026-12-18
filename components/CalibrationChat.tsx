'use client';

import { useEffect, useRef, useState } from 'react';
import { post, type CalibrationResult } from '@/lib/client';
import { compressImage, pct, STICKER_GROUPS, timeLabel, type CommonProps } from '@/lib/ui';
import type { MessageKind } from '@/lib/types';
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
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [mirror, setMirror] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<BubbleMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const status = state.status;
  const style = state.user?.style;
  const messages = state.calibrationMessages;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pending.length, busy]);

  const send = async (content: string, kind: MessageKind = 'text', image?: string, caption?: string) => {
    if ((!content.trim() && !image) || !state.user || busy) return;
    const optimistic: BubbleMessage = {
      id: `pending_${Date.now()}`,
      content: content || caption || '[图片]',
      kind,
      image,
      caption,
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
        image,
        caption,
        mirror,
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

  /** 粘贴真实聊天记录，一行一条，直接作为风格样本 */
  const importHistory = async () => {
    if (!state.user || busy) return;
    const lines = importText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) { notify('先粘贴几行聊天记录'); return; }
    setBusy(true);
    try {
      await post('/api/calibration/batch', { userId: state.user.id, samples: lines, exact: true });
      await refresh();
      setShowImport(false);
      setImportText('');
      notify(`已导入 ${lines.length} 条真实聊天记录作为风格样本`);
    } catch (error) {
      notify(error instanceof Error ? error.message : '导入失败');
    } finally {
      setBusy(false);
    }
  };

  /** 调试用：不看天数/样本阈值，直接匹配并进入分身聊天界面 */
  const skipToChat = async () => {
    if (!state.user || busy) return;
    setBusy(true);
    try {
      await post('/api/match', { userId: state.user.id, force: true });
      await refresh();
      go('chat');
      notify('已跳过校准，直接进入分身聊天');
    } catch (error) {
      notify(error instanceof Error ? error.message : '跳转失败');
    } finally {
      setBusy(false);
    }
  };

  const onImagePick = async (file?: File, asSticker = false) => {
    if (!file || !state.user) return;
    try {
      const image = await compressImage(file, asSticker ? 240 : 360);
      const label = file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '随手拍的';
      if (asSticker) {
        const result = await post<{ ok: boolean }>('/api/assets', {
          userId: state.user.id, action: 'sticker', image, label,
        });
        if (result.ok) { await refresh(); notify('已加入自定义表情包'); }
      } else {
        await send('', 'image', image, label);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : '图片处理失败');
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
          <button className="btn sm" disabled={busy} onClick={() => void skipToChat()}>跳过校准 → 直接聊天</button>
          {status?.ready ? <button className="btn primary sm" onClick={() => go('matching')}>进入匹配 →</button> : null}
        </div>
      </div>

      <div className="messages" style={{ flex: 'none', maxHeight: 196, overflowY: 'auto', padding: '14px 24px' }}>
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
            <div className="hint">{status?.confidenceShortcut ? '画像已够像，置信度替代天数' : '从第一条消息开始计时'}</div>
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
            高频话题 {Object.entries(style.topics).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k).join('、') || '—'} · 画像置信度 {pct(style.confidence)}%（达标线 {pct(status?.requirements.confidence.required ?? 0.75)}%）
          </div>
        ) : null}
        <div className="notice" style={{ marginTop: 10, padding: '8px 12px', fontSize: 11 }}>
          这里只是采集说话风格，不是正式的 AI 陪聊。图片 / 自定义表情包在右上「跳过校准 → 直接聊天」后的分身聊天界面里有完整工具栏；本页也能发，用来让画像记住你的表情与图片习惯。
        </div>
      </div>

      {showImport ? (
        <div className="import-panel" style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 12, color: 'var(--text-sub)', marginBottom: 8 }}>
            粘贴你的真实聊天记录，一行一条（可以是从微信/QQ 复制的对话），导入后直接作为风格样本，不用跟引导助手一句句聊。
          </div>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'今天好累啊，不想动\n哈哈哈那只猫也太胖了\n其实我觉得相处还是细节重要'}
            style={{ width: '100%', minHeight: 84, resize: 'vertical' }}
          />
          <div className="actions" style={{ marginTop: 8 }}>
            <button className="btn primary sm" disabled={busy} onClick={() => void importHistory()}>导入为风格样本</button>
            <button className="btn sm" onClick={() => setShowImport(false)}>取消</button>
          </div>
        </div>
      ) : null}

      <div className="messages" style={{ flex: 1 }}>
        {messages.length === 0 ? (
          <div className="empty">先随便说点什么吧，比如「今天好累」或者发个表情包。<br />也可以直接粘贴聊天记录，或点右上跳过校准。</div>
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
          <div className="sticker-cats">
            {STICKER_GROUPS.map((group) => (
              <div key={group.name} className="sticker-cat">
                <div className="sticker-cat-name">{group.name}</div>
                <div className="sticker-grid">
                  {group.items.map((sticker) => (
                    <button key={sticker} onClick={() => void send(sticker, 'sticker')}>{sticker}</button>
                  ))}
                </div>
              </div>
            ))}
            <div className="sticker-cat">
              <div className="sticker-cat-name">我的表情包</div>
              <div className="sticker-grid">
                {(state.user?.stickers ?? []).map((sticker) => (
                  <button key={sticker.id} title={sticker.label} onClick={() => void send(sticker.emoji ?? '', 'sticker', sticker.image)}>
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
          <label className="tool-btn" title="发图片（也作为风格样本）">
            🖼️
            <input type="file" accept="image/*" hidden onChange={(e) => { void onImagePick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <button className="tool-btn" title="灌入演示样本" onClick={() => void fillSamples()}>⚡</button>
          <button className="tool-btn" title="粘贴聊天记录" onClick={() => setShowImport((v) => !v)}>📋</button>
          <button className={`tool-btn ${mirror ? 'active' : ''}`} title="用我的口吻回话" onClick={() => setMirror((v) => !v)}>🪞</button>
          <span className="tool-hint">
            {mirror ? '已开启镜像口吻：引导助手按你的说话方式回话' : '🪞 用我的口吻 · 📋 粘贴聊天记录 · ⚡ 演示样本'}
          </span>
        </div>
        <div className="input-row">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="和引导助手聊几句…（Enter 发送）"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); }
            }}
          />
          <button className="btn primary" disabled={busy} onClick={() => void send(text)}>发送</button>
        </div>
      </div>
    </div>
  );
}
