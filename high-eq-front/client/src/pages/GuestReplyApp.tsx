import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { guestApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { LogIn, Zap } from "lucide-react";
import { createGuestChatSession } from "@/lib/guestReplyChat";
import { consumeHomeReplyDraft } from "@/lib/homeDraft";
import {
  BrandMark,
  IconCompose,
  IllustrationEmptyReplies,
} from "@/components/icons/BrandIcons";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

const PRESET_ROLES = [
  "同事",
  "领导",
  "伴侣",
  "朋友",
  "客户",
  "家人",
  "老师",
  "陌生人",
];

const QUICK_INTENTS = [
  "委婉拒绝，不伤关系",
  "先安抚情绪再沟通",
  "礼貌推进，明确节点",
  "轻松幽默化解尴尬",
  "表达关心但不给压力",
];

const GUEST_EXAMPLES = [
  {
    title: "同事临时加活",
    role: "同事",
    chatContent: "这个方案今天下班前能不能先给我？老板明天一早要看。",
    userIntent: "想说明时间不够，但不想显得在推脱",
  },
  {
    title: "朋友情绪低落",
    role: "朋友",
    chatContent: "最近有点烦，不太想说话。",
    userIntent: "想表达关心，但不想追问给对方压力",
  },
  {
    title: "伴侣临时爽约",
    role: "伴侣",
    chatContent: "今晚临时被留下开会，火锅可能去不了了。",
    userIntent: "体谅对方辛苦，同时轻松表达期待改天补上",
  },
];

export default function GuestReplyApp() {
  const [, navigate] = useLocation();
  const [isGenerating, setIsGenerating] = useState(false);
  const [chatContent, setChatContent] = useState("");
  const [roleBackground, setRoleBackground] = useState("");
  const [userIntent, setUserIntent] = useState("");
  const [suggestions, setSuggestions] = useState<SuggestionCardData[]>([]);
  const [remainingQuota, setRemainingQuota] = useState(3);
  const [continueSuggestion, setContinueSuggestion] = useState<SuggestionCardData | null>(null);
  const [sentReplyDraft, setSentReplyDraft] = useState("");

  useEffect(() => {
    loadQuota();

    const draft = consumeHomeReplyDraft();
    if (draft) {
      if (draft.chatContent) setChatContent(draft.chatContent);
      if (draft.roleBackground) setRoleBackground(draft.roleBackground);
      if (draft.userIntent) setUserIntent(draft.userIntent);
    }
  }, []);

  const loadQuota = async () => {
    try {
      const response = await guestApi.getRemainingQuota();
      if (response.code === 200) {
        setRemainingQuota(response.data);
      }
    } catch (error) {
      console.error("Failed to load quota", error);
    }
  };

  const handleApplyExample = (example: (typeof GUEST_EXAMPLES)[number]) => {
    setChatContent(example.chatContent);
    setRoleBackground(example.role);
    setUserIntent(example.userIntent);
    toast.success(`已填入示例「${example.title}」`);
  };

  const handleQuickIntent = (intent: string) => {
    setUserIntent((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return intent;
      if (trimmed.includes(intent)) return prev;
      return `${trimmed}，${intent}`;
    });
  };

  const handleGenerate = async () => {
    if (!chatContent.trim()) {
      toast.error("请输入对方聊天内容");
      return;
    }
    if (!roleBackground) {
      toast.error("请选择对方角色");
      return;
    }
    if (!userIntent.trim()) {
      toast.error("请输入您的真实意图");
      return;
    }

    setIsGenerating(true);
    setSuggestions([]);
    try {
      const response = await guestApi.generateReplies({
        chatContent,
        roleBackground,
        userIntent,
      });

      if (response.code === 200) {
        setSuggestions(response.data.suggestions);
        setRemainingQuota((prev) => Math.max(0, prev - 1));
        toast.success("回复建议已生成");
      } else {
        toast.error(response.message || "生成失败");
      }
    } catch (error: any) {
      if (error.response?.status === 429) {
        toast.error("今日免费点数已用完，请注册后继续使用", {
          action: {
            label: "去注册",
            onClick: () => navigate("/register"),
          },
        });
      } else {
        toast.error("生成失败，请稍后重试");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const handleOpenContinue = (suggestion: SuggestionCardData) => {
    setContinueSuggestion(suggestion);
    setSentReplyDraft(suggestion.content);
  };

  const handleCreateContinueChat = () => {
    if (!continueSuggestion) return;
    if (!sentReplyDraft.trim()) {
      toast.error("请输入你实际发给对方的话");
      return;
    }

    const session = createGuestChatSession({
      initialOpponentMessage: chatContent,
      roleBackground,
      initialUserIntent: userIntent,
      selectedReply: continueSuggestion.content,
      sentReply: sentReplyDraft,
    });
    toast.success("已开启临时继续聊");
    navigate(`/guest-reply-chat/${session.id}`);
  };

  const handleReset = () => {
    setChatContent("");
    setUserIntent("");
    setSuggestions([]);
  };

  return (
    <div className="min-h-screen warm-canvas flex flex-col">
      {/* 游客顶部导航 */}
      <header className="sticky top-0 z-30 border-b border-border/90 bg-card/90 backdrop-blur-md">
        <div className="container mx-auto flex h-15 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="size-8" />
            <div>
              <span className="text-[17px] font-bold tracking-tight text-foreground leading-none block">
                HighEQ
              </span>
              <span className="mt-0.5 block text-[10px] text-muted-foreground">
                游客免费体验
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F4DFB4] bg-[#FEF6E7] px-2.5 py-1 text-xs font-medium text-[#A56312]">
              <Zap className="size-3" />
              今日剩 {remainingQuota}/3 点
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/login")}
              className="hidden h-8 rounded-lg text-xs sm:inline-flex"
            >
              登录
            </Button>
            <Button
              size="sm"
              onClick={() => navigate("/register")}
              className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
            >
              <LogIn className="mr-1.5 size-3.5" />
              注册解锁更多
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-6xl flex-1 py-6 sm:py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5DDF7] bg-[#EEF1FB]/65 px-4 py-3 text-xs text-[#3444B5]">
          <span>
            无需注册即可每日免费体验 3 次；注册登录后可保存历史记录、人物档案与完整继续聊上下文。
          </span>
          <button
            type="button"
            onClick={() => navigate("/register")}
            className="shrink-0 font-semibold underline underline-offset-4 hover:opacity-80"
          >
            立即免费注册 →
          </button>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
          {/* 左侧输入 */}
          <section className="warm-card p-5 sm:p-6 animate-fade-in-up">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <IconCompose className="size-5" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-foreground">生成高情商回复</h1>
                  <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                    贴入对方说的话，为你提供 5 个不同角度的自然回复
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleApplyExample(
                    GUEST_EXAMPLES[Math.floor(Math.random() * GUEST_EXAMPLES.length)]
                  )
                }
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent"
              >
                试个示例
              </button>
            </div>

            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  对方说了什么 <span className="text-[#D96B4F]">*</span>
                </label>
                <Textarea
                  placeholder="粘贴对方发来的消息..."
                  value={chatContent}
                  onChange={(e) => setChatContent(e.target.value)}
                  rows={4}
                  disabled={isGenerating}
                  className="resize-none rounded-xl border-input bg-card px-3.5 py-3 text-sm leading-6 shadow-none focus-visible:border-primary focus-visible:ring-primary/15"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  对方角色 <span className="text-[#D96B4F]">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_ROLES.map((role) => {
                    const isActive = roleBackground === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setRoleBackground(role)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          isActive
                            ? "border-[#D5DDF7] bg-[#EEF1FB] text-[#3444B5]"
                            : "border-border bg-card text-muted-foreground hover:border-[#D7CEBE] hover:bg-secondary/60 hover:text-foreground"
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  您的真实意图 <span className="text-[#D96B4F]">*</span>
                </label>
                <Textarea
                  placeholder="描述你心里想达到的目的，比如：委婉拒绝、先安抚情绪..."
                  value={userIntent}
                  onChange={(e) => setUserIntent(e.target.value)}
                  rows={2}
                  disabled={isGenerating}
                  className="resize-none rounded-xl border-input bg-card px-3.5 py-2.5 text-sm shadow-none focus-visible:border-primary focus-visible:ring-primary/15"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {QUICK_INTENTS.map((intent) => (
                    <button
                      key={intent}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => handleQuickIntent(intent)}
                      className="rounded-lg bg-secondary/80 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      + {intent}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Button
                  onClick={handleGenerate}
                  disabled={isGenerating || remainingQuota === 0}
                  className="h-11 flex-1 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
                >
                  {isGenerating ? (
                    <>
                      <Spinner className="mr-2" />
                      正在组织措辞...
                    </>
                  ) : (
                    <>
                      <IconCompose className="mr-1.5 size-4" />
                      生成 5 条回复建议
                    </>
                  )}
                </Button>
                <Button
                  onClick={handleReset}
                  disabled={isGenerating}
                  variant="outline"
                  className="h-11 rounded-xl border-border bg-card px-4 text-sm text-muted-foreground shadow-none hover:bg-secondary"
                >
                  清空
                </Button>
              </div>

              {remainingQuota === 0 && (
                <p className="rounded-xl border border-[#F5D5C9] bg-[#FDF2EE] px-3.5 py-2.5 text-center text-xs text-[#C4553A]">
                  今日游客免费点数已用完，
                  <button
                    type="button"
                    onClick={() => navigate("/register")}
                    className="mx-1 font-semibold underline underline-offset-2"
                  >
                    注册登录
                  </button>
                  即可获得每日更多点数。
                </p>
              )}
            </div>
          </section>

          {/* 右侧回复建议 */}
          <section className="space-y-4 animate-fade-in-up animation-delay-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">回复建议</h2>
                {suggestions.length > 0 && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {suggestions.length} 条
                  </span>
                )}
              </div>
            </div>

            {isGenerating ? (
              <ReplySkeletonList />
            ) : suggestions.length === 0 ? (
              <div className="warm-card flex flex-col items-center px-6 py-11 text-center">
                <IllustrationEmptyReplies className="mb-4 size-18" />
                <p className="text-sm font-medium text-foreground">
                  填写左侧内容后，为你呈现 5 条不同角度的回复
                </p>
                <p className="mt-1.5 max-w-xs text-xs leading-5 text-muted-foreground">
                  不确定怎么填？点下面任意场景立即试一试。
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {GUEST_EXAMPLES.map((example) => (
                    <button
                      key={example.title}
                      type="button"
                      onClick={() => handleApplyExample(example)}
                      className="rounded-full border border-border bg-secondary/50 px-3 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:border-[#D5DDF7] hover:bg-[#EEF1FB] hover:text-[#3444B5]"
                    >
                      {example.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {suggestions.map((suggestion) => (
                  <ReplySuggestionCard
                    key={suggestion.id}
                    suggestion={suggestion}
                    onCopy={handleCopy}
                    onContinue={handleOpenContinue}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <Dialog
        open={!!continueSuggestion}
        onOpenChange={(open) => !open && setContinueSuggestion(null)}
      >
        <DialogContent className="rounded-2xl border-border">
          <DialogHeader>
            <DialogTitle>开启临时继续聊</DialogTitle>
            <DialogDescription>
              先确认你实际发给对方的话。游客继续聊仅保存在当前浏览器会话里，登录后可永久记录。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              我实际发出的内容
            </label>
            <Textarea
              value={sentReplyDraft}
              onChange={(event) => setSentReplyDraft(event.target.value)}
              rows={5}
              maxLength={500}
              className="resize-none rounded-xl border-input"
            />
            <p className="text-right text-xs text-muted-foreground">
              {sentReplyDraft.length}/500
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setContinueSuggestion(null)}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              onClick={handleCreateContinueChat}
              disabled={!sentReplyDraft.trim()}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
            >
              进入临时继续聊
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
