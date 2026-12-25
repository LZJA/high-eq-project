import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { ModelSelector } from "@/components/ModelSelector";
import { QuotaIndicator } from "@/components/QuotaIndicator";
import { useQuota } from "@/hooks/useQuota";
import { AI_MODELS } from "@/types";
import { replyChatAPI } from "@/lib/api";
import { uploadChatImageToOss } from "@/lib/oss";
import { ImagePreview } from "@/components/ImagePreview";
import { toast } from "sonner";
import { ArrowDown, ArrowLeft, RefreshCw, X } from "lucide-react";
import {
  IconCompose,
  IconContinueChat,
  IconScreenshot,
  IllustrationEmptyReplies,
} from "@/components/icons/BrandIcons";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

interface ReplyChatSessionProps {
  sessionId: string;
}

interface ChatMessage {
  id: string;
  role: "opponent" | "user";
  content: string;
  source: string;
  turnIndex: number;
}

type ChatSuggestion = SuggestionCardData;

interface ChatSession {
  id: string;
  turnCount: number;
  maxTurnCount: number;
  warnTurnCount: number;
  status: string;
  modelPreference?: string;
  messages: ChatMessage[];
  latestSuggestions: ChatSuggestion[];
}

export default function ReplyChatSession({ sessionId }: ReplyChatSessionProps) {
  const [, navigate] = useLocation();
  const { remainingQuota, isUnlimited, tier, refresh: refreshQuota } = useQuota();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const suggestionsSectionRef = useRef<HTMLElement | null>(null);

  const [session, setSession] = useState<ChatSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isAdopting, setIsAdopting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [opponentMessage, setOpponentMessage] = useState("");
  const [chatImage, setChatImage] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [userIntent, setUserIntent] = useState("");
  const [modelPreference, setModelPreference] = useState("deepseek-v4-flash");
  const [adoptingSuggestion, setAdoptingSuggestion] = useState<ChatSuggestion | null>(null);
  const [finalContent, setFinalContent] = useState("");

  const selectedModel = AI_MODELS.find((model) => model.value === modelPreference);
  const selectedModelCost = selectedModel?.costPoints ?? 1;
  const supportsImage = selectedModel?.supportsImage || false;
  const canUseImageModels = tier === "lite" || tier === "pro";
  const effectiveMaxTurnCount = Math.max(session?.maxTurnCount ?? 100, 100);
  const effectiveWarnTurnCount = Math.max(session?.warnTurnCount ?? 85, 85);
  const isSessionEnded =
    session?.status !== "active" || (session?.turnCount ?? 0) >= effectiveMaxTurnCount;
  const shouldWarnLimit = (session?.turnCount ?? 0) >= effectiveWarnTurnCount;

  useEffect(() => {
    loadSession();
  }, [sessionId]);

  useEffect(() => {
    if (!supportsImage && chatImage) {
      setChatImage(null);
    }
  }, [supportsImage, chatImage]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [session?.messages?.length]);

  const suggestions = useMemo(() => session?.latestSuggestions || [], [session]);

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    navigate("/reply-chat-history");
  };

  const loadSession = async (showPageLoading = true) => {
    if (showPageLoading) {
      setIsLoading(true);
    }
    try {
      const response = await replyChatAPI.getSession(sessionId);
      setSession(response.data);
      if (response.data?.modelPreference) {
        setModelPreference(response.data.modelPreference);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "继续聊会话不存在");
      navigate("/app");
    } finally {
      if (showPageLoading) {
        setIsLoading(false);
      }
    }
  };

  const ensureQuota = () => {
    if (!isUnlimited && remainingQuota < selectedModelCost) {
      const message =
        tier === "free"
          ? "今日点数不足，请升级到 Lite 获取更多点数"
          : `当前模型需要 ${selectedModelCost} 点，今日剩余 ${remainingQuota} 点`;
      toast.error(message, {
        action: {
          label: "去升级",
          onClick: () => navigate("/orders"),
        },
      });
      return false;
    }
    return true;
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("请上传图片文件");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("图片大小不能超过 10MB");
      return;
    }

    setIsUploadingImage(true);
    uploadChatImageToOss(file)
      .then((publicUrl) => {
        setChatImage(publicUrl);
        toast.success("图片上传成功");
      })
      .catch((error: any) => {
        toast.error(error?.message || "图片上传失败");
      })
      .finally(() => {
        setIsUploadingImage(false);
      });
  };

  const handleScreenshotClick = () => {
    if (supportsImage) {
      fileInputRef.current?.click();
      return;
    }
    if (canUseImageModels) {
      setModelPreference("qwen3-vl-plus");
      toast.message("已自动切换到「高级截图模型」，请选择聊天截图");
      window.setTimeout(() => fileInputRef.current?.click(), 80);
      return;
    }
    toast.message("聊天截图识别为 Lite / PRO 会员专属能力", {
      action: {
        label: "去开通",
        onClick: () => navigate("/orders"),
      },
    });
  };

  const handleGenerate = async () => {
    if (!opponentMessage.trim() && !chatImage) {
      toast.error("请输入对方说了什么");
      return;
    }
    if (chatImage && !supportsImage) {
      toast.error("上传聊天截图需要选择支持截图的模型");
      return;
    }
    if (isUploadingImage) {
      toast.error("图片还在上传中，请稍等");
      return;
    }
    if (!ensureQuota()) return;

    setIsGenerating(true);
    try {
      const response = await replyChatAPI.generateSuggestions(sessionId, {
        opponentMessage,
        chatImage,
        userIntent,
        modelPreference,
      });
      setSession((prev) =>
        prev ? { ...prev, latestSuggestions: response.data.suggestions } : prev
      );
      setOpponentMessage("");
      setChatImage(null);
      setUserIntent("");
      refreshQuota();
      toast.success("已生成这一轮回复");
      await loadSession(false);
      if (window.innerWidth < 1024) {
        window.setTimeout(() => {
          suggestionsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 120);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "生成失败，请稍后重试");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!ensureQuota()) return;

    setIsRegenerating(true);
    try {
      const response = await replyChatAPI.regenerateSuggestions(sessionId, {
        userIntent,
        modelPreference,
        excludeSuggestionIds: suggestions.map((s) => s.id),
      });
      setSession((prev) =>
        prev ? { ...prev, latestSuggestions: response.data.suggestions } : prev
      );
      refreshQuota();
      toast.success("已换一批新的表达");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "换一批失败，请稍后重试");
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const handleOpenAdopt = (suggestion: SuggestionCardData) => {
    setAdoptingSuggestion(suggestion);
    setFinalContent(suggestion.content);
  };

  const handleAdopt = async () => {
    if (!adoptingSuggestion || !finalContent.trim()) {
      toast.error("请输入你实际发给对方的话");
      return;
    }

    setIsAdopting(true);
    try {
      const response = await replyChatAPI.adoptSuggestion(sessionId, {
        suggestionId: adoptingSuggestion.id,
        finalContent,
      });
      setSession(response.data);
      setAdoptingSuggestion(null);
      setFinalContent("");
      setOpponentMessage("");
      setUserIntent("");
      toast.success("已保存到这段继续聊");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "保存失败");
    } finally {
      setIsAdopting(false);
    }
  };

  if (isLoading) {
    return (
      <PageShell activePage="replyChatHistory" maxWidthClass="max-w-6xl">
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      </PageShell>
    );
  }

  if (!session) return null;

  return (
    <PageShell activePage="replyChatHistory" maxWidthClass="max-w-6xl">
      {/* 顶部会话状态条 */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="h-8 rounded-lg px-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <ArrowLeft className="mr-1.5 size-4" />
            返回
          </Button>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              isSessionEnded
                ? "border-border bg-secondary text-muted-foreground"
                : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
            }`}
          >
            {session.status === "active"
              ? `第 ${session.turnCount}/${effectiveMaxTurnCount} 轮`
              : "会话已结束"}
          </span>
          {shouldWarnLimit && !isSessionEnded && (
            <span className="inline-flex items-center rounded-full border border-tone-amber-border bg-tone-amber-soft px-2.5 py-0.5 text-xs font-medium text-tone-amber">
              接近上限，建议自然收尾
            </span>
          )}
          {suggestions.length > 0 && (
            <button
              type="button"
              onClick={() =>
                suggestionsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="inline-flex items-center gap-1 rounded-full border border-tone-coral-border bg-tone-coral-soft px-2.5 py-0.5 text-xs font-medium text-tone-coral lg:hidden"
            >
              <span>本轮候选 ({suggestions.length})</span>
              <ArrowDown className="size-3" />
            </button>
          )}
        </div>
        <QuotaIndicator showSubscriptionRemaining={false} />
      </div>

      {/* 主双栏：左（对话时间线 + 底部输入区）| 右（本轮 5 条候选建议） */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        {/* 左侧：聊天记录 + 紧贴底部的输入器 */}
        <section className="warm-card flex flex-col overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <IconContinueChat className="size-4.5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-foreground">继续聊</h1>
              <p className="text-xs text-muted-foreground">
                按你们真实来回的对话脉络持续生成，越聊越懂当前分寸
              </p>
            </div>
          </div>

          {/* 聊天消息流 */}
          <div className="max-h-[380px] space-y-3 overflow-y-auto bg-background/50 px-4 py-4 sm:max-h-[440px] sm:px-5">
            {session.messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <div
                  key={message.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[84%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                      isUser
                        ? "rounded-tr-sm bg-primary text-primary-foreground shadow-sm shadow-primary/15"
                        : "rounded-tl-sm border border-border bg-card text-foreground shadow-xs"
                    }`}
                  >
                    <div
                      className={`mb-1 text-[11px] ${
                        isUser ? "text-primary-foreground/75" : "text-muted-foreground"
                      }`}
                    >
                      {isUser ? "我实际发出" : "对方"}
                    </div>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* 底部一体化输入区 */}
          <div className="space-y-3 border-t border-border bg-card p-4 sm:p-5">
            <div className="overflow-hidden rounded-xl border border-input bg-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
              <Textarea
                value={opponentMessage}
                onChange={(event) => setOpponentMessage(event.target.value)}
                placeholder="粘贴对方刚发来的消息，或简述对方这几句的大意…"
                rows={3}
                maxLength={500}
                disabled={isGenerating || isUploadingImage || isSessionEnded}
                className="resize-none border-0 bg-transparent px-3.5 py-2.5 text-sm leading-6 shadow-none focus-visible:ring-0"
              />

              {chatImage && (
                <div className="px-3.5 pb-2.5">
                  <div className="relative inline-block">
                    <img
                      src={chatImage}
                      alt="聊天截图"
                      className="h-18 w-18 cursor-pointer rounded-lg border border-border object-cover"
                      onClick={() => setPreviewImage(chatImage)}
                    />
                    <button
                      type="button"
                      onClick={() => setChatImage(null)}
                      disabled={isGenerating || isUploadingImage || isSessionEnded}
                      className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-border/80 bg-secondary/45 px-3 py-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={isGenerating || isUploadingImage || isSessionEnded}
                />
                <button
                  type="button"
                  onClick={handleScreenshotClick}
                  disabled={isGenerating || isUploadingImage || isSessionEnded}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  {isUploadingImage ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <IconScreenshot className="size-3.5 text-primary" />
                  )}
                  <span>{isUploadingImage ? "上传中..." : "上传截图"}</span>
                </button>
                <span className="text-[11px] text-muted-foreground">
                  {opponentMessage.length}/500
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">
                  我的真实想法（可选）
                </label>
                <span className="text-[11px] text-muted-foreground">{userIntent.length}/300</span>
              </div>
              <Textarea
                value={userIntent}
                onChange={(event) => setUserIntent(event.target.value)}
                placeholder="比如：我想答应，但不想显得太急…"
                rows={2}
                maxLength={300}
                disabled={isGenerating || isSessionEnded}
                className="resize-none rounded-xl border-input bg-card px-3.5 py-2 text-sm shadow-none"
              />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <ModelSelector
                  value={modelPreference}
                  onChange={setModelPreference}
                  disabled={isGenerating || isUploadingImage || isSessionEnded}
                />
              </div>
              <Button
                className="h-10 shrink-0 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
                onClick={handleGenerate}
                disabled={isGenerating || isUploadingImage || isSessionEnded}
              >
                {isGenerating ? (
                  <Spinner className="mr-1.5 size-4" />
                ) : (
                  <IconCompose className="mr-1.5 size-4" />
                )}
                生成本轮建议 ({selectedModelCost}点)
              </Button>
            </div>
          </div>
        </section>

        {/* 右侧：本轮 5 条候选建议面板 */}
        <section ref={suggestionsSectionRef} className="space-y-3 scroll-mt-20 lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">本轮候选</h2>
              {suggestions.length > 0 && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {suggestions.length} 条
                </span>
              )}
            </div>
            {suggestions.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRegenerate}
                disabled={isRegenerating || isSessionEnded}
                className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
              >
                {isRegenerating ? (
                  <Spinner className="mr-1.5 size-3.5" />
                ) : (
                  <RefreshCw className="mr-1.5 size-3.5" />
                )}
                换一批
              </Button>
            )}
          </div>

          {isGenerating ? (
            <ReplySkeletonList subtitle="正在结合上文对话脉络，为你生成这一轮回复…" />
          ) : suggestions.length === 0 ? (
            <div className="warm-card flex flex-col items-center px-5 py-10 text-center">
              <IllustrationEmptyReplies className="mb-3 size-15" />
              <p className="text-sm font-medium text-foreground">等待对方的新消息</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                在左侧填入对方刚说的话，这里会立刻为你生成 5 条衔接上下文的候选回复。
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:max-h-[calc(100vh-150px)] lg:overflow-y-auto lg:pr-1">
              {suggestions.map((suggestion) => (
                <ReplySuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  onCopy={handleCopy}
                  onContinue={handleOpenAdopt}
                  continueLabel="采用并保存"
                  continueDisabled={isSessionEnded}
                  compact
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <Dialog
        open={!!adoptingSuggestion}
        onOpenChange={(open) => !open && setAdoptingSuggestion(null)}
      >
        <DialogContent className="rounded-2xl border-border">
          <DialogHeader>
            <DialogTitle>保存我实际发出的内容</DialogTitle>
            <DialogDescription>
              如果你复制后自己微调过，按最终发给对方的版本保存，后续上下文衔接会更自然。
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={finalContent}
            onChange={(event) => setFinalContent(event.target.value)}
            rows={5}
            maxLength={500}
            disabled={isAdopting}
            className="resize-none rounded-xl border-input"
          />
          <p className="text-right text-xs text-muted-foreground">
            {finalContent.length}/500
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAdoptingSuggestion(null)}
              disabled={isAdopting}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              onClick={handleAdopt}
              disabled={isAdopting || !finalContent.trim()}
              className="rounded-xl bg-primary text-primary-foreground"
            >
              {isAdopting && <Spinner className="mr-2" />}
              保存到对话
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImagePreview
        src={previewImage}
        open={!!previewImage}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      />
    </PageShell>
  );
}
