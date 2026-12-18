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

const TINY_IMAGE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#fcc"/></svg>');
const HISTORY_LINES = [
  '今天下班好早，终于能歇一会儿了', '刚刚看到一只超胖的橘猫，笑死我了哈哈哈',
  '其实我觉得相处还是细节比较重要', '最近有点累，事情堆在一起有点喘不过气',
  '给你看看我今天的晚饭～还挺好吃的', '谢谢你还愿意听我说这些',
  '周末打算出去走走，天气好像不错', '我不太喜欢被一直催，会有点烦',
  '刚听到一首歌，莫名有点想哭', '嗯嗯，你说的我记住啦',
];

async function main() {
  console.log(`EchoTwin 冒烟测试 → ${BASE}\n`);
  const home = await fetch(`${BASE}/`);
  assert(home.ok, `首页可访问 (${home.status})`);

  await call('/api/reset', {});
  const config = await call('/api/config', {});
  assert(config.config.semanticWeight >= 0 && config.config.replyDelayMs > 0, '新增可调参数已生效（语义权重 / 打字延迟）');
  assert(config.config.calibrationConfidence === 0.75, '置信度替代天数阈值默认 0.75');

  const profile = await call('/api/profile', {
    nickname: '测试用户',
    avatar: '🙂',
    consentDisclosed: true,
    questionnaire: {
      gender: 'other', age: 24, hometown: '浙江杭州', city: '杭州',
      languages: ['中文'], expectedGenders: ['any'],
      interests: ['音乐', '猫', '美食'], companionStyle: 'gentle',
      activeHours: 'night', bio: '喜欢半夜听歌和拍猫', dealBreakers: ['催促'],
      customTags: ['喜欢半夜拍猫', '情绪价值比道理重要'],
      customAnswers: [{ question: '理想中的陪伴', answer: '不用一直说话，但发消息有人接住就好' }],
      socialLinks: ['Instagram'], sharePhotos: true, allowProactive: true,
    },
  });
  assert(Boolean(profile.userId), '创建用户与扩展问卷（自定义标签/开放问答/平台意愿）');
  const userId = profile.userId;

  const sticker = await call('/api/assets', { userId, action: 'sticker', image: TINY_IMAGE, label: '我的表情' });
  assert(Boolean(sticker.sticker?.id), '上传图片生成自定义表情包');
  const photo = await call('/api/assets', { userId, action: 'photo', image: TINY_IMAGE, caption: '随手拍的' });
  assert(Boolean(photo.photo?.id), '上传自己的日常照片');

  const first = await call('/api/chat/calibration', { userId, text: '今天下班好早，终于能歇一会儿了' });
  assert(first.messages.length >= 2, '校准期收发消息并更新画像');
  assert(first.status.messageCount === 1, '画像样本计数正确');

  const mirrored = await call('/api/chat/calibration', { userId, text: '哈哈那只猫真的太胖了', mirror: true });
  assert(mirrored.messages.length >= 2 && Boolean(mirrored.engine), '镜像口吻模式可正常回话');
  const calImage = await call('/api/chat/calibration', {
    userId, text: '', kind: 'image', image: TINY_IMAGE, caption: '校准期发的图',
  });
  assert(calImage.messages.some((m) => m.kind === 'image' && Boolean(m.image)), '校准期也能发图片作为风格样本');

  // 真实聊天记录导入：不重复填充、不伪造聊天天数，靠画像置信度替代天数解锁
  const history = Array.from({ length: 160 }, (_, i) => HISTORY_LINES[i % HISTORY_LINES.length]);
  const imported = await call('/api/calibration/batch', { userId, samples: history, exact: true });
  assert(imported.inserted === 160, '聊天记录按原样导入（不重复填充）');
  assert(imported.status.daysElapsed < 1, '导入记录不伪造多天聊天跨度');
  assert(imported.status.confidenceShortcut === true, '画像置信度达标，替代天数门槛');
  assert(imported.status.ready === true, '样本/场景/置信度达标后可匹配（不再被 7 天卡住）');

  const matched = await call('/api/match', { userId });
  assert(Boolean(matched.pair && matched.partner), `匹配成功：${matched.partner?.nickname} / ${matched.score} 分`);
  assert(matched.messages.length >= 1, '分身发送开场白');
  console.log(`    匹配理由：${matched.reasons.join('、')}`);

  const warm = await call('/api/chat/send', {
    userId, pairId: matched.pair.id, text: '今天看到一只猫，谢谢你陪我聊天～',
  });
  assert(warm.messages.length >= 2, '分身按画像回复');
  assert(warm.trigger.delta > 0, `共情关键词提升好感度 (+${warm.trigger.delta})`);
  assert(warm.mirror.length >= 1, '双向分身镜像消息');
  assert(Boolean(warm.insight), `理解层给出意图判断：${warm.insight}`);

  // 连续两条消息合并成一次理解，模拟"等用户说完再回"
  const buffered = await call('/api/chat/send', {
    userId, pairId: matched.pair.id,
    batch: [
      { text: '今天加班到好晚', kind: 'text' },
      { text: '而且回来还下雨了', kind: 'text' },
    ],
  });
  assert(buffered.waited === 2, '连续两条消息合并为一次回复（不抢话）');
  assert(buffered.messages.filter((m) => m.fromTwin).length >= 1, '合并后仍给出一次针对性回复');

  const rude = await call('/api/chat/send', { userId, pairId: matched.pair.id, text: '烦死了别烦我' });
  assert(rude.trigger.delta < 0, `雷点降低好感度 (${rude.trigger.delta})`);
  assert(rude.affinity < warm.affinity, '好感度随雷点下降');

  const withImage = await call('/api/chat/send', {
    userId, pairId: matched.pair.id,
    batch: [{ text: '', kind: 'image', image: TINY_IMAGE, caption: '给你看张照片' }],
  });
  assert(withImage.messages.some((m) => m.kind === 'image'), '图片消息可发送与持久化');

  let sharedPhoto = false;
  let proactiveSample = '';
  for (let i = 0; i < 6; i += 1) {
    const proactive = await call('/api/chat/proactive', { userId, pairId: matched.pair.id, force: true });
    assert(proactive.messages?.length >= 1, `分身主动找话题/分享日常：${proactive.messages.map((m) => m.content).join(' | ')}`);
    assert(proactive.messages.every((m) => m.proactive === true), '主动消息带 proactive 标记');
    proactiveSample = proactive.messages.map((m) => m.content).join(' | ');
    if (proactive.messages.some((m) => m.kind === 'image' && m.image)) sharedPhoto = true;
    if (sharedPhoto) break;
  }
  assert(sharedPhoto, `关联平台/照片意愿能触发主动图片分享（抽样：${proactiveSample}）`);

  const state = await call(`/api/state?userId=${userId}`);
  assert(state.messages.length >= 8, `状态接口返回完整会话 (${state.messages.length} 条)`);
  assert(state.engine === 'mock' || state.engine === 'llm', `AI 引擎：${state.engine}`);
  assert(state.user.stickers.length === 1 && state.user.photos.length === 1, '状态包含自定义表情包与照片');
  assert(state.status?.requirements.confidence.required === 0.75, '状态返回置信度要求');

  // 调试跳过：完全没校准的新用户也能直接进匹配与聊天界面
  const fresh = await call('/api/profile', {
    nickname: '跳过测试', avatar: '🙂', consentDisclosed: true,
    questionnaire: {
      gender: 'other', age: 25, hometown: '上海', city: '上海',
      languages: ['中文'], expectedGenders: ['any'], interests: ['音乐'],
      companionStyle: 'gentle', activeHours: 'night', bio: '', dealBreakers: [],
      customTags: [], customAnswers: [], socialLinks: [], sharePhotos: true, allowProactive: true,
    },
  });
  const forced = await call('/api/match', { userId: fresh.userId, force: true });
  assert(Boolean(forced.pair), '跳过校准（force）可直接匹配');

  console.log('\n全部通过 ✓');
}

main().catch((error) => {
  console.error(`\n冒烟测试失败：${error.message}`);
  process.exit(1);
});
