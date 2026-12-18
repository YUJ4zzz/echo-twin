import { freeTextOf, semanticSimilarity } from './semantic';
import type { Pair, StyleProfile, User } from './types';
import { clamp, round, topKeys, uid } from './util';

const ANY = ['any', '不限', '随便', '都可以', '无偏好'];
const isAny = (value: string): boolean => ANY.some((word) => value.toLowerCase().includes(word));

const overlap = (a: string[], b: string[]): string[] =>
  a.filter((item) => b.some((other) => other === item || other.includes(item) || item.includes(other)));

/** 参考常见交友平台的加权打分：硬性偏好优先，软性偏好按重合度给分 */
export function questionnaireScore(a: User, b: User, semanticWeight = 6): { score: number; reasons: string[] } {
  const qa = a.questionnaire;
  const qb = b.questionnaire;
  let score = 0;
  const reasons: string[] = [];

  // 1. 期望性别双向匹配（20）
  const bFitsA = qa.expectedGenders.some((g) => isAny(g) || g === qb.gender);
  const aFitsB = qb.expectedGenders.some((g) => isAny(g) || g === qa.gender);
  if (bFitsA && aFitsB) {
    score += 20;
    reasons.push('性别偏好双向吻合');
  } else if (bFitsA || aFitsB) {
    score += 8;
    reasons.push('性别偏好单向吻合');
  }

  // 2. 语言重叠（15）
  const commonLanguages = overlap(qa.languages, qb.languages);
  if (commonLanguages.length) {
    score += 15;
    reasons.push(`共同语言：${commonLanguages.slice(0, 2).join('、')}`);
  }

  // 3. 地域：家乡 / 现居城市（15）
  const sameHometown = qa.hometown && qb.hometown && (qa.hometown === qb.hometown || qa.hometown.includes(qb.hometown) || qb.hometown.includes(qa.hometown));
  const sameCity = qa.city && qb.city && (qa.city === qb.city || qa.city.includes(qb.city) || qb.city.includes(qa.city));
  if (sameHometown) {
    score += 15;
    reasons.push('老乡');
  } else if (sameCity) {
    score += 10;
    reasons.push(`同城：${qa.city}`);
  }

  // 4. 兴趣标签（20）
  const commonInterests = overlap(qa.interests, qb.interests);
  if (commonInterests.length) {
    const ratio = commonInterests.length / Math.max(new Set([...qa.interests, ...qb.interests]).size, 1);
    score += round(8 + clamp(ratio, 0, 1) * 12, 1);
    reasons.push(`共同兴趣：${commonInterests.slice(0, 3).join('、')}`);
  }

  // 5. 陪伴风格互补（12）
  if (qa.companionStyle === qb.companionStyle) {
    score += 9;
    reasons.push('陪伴节奏相近');
  } else if (
    (qa.companionStyle === 'gentle' && qb.companionStyle === 'chatty') ||
    (qa.companionStyle === 'chatty' && qb.companionStyle === 'gentle')
  ) {
    score += 12;
    reasons.push('陪伴风格互补');
  }

  // 6. 年龄差（8）
  const ageGap = Math.abs((qa.age || 24) - (qb.age || 24));
  score += round(clamp(8 - ageGap * 0.8, 0, 8), 1);

  // 7. 活跃时段（5）
  if (qa.activeHours && qa.activeHours === qb.activeHours) {
    score += 5;
    reasons.push('作息同步');
  }

  // 8. 雷点避让：对方资料里出现你明确排斥的词则扣分
  const partnerText = [qb.bio, qb.interests.join(' '), ...(qb.customTags ?? [])].join(' ');
  const dealBreakerHits = qa.dealBreakers.filter((word) => word && partnerText.includes(word));
  if (dealBreakerHits.length) score -= 10;

  // 9. 自定义内容语义相似（低权重）：把双方自由文本映射到概念后比较，
  //    "看电影/追剧"这类不同说法归到同一概念，因此能匹配到"意思相同"的人。
  const semantic = semanticSimilarity(freeTextOf(qa), freeTextOf(qb));
  if (semantic.score > 0) {
    const bonus = round(semantic.score * semanticWeight, 1);
    score += bonus;
    if (semantic.shared.length) {
      reasons.push(`想法相近：${semantic.shared.slice(0, 3).join('、')}`);
    }
  }

  return { score: round(clamp(score, 0, 100), 1), reasons };
}

/** 画像相似度只占很小的权重：匹配看偏好，画像用来"演"对方 */
export function styleSimilarity(a: StyleProfile, b: StyleProfile): number {
  if (!a.messageCount || !b.messageCount) return 0.5;
  const lengthDiff = Math.abs(a.avgLength - b.avgLength) / 30;
  const emojiDiff = Math.abs(a.emojiRate - b.emojiRate);
  const warmthDiff = Math.abs(a.warmth - b.warmth);
  const playDiff = Math.abs(a.playfulness - b.playfulness);
  const styleHit = a.sentenceStyle === b.sentenceStyle ? 1 : 0;
  const commonTopics = topKeys(a.topics, 8).filter((topic) => b.topics[topic]);
  return round(
    clamp(
      0.35 * (1 - clamp(lengthDiff, 0, 1)) +
        0.2 * (1 - emojiDiff) +
        0.15 * (1 - warmthDiff) +
        0.1 * (1 - playDiff) +
        0.1 * styleHit +
        0.1 * clamp(commonTopics.length / 3, 0, 1),
      0,
      1,
    ),
    3,
  );
}

export interface MatchCandidate {
  user: User;
  score: number;
  reasons: string[];
}

export function findBestMatch(
  me: User,
  users: User[],
  pairs: Pair[],
  semanticWeight = 6,
): MatchCandidate | null {
  const pairedIds = new Set(pairs.flatMap((pair) => [pair.userA, pair.userB]));
  const candidates = users.filter((user) => user.id !== me.id && !pairedIds.has(user.id));
  if (!candidates.length) return null;
  const ranked = candidates
    .map((user) => {
      const base = questionnaireScore(me, user, semanticWeight);
      const similarity = styleSimilarity(me.style, user.style);
      return { user, score: round(clamp(base.score + similarity * 5, 0, 100), 1), reasons: base.reasons };
    })
    .sort((a, b) => b.score - a.score);
  return ranked[0];
}

export function createPair(me: User, candidate: MatchCandidate, affinityStart: number): Pair {
  return {
    id: uid('pair_'),
    userA: me.id,
    userB: candidate.user.id,
    score: candidate.score,
    reasons: candidate.reasons,
    createdAt: Date.now(),
    affinityAB: affinityStart,
    affinityBA: affinityStart,
    status: 'active',
  };
}
