import { describe, expect, it } from "vitest";
import { parseScreenshotTranscript } from "./screenshotTranscript";

describe("parseScreenshotTranscript", () => {
  it("parses multi-turn WeChat transcript into historyMessages and latestOpponentMessage", () => {
    const raw = [
      "对方：今晚还加班吗",
      "我：可能晚点回去",
      "对方：又是晚点",
      "我：项目明天要交，真没办法",
      "对方：行吧，你忙你的",
    ].join("\n");

    const parsed = parseScreenshotTranscript(raw);
    expect(parsed.hasStructuredTurns).toBe(true);
    expect(parsed.opponentCount).toBe(3);
    expect(parsed.userCount).toBe(2);
    expect(parsed.historyMessages).toEqual([
      { role: "opponent", content: "今晚还加班吗" },
      { role: "user", content: "可能晚点回去" },
      { role: "opponent", content: "又是晚点" },
      { role: "user", content: "项目明天要交，真没办法" },
    ]);
    expect(parsed.latestOpponentMessage).toBe("行吧，你忙你的");
  });

  it("merges consecutive trailing opponent messages as latestOpponentMessage", () => {
    const raw = [
      "我：刚开完会",
      "对方：没事",
      "对方：你先忙你的吧",
    ].join("\n");

    const parsed = parseScreenshotTranscript(raw);
    expect(parsed.hasStructuredTurns).toBe(true);
    expect(parsed.historyMessages).toEqual([{ role: "user", content: "刚开完会" }]);
    expect(parsed.latestOpponentMessage).toBe("没事\n你先忙你的吧");
  });

  it("handles transcript ending with user's own message", () => {
    const raw = [
      "对方：周末再说吧",
      "我：好，那周末看你时间",
    ].join("\n");

    const parsed = parseScreenshotTranscript(raw);
    expect(parsed.hasStructuredTurns).toBe(true);
    expect(parsed.historyMessages).toHaveLength(2);
    expect(parsed.latestOpponentMessage).toContain("对方暂未回复");
  });

  it("treats plain untagged text as single opponent message without structured turns", () => {
    const parsed = parseScreenshotTranscript("这个需求今天下班前能不能先给一版？");
    expect(parsed.hasStructuredTurns).toBe(false);
    expect(parsed.historyMessages).toEqual([]);
    expect(parsed.latestOpponentMessage).toBe("这个需求今天下班前能不能先给一版？");
  });
});
