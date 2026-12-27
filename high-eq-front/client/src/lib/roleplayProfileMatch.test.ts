import { describe, expect, it } from "vitest";
import {
  isPresetCompatibleWithProfile,
  resolveScenarioForProfile,
} from "./roleplayProfileMatch";
import type { RoleplayPreset } from "./api";

const PRESETS: RoleplayPreset[] = [
  {
    id: "raise",
    badge: "职场博弈",
    title: "找领导谈涨薪 / 升职",
    opponentRole: "直属领导",
    opponentPersona: "看重产出",
    userGoal: "争取调薪窗口",
    difficulty: "hard",
    openingHint: "今年预算很紧",
  },
  {
    id: "partner-conflict",
    badge: "亲密关系",
    title: "和伴侣冷静化解冷战矛盾",
    opponentRole: "心里委屈但嘴硬的伴侣",
    opponentPersona: "在意态度",
    userGoal: "先接住委屈再把难处讲清楚",
    difficulty: "normal",
    openingHint: "不用解释了",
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

  it("detects conflict between partner profile and boss preset", () => {
    expect(isPresetCompatibleWithProfile(PRESETS[0], { relationship: "伴侣" })).toBe(false);
    expect(isPresetCompatibleWithProfile(PRESETS[1], { relationship: "伴侣" })).toBe(true);
  });

  it("falls back to neutral scenario for custom relationship", () => {
    const resolved = resolveScenarioForProfile(
      { name: "房东王叔", relationship: "房东", personality: "精打细算" },
      PRESETS,
    );
    expect(resolved.matchedPreset).toBeNull();
    expect(resolved.scenarioTitle).toBe("和房东王叔的一次重要沟通");
  });
});
