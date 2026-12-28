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
import { Check, Crown, LogIn, Plus, Sparkles, X, Zap } from "lucide-react";
import { createGuestChatSession } from "@/lib/guestReplyChat";
import { consumeHomeReplyDraft, saveHomeReplyDraft } from "@/lib/homeDraft";
import { BrandMark, IconCompose, IconScreenshot, IllustrationEmptyReplies } from "@/components/icons/BrandIcons";
import { QuickAuthDialog } from "@/components/QuickAuthDialog";
import { SubtextInsightCard } from "@/components/SubtextInsightCard";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  StreamingReplyDeck,
  type StreamingReplyItem,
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
  const [streamingStage, setStreamingStage] = useState("");
  const [streamingInsight, setStreamingInsight] = useState<SubtextInsight | null>(null);
  const [streamingSuggestions, setStreamingSuggestions] = useState<StreamingReplyItem[]>([]);
  const [auto, setAuto] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState(3);
  const [continueSuggestion, setContinueSuggestion] = useState<SuggestionCardData | null>(null);
  const [sentReplyDraft, setSentReplyDraft] = useState("");
  const [authDialog, setAuthDialog] = useState<{
    open: boolean;
    mode: "register" | "login";
    title?: string;
    description?: string;
    perk?: string;
    postAction?: "screenshot";
  }>({ open: false, mode: "register" });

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

  const persistGuestWorkBeforeAuth = (postAuthAction?: "screenshot") => {
    if (chatContent.trim() || draftReply.trim() || suggestions.length > 0 || postAuthAction) {
      saveHomeReplyDraft({
        mode,
        chatContent: chatContent.trim() || undefined,
        draftReply: draftReply.trim() || undefined,
        roleBackground: roleBackground || undefined,
        userIntent: userIntent.trim() || undefined,
        guestInsight: insight,
        guestSuggestions: suggestions.map((s) => ({
          id: s.id,
          content: s.content,
          reason: s.reason,
          styleLabel: s.styleLabel,
        })),
        postAuthAction,
      });
    }
  };

  const openQuickAuth = (options?: {
    mode?: "register" | "login";
    title?: string;
    description?: string;
    perk?: string;
    postAction?: "screenshot";
  }) => {
    persistGuestWorkBeforeAuth(options?.postAction);
    setAuthDialog({
      open: true,
      mode: options?.mode || "register",
      title: options?.title,
      description: options?.description,
      perk: options?.perk,
      postAction: options?.postAction,
    });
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
    setStreamingStage(mode === "rewrite" ? "正在诊断原草稿语气风险…" : "正在拆解对方潜台词…");
    setStreamingInsight(null);
    setStreamingSuggestions([]);
    try {
      const response = await guestApi.generateRepliesStream(
        {
          mode,
          chatContent: chatContent.trim() || undefined,
          draftReply: mode === "rewrite" ? draftReply.trim() : undefined,
          rewriteGoals: mode === "rewrite" ? rewriteGoals : undefined,
          roleBackground: effectiveRole,
          talkTypeContext: loadUseTalkTypePref(false)
            ? loadCopilotTalkTypeProfile()?.contextPrompt
            : undefined,
          userIntent: userIntent.trim() || undefined,
        },
        {
          onStage: (nextStage) => setStreamingStage(nextStage),
          onInsight: (incInsight) => {
            setStreamingInsight(incInsight);
            setStreamingStage("潜台词已拆解，正在实时生成回复…");
          },
          onSuggestion: (inc) => {
            setStreamingSuggestions((prev) => {
              const next = [...prev];
              const idx = next.findIndex((item) => item.index === inc.index);
              const updated: StreamingReplyItem = {
                index: inc.index,
                id: inc.id,
                content: inc.content,
                reason: inc.reason,
                styleLabel: inc.styleLabel,
                complete: inc.complete,
              };
              if (idx >= 0) next[idx] = updated;
              else next.push(updated);
              next.sort((a, b) => a.index - b.index);
              return next;
            });
          },
        },
      );

      if (response.code === 200) {
        setInsight(response.data?.insight || null);
        setSuggestions(response.data?.suggestions || []);
        setRemainingQuota((prev) => Math.max(0, prev - 1));
        toast.success(mode === "rewrite" ? "草稿润色完成" : "回复建议已生成");
      } else {
        toast.error(response.message || "生成失败");
      }
    } catch (error: any) {
      if (error.response?.status === 429) {
        toast.error("今日游客免费点数已用完，10 秒注册即可继续使用", {
          action: {
            label: "免费注册",
            onClick: () =>
              openQuickAuth({
                title: "今日游客点数已用完",
                description: "10 秒设个用户名和密码，立即获得每日 5 点额度并保留当前内容",
              }),
          },
        });
      } else {
        toast.error(error.response?.data?.message || error.message || "生成失败，请稍后重试");
      }
    } finally {
      setIsGenerating(false);
      setStreamingInsight(null);
      setStreamingSuggestions([]);
      setStreamingStage("");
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
      <header className="sticky top-0 z-30 border-b border-border/90 bg-card/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="container mx-auto flex h-13 sm:h-15 items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <BrandMark className="size-7 sm:size-8 shrink-0" />
            <div className="min-w-0">
              <span className="text-[15px] sm:text-[17px] font-bold tracking-tight text-foreground leading-none block">
                HighEQ
              </span>
              <span className="mt-0.5 block whitespace-nowrap text-[10px] text-muted-foreground">
                <span className="sm:hidden">游客体验</span>
                <span className="hidden sm:inline">游客免费体验</span>
              </span>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-tone-amber-border bg-tone-amber-soft px-2 py-1 text-[11px] font-medium text-tone-amber sm:px-2.5 sm:text-xs">
              <Zap className="size-3 shrink-0" />
              <span className="sm:hidden">剩 {remainingQuota}/3 点</span>
              <span className="hidden sm:inline">今日剩 {remainingQuota}/3 点</span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openQuickAuth({ mode: "login" })}
              className="h-8 shrink-0 rounded-lg px-2 text-xs sm:px-3"
            >
              登录
            </Button>
            <Button
              size="sm"
              onClick={() => openQuickAuth({ mode: "register" })}
              className="h-8 shrink-0 whitespace-nowrap rounded-lg bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90 active:scale-[0.98] sm:px-3"
            >
              <LogIn className="mr-1 size-3.5 shrink-0 sm:mr-1.5" />
              <span className="sm:hidden">注册送识图</span>
              <span className="hidden sm:inline">免费注册 · 送2次识图</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-6xl flex-1 py-3.5 sm:py-8">
        <div className="mb-3.5 sm:mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-tone-indigo-border bg-tone-indigo-soft/65 px-3.5 py-2.5 text-[11.5px] leading-5 text-tone-indigo sm:px-4 sm:py-3 sm:text-xs">
          <span>
            游客每日免费 3 次；10 秒注册送{" "}
            <strong className="font-semibold">2 次聊天截图识别</strong>
            <span className="hidden sm:inline">
              ，解锁单条微调、个人话术库与完整多轮会话记忆（当前内容会自动保留）
            </span>
            <span className="sm:hidden"> + 微调与话术库（保留当前内容）</span>。
          </span>
          <button
            type="button"
            onClick={() => openQuickAuth({ mode: "register" })}
            className="shrink-0 font-semibold underline underline-offset-4 hover:opacity-80"
          >
            10 秒免费注册 →
          </button>
        </div>

        <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
          {/* 左侧输入 */}
          <section className="warm-card p-4 sm:p-6 animate-fade-in-up">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <IconCompose className="size-5" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-foreground">高情商回复</h1>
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
                            ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                            : "border-border bg-card text-muted-foreground hover:border-tone-neutral-border hover:bg-secondary/60 hover:text-foreground"
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}

                  {roleBackground && !PRESET_ROLES.includes(roleBackground) && !isCustomRoleOpen && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-3 py-1.5 text-xs font-medium text-tone-indigo">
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
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-medium text-foreground">
                        对方说了什么 <span className="text-tone-coral">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          openQuickAuth({
                            mode: "register",
                            title: "注册立送 2 次聊天截图识别",
                            description: "不用手动打字，直接传微信/QQ 聊天截图，自动识别对话并生成高情商回复",
                            perk: "新用户免费赠送 2 次截图识别体验，无需填邮箱或手机号",
                            postAction: "screenshot",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft/85 px-2.5 py-1 text-xs font-medium text-tone-indigo transition-colors hover:bg-tone-indigo-soft-hover"
                      >
                        <IconScreenshot className="size-3.5" />
                        <span>传截图</span>
                        <span className="rounded-full bg-primary px-1.5 py-0.2 text-[10px] text-primary-foreground">
                          送2次
                        </span>
                      </button>
                    </div>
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
                          className="rounded-lg bg-secondary/80 px-2.5 py-1.5 text-xs sm:text-[11px] sm:py-1 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:scale-[0.98]"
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
                      我原本想发的草稿 <span className="text-tone-coral">*</span>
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
                                ? "border-tone-coral-border bg-tone-coral-soft font-medium text-tone-coral"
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
                <p className="rounded-xl border border-tone-coral-border bg-tone-coral-soft px-3.5 py-2.5 text-center text-xs text-tone-coral">
                  今日游客免费点数已用完，
                  <button
                    type="button"
                    onClick={() =>
                      openQuickAuth({
                        mode: "register",
                        title: "今日游客点数已用完",
                        description: "10 秒极简注册，立即获得每日 5 点额度 + 2 次截图识图，当前内容自动保留",
                      })
                    }
                    className="mx-1 font-semibold underline underline-offset-2"
                  >
                    10 秒免费注册
                  </button>
                  即可保留当前内容继续使用。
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
              streamingInsight || streamingSuggestions.length > 0 ? (
                <StreamingReplyDeck
                  insight={streamingInsight}
                  items={streamingSuggestions}
                  mode={mode}
                  stage={streamingStage}
                  onCopy={handleCopy}
                />
              ) : (
                <ReplySkeletonList subtitle={streamingStage || "正在解读潜台词并准备 5 种表达角度…"} />
              )
            ) : suggestions.length === 0 ? (
              <div className="warm-card flex flex-col items-center px-6 py-11 text-center">
                <IllustrationEmptyReplies className="mb-4 size-18" />
                <p className="text-sm font-medium text-foreground">
                  填写<span className="lg:hidden">上方</span>
                  <span className="hidden lg:inline">左侧</span>
                  内容后，先给你潜台词诊断，再呈现 5 条不同角度的回复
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
                      className="rounded-full border border-border bg-secondary/50 px-3 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:border-tone-indigo-border hover:bg-tone-indigo-soft hover:text-tone-indigo"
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
                      onRefine={async (_s, goal) => {
                        openQuickAuth({
                          mode: "register",
                          title: "注册解锁单条原地微调",
                          description: `想把这句话改得「${goal.slice(0, 10)}…」？10 秒注册后将自动保留这 5 条回复，立刻就能微调`,
                        });
                        return null;
                      }}
                      onSavePhrase={() => {
                        openQuickAuth({
                          mode: "register",
                          title: "注册保存到个人话术库",
                          description: "10 秒注册后即可永久收藏好用话术，并自动带回当前全部回复结果",
                        });
                      }}
                    />
                  )}
                </ReplyDeck>

                <div className="rounded-2xl border border-tone-purple-border bg-gradient-to-r from-tone-purple-soft/55 via-card to-tone-indigo-soft/45 p-3.5 sm:p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-semibold text-tone-purple">
                          <Crown className="size-3" />
                          PRO 专家军师
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          想看局势博弈拆解 + 3 步推演 + 下一步反应预演？
                        </span>
                      </div>
                      <p className="text-xs leading-5 text-muted-foreground">
                        10 秒极简注册立送 2 次 PRO 专家军师（0 点体验）+ 2 次聊天截图识别，当前回复结果自动带过去对比。
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        openQuickAuth({
                          mode: "register",
                          title: "注册立领 2 次 PRO 专家军师体验",
                          description: "解锁局势博弈拆解、3 步军师推演与冷/暖反应预演，自动保留当前这轮对话",
                          perk: "新用户免费赠 2 次 PRO 专家军师 + 2 次截图识别 + 每日 5 点额度",
                        })
                      }
                      className="h-9 shrink-0 gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90"
                    >
                      <Sparkles className="size-3.5" />
                      <span>注册免费领 2 次 PRO 拆局</span>
                    </Button>
                  </div>
                </div>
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
      <QuickAuthDialog
        open={authDialog.open}
        onOpenChange={(open) => setAuthDialog((prev) => ({ ...prev, open }))}
        defaultMode={authDialog.mode}
        title={authDialog.title}
        description={authDialog.description}
        perkHighlight={authDialog.perk}
      />
    </div>
  );
}
