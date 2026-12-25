export interface ParsedChatTurn {
  role: "opponent" | "user";
  content: string;
}

export interface ParsedScreenshotTranscript {
  /** 识别出的全部结构化消息（按先后顺序） */
  messages: ParsedChatTurn[];
  /** 是否识别出多条聊天记录（适合结构化导入对话脉络） */
  hasStructuredTurns: boolean;
  /** 需要先写入对话脉络的历史前置消息 */
  historyMessages: ParsedChatTurn[];
  /** 最后一轮待回复的对方消息（用于直接生成下一轮回复） */
  latestOpponentMessage: string;
  /** 统计信息，便于 UI 提示 */
  opponentCount: number;
  userCount: number;
}

const OPPONENT_PREFIX_RE = /^(?:对方|TA|ta|Ta|他|她|客户|领导|同事|朋友|老板|待确认)\s*[:：]\s*(.*)$/;
const USER_PREFIX_RE = /^(?:我|自己|本人)\s*[:：]\s*(.*)$/;

/**
 * 解析微信/聊天截图识别出的「对方：... / 我：...」多轮对话文本，
 * 拆分为可直接写入「对话脉络」的前置消息列表 + 待生成回复的最后一句对方消息。
 */
export function parseScreenshotTranscript(rawText: string): ParsedScreenshotTranscript {
  const raw = (rawText || "").trim();
  if (!raw) {
    return {
      messages: [],
      hasStructuredTurns: false,
      historyMessages: [],
      latestOpponentMessage: "",
      opponentCount: 0,
      userCount: 0,
    };
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const messages: ParsedChatTurn[] = [];
  let taggedLineCount = 0;

  for (const line of lines) {
    const oppMatch = line.match(OPPONENT_PREFIX_RE);
    if (oppMatch) {
      taggedLineCount += 1;
      const text = oppMatch[1].trim();
      if (text) {
        messages.push({ role: "opponent", content: text });
      }
      continue;
    }

    const userMatch = line.match(USER_PREFIX_RE);
    if (userMatch) {
      taggedLineCount += 1;
      const text = userMatch[1].trim();
      if (text) {
        messages.push({ role: "user", content: text });
      }
      continue;
    }

    // 无前缀的续行：归并到上一条气泡，或首行直接视作对方消息
    if (messages.length > 0) {
      messages[messages.length - 1] = {
        ...messages[messages.length - 1],
        content: `${messages[messages.length - 1].content}\n${line}`,
      };
    } else {
      messages.push({ role: "opponent", content: line });
    }
  }

  const opponentCount = messages.filter((m) => m.role === "opponent").length;
  const userCount = messages.filter((m) => m.role === "user").length;
  const hasStructuredTurns =
    messages.length >= 2 && (taggedLineCount >= 2 || (opponentCount > 0 && userCount > 0));

  if (!hasStructuredTurns) {
    const singleText = messages.map((m) => m.content).join("\n").trim() || raw;
    return {
      messages,
      hasStructuredTurns: false,
      historyMessages: [],
      latestOpponentMessage: singleText,
      opponentCount,
      userCount,
    };
  }

  // 如果末尾是一条或多条连续的「对方」消息，把它们合并成 latestOpponentMessage 交给生成接口落库，
  // 前面的消息作为历史脉络先批量写入对话脉络，确保最终对话脉络完整且不重复。
  let trailingOpponentStart = messages.length;
  while (trailingOpponentStart > 0 && messages[trailingOpponentStart - 1].role === "opponent") {
    trailingOpponentStart -= 1;
  }

  if (trailingOpponentStart < messages.length) {
    const historyMessages = messages.slice(0, trailingOpponentStart);
    const latestOpponentMessage = messages
      .slice(trailingOpponentStart)
      .map((m) => m.content)
      .join("\n");
    return {
      messages,
      hasStructuredTurns: true,
      historyMessages,
      latestOpponentMessage,
      opponentCount,
      userCount,
    };
  }

  // 如果截图最后一条是「我」发的（例如对方还没回，想补发一句推进），
  // 全部导入对话脉络，并以自然提示触发回复。
  return {
    messages,
    hasStructuredTurns: true,
    historyMessages: messages,
    latestOpponentMessage: "（我刚发出上面那句，对方暂未回复，帮我想一句自然不尬的接话或推进）",
    opponentCount,
    userCount,
  };
}
