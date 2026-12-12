import { it, expect } from "vitest";
import { draftKey, stylePrompt, transcript, situations } from "./workspace";
it("isolates drafts by owner, session and unbound profile", () => {
  expect(
    new Set([
      draftKey("a", "1"),
      draftKey("a", "2"),
      draftKey("b", "1"),
      draftKey("a", null, "1"),
      draftKey("a"),
    ]).size,
  ).toBe(5);
});
it("excludes unsent drafts from memory extraction", () => {
  expect(
    transcript([
      { role: "draft", content: "private" },
      { role: "user", content: "已发送" },
      { role: "opponent", content: "收到" },
    ]),
  ).toBe("我：已发送\n对方：收到");
});
it("ignores blank preferences", () => {
  expect(stylePrompt({ 立场: "坚定", 表情: " " })).toBe("立场：坚定");
  expect(situations).toHaveLength(15);
});
