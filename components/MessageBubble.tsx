'use client';

import type { MessageKind } from '@/lib/types';
import { timeLabel } from '@/lib/ui';

export interface BubbleMessage {
  id: string;
  content: string;
  kind: MessageKind;
  at: number;
  image?: string;
  caption?: string;
  proactive?: boolean;
  affinityDelta?: number;
  triggeredRule?: string;
}

interface Props {
  message: BubbleMessage;
  self: boolean;
  avatar: string;
  twin?: boolean;
}

const MEDIA_LABEL: Record<string, { icon: string; text: string }> = {
  video: { icon: '🎬', text: '[视频]' },
  voice: { icon: '🎙️', text: '[语音消息]' },
};

export default function MessageBubble({ message, self, avatar, twin }: Props) {
  const media = MEDIA_LABEL[message.kind];
  return (
    <div className={`msg-row ${self ? 'self' : ''}`}>
      <div className="avatar small">{avatar}</div>
      <div className="msg-body">
        <div className="msg-meta">
          {twin ? <span>AI 分身</span> : null}
          {message.proactive ? <span>主动找话题</span> : null}
          <span>{timeLabel(message.at)}</span>
        </div>
        {message.kind === 'sticker' ? (
          <div className="bubble sticker">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {message.image ? <img src={message.image} alt="表情包" className="sticker-img" /> : message.content}
          </div>
        ) : message.kind === 'image' && message.image ? (
          <div className="bubble image-bubble">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={message.image} alt={message.caption || '分享的照片'} />
            {message.caption ? <div className="image-caption">{message.caption}</div> : null}
          </div>
        ) : media ? (
          <div className="bubble media">
            <div className="media-placeholder"><span className="icon">{media.icon}</span>{media.text}</div>
          </div>
        ) : (
          <div className="bubble">{message.content}</div>
        )}
        {message.triggeredRule ? (
          <span className={`rule-tag ${(message.affinityDelta ?? 0) >= 0 ? 'plus' : 'minus'}`}>
            {message.triggeredRule} {(message.affinityDelta ?? 0) >= 0 ? '+' : ''}{message.affinityDelta}
          </span>
        ) : null}
      </div>
    </div>
  );
}
