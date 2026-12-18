import { emptyStyle, updateStyle } from './persona';
import type { StyleProfile, User } from './types';
import { uid } from './util';

interface DemoSpec {
  nickname: string;
  avatar: string;
  gender: string;
  hometown: string;
  city: string;
  languages: string[];
  expectedGenders: string[];
  age: number;
  interests: string[];
  companionStyle: 'gentle' | 'chatty' | 'quiet' | 'humorous';
  activeHours: string;
  bio: string;
  dealBreakers: string[];
  samples: string[];
  stickers: string[];
}

const DEMOS: DemoSpec[] = [
  {
    nickname: '林小满',
    avatar: '🌙',
    gender: 'female',
    hometown: '浙江杭州',
    city: '杭州',
    languages: ['中文', '英语'],
    expectedGenders: ['male', 'any'],
    age: 23,
    interests: ['音乐', '美食', '猫', '拍照', '奶茶', '旅行'],
    companionStyle: 'chatty',
    activeHours: 'night',
    bio: '喜欢半夜发呆和拍猫，话多但很好哄',
    dealBreakers: ['已读不回'],
    stickers: ['🥺', '🐱', '🧋', '✨'],
    samples: [
      '哈哈哈今天也太热了吧', '刚买了杯奶茶 好开心🥺', '你今天怎么样呀',
      '我刚刚拍到一只超肥的猫！', '呜呜今天加班好累', '抱抱你 别难过啦',
      '这个我超喜欢哈哈哈', '早点睡哦～', '给你看看我今天的晚饭',
      '嗯嗯我在听！', '刚刚洗完澡 舒服', '啊真的吗！',
      '我觉得还是顺其自然吧', '别熬太晚啦 心疼', '哈哈哈笑死我了',
      '今天天气好好 想出去走走', '你也早点休息呀', '刚听到一首超好听的歌',
      '我不太舒服 想躺一会儿', '谢谢你陪我聊天✨', '明天再跟你说～',
    ],
  },
  {
    nickname: '阿澈',
    avatar: '🎧',
    gender: 'male',
    hometown: '四川成都',
    city: '上海',
    languages: ['中文'],
    expectedGenders: ['female', 'any'],
    age: 26,
    interests: ['电影', '游戏', '音乐', '运动', '咖啡', '书'],
    companionStyle: 'gentle',
    activeHours: 'night',
    bio: '慢热，习惯把事情想清楚再说，不太会主动但很稳',
    dealBreakers: ['催促', '查岗'],
    stickers: ['🫶', '🌙'],
    samples: [
      '今天把拖了很久的事情做完了，稍微松一口气。', '我觉得其实不用太着急，慢慢来就好。',
      '刚看完一部电影，结尾留了点空白，反倒挺喜欢。', '你那边还顺利吗？',
      '如果累了就先歇着，不用勉强回我。', '我这边下了点雨，适合待在家里听歌。',
      '认真想了想，可能还是相处时的细节更重要。', '嗯，我记住了。',
      '不太确定是不是我理解偏了，你可以再说说。', '别给自己太大压力。',
      '周末打算去趟书店，顺便喝杯咖啡。', '有时候安静待着也挺好的。',
      '谢谢你说这些，我挺在意的。', '我可能回复得慢一点，但会看。',
      '今天遇到一件小事，想了半天还是觉得有点好笑。',
    ],
  },
];

function buildStyle(spec: DemoSpec): StyleProfile {
  let style = emptyStyle();
  const start = Date.now() - 8 * 86_400_000;
  spec.samples.forEach((text, index) => {
    style = updateStyle(style, text, 'text', start + index * 3_600_000);
  });
  spec.stickers.forEach((sticker, index) => {
    style = updateStyle(style, sticker, 'sticker', start + (spec.samples.length + index) * 3_600_000);
  });
  return style;
}

/** 演示用的"照片"：内联 SVG，不请求任何外部资源 */
function demoPhoto(caption: string, from: string, to: string, emoji: string): { id: string; caption: string; image: string; at: number } {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="320" height="220" fill="url(#g)"/><text x="160" y="125" text-anchor="middle" font-size="72">${emoji}</text></svg>`;
  return {
    id: uid('photo_'),
    caption,
    image: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    at: Date.now() - 3_600_000,
  };
}

export function makeDemoUser(index = 0): User {
  const spec = DEMOS[index % DEMOS.length];
  return {
    id: uid('demo_'),
    nickname: spec.nickname,
    avatar: spec.avatar,
    createdAt: Date.now() - 9 * 86_400_000,
    questionnaire: {
      gender: spec.gender,
      hometown: spec.hometown,
      city: spec.city,
      languages: spec.languages,
      expectedGenders: spec.expectedGenders,
      age: spec.age,
      interests: spec.interests,
      companionStyle: spec.companionStyle,
      activeHours: spec.activeHours,
      bio: spec.bio,
      dealBreakers: spec.dealBreakers,
      customTags: index % DEMOS.length === 0 ? ['喜欢半夜拍猫', '情绪价值比道理重要'] : ['周末去书店', '不喜欢被催'],
      customAnswers: index % DEMOS.length === 0
        ? [{ id: 'ca_1', question: '理想中的陪伴是什么样', answer: '不用一直说话，但发消息有人接住就好' }]
        : [{ id: 'ca_1', question: '周末一般怎么过', answer: '找个安静的地方看书喝咖啡，慢慢来不着急' }],
      socialLinks: index % DEMOS.length === 0 ? ['Instagram', '小红书'] : [],
      sharePhotos: true,
      allowProactive: true,
    },
    style: buildStyle(spec),
    calibrationMessages: [],
    isDemo: true,
    consentDisclosed: true,
    stickers: [],
    photos: index % DEMOS.length === 0
      ? [demoPhoto('刚拍到的胖猫 🐱', '#ffe8c7', '#ffc6d9', '🐱'), demoPhoto('今天的奶茶', '#d8f0ff', '#e7ddff', '🧋')]
      : [demoPhoto('下雨天的窗外', '#cfe0f5', '#e8eef7', '☔')],
  };
}

export const DEMO_COUNT = DEMOS.length;
