import type { SavedPhrase } from "./api";

const SCENE_KEYWORDS: Record<string, string[]> = {
  安抚: ["生气", "委屈", "抱歉", "对不起", "误会", "没事", "别气", "不开心", "冷战", "哄", "情绪", "烦"],
  婉拒: ["借钱", "帮忙", "加班", "不行", "拒绝", "没空", "不方便", "推掉", "不去", "改需求", "白嫖", "顺手"],
  催办: ["进度", "怎么样", "好了吗", "什么时候", "尽快", "急", "今天能", "今天前", "截止", "deadline", "催", "发我", "反馈"],
  升温: ["晚安", "想你", "周末", "约", "吃饭", "看电影", "下班", "可爱", "哈哈", "暧昧", "喜欢", "照片"],
};

function extractBigrams(text: string): Set<string> {
  const clean = text.replace(/[\s，。！？、,.!?;；:"'“”‘’()（）【】\[\]]+/g, "").toLowerCase();
  const grams = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) {
    grams.add(clean.slice(i, i + 2));
  }
  return grams;
}

export interface RecalledPhraseMatch {
  phrase: SavedPhrase;
  score: number;
  matchReason: string;
}

/**
 * 在主工作台输入消息时，实时零延迟召回个人话术库中的相似高分话术（0 点直接复用）
 */
export function matchSavedPhrases(
  query: string,
  phrases: SavedPhrase[],
  roleBackground?: string,
  limit = 2,
): RecalledPhraseMatch[] {
  const trimmed = query.trim();
  if (trimmed.length < 2 || !phrases.length) return [];

  const lowerQuery = trimmed.toLowerCase();
  const queryGrams = extractBigrams(trimmed);
  const lowerRole = (roleBackground || "").trim().toLowerCase();

  // 判断当前输入命中了哪些场景意图
  const matchedScenes = new Set<string>();
  for (const [scene, words] of Object.entries(SCENE_KEYWORDS)) {
    if (words.some((w) => lowerQuery.includes(w))) {
      matchedScenes.add(scene);
    }
  }

  const scored: RecalledPhraseMatch[] = [];
  for (const phrase of phrases) {
    let score = 0;
    let reason = "";

    const haystack = [
      phrase.content,
      phrase.reason || "",
      phrase.tags || "",
      phrase.folder || "",
      phrase.roleBackground || "",
    ]
      .join(" ")
      .toLowerCase();

    // 1. 直接子串命中（如输入了关键短词）
    if (trimmed.length <= 12 && haystack.includes(lowerQuery)) {
      score += 8;
      reason = "关键词命中";
    }

    // 2. 二元组重合度
    if (queryGrams.size > 0) {
      const phraseGrams = extractBigrams(haystack);
      let overlap = 0;
      queryGrams.forEach((g) => {
        if (phraseGrams.has(g)) overlap++;
      });
      if (overlap >= 2) {
        score += Math.min(10, overlap * 2.2);
        if (!reason) reason = "语境高度相似";
      }
    }

    // 3. 场景标签匹配（安抚 / 婉拒 / 催办 / 升温）
    if (phrase.sceneTag && matchedScenes.has(phrase.sceneTag)) {
      score += 4.5;
      if (!reason) reason = `同属「${phrase.sceneTag}」场景`;
    }

    // 4. 角色背景匹配加权（仅在已有语义或场景相关性时加分）
    if (score > 0 && lowerRole && phrase.roleBackground) {
      const phraseRole = phrase.roleBackground.toLowerCase();
      if (phraseRole.includes(lowerRole) || lowerRole.includes(phraseRole)) {
        score += 2;
      }
    }

    if (score >= 4) {
      if (phrase.isPinned) score += 0.6;
      scored.push({
        phrase,
        score,
        matchReason: reason || "相似话术",
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
