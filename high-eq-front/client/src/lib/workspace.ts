export function readLocal<T>(key: string, fallback: T, temporary = false): T {
  try {
    return (
      JSON.parse((temporary ? sessionStorage : localStorage).getItem("eq24:" + key) || "null") ??
      fallback
    );
  } catch {
    return fallback;
  }
}
export function storeLocal(key: string, value: unknown, temporary = false) {
  try {
    const db = temporary ? sessionStorage : localStorage;
    if (value == null) db.removeItem("eq24:" + key);
    else db.setItem("eq24:" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function draftKey(user: string, id?: string | null, profile?: string) {
  return user + ":draft:" + (id || "new:" + (profile || ""));
}
export interface Recent {
  content: string;
  action: string;
  time: number;
}
export function remember(user: string, content: string, action: string) {
  const key = user + ":recent";
  storeLocal(
    key,
    [
      { content, action, time: Date.now() },
      ...readLocal<Recent[]>(key, []).filter((r) => r.content !== content),
    ].slice(0, 50),
  );
}
export const situations = [
  ["职场", "拒绝临时加班", "领导", "说明工作量，给出可执行的替代时间"],
  ["职场", "催促进度", "同事", "礼貌询问卡点，约定交付时间"],
  ["职场", "向领导汇报", "领导", "先说结果，再说风险和下一步"],
  ["职场", "处理投诉", "客户", "回应具体问题，说明下一步，不乱承诺"],
  ["职场", "争取权益", "领导", "摆事实，明确我的诉求和边界"],
  ["亲密关系", "安抚情绪", "伴侣", "先接住感受，询问对方需要什么"],
  ["亲密关系", "冷战破冰", "伴侣", "主动开口，不逼对方立即回应"],
  ["亲密关系", "表达不满", "伴侣", "描述事实、感受和具体期待"],
  ["亲密关系", "道歉与和解", "伴侣", "真诚承担责任，提出补救方式"],
  ["亲密关系", "建立边界", "伴侣", "尊重对方，清楚说明我不能接受的事"],
  ["社交", "拒绝借钱", "朋友", "明确拒绝，不编造理由"],
  ["社交", "婉拒邀请", "朋友", "感谢邀请，委婉拒绝，不随意许诺"],
  ["社交", "化解尴尬", "朋友", "自然接话，避免冒犯"],
  ["社交", "结束聊天", "朋友", "礼貌收尾，不留新的问题"],
  ["社交", "礼貌催款", "朋友", "提醒约定，确认还款日期"],
] as const;
export const styleOptions = {
  回复长度: ["极简", "适中", "详细"],
  语言: ["微信口语", "自然得体", "正式专业"],
  幽默: ["克制", "适中", "活泼"],
  表情: ["不使用", "偶尔", "自然使用"],
  立场: ["温和", "平衡", "坚定"],
};
export type Style = Record<string, string>;
export function stylePrompt(style: Style) {
  return Object.entries(style)
    .filter(([, v]) => v.trim())
    .map(([key, v]) => key + "：" + v)
    .join("；");
}
export function transcript(messages: { role: string; content: string }[]) {
  return messages
    .filter((m) => m.role !== "draft")
    .map((m) => (m.role === "user" ? "我" : "对方") + "：" + m.content)
    .join("\n")
    .slice(-4900);
}
