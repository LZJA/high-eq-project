import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { guestApi } from "@/lib/api";
import {
  appendGuestChatMessages,
  buildGuestChatContent,
  getGuestChatSession,
  updateGuestChatSuggestions,
  type GuestChatSession,
  type GuestChatSuggestion,
} from "@/lib/guestReplyChat";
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
import { VoiceTextareaShell, appendVoiceText } from "@/components/VoiceInputButton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { ArrowLeft, LogIn, Zap } from "lucide-react";
import {
  BrandMark,
  IconCompose,
  IconContinueChat,
  IllustrationEmptyReplies,
} from "@/components/icons/BrandIcons";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

interface GuestReplyChatSessionProps {
  sessionId: string;
}

export default function GuestReplyChatSession({ sessionId }: GuestReplyChatSessionProps) {
  const [, navigate] = useLocation();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [session, setSession] = useState<GuestChatSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAdopting, setIsAdopting] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState(3);
  const [opponentMessage, setOpponentMessage] = useState("");
  const [userIntent, setUserIntent] = useState("");
  const [adoptingSuggestion, setAdoptingSuggestion] = useState<GuestChatSuggestion | null>(null);
  const [finalContent, setFinalContent] = useState("");

  useEffect(() => {
    const currentSession = getGuestChatSession(sessionId);
    setSession(currentSession);
    setIsLoading(false);

    guestApi
      .getRemainingQuota()
      .then((response) => {
        if (response.code === 200) {
          setRemainingQuota(response.data);
        }
      })
      .catch(() => {
        setRemainingQuota(0);
      });
  }, [sessionId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [session?.messages?.length]);

  const suggestions = useMemo(() => session?.latestSuggestions || [], [session]);
  const isSessionEnded = !session || session.turnCount >= session.maxTurnCount;

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    navigate("/app");
  };

  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const handleGenerate = async () => {
    if (!session) return;
    if (!opponentMessage.trim()) {
      toast.error("请输入对方说了什么");
      return;
    }
    if (remainingQuota <= 0) {
      toast.error("今日免费点数已用完，登录后可以继续使用", {
        action: {
          label: "去登录",
          onClick: () => navigate("/login"),
        },
      });
      return;
    }

    setIsGenerating(true);
    try {
      const response = await guestApi.generateReplies({
        chatContent: buildGuestChatContent(session, opponentMessage),
        roleBackground: session.roleBackground,
        userIntent:
          userIntent.trim() || session.initialUserIntent || "结合当前聊天上下文自然回复",
      });

      if (response.code !== 200) {
        toast.error(response.message || "生成失败");
        return;
      }

      const withOpponent = appendGuestChatMessages(session.id, [
        { role: "opponent", content: opponentMessage, source: "guest_input" },
      ]);
      const nextSession = updateGuestChatSuggestions(
        withOpponent.id,
        response.data.suggestions || []
      );
      setSession(nextSession);
      setOpponentMessage("");
      setUserIntent("");
      setRemainingQuota((prev) => Math.max(0, prev - 1));
      toast.success("已生成这一轮回复");
    } catch (error: any) {
      if (error.response?.status === 429) {
        toast.error("今日免费点数已用完，登录后可以继续使用", {
          action: {
            label: "去登录",
            onClick: () => navigate("/login"),
          },
        });
      } else {
        toast.error(error.response?.data?.message || "生成失败，请稍后重试");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenAdopt = (suggestion: SuggestionCardData) => {
    setAdoptingSuggestion(suggestion as GuestChatSuggestion);
    setFinalContent(suggestion.content);
  };

  const handleAdopt = async () => {
    if (!session || !adoptingSuggestion || !finalContent.trim()) {
      toast.error("请输入你实际发给对方的话");
      return;
    }

    setIsAdopting(true);
    try {
      const nextSession = appendGuestChatMessages(session.id, [
        { role: "user", content: finalContent, source: "adopted_suggestion" },
      ]);
      setSession(nextSession);
      setAdoptingSuggestion(null);
      setFinalContent("");
      toast.success("已记到这段临时继续聊");
    } catch (error: any) {
      toast.error(error.message || "保存失败");
    } finally {
      setIsAdopting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen warm-canvas flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen warm-canvas flex items-center justify-center px-4 py-12">
        <div className="warm-card max-w-md space-y-4 p-7 text-center">
          <IllustrationEmptyReplies className="mx-auto size-16" />
          <h1 className="text-lg font-semibold text-foreground">这段临时继续聊已失效</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            游客继续聊只保存在当前浏览器会话里，关闭页面后可能无法找回。登录后可以使用正式继续聊并保留历史记录。
          </p>
          <div className="flex justify-center gap-2.5 pt-2">
            <Button variant="outline" onClick={() => navigate("/app")} className="rounded-xl">
              返回生成器
            </Button>
            <Button onClick={() => navigate("/login")} className="rounded-xl bg-primary text-primary-foreground">
              <LogIn className="mr-1.5 size-4" />
              登录使用
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen warm-canvas flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border/90 bg-card/90 backdrop-blur-md">
        <div className="container mx-auto flex h-15 max-w-6xl items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="size-8" />
            <span className="text-[17px] font-bold tracking-tight text-foreground">HighEQ</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F4DFB4] bg-[#FEF6E7] px-2.5 py-1 text-xs font-medium text-[#A56312]">
              <Zap className="size-3" />
              今日剩 {remainingQuota}/3 点
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/login")}
              className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
            >
              登录使用正式功能
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-6xl flex-1 py-5 sm:py-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleBack}
              className="h-8 rounded-lg px-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <ArrowLeft className="mr-1.5 size-4" />
              返回上一页
            </Button>
            <span className="inline-flex items-center rounded-full border border-[#D5DDF7] bg-[#EEF1FB] px-2.5 py-0.5 text-xs font-medium text-[#3444B5]">
              {isSessionEnded
                ? "临时体验已到上限"
                : `第 ${session.turnCount}/${session.maxTurnCount} 轮`}
            </span>
          </div>
        </div>

        <div className="mb-4 rounded-2xl border border-[#D5DDF7] bg-[#EEF1FB]/65 px-4 py-2.5 text-xs leading-5 text-[#3444B5]">
          游客继续聊仅保存在当前浏览器会话里，不会进入长期历史记录。登录后可使用完整继续聊与更多可用点数。
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
          <section className="warm-card flex flex-col overflow-hidden">
            <div className="flex items-center gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <IconContinueChat className="size-4.5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-foreground">临时继续聊</h1>
                <p className="text-xs text-muted-foreground">
                  对方说了什么、你实际发了什么，都会成为下一轮建议的背景
                </p>
              </div>
            </div>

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

            <div className="space-y-3 border-t border-border bg-card p-4 sm:p-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-foreground">对方说了什么</label>
                  <span className="text-[11px] text-muted-foreground">
                    {opponentMessage.length}/500
                  </span>
                </div>
                <VoiceTextareaShell
                  label="语音输入对方消息"
                  disabled={isGenerating || isSessionEnded}
                  onTranscript={(t) => setOpponentMessage((prev) => appendVoiceText(prev, t, 500))}
                >
                  <Textarea
                    value={opponentMessage}
                    onChange={(event) => setOpponentMessage(event.target.value)}
                    placeholder="粘贴对方刚说的话，或点击右下角麦克风口述…"
                    rows={3}
                    maxLength={500}
                    disabled={isGenerating || isSessionEnded}
                    className="resize-none rounded-xl border-input pb-11"
                  />
                </VoiceTextareaShell>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground">
                    我的真实想法（可选）
                  </label>
                  <span className="text-[11px] text-muted-foreground">{userIntent.length}/300</span>
                </div>
                <VoiceTextareaShell
                  label="语音输入真实想法"
                  disabled={isGenerating || isSessionEnded}
                  onTranscript={(t) => setUserIntent((prev) => appendVoiceText(prev, t, 300))}
                >
                  <Textarea
                    value={userIntent}
                    onChange={(event) => setUserIntent(event.target.value)}
                    placeholder="比如：我想关心，但别显得太黏…"
                    rows={3}
                    maxLength={300}
                    disabled={isGenerating || isSessionEnded}
                    className="resize-none rounded-xl border-input pb-11"
                  />
                </VoiceTextareaShell>
              </div>

              <Button
                className="h-10 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/92"
                onClick={handleGenerate}
                disabled={isGenerating || isSessionEnded}
              >
                {isGenerating ? (
                  <Spinner className="mr-1.5 size-4" />
                ) : (
                  <IconCompose className="mr-1.5 size-4" />
                )}
                生成这一轮回复
              </Button>
            </div>
          </section>

          <section className="space-y-3 lg:sticky lg:top-20">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">本轮候选</h2>
              {suggestions.length > 0 && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {suggestions.length} 条
                </span>
              )}
            </div>

            {isGenerating ? (
              <ReplySkeletonList subtitle="正在结合当前对话脉络，为你生成这一轮回复…" />
            ) : suggestions.length === 0 ? (
              <div className="warm-card flex flex-col items-center px-5 py-10 text-center">
                <IllustrationEmptyReplies className="mb-3 size-15" />
                <p className="text-sm font-medium text-foreground">等待对方的新消息</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  在左侧输入对方说了什么后，这里会出现 5 条可选回复。
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {suggestions.map((suggestion) => (
                  <ReplySuggestionCard
                    key={suggestion.id}
                    suggestion={suggestion}
                    onCopy={handleCopy}
                    onContinue={handleOpenAdopt}
                    continueLabel="采用并继续"
                    continueDisabled={isSessionEnded}
                    compact
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <Dialog
        open={!!adoptingSuggestion}
        onOpenChange={(open) => !open && setAdoptingSuggestion(null)}
      >
        <DialogContent className="rounded-2xl border-border">
          <DialogHeader>
            <DialogTitle>确认你实际发出的内容</DialogTitle>
            <DialogDescription>
              如果你复制后自己改过，这里按最终发给对方的版本记录，下一轮理解会更准。
            </DialogDescription>
          </DialogHeader>
          <VoiceTextareaShell
            label="语音输入实际发出的内容"
            disabled={isAdopting}
            onTranscript={(t) => setFinalContent((prev) => appendVoiceText(prev, t, 500))}
          >
            <Textarea
              value={finalContent}
              onChange={(event) => setFinalContent(event.target.value)}
              rows={5}
              maxLength={500}
              disabled={isAdopting}
              className="resize-none rounded-xl border-input pb-11"
            />
          </VoiceTextareaShell>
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
    </div>
  );
}
