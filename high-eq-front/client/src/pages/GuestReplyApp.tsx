import { loadCopilotTalkTypeProfile, loadUseTalkTypePref } from "@/lib/talktypeCopilot";
import { ReplyDeck } from "@/components/ReplyDeck";
import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { guestApi, type SubtextInsight } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  VoiceInputButton,
  VoiceTextareaShell,
  appendVoiceText,
} from "@/components/VoiceInputButton";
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
import { Check, LogIn, Plus, X, Zap } from "lucide-react";
import { createGuestChatSession } from "@/lib/guestReplyChat";
import { consumeHomeReplyDraft, saveHomeReplyDraft } from "@/lib/homeDraft";
import { BrandMark, IconCompose, IllustrationEmptyReplies } from "@/components/icons/BrandIcons";
import { SubtextInsightCard } from "@/components/SubtextInsightCard";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

const PRESET_ROLES = ["同事", "领导", "伴侣", "朋友", "客户", "家人", "老师", "陌生人"];

const QUICK_INTENTS = [
  "委婉拒绝，不伤关系",
  "先安抚情绪再沟通",
  "礼貌推进，明确节点",
  "轻松幽默化解尴尬",
  "表达关心但不给压力",
];

const REWRITE_GOALS = ["更温柔克制", "更有边界感", "更像微信口语", "精简字数", "更专业正式"];

const GUEST_EXAMPLES: Array<{
  title: string;
  mode: "reply" | "rewrite";
  role: string;
  chatContent: string;
  userIntent?: string;
  draftReply?: string;
}> = [
  {
    title: "同事临时加活",
    mode: "reply",
    role: "同事",
    chatContent: "这个方案今天下班前能不能先给我？老板明天一早要看。",
    userIntent: "想说明时间不够，但不想显得在推脱",
  },
  {
    title: "伴侣语气平淡说「没事」",
    mode: "reply",
    role: "伴侣",
    chatContent: "没事，你先忙你的吧，不用管我。",
    userIntent: "",
  },
  {
    title: "把生硬拒绝改得体面",
    mode: "rewrite",
    role: "客户",
    chatContent: "这周能不能顺便把另外两页改版也一起做了？",
    draftReply: "这周太忙了，不在原计划里我做不了，下周再说吧。",
  },
];

export default function GuestReplyApp() {
  const [, navigate] = useLocation();
  const [mode, setMode] = useState<"reply" | "rewrite">("reply");
  const [isGenerating, setIsGenerating] = useState(false);
  const [chatContent, setChatContent] = useState("");
  const [draftReply, setDraftReply] = useState("");
  const [rewriteGoals, setRewriteGoals] = useState<string[]>(["更温柔克制"]);
  const [roleBackground, setRoleBackground] = useState("");
  const [isCustomRoleOpen, setIsCustomRoleOpen] = useState(false);
  const [customRoleInput, setCustomRoleInput] = useState("");
  const [userIntent, setUserIntent] = useState("");
  const [insight, setInsight] = useState<SubtextInsight | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionCardData[]>([]);
  const [auto, setAuto] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState(3);
  const [continueSuggestion, setContinueSuggestion] = useState<SuggestionCardData | null>(null);
  const [sentReplyDraft, setSentReplyDraft] = useState("");

  useEffect(() => {
    loadQuota();

    const draft = consumeHomeReplyDraft();
    if (draft) {
      setAuto(!!draft.autoGenerate);
      if (draft.mode === "rewrite") setMode("rewrite");
      if (draft.chatContent) setChatContent(draft.chatContent);
      if (draft.draftReply) setDraftReply(draft.draftReply);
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

  const navigateWithDraft = (targetPath: string) => {
    if (chatContent.trim() || draftReply.trim()) {
      saveHomeReplyDraft({
        mode,
        chatContent: chatContent.trim() || undefined,
        draftReply: draftReply.trim() || undefined,
        roleBackground: roleBackground || undefined,
        userIntent: userIntent.trim() || undefined,
      });
    }
    navigate(targetPath);
  };

  const handleApplyExample = (example: (typeof GUEST_EXAMPLES)[number]) => {
    setMode(example.mode);
    setChatContent(example.chatContent);
    setRoleBackground(example.role);
    setUserIntent(example.userIntent || "");
    if (example.draftReply) setDraftReply(example.draftReply);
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

  const toggleRewriteGoal = (goal: string) => {
    setRewriteGoals((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal],
    );
  };

  const handleApplyCustomRole = () => {
    const trimmed = customRoleInput.trim();
    if (trimmed) setRoleBackground(trimmed);
    setCustomRoleInput("");
    setIsCustomRoleOpen(false);
  };

  const handleGenerate = async () => {
    if (mode === "rewrite") {
      if (!draftReply.trim()) {
        toast.error("请输入你想润色的回复草稿");
        return;
      }
    } else {
      if (!chatContent.trim()) {
        toast.error("请输入对方聊天内容");
        return;
      }
    }

    const effectiveRole = roleBackground.trim() || "日常聊天对象";

    setIsGenerating(true);
    setSuggestions([]);
    setInsight(null);
    try {
      const response = await guestApi.generateReplies({
        mode,
        chatContent: chatContent.trim() || undefined,
        draftReply: mode === "rewrite" ? draftReply.trim() : undefined,
        rewriteGoals: mode === "rewrite" ? rewriteGoals : undefined,
        roleBackground: effectiveRole,
        talkTypeContext: loadUseTalkTypePref(false)
          ? loadCopilotTalkTypeProfile()?.contextPrompt
          : undefined,
        userIntent: userIntent.trim() || undefined,
      });

      if (response.code === 200) {
        setInsight(response.data?.insight || null);
        setSuggestions(response.data?.suggestions || []);
        setRemainingQuota((prev) => Math.max(0, prev - 1));
        toast.success(mode === "rewrite" ? "草稿润色完成" : "回复建议已生成");
        setTimeout(
          () => document.getElementById("guest-results")?.scrollIntoView({ behavior: "smooth" }),
          60,
        );
      } else {
        toast.error(response.message || "生成失败");
      }
    } catch (error: any) {
      if (error.response?.status === 429) {
        toast.error("今日免费点数已用完，注册后即可保留当前内容继续使用", {
          action: {
            label: "去注册",
            onClick: () => navigateWithDraft("/register"),
          },
        });
      } else {
        toast.error(error.response?.data?.message || "生成失败，请稍后重试");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    if (auto && chatContent && !isGenerating) {
      setAuto(false);
      void handleGenerate();
    }
  }, [auto, chatContent]);
  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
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
      initialOpponentMessage: chatContent || draftReply,
      roleBackground: roleBackground || "日常聊天对象",
      initialUserIntent: userIntent,
      selectedReply: continueSuggestion.content,
      sentReply: sentReplyDraft,
    });
    toast.success("已开启临时继续聊");
    navigate(`/guest-reply-chat/${session.id}`);
  };

  const handleReset = () => {
    setChatContent("");
    setDraftReply("");
    setUserIntent("");
    setInsight(null);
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
              <span className="mt-0.5 block text-[10px] text-muted-foreground">游客免费体验</span>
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
              onClick={() => navigateWithDraft("/login")}
              className="hidden h-8 rounded-lg text-xs sm:inline-flex"
            >
              登录
            </Button>
            <Button
              size="sm"
              onClick={() => navigateWithDraft("/register")}
              className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
            >
              <LogIn className="mr-1.5 size-3.5" />
              注册解锁完整副驾
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-6xl flex-1 py-6 sm:py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5DDF7] bg-[#EEF1FB]/65 px-4 py-3 text-xs text-[#3444B5]">
          <span>
            无需注册即可每日免费体验 3
            次（含潜台词诊断与草稿润色）；注册登录后自动带回当前草稿，解锁单条微调、个人话术库与完整多轮会话记忆。
          </span>
          <button
            type="button"
            onClick={() => navigateWithDraft("/register")}
            className="shrink-0 font-semibold underline underline-offset-4 hover:opacity-80"
          >
            立即免费注册 →
          </button>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
          {/* 左侧输入 */}
          <section className="warm-card p-5 sm:p-6 animate-fade-in-up">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <IconCompose className="size-5" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-foreground">高情商沟通副驾</h1>
                  <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                    先拆解潜台词，再为你提供 5 个不同角度的自然回复
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleApplyExample(GUEST_EXAMPLES[Math.floor(Math.random() * GUEST_EXAMPLES.length)])
                }
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent"
              >
                试个示例
              </button>
            </div>

            {/* 双模式切换 */}
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-secondary/55 p-1">
              <button
                type="button"
                onClick={() => setMode("reply")}
                className={`rounded-lg py-2 text-xs font-medium transition-all ${
                  mode === "reply"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                帮我回消息
              </button>
              <button
                type="button"
                onClick={() => setMode("rewrite")}
                className={`rounded-lg py-2 text-xs font-medium transition-all ${
                  mode === "rewrite"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                帮我润色草稿
              </button>
            </div>

            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">沟通对象</label>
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

                  {roleBackground && !PRESET_ROLES.includes(roleBackground) && !isCustomRoleOpen && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D5DDF7] bg-[#EEF1FB] px-3 py-1.5 text-xs font-medium text-[#3444B5]">
                      <span>{roleBackground}</span>
                      <button type="button" onClick={() => setRoleBackground("")}>
                        <X className="size-3" />
                      </button>
                    </span>
                  )}

                  {isCustomRoleOpen ? (
                    <div className="flex items-center gap-1">
                      <Input
                        value={customRoleInput}
                        onChange={(e) => setCustomRoleInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleApplyCustomRole();
                          }
                        }}
                        placeholder="如：相亲对象、房东"
                        autoFocus
                        className="h-8 w-36 rounded-full border-border bg-card px-3 text-xs shadow-none"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleApplyCustomRole}
                        className="h-8 rounded-full px-3 text-xs"
                      >
                        确定
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsCustomRoleOpen(true)}
                      className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="size-3" />
                      <span>自定义</span>
                    </button>
                  )}
                </div>
              </div>

              {mode === "reply" ? (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      对方说了什么 <span className="text-[#D96B4F]">*</span>
                    </label>
                    <VoiceTextareaShell
                      label="语音输入对方消息"
                      disabled={isGenerating}
                      onTranscript={(t) => setChatContent((prev) => appendVoiceText(prev, t, 5000, "\n"))}
                    >
                      <Textarea
                        placeholder="粘贴对方发来的消息，或点击右下角麦克风口述..."
                        value={chatContent}
                        onChange={(e) => setChatContent(e.target.value)}
                        rows={4}
                        disabled={isGenerating}
                        className="resize-none rounded-xl border-input bg-card px-3.5 py-3 pb-11 text-sm leading-6 shadow-none focus-visible:border-primary focus-visible:ring-primary/15"
                      />
                    </VoiceTextareaShell>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-foreground">您的真实意图</label>
                      <span className="text-xs text-muted-foreground">选填 · 不填也能直接生成</span>
                    </div>
                    <VoiceTextareaShell
                      label="语音输入真实意图"
                      disabled={isGenerating}
                      onTranscript={(t) => setUserIntent((prev) => appendVoiceText(prev, t, 600))}
                    >
                      <Textarea
                        placeholder="描述你心里想达到的目的，比如：委婉拒绝、先安抚情绪..."
                        value={userIntent}
                        onChange={(e) => setUserIntent(e.target.value)}
                        rows={3}
                        disabled={isGenerating}
                        className="resize-none rounded-xl border-input bg-card px-3.5 py-2.5 pb-11 text-sm shadow-none focus-visible:border-primary focus-visible:ring-primary/15"
                      />
                    </VoiceTextareaShell>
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
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      我原本想发的草稿 <span className="text-[#D96B4F]">*</span>
                    </label>
                    <VoiceTextareaShell
                      label="语音输入原始草稿"
                      disabled={isGenerating}
                      onTranscript={(t) => setDraftReply((prev) => appendVoiceText(prev, t, 5000))}
                    >
                      <Textarea
                        placeholder="写下或语音说出你原本想发出去的大白话，帮你改得更体面、更有分寸…"
                        value={draftReply}
                        onChange={(e) => setDraftReply(e.target.value)}
                        rows={4}
                        disabled={isGenerating}
                        className="resize-none rounded-xl border-input bg-card px-3.5 py-3 pb-11 text-sm leading-6 shadow-none focus-visible:border-primary focus-visible:ring-primary/15"
                      />
                    </VoiceTextareaShell>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-foreground">对方刚才说了什么</label>
                      <span className="text-xs text-muted-foreground">选填</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        placeholder="补充对方原话，润色更贴合语境…"
                        value={chatContent}
                        onChange={(e) => setChatContent(e.target.value)}
                        disabled={isGenerating}
                        className="h-9 flex-1 rounded-xl border-input bg-card text-sm shadow-none"
                      />
                      <VoiceInputButton
                        variant="icon"
                        label="语音输入对方原话"
                        disabled={isGenerating}
                        onTranscript={(t) => setChatContent((prev) => appendVoiceText(prev, t, 5000))}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-sm font-medium text-foreground">润色方向（可多选）</span>
                    <div className="flex flex-wrap gap-1.5">
                      {REWRITE_GOALS.map((goal) => {
                        const active = rewriteGoals.includes(goal);
                        return (
                          <button
                            key={goal}
                            type="button"
                            onClick={() => toggleRewriteGoal(goal)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                              active
                                ? "border-[#F3CFC2] bg-[#FDF2EE] font-medium text-[#C4553A]"
                                : "border-border bg-card text-muted-foreground hover:bg-secondary"
                            }`}
                          >
                            {active && <Check className="size-3" />}
                            <span>{goal}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <Button
                  onClick={handleGenerate}
                  disabled={isGenerating || remainingQuota === 0}
                  className="h-11 flex-1 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
                >
                  {isGenerating ? (
                    <>
                      <Spinner className="mr-2" />
                      {mode === "rewrite" ? "正在诊断并润色..." : "正在解读潜台词..."}
                    </>
                  ) : (
                    <>
                      <IconCompose className="mr-1.5 size-4" />
                      {mode === "rewrite" ? "润色草稿 · 1 点" : "生成回复 · 1 点"}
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
                    onClick={() => navigateWithDraft("/register")}
                    className="mx-1 font-semibold underline underline-offset-2"
                  >
                    注册登录
                  </button>
                  即可保留当前内容并获得每日更多点数。
                </p>
              )}
            </div>
          </section>

          {/* 右侧回复建议 */}
          <section id="guest-results" className="space-y-4 animate-fade-in-up animation-delay-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">
                  {mode === "rewrite" ? "润色结果" : "回复建议"}
                </h2>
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
                  填写左侧内容后，先给你潜台词诊断，再呈现 5 条不同角度的回复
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
                {mode === "rewrite" && draftReply && (
                  <p className="rounded-xl bg-secondary px-4 py-3 text-sm">原稿 · {draftReply}</p>
                )}
                {insight && <SubtextInsightCard insight={insight} mode={mode} />}
                <ReplyDeck key={suggestions[0].id} items={suggestions}>
                  {(suggestion) => (
                    <ReplySuggestionCard
                      key={suggestion.id}
                      suggestion={suggestion}
                      onCopy={handleCopy}
                      onContinue={handleOpenContinue}
                    />
                  )}
                </ReplyDeck>
              </div>
            )}
          </section>
        </div>
      </main>

      <Dialog open={!!continueSuggestion} onOpenChange={(open) => !open && setContinueSuggestion(null)}>
        <DialogContent className="rounded-2xl border-border">
          <DialogHeader>
            <DialogTitle>开启临时继续聊</DialogTitle>
            <DialogDescription>
              先确认你实际发给对方的话。游客继续聊仅保存在当前浏览器会话里，登录后可永久记录。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">我实际发出的内容</label>
            <VoiceTextareaShell
              label="语音输入实际发出的内容"
              onTranscript={(t) => setSentReplyDraft((prev) => appendVoiceText(prev, t, 500))}
            >
              <Textarea
                value={sentReplyDraft}
                onChange={(event) => setSentReplyDraft(event.target.value)}
                rows={5}
                maxLength={500}
                className="resize-none rounded-xl border-input pb-11"
              />
            </VoiceTextareaShell>
            <p className="text-right text-xs text-muted-foreground">{sentReplyDraft.length}/500</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setContinueSuggestion(null)} className="rounded-xl">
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
