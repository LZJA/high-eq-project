import { describe, expect, it } from "vitest";
import {
  isPresetCompatibleWithProfile,
  pickPresetBatch,
  resolveScenarioForProfile,
} from "./roleplayProfileMatch";
import type { RoleplayPreset } from "./api";

const PRESETS: RoleplayPreset[] = [
  {
    id: "work-raise",
    badge: "职场沟通",
    title: "找领导谈涨薪 / 升职",
    opponentRole: "直属领导",
    opponentPersona: "看重产出",
    userGoal: "争取调薪窗口",
    difficulty: "hard",
    openingHint: "今年预算很紧",
  },
  {
    id: "partner-conflict",
    badge: "亲密情侣",
    title: "和伴侣冷静化解冷战矛盾",
    opponentRole: "心里委屈但嘴硬的伴侣",
    opponentPersona: "在意态度",
    userGoal: "先接住委屈再把难处讲清楚",
    difficulty: "normal",
    openingHint: "不用解释了",
  },
  {
    id: "friend-loan",
    badge: "朋友社交",
    title: "婉拒朋友开口借钱或做担保",
    opponentRole: "手头紧的朋友",
    opponentPersona: "爱打感情牌",
    userGoal: "守住底线体面拒绝",
    difficulty: "normal",
    openingHint: "老同学突然借一万",
  },
  {
    id: "client-scope",
    badge: "客户商务",
    title: "拒绝客户免费加需求",
    opponentRole: "强势甲方",
    opponentPersona: "爱顺手提需求",
    userGoal: "守住排期与报价",
    difficulty: "normal",
    openingHint: "要求顺手加新报表",
  },
];

describe("roleplayProfileMatch", () => {
  it("auto-matches partner scenario instead of boss salary raise for partner profile", () => {
    const resolved = resolveScenarioForProfile(
      { name: "鸽子", relationship: "伴侣", personality: "热情开朗，注重情感" },
      PRESETS,
    );
    expect(resolved.matchedPreset?.id).toBe("partner-conflict");
    expect(resolved.scenarioTitle).toContain("鸽子");
    expect(resolved.scenarioTitle).not.toContain("涨薪");
    expect(resolved.opponentRole).toBe("鸽子（伴侣）");
    expect(resolved.userGoal).toContain("委屈");
  });

  it("detects conflict between partner profile and boss preset across expanded categories", () => {
    expect(isPresetCompatibleWithProfile(PRESETS[0], { relationship: "伴侣" })).toBe(false);
    expect(isPresetCompatibleWithProfile(PRESETS[1], { relationship: "伴侣" })).toBe(true);
    expect(isPresetCompatibleWithProfile(PRESETS[2], { relationship: "闺蜜" })).toBe(true);
    expect(isPresetCompatibleWithProfile(PRESETS[3], { relationship: "甲方" })).toBe(true);
  });

  it("falls back to neutral scenario for custom relationship", () => {
    const resolved = resolveScenarioForProfile(
      { name: "房东王叔", relationship: "房东", personality: "精打细算" },
      PRESETS,
    );
    expect(resolved.matchedPreset).toBeNull();
    expect(resolved.scenarioTitle).toBe("和房东王叔的一次重要沟通");
  });

  it("rotates preset batches without repeating until pool is exhausted", () => {
    const first = pickPresetBatch(PRESETS, [], 3);
    expect(first.items.map((p) => p.id)).toEqual(["work-raise", "partner-conflict", "friend-loan"]);

    const second = pickPresetBatch(PRESETS, first.nextSeenIds, 3);
    expect(second.items[0].id).toBe("client-scope");
    expect(second.items).toHaveLength(3);
  });
});
