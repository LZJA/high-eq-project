import { describe, expect, it } from "vitest";
import { matchSavedPhrases } from "./phraseRecall";
import type { SavedPhrase } from "./api";

const PHRASES: SavedPhrase[] = [
  {
    id: "p1",
    content: "理解你这边着急，不过这块改动会影响主流程，我们排进二期优先处理你看行吗",
    reason: "拒绝客户免费加需求",
    sceneTag: "婉拒",
    roleBackground: "甲方客户",
    isPinned: true,
  },
  {
    id: "p2",
    content: "刚忙完才看到，确实是我没提前说清楚让你委屈了，今晚我来安排",
    reason: "伴侣生气时先接住情绪",
    sceneTag: "安抚",
    roleBackground: "伴侣",
    isPinned: false,
  },
  {
    id: "p3",
    content: "周四下午 3 点前能发我一版初稿吗，我这边好接力联调",
    reason: "礼貌催进度并给明确时间点",
    sceneTag: "催办",
    roleBackground: "同事",
    isPinned: false,
  },
];

describe("matchSavedPhrases", () => {
  it("recalls matching phrase by scene keywords and role background", () => {
    const matches = matchSavedPhrases("客户又想顺手加需求，怎么拒绝不伤和气", PHRASES, "客户");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].phrase.id).toBe("p1");
  });

  it("recalls comforting phrase when partner is upset", () => {
    const matches = matchSavedPhrases("她说不用解释了，明显有点委屈生气", PHRASES, "伴侣");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].phrase.id).toBe("p2");
  });

  it("returns empty array for very short or unrelated input", () => {
    expect(matchSavedPhrases("嗯", PHRASES)).toEqual([]);
    expect(matchSavedPhrases("今天天气真不错呀", PHRASES)).toEqual([]);
  });
});
