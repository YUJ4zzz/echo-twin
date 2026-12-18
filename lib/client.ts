import type { StateResponse } from './api-types';
import type { ChatMessage, RuntimeConfig } from './types';

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `请求失败 (${response.status})`);
  return data;
}

export const post = <T,>(path: string, body: unknown): Promise<T> =>
  api<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const getState = (userId?: string | null): Promise<StateResponse> =>
  api<StateResponse>(`/api/state${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`);

export interface SendResult {
  ok: boolean;
  messages: ChatMessage[];
  mirror: ChatMessage[];
  affinity: number;
  trigger: { name: string; delta: number; tone: string };
  engine: 'llm' | 'mock';
  fallbackReason?: string;
  /** 理解层给出的意图/情绪判断，调试面板可见 */
  insight?: string;
  /** 本次等用户说完后合并了几条消息 */
  waited?: number;
}

export interface CalibrationResult {
  ok: boolean;
  messages: { id: string; role: 'user' | 'ai'; content: string; kind: string; at: number }[];
  calibrationMessages: StateResponse['calibrationMessages'];
  status: StateResponse['status'];
  engine: 'llm' | 'mock';
  fallbackReason?: string;
}

export const saveConfig = (config: RuntimeConfig): Promise<{ ok: boolean }> =>
  post<{ ok: boolean }>('/api/config', config);
