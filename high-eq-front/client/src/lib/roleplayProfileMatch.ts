import type { RoleplayPreset } from "./api";
import type { PersonProfile } from "@/types";

type RelationshipGroup = "partner" | "crush" | "boss" | "client" | "family_friend" | "other";

export function classifyProfileRelationship(relationship?: string | null): RelationshipGroup {
  const rel = (relationship || "").trim();
  if (!rel) return "other";
  if (/伴侣|恋人|对象|老公|老婆|男友|女友|爱人|配偶|夫妻/.test(rel)) return "partner";
  if (/暧昧|相亲|暗恋|追求|心动/.test(rel)) return "crush";
  if (/领导|老板|主管|总监|上司|上级|经理|总监/.test(rel)) return "boss";
  if (/客户|甲方|合作方|商务|供应商/.test(rel)) return "client";
  if (/亲戚|家人|父母|爸|妈|朋友|闺蜜|兄弟|同学|同事/.test(rel)) return "family_friend";
  return "other";
}

function presetGroups(presetId: string): RelationshipGroup[] {
  switch (presetId) {
    case "partner-conflict":
      return ["partner"];
    case "crush-advance":
      return ["crush", "partner"];
    case "raise":
    case "delay":
      return ["boss"];
    case "client-scope":
      return ["client"];
    case "boundary-loan":
      return ["family_friend", "other"];
    default:
      return ["other"];
  }
}

export function isPresetCompatibleWithProfile(
  preset: RoleplayPreset,
  profile: Pick<PersonProfile, "relationship">,
): boolean {
  const group = classifyProfileRelationship(profile.relationship);
  if (group === "other") return true;
  return presetGroups(preset.id).includes(group);
}

/**
 * 为指定人物档案挑选最契合的演练主题、目标与难度；
 * 彻底避免「选了伴侣档案却套着『找领导谈涨薪』主题」的冲突。
 */
export function resolveScenarioForProfile(
  profile: Pick<PersonProfile, "name" | "relationship" | "personality">,
  presets: RoleplayPreset[],
): {
  matchedPreset: RoleplayPreset | null;
  scenarioTitle: string;
  opponentRole: string;
  opponentPersona: string;
  userGoal: string;
  difficulty: "normal" | "hard";
} {
  const group = classifyProfileRelationship(profile.relationship);
  const preferredId =
    group === "partner"
      ? "partner-conflict"
      : group === "crush"
        ? "crush-advance"
        : group === "boss"
          ? "raise"
          : group === "client"
            ? "client-scope"
            : group === "family_friend"
              ? "boundary-loan"
              : null;

  const matchedPreset = preferredId
    ? presets.find((p) => p.id === preferredId) || null
    : null;

  const opponentRole = profile.relationship
    ? `${profile.name}（${profile.relationship}）`
    : profile.name;
  const opponentPersona =
    profile.personality?.trim() ||
    matchedPreset?.opponentPersona ||
    `真实自然、符合${profile.name}平时说话习惯与情绪顾虑`;

  if (matchedPreset) {
    return {
      matchedPreset,
      scenarioTitle: matchedPreset.title.replace(/伴侣|领导|客户|亲戚\s*\/\s*朋友|暧昧对象/, profile.name),
      opponentRole,
      opponentPersona,
      userGoal: matchedPreset.userGoal,
      difficulty: matchedPreset.difficulty,
    };
  }

  return {
    matchedPreset: null,
    scenarioTitle: `和${profile.name}的一次重要沟通`,
    opponentRole,
    opponentPersona,
    userGoal: `兼顾${profile.name}的感受与性格雷区，温和而清晰地达成核心沟通目标`,
    difficulty: "normal",
  };
}
