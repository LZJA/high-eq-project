import {
  calculateTalkTypeResult,
  loadLatestTalkTypeAnswers,
  type TalkTypeResult,
} from "@/data/talktype";

const TALKTYPE_COPILOT_PREF_KEY = "higheq:copilot_use_talktype_v1";

export interface CopilotTalkTypeProfile {
  result: TalkTypeResult;
  personaName: string;
  communicationCode: string;
  primaryStrength: string;
  primaryBlindSpot: string;
  contextPrompt: string;
}

export function loadCopilotTalkTypeProfile(): CopilotTalkTypeProfile | null {
  const answers = loadLatestTalkTypeAnswers();
  if (!answers || answers.length === 0) return null;

  try {
    const result = calculateTalkTypeResult(answers);
    const { personality, communicationCode } = result;
    const primaryStrength = personality.strengths[0] || "注重沟通分寸感";
    const primaryBlindSpot = personality.blindSpots[0] || "容易过度揣测或压抑需求";
    const trainingFocus = personality.trainingFocus[0] || "清晰温和表达真实想法";

    const contextPrompt = [
      `用户 TalkType 沟通人格：${personality.name}（${communicationCode}）`,
      `表达优势：${primaryStrength}`,
      `需要刻意规避的盲区：${primaryBlindSpot}`,
      `成长练习方向：${trainingFocus}`,
    ].join("；");

    return {
      result,
      personaName: personality.name,
      communicationCode,
      primaryStrength,
      primaryBlindSpot,
      contextPrompt,
    };
  } catch {
    return null;
  }
}

export function loadUseTalkTypePref(defaultValue = true): boolean {
  try {
    const raw = localStorage.getItem(TALKTYPE_COPILOT_PREF_KEY);
    if (raw === null) return defaultValue;
    return raw === "true";
  } catch {
    return defaultValue;
  }
}

export function saveUseTalkTypePref(enabled: boolean): void {
  try {
    localStorage.setItem(TALKTYPE_COPILOT_PREF_KEY, enabled ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

export function inferSceneTag(styleLabel?: string, content?: string): string {
  const text = `${styleLabel || ""} ${content || ""}`;
  if (/拒|边界|退|抽身|挡回|不方便|改天/.test(text)) return "婉拒";
  if (/安抚|共情|委屈|理解|陪|暖|抱|情绪|软/.test(text)) return "安抚";
  if (/进度|节点|推进|确认|截止|安排|同步|麻烦|跟进/.test(text)) return "催办";
  if (/俏皮|亲近|升温|幽默|玩笑|咖啡|约|喜欢|甜/.test(text)) return "升温";
  return "通用";
}
