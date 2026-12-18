'use client';

import { useEffect, useState } from 'react';
import { api, post, saveConfig } from '@/lib/client';
import type { ChatMessage, RuntimeConfig } from '@/lib/types';
import type { CommonProps } from '@/lib/ui';

interface Props extends CommonProps {
  mirror: ChatMessage[];
  fallback: string;
  insight: string;
}

export default function DebugPanel({ state, refresh, notify, go, mirror, fallback, insight }: Props) {
  const [config, setConfig] = useState<RuntimeConfig>(state.config);
  const [saving, setSaving] = useState(false);

  useEffect(() => setConfig(state.config), [state.config]);

  const setNumber = (field: keyof RuntimeConfig, value: string) =>
    setConfig((previous) => ({ ...previous, [field]: Number(value) || 0 }) as RuntimeConfig);

  const updateRule = (index: number, patch: Partial<RuntimeConfig['triggerRules'][number]>) =>
    setConfig((previous) => ({
      ...previous,
      triggerRules: previous.triggerRules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)),
    }));

  const save = async () => {
    setSaving(true);
    try {
      await saveConfig(config);
      await refresh();
      notify('参数已保存，雷点与好感度立即生效');
    } catch (error) {
      notify(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const seedDemo = async () => {
    await post('/api/demo/seed', { userId: state.user?.id, all: true });
    await refresh();
    notify('已生成演示用户（带预置风格画像）');
  };

  const skipToChat = async () => {
    if (!state.user) return;
    try {
      await post('/api/match', { userId: state.user.id, force: true });
      await refresh();
      go('chat');
      notify('已跳过校准，直接进入分身聊天');
    } catch (error) {
      notify(error instanceof Error ? error.message : '跳转失败');
    }
  };

  const reset = async () => {
    if (!window.confirm('确定清空本地所有用户、画像与聊天记录？此操作不可撤销。')) return;
    await api('/api/reset', { method: 'POST' });
    localStorage.removeItem('echotwin.userId');
    await refresh(null);
    notify('本地数据已清空');
  };

  return (
    <div className="card main">
      <div className="scroll-pane">
        <div className="pane" style={{ maxWidth: 980 }}>
          <h1>调试面板</h1>
          <p className="lead">校准阈值、雷点规则、好感度都是可调参数，改完立即生效。这里也能看到"双向分身"的另一侧在说什么。</p>

          <div className="debug">
            <div className="debug-card">
              <h3>校准期阈值</h3>
              <div className="debug-row"><label>最少天数</label><input type="number" value={config.calibrationDays} onChange={(e) => setNumber('calibrationDays', e.target.value)} /></div>
              <div className="debug-row"><label>最少消息样本</label><input type="number" value={config.calibrationMinMessages} onChange={(e) => setNumber('calibrationMinMessages', e.target.value)} /></div>
              <div className="debug-row"><label>最少场景覆盖</label><input type="number" value={config.calibrationMinScenes} onChange={(e) => setNumber('calibrationMinScenes', e.target.value)} /></div>
              <div className="debug-row"><label>置信度替代天数阈值</label><input type="number" step="0.05" min="0" max="1" value={config.calibrationConfidence} onChange={(e) => setNumber('calibrationConfidence', e.target.value)} /></div>
              <div className="debug-row"><label>初始好感度</label><input type="number" value={config.affinityStart} onChange={(e) => setNumber('affinityStart', e.target.value)} /></div>
              <div className="debug-row"><label>好感度上限</label><input type="number" value={config.affinityMax} onChange={(e) => setNumber('affinityMax', e.target.value)} /></div>
              <div className="debug-row"><label>自定义内容语义权重</label><input type="number" value={config.semanticWeight} onChange={(e) => setNumber('semanticWeight', e.target.value)} /></div>
              <div className="debug-row"><label>分身打字基准延迟(ms)</label><input type="number" value={config.replyDelayMs} onChange={(e) => setNumber('replyDelayMs', e.target.value)} /></div>
              <div className="debug-row"><label>等你说完的停顿(ms)</label><input type="number" value={config.composeWaitMs} onChange={(e) => setNumber('composeWaitMs', e.target.value)} /></div>
              <div className="debug-row"><label>主动找话题间隔(ms)</label><input type="number" value={config.proactiveIntervalMs} onChange={(e) => setNumber('proactiveIntervalMs', e.target.value)} /></div>
              <div style={{ fontSize: 11, color: 'var(--text-sub)', lineHeight: 1.7, marginTop: 10 }}>
                画像置信度达标（默认 0.75）且消息样本达标时，会自动替代「天数」解锁匹配——模仿风格看样本密度，不该被日历天数卡住。想立刻进聊天界面，用下面的「跳过校准」。语义权重建议 4~8。
              </div>
            </div>

            <div className="debug-card">
              <h3>运行状态</h3>
              <div className="kv"><span>AI 引擎</span><span>{state.engine === 'llm' ? 'LLM（OpenAI 兼容）' : '本地 mock 引擎'}</span></div>
              <div className="kv"><span>本地用户数</span><span>{state.stats.users}</span></div>
              <div className="kv"><span>会话数</span><span>{state.stats.pairs}</span></div>
              <div className="kv"><span>消息数</span><span>{state.stats.messages}</span></div>
              <div className="kv"><span>画像置信度</span><span>{Math.round((state.user?.style.confidence ?? 0) * 100)}%</span></div>
              <div className="kv"><span>自定义表情包 / 照片</span><span>{state.user?.stickers?.length ?? 0} / {state.user?.photos?.length ?? 0}</span></div>
              <div className="kv"><span>关联平台意愿</span><span>{state.user?.questionnaire.socialLinks?.join('、') || '未勾选'}</span></div>
              <div className="kv"><span>校准是否卡在天数</span><span>{state.status?.confidenceShortcut ? '已由置信度替代' : state.status?.requirements.days.met ? '否' : '是'}</span></div>
              <div className="kv"><span>语义权重</span><span>{state.config.semanticWeight} 分上限</span></div>
              {fallback ? <div className="kv"><span>LLM 回退原因</span><span style={{ color: 'var(--danger)' }}>{fallback.slice(0, 60)}</span></div> : null}
              <div className="actions" style={{ marginTop: 14 }}>
                <button className="btn primary sm" disabled={!state.user} onClick={skipToChat}>跳过校准 → 直接聊天</button>
                <button className="btn sm" onClick={seedDemo}>生成演示用户</button>
                <button className="btn danger sm" onClick={reset}>清空本地数据</button>
              </div>
            </div>
          </div>

          <div className="section-title">雷点与共情规则</div>
          <div className="debug-card">
            {config.triggerRules.map((rule, index) => (
              <div className="rule-row" key={rule.id}>
                <span className="name">{rule.name}</span>
                <span className="kw" title={rule.keywords.join('、')}>{rule.keywords.slice(0, 6).join('、')}{rule.keywords.length > 6 ? '…' : ''}</span>
                <input
                  type="text"
                  value={rule.keywords.join('、')}
                  onChange={(e) => updateRule(index, { keywords: e.target.value.split(/[,，、\s]+/).filter(Boolean) })}
                  title="关键词，用逗号分隔"
                />
                <input type="number" value={rule.delta} onChange={(e) => updateRule(index, { delta: Number(e.target.value) || 0 })} title="好感度变化" />
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                  <input type="checkbox" checked={rule.enabled} onChange={(e) => updateRule(index, { enabled: e.target.checked })} />启用
                </label>
              </div>
            ))}
            <div style={{ fontSize: 11, color: 'var(--text-sub)', marginTop: 10 }}>
              关键词按顺序命中即累加好感度；绝对值最大的规则决定本轮回复语气。关键词可直接改。
            </div>
          </div>

          <div className="section-title">理解层 · 分身回复前先判断了什么</div>
          <div className="debug-card">
            <div className="kv"><span>最近一次判断</span><span>{insight || '发一条消息后，这里会显示意图、情绪与需要的情绪价值'}</span></div>
            <div style={{ fontSize: 11, color: 'var(--text-sub)', lineHeight: 1.7, marginTop: 10 }}>
              连续发几条消息会被合并成一次理解，等你说完才回复；回复按打字速度延迟并显示「对方正在输入中」。
              接 LLM 时这段判断会写进 system prompt，让真实模型也按同一套情绪需求来回应。
            </div>
          </div>

          <div className="section-title">双向分身 · 另一侧在说什么</div>
          <div className="debug-card">
            {mirror.length ? (
              <div className="mirror-list">
                {mirror.map((message) => <div key={message.id}>你的分身 → {message.content}</div>)}
              </div>
            ) : (
              <div className="mirror-list">发一条消息后，这里会显示"你的分身"用你的口吻在对方视角回的话（不进入当前会话）。</div>
            )}
          </div>

          <div className="actions">
            <button className="btn primary" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存全部参数'}</button>
            <button className="btn" onClick={async () => { await refresh(); notify('已刷新状态'); }}>刷新状态</button>
          </div>
        </div>
      </div>
    </div>
  );
}
