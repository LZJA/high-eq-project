import type { RoleplayPreset } from "./api";
import type { PersonProfile } from "@/types";

type RelationshipGroup = "partner" | "crush" | "boss" | "client" | "family_friend" | "other";

export function classifyProfileRelationship(relationship?: string | null): RelationshipGroup {
  const rel = (relationship || "").trim();
  if (!rel) return "other";
  if (/伴侣|恋人|对象|老公|老婆|男友|女友|爱人|配偶|夫妻/.test(rel)) return "partner";
  if (/暧昧|相亲|暗恋|追求|心动/.test(rel)) return "crush";
  if (/领导|老板|主管|总监|上司|上级|经理|同事|下属/.test(rel)) return "boss";
  if (/客户|甲方|合作方|商务|供应商/.test(rel)) return "client";
  if (/亲戚|家人|父母|爸|妈|朋友|闺蜜|兄弟|同学/.test(rel)) return "family_friend";
  return "other";
}

function presetGroups(preset: Pick<RoleplayPreset, "id" | "badge">): RelationshipGroup[] {
  const badge = (preset.badge || "").trim();
  if (badge === "职场沟通" || badge === "职场博弈" || badge === "职场救火") return ["boss"];
  if (badge === "亲密情侣" || badge === "亲密关系") return ["partner"];
  if (badge === "客户商务" || badge === "客户谈判") return ["client"];
  if (badge === "家庭亲戚" || badge === "朋友社交" || badge === "人情边界") {
    return ["family_friend", "other"];
  }
  if (badge === "暧昧相亲" || badge === "关系升温") return ["crush", "partner"];

  switch (preset.id) {
    case "partner-conflict":
      return ["partner"];
    case "crush-advance":
      return ["crush", "partner"];
    case "raise":
    case "delay":
    case "work-raise":
    case "work-delay":
      return ["boss"];
    case "client-scope":
      return ["client"];
    case "boundary-loan":
    case "friend-loan":
    case "family-loan":
      return ["family_friend", "other"];
    default:
      return ["other"];
  }
}

export function isPresetCompatibleWithProfile(
  preset: Pick<RoleplayPreset, "id" | "badge">,
  profile: Pick<PersonProfile, "relationship">,
): boolean {
  const group = classifyProfileRelationship(profile.relationship);
  if (group === "other") return true;
  return presetGroups(preset).includes(group);
}

/**
 * 从候选池中挑出下一批不重复的场景卡片（默认每次展示 3 张），
 * 全部轮完后自动平滑循环，避免重复感与零等待秒切。
 */
export function pickPresetBatch(
  pool: RoleplayPreset[],
  seenIds: Iterable<string>,
  batchSize = 3,
): { items: RoleplayPreset[]; nextSeenIds: string[] } {
  if (pool.length === 0) {
    return { items: [], nextSeenIds: [] };
  }
  const effectiveSize = Math.min(batchSize, pool.length);
  const seenSet = new Set(seenIds);
  const unseen = pool.filter((item) => !seenSet.has(item.id));

  if (unseen.length >= effectiveSize) {
    const picked = unseen.slice(0, effectiveSize);
    return {
      items: picked,
      nextSeenIds: [...Array.from(seenSet), ...picked.map((p) => p.id)],
    };
  }

  // 剩余未看不足一批时，先取完未看，再从头补齐并重置已看记录
  const picked = [...unseen];
  const pickedIds = new Set(picked.map((p) => p.id));
  for (const candidate of pool) {
    if (picked.length >= effectiveSize) break;
    if (!pickedIds.has(candidate.id)) {
      picked.push(candidate);
      pickedIds.add(candidate.id);
    }
  }
  return {
    items: picked,
    nextSeenIds: picked.map((p) => p.id),
  };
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
  const preferredIds =
    group === "partner"
      ? ["partner-conflict"]
      : group === "crush"
        ? ["crush-advance"]
        : group === "boss"
          ? ["work-raise", "raise"]
          : group === "client"
            ? ["client-scope"]
            : group === "family_friend"
              ? ["family-loan", "friend-loan", "boundary-loan"]
              : [];

  let matchedPreset: RoleplayPreset | null = null;
  for (const id of preferredIds) {
    const found = presets.find((p) => p.id === id);
    if (found) {
      matchedPreset = found;
      break;
    }
  }
  if (!matchedPreset && group !== "other") {
    matchedPreset = presets.find((p) => presetGroups(p).includes(group)) || null;
  }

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
      scenarioTitle: matchedPreset.title.replace(
        /伴侣|领导|客户|亲戚\s*\/\s*朋友|亲戚|朋友|暧昧对象/,
        profile.name,
      ),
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
