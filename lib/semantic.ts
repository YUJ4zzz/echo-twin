/**
 * 轻量语义相似：不依赖外部模型，用「概念词典 + 中文滑窗」把自由文本映射到概念向量。
 * 目的：让用户自己写的自定义内容也能和意思相近的人匹配上，而不是只能匹配预设标签。
 * 这是可替换模块——将来接 embedding / LLM 时只需换掉 semanticSimilarity 的实现。
 */

/** 近义表达归到同一概念：解决"看电影"和"追剧"、"撸猫"和"猫奴"字面不同但意思相近 */
export const CONCEPTS: Record<string, string[]> = {
  音乐: ['音乐', '听歌', '唱歌', '吉他', '钢琴', '乐队', 'livehouse', '耳机', '歌单', '作曲'],
  电影: ['电影', '看剧', '追剧', '影院', '影评', '纪录片', '刷剧', '综艺'],
  游戏: ['游戏', '开黑', '手游', 'steam', '主机', '打副本', '王者', '原神', '电竞'],
  美食: ['美食', '做饭', '下厨', '吃货', '探店', '烘焙', '夜宵', '料理', '好吃'],
  咖啡奶茶: ['咖啡', '奶茶', '拿铁', '手冲', '咖啡馆', '果茶'],
  猫狗: ['猫', '猫奴', '撸猫', '吸猫', '狗狗', '铲屎官', '宠物', '毛孩子'],
  旅行: ['旅行', '旅游', '出游', '自驾', '徒步', '看海', '景点', '出差路上'],
  拍照: ['拍照', '摄影', '相机', '胶片', '出片', '随手拍', '构图'],
  运动: ['运动', '健身', '夜跑', '跑步', '瑜伽', '游泳', '打球', '爬山'],
  读书: ['读书', '看书', '小说', '书单', '书店', '文学', '阅读'],
  二次元: ['动漫', '番剧', '漫画', 'cos', '二次元', '手办'],
  代码设计: ['代码', '编程', '开发', '设计', '前端', '后端', '产品', '画画', '插画'],
  夜猫子: ['熬夜', '夜猫', '半夜', '失眠', '晚睡', '深夜', '通宵'],
  安静: ['安静', '慢热', '独处', '宅', '不爱说话', '话少', '内向', 'i人'],
  热闹: ['话多', '热闹', '外向', 'e人', '话痨', '社交'],
  情绪陪伴: ['陪我', '倾听', '情绪价值', '有人说话', '安慰', '抱抱', '哄我', '陪聊'],
  分享日常: ['分享日常', '碎碎念', '随手分享', '发照片', '记录生活', '日常碎片'],
  慢节奏: ['慢慢来', '不着急', '顺其自然', '佛系', '松弛', '不催'],
  认真关系: ['认真', '长期', '稳定', '走心', '真诚', '不敷衍'],
  天气季节: ['天气', '下雨', '下雪', '出太阳', '秋天', '春天', '夏天', '降温'],
  工作学业: ['加班', '上班', '下班', '工作', '考试', '论文', '毕业', '实习', '通勤'],
  家人朋友: ['家人', '朋友', '室友', '同学', '爸妈', '闺蜜'],
  睡眠: ['睡觉', '早点睡', '起床', '赖床', '午睡', '做梦'],
  宠物植物: ['养花', '绿植', '多肉', '植物', '阳台'],
  城市生活: ['同城', '散步', 'citywalk', '逛街', '菜市场', '地铁'],
  幽默: ['搞笑', '段子', '逗我', '沙雕', '笑点', '幽默'],
  浪漫: ['仪式感', '惊喜', '小礼物', '看星星', '日落', '海边'],
};

const normalize = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ');

/** 抽出文本命中的概念集合（去重） */
export function conceptsOf(texts: string[]): Set<string> {
  const joined = normalize(texts.join(' '));
  const found = new Set<string>();
  for (const [concept, words] of Object.entries(CONCEPTS)) {
    if (words.some((word) => joined.includes(normalize(word)))) found.add(concept);
  }
  return found;
}

/** 中文按 2-3 字滑窗切出"词"，英文按单词；用于字面重合的弱加分 */
function tokensOf(texts: string[]): Set<string> {
  const tokens = new Set<string>();
  for (const raw of texts) {
    const text = normalize(raw);
    for (const word of text.match(/[a-z]{2,}/g) ?? []) tokens.add(word);
    for (const chunk of text.match(/[\u4e00-\u9fa5]{2,}/g) ?? []) {
      for (let i = 0; i + 2 <= chunk.length; i++) tokens.add(chunk.slice(i, i + 2));
      if (chunk.length >= 3) for (let i = 0; i + 3 <= chunk.length; i++) tokens.add(chunk.slice(i, i + 3));
    }
  }
  return tokens;
}

export interface SemanticResult {
  /** 0~1，概念相似为主，字面重合为辅 */
  score: number;
  /** 双方共同命中的概念，用于匹配理由展示 */
  shared: string[];
}

export function semanticSimilarity(aTexts: string[], bTexts: string[]): SemanticResult {
  if (!aTexts.length || !bTexts.length) return { score: 0, shared: [] };
  const a = conceptsOf(aTexts);
  const b = conceptsOf(bTexts);
  const shared: string[] = [...a].filter((concept) => b.has(concept));
  const union = new Set([...a, ...b]);
  const conceptScore = union.size ? shared.length / union.size : 0;

  const ta = tokensOf(aTexts);
  const tb = tokensOf(bTexts);
  let overlap = 0;
  for (const token of ta) if (tb.has(token)) overlap += 1;
  const literalScore = Math.min(ta.size, tb.size) ? overlap / Math.min(ta.size, tb.size) : 0;

  // 概念为主（0.8），字面为辅（0.2）；双方都写了内容时给一点基础分
  const score = Math.min(1, conceptScore * 0.8 + Math.min(literalScore, 1) * 0.2);
  return { score, shared };
}

/** 汇总一位用户所有"自由文本"：自定义标签、开放问答、自我介绍、兴趣 */
export function freeTextOf(q: {
  customTags?: string[];
  customAnswers?: { question?: string; answer?: string }[];
  bio?: string;
  interests?: string[];
  dealBreakers?: string[];
}): string[] {
  const texts: string[] = [];
  (q.customTags ?? []).forEach((tag) => texts.push(tag));
  (q.customAnswers ?? []).forEach((item) => {
    if (item.answer) texts.push(`${item.question ?? ''} ${item.answer}`);
  });
  if (q.bio) texts.push(q.bio);
  (q.interests ?? []).forEach((item) => texts.push(item));
  return texts.filter((text) => text.trim().length > 0);
}
