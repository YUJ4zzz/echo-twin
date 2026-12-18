/** 端到端冒烟测试：先 npm run dev / npm run start，再 node scripts/smoke.mjs */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function call(path, body) {
  const init = body === undefined
    ? undefined
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const response = await fetch(`${BASE}${path}`, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} → ${response.status}: ${JSON.stringify(data)}`);
  return data;
}
const assert = (condition, message) => {
  if (!condition) throw new Error(`断言失败: ${message}`);
  console.log(`  ✓ ${message}`);
};

async function main() {
  console.log(`EchoTwin 冒烟测试 → ${BASE}\n`);
  const home = await fetch(`${BASE}/`);
  assert(home.ok, `首页可访问 (${home.status})`);

  await call('/api/reset', {});
  const profile = await call('/api/profile', {
    nickname: '测试用户',
    avatar: '🙂',
    consentDisclosed: true,
    questionnaire: {
      gender: 'other', age: 24, hometown: '浙江杭州', city: '杭州',
      languages: ['中文'], expectedGenders: ['any'],
      interests: ['音乐', '猫', '美食'], companionStyle: 'gentle',
      activeHours: 'night', bio: '喜欢半夜听歌和拍猫', dealBreakers: ['催促'],
    },
  });
  assert(Boolean(profile.userId), '创建用户与问卷');
  const userId = profile.userId;

  const first = await call('/api/chat/calibration', { userId, text: '今天下班好早，终于能歇一会儿了' });
  assert(first.messages.length >= 2, '校准期收发消息并更新画像');
  assert(first.status.messageCount === 1, '画像样本计数正确');

  await call('/api/config', { calibrationDays: 0, calibrationMinMessages: 8, calibrationMinScenes: 1 });
  const batch = await call('/api/calibration/batch', { userId, samples: ['今天好累', '哈哈哈好开心', '其实我觉得细节更重要', '抱抱你别难过'] });
  assert(batch.status.ready === true, `批量样本后校准达标 (${batch.inserted} 条)`);

  const matched = await call('/api/match', { userId });
  assert(Boolean(matched.pair && matched.partner), `匹配成功：${matched.partner?.nickname} / ${matched.score} 分`);
  assert(matched.messages.length >= 1, '分身发送开场白');

  const warm = await call('/api/chat/send', {
    userId, pairId: matched.pair.id, text: '今天看到一只猫，谢谢你陪我聊天～',
  });
  assert(warm.messages.length >= 2, '分身按画像回复');
  assert(warm.trigger.delta > 0, `共情关键词提升好感度 (+${warm.trigger.delta})`);
  assert(warm.mirror.length >= 1, '双向分身镜像消息');

  const rude = await call('/api/chat/send', { userId, pairId: matched.pair.id, text: '烦死了别烦我' });
  assert(rude.trigger.delta < 0, `雷点降低好感度 (${rude.trigger.delta})`);
  assert(rude.affinity < warm.affinity, '好感度随雷点下降');

  const state = await call(`/api/state?userId=${userId}`);
  assert(state.messages.length >= 5, `状态接口返回完整会话 (${state.messages.length} 条)`);
  assert(state.engine === 'mock' || state.engine === 'llm', `AI 引擎：${state.engine}`);

  console.log('\n全部通过 ✓');
}

main().catch((error) => {
  console.error(`\n冒烟测试失败：${error.message}`);
  process.exit(1);
});
