import { beforeEach, describe, expect, it } from "vitest";
import { consumeHomeReplyDraft, saveHomeReplyDraft } from "./homeDraft";

const store = new Map<string, string>();
const mockSessionStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value);
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
};

Object.defineProperty(globalThis, "sessionStorage", {
  value: mockSessionStorage,
  configurable: true,
});

describe("homeDraft guest handoff", () => {
  beforeEach(() => {
    store.clear();
  });

  it("preserves guest suggestions, insight, and postAuthAction across registration", () => {
    saveHomeReplyDraft({
      mode: "reply",
      chatContent: "没事，你先忙吧",
      roleBackground: "伴侣",
      guestInsight: {
        emotion: "略带委屈",
        subtext: "希望你重视她的感受",
        warning: "不要回好吧",
      },
      guestSuggestions: [
        {
          id: "g-1",
          styleLabel: "柔软安抚",
          content: "听你这么说我反而更在意了，给我15分钟收个尾马上陪你。",
          reason: "接住情绪并给明确时间",
        },
      ],
      postAuthAction: "screenshot",
    });

    const consumed = consumeHomeReplyDraft();
    expect(consumed?.chatContent).toBe("没事，你先忙吧");
    expect(consumed?.guestInsight?.emotion).toBe("略带委屈");
    expect(consumed?.guestSuggestions).toHaveLength(1);
    expect(consumed?.postAuthAction).toBe("screenshot");
    expect(consumeHomeReplyDraft()).toBeNull();
  });

  it("allows screenshot-only postAuthAction drafts without chatContent", () => {
    saveHomeReplyDraft({ postAuthAction: "screenshot" });
    const consumed = consumeHomeReplyDraft();
    expect(consumed?.postAuthAction).toBe("screenshot");
  });
});
