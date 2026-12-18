'use client';

import { useCallback, useEffect, useState } from 'react';
import CalibrationChat from '@/components/CalibrationChat';
import ChatRoom from '@/components/ChatRoom';
import DebugPanel from '@/components/DebugPanel';
import MatchView from '@/components/MatchView';
import Onboarding from '@/components/Onboarding';
import type { StateResponse } from '@/lib/api-types';
import { getState } from '@/lib/client';
import type { ChatMessage } from '@/lib/types';
import type { View } from '@/lib/ui';

const NAV: { key: View; label: string }[] = [
  { key: 'onboarding', label: '资料问卷' },
  { key: 'calibration', label: '风格校准' },
  { key: 'matching', label: '匹配' },
  { key: 'chat', label: '聊天' },
  { key: 'debug', label: '调试面板' },
];

export default function Home() {
  const [state, setState] = useState<StateResponse | null>(null);
  const [view, setView] = useState<View>('onboarding');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [mirror, setMirror] = useState<ChatMessage[]>([]);
  const [fallback, setFallback] = useState('');
  const [insight, setInsight] = useState('');

  const refresh = useCallback(async (userId?: string | null): Promise<StateResponse> => {
    const id = userId === undefined ? localStorage.getItem('echotwin.userId') : userId;
    const data = await getState(id);
    setState(data);
    return data;
  }, []);

  useEffect(() => {
    refresh()
      .then((data) => {
        setView(!data.user ? 'onboarding' : data.pair ? 'chat' : data.status?.ready ? 'matching' : 'calibration');
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '无法连接服务'));
  }, [refresh]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  }, []);
  const go = useCallback((next: View) => setView(next), []);

  if (error) {
    return <div className="app"><div className="card loading">服务连接失败：{error}<br />请确认已执行 npm run dev</div></div>;
  }
  if (!state) return <div className="app"><div className="card loading">正在载入…</div></div>;

  const common = { state, refresh, notify, go };
  const available = (key: View): boolean => {
    switch (key) {
      case 'calibration': return Boolean(state.user);
      case 'matching': return Boolean(state.user && (state.pair || state.status?.ready));
      case 'chat': return Boolean(state.pair);
      default: return true;
    }
  };
  const activeView = available(view) ? view : state.user ? 'calibration' : 'onboarding';
  const status = state.status;

  return (
    <div className="app" style={{ position: 'relative' }}>
      <header className="topbar">
        <div className="logo">
          <span className="logo-mark">◈</span>
          <span>EchoTwin<small>AI 分身情感陪伴原型</small></span>
        </div>
        <span className="engine-chip">引擎 <b>{state.engine === 'llm' ? 'LLM' : '本地 Mock'}</b></span>
        <nav className="nav">
          {NAV.map((item) => (
            <button
              key={item.key}
              className={activeView === item.key ? 'active' : ''}
              disabled={!available(item.key)}
              onClick={() => go(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="workspace">
        <aside className="card sidebar">
          <div className="sidebar-head">
            <h2>会话</h2>
            <p>问卷 → 校准 → 匹配 → 分身聊天</p>
          </div>
          {state.user ? (
            <div className="me">
              <div className="avatar">{state.user.avatar}</div>
              <div>
                <div className="me-name">{state.user.nickname}</div>
                <div className="me-sub">画像置信度 {Math.round(state.user.style.confidence * 100)}% · {state.user.style.messageCount} 条样本</div>
              </div>
            </div>
          ) : (
            <div className="me"><div className="avatar">🙂</div><div><div className="me-name">尚未创建资料</div><div className="me-sub">先完成问卷吧</div></div></div>
          )}

          {state.pair && state.partner ? (
            <div className="conv-item" onClick={() => go('chat')}>
              <div className="avatar small">{state.partner.avatar}</div>
              <div>
                <div className="title">{state.partner.nickname}</div>
                <div className="preview">{state.messages.at(-1)?.content ?? '打个招呼吧'}</div>
              </div>
              <span className="badge">分身</span>
            </div>
          ) : (
            <div className="conv-item" onClick={() => go('calibration')}>
              <div className="avatar small">🤖</div>
              <div>
                <div className="title">风格引导助手</div>
                <div className="preview">聊几天，让 AI 学会你的语气</div>
              </div>
            </div>
          )}

          {status ? (
            <div style={{ padding: '14px 16px', borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-sub)', marginBottom: 8 }}>校准进度</div>
              <div className="track">
                <span className={status.ready ? 'done' : ''} style={{ width: `${Math.min(100, (status.messageCount / Math.max(status.requirements.messages.required, 1)) * 100)}%` }} />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-sub)', marginTop: 8 }}>
                {status.messageCount}/{status.requirements.messages.required} 条 · 场景 {status.scenesCovered}/{status.requirements.scenes.required}
                {status.ready ? ' · 已可匹配' : ''}
              </div>
            </div>
          ) : null}

          <div className="sidebar-foot">
            所有对话均由 AI 分身生成，双方知情同意是默认前提。<br />
            聊天与画像数据仅存于本机 .data/db.json。
          </div>
        </aside>

        {activeView === 'onboarding' ? <Onboarding {...common} /> : null}
        {activeView === 'calibration' ? <CalibrationChat {...common} /> : null}
        {activeView === 'matching' ? <MatchView {...common} /> : null}
        {activeView === 'chat' ? <ChatRoom {...common} onMirror={setMirror} onFallback={setFallback} onInsight={setInsight} /> : null}
        {activeView === 'debug' ? <DebugPanel {...common} mirror={mirror} fallback={fallback} insight={insight} /> : null}
      </div>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
