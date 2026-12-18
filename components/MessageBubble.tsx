'use client';

import type { MessageKind } from '@/lib/types';
import { timeLabel } from '@/lib/ui';

export interface BubbleMessage {
  id: string;
  content: string;
  kind: MessageKind;
  at: number;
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
  image: { icon: '🖼️', text: '[图片]' },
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
          <span>{timeLabel(message.at)}</span>
        </div>
        {message.kind === 'sticker' ? (
          <div className="bubble sticker">{message.content}</div>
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
