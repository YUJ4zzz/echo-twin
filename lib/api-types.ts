import type {
  CalibrationMessage,
  CalibrationStatus,
  ChatMessage,
  Pair,
  RuntimeConfig,
  User,
} from './types';

export interface StateResponse {
  ok: boolean;
  user: User | null;
  status: CalibrationStatus | null;
  pair: Pair | null;
  partner: User | null;
  messages: ChatMessage[];
  calibrationMessages: CalibrationMessage[];
  config: RuntimeConfig;
  engine: 'llm' | 'mock';
  stats: { users: number; pairs: number; messages: number };
}

export interface ChatResponse {
  ok: boolean;
  messages: ChatMessage[];
  calibrationMessages: CalibrationMessage[];
  status: CalibrationStatus | null;
  engine: 'llm' | 'mock';
  fallbackReason?: string;
  trigger?: { name: string; delta: number; tone: string };
  affinity?: number;
}
