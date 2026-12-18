import fs from 'node:fs/promises';
import path from 'node:path';
import { buildDefaultConfig } from './config';
import type { AppData } from './types';

const DATA_DIR = path.join(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

declare global {
  // eslint-disable-next-line no-var
  var __echoTwinData: AppData | undefined;
  // eslint-disable-next-line no-var
  var __echoTwinWriteQueue: Promise<unknown> | undefined;
}

const initialData = (): AppData => ({
  users: [],
  pairs: [],
  messages: [],
  config: buildDefaultConfig(),
});

/** 兼容旧数据：补齐后加的字段，避免升级后读到 undefined */
function normalize(data: AppData): AppData {
  const defaults = buildDefaultConfig();
  data.users ??= [];
  data.pairs ??= [];
  data.messages ??= [];
  data.config = {
    ...defaults,
    ...(data.config ?? {}),
    triggerRules: data.config?.triggerRules?.length ? data.config.triggerRules : defaults.triggerRules,
  };
  // 兼容 v0.1.0 的本地数据：补齐问卷与自定义素材字段
  data.users.forEach((user) => {
    user.stickers ??= [];
    user.photos ??= [];
    const q = user.questionnaire;
    if (q) {
      q.customTags ??= [];
      q.customAnswers ??= [];
      q.socialLinks ??= [];
      q.sharePhotos ??= false;
      q.allowProactive ??= true;
    }
  });
  return data;
}

export async function getData(): Promise<AppData> {
  if (globalThis.__echoTwinData) return globalThis.__echoTwinData;
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    globalThis.__echoTwinData = normalize(JSON.parse(raw) as AppData);
  } catch {
    globalThis.__echoTwinData = initialData();
  }
  return globalThis.__echoTwinData;
}

/** 串行落盘，避免并发写互相覆盖 */
export async function save(): Promise<void> {
  const data = await getData();
  const snapshot = JSON.stringify(data, null, 2);
  const previous = globalThis.__echoTwinWriteQueue ?? Promise.resolve();
  const current = previous.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, snapshot, 'utf8');
  });
  globalThis.__echoTwinWriteQueue = current.catch(() => undefined);
  await current;
}

export async function resetData(): Promise<void> {
  globalThis.__echoTwinData = initialData();
  await save();
}
