import { desiredEngine } from './ai';
import type { StateResponse } from './api-types';
import { calibrationStatus } from './persona';
import { getData, save } from './store';
import type { ChatMessage, Pair } from './types';

export async function buildState(userId?: string | null): Promise<StateResponse> {
  const data = await getData();
  const user = userId
    ? (data.users.find((item) => item.id === userId) ?? null)
    : (data.users.find((item) => !item.isDemo) ?? null);
  const pair = user
    ? (data.pairs.find((item) => item.status === 'active' && (item.userA === user.id || item.userB === user.id)) ?? null)
    : null;
  const partner = pair && user
    ? (data.users.find((item) => item.id === (pair.userA === user.id ? pair.userB : pair.userA)) ?? null)
    : null;
  const messages = pair
    ? data.messages.filter((item) => item.pairId === pair.id).sort((a, b) => a.at - b.at)
    : [];

  return {
    ok: true,
    user,
    status: user ? calibrationStatus(user, data.config) : null,
    pair,
    partner,
    messages,
    calibrationMessages: user?.calibrationMessages ?? [],
    config: data.config,
    engine: desiredEngine(),
    stats: { users: data.users.length, pairs: data.pairs.length, messages: data.messages.length },
  };
}

export function partnerIdOf(pair: Pair, userId: string): string {
  return pair.userA === userId ? pair.userB : pair.userA;
}

export function affinityOf(pair: Pair, userId: string): number {
  return pair.userA === userId ? pair.affinityAB : pair.affinityBA;
}

export function setAffinity(pair: Pair, userId: string, value: number): void {
  if (pair.userA === userId) pair.affinityAB = value;
  else pair.affinityBA = value;
}

export async function appendMessages(messages: ChatMessage[]): Promise<void> {
  const data = await getData();
  data.messages.push(...messages);
  await save();
}
