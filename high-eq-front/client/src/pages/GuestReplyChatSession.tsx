import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { guestApi, replyChatAPI, type SubtextInsight } from "@/lib/api";
import {
  appendGuestChatMessages,
  buildGuestChatContent,
  getGuestChatSession,
  updateGuestChatSuggestions,
  type GuestChatSession,
  type GuestChatSuggestion,
} from "@/lib/guestReplyChat";
import { ReplyDeck } from "@/components/ReplyDeck";
import { SubtextInsightCard } from "@/components/SubtextInsightCard";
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
import { saveHomeReplyDraft } from "@/lib/homeDraft";
import { QuickAuthDialog } from "@/components/QuickAuthDialog";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  StreamingReplyDeck,
  type StreamingReplyItem,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

interface GuestReplyChatSessionProps {
  sessionId: string;
}

export default function GuestReplyChatSession({ sessionId }: GuestReplyChatSessionProps) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);

  const [session, setSession] = useState<GuestChatSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAdopting, setIsAdopting] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState(3);
  const [opponentMessage, setOpponentMessage] = useState("");
  const [userIntent, setUserIntent] = useState("");
  const [adoptingSuggestion, setAdoptingSuggestion] = useState<GuestChatSuggestion | null>(null);
  const [finalContent, setFinalContent] = useState("");
  const [latestInsight, setLatestInsight] = useState<SubtextInsight | null>(null);
  const [streamingStage, setStreamingStage] = useState("");
  const [streamingInsight, setStreamingInsight] = useState<SubtextInsight | null>(null);
  const [streamingSuggestions, setStreamingSuggestions] = useState<StreamingReplyItem[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authReason, setAuthReason] = useState<{ title?: string; description?: string }>({});
  const [lastCopiedReply, setLastCopiedReply] = useState<string | null>(null);

  const openGuestRegister = (title?: string, description?: string) => {
    setAuthReason({ title, description });
    setAuthOpen(true);
  };

  /**
   * 注册或登录成功后，把当前游客临时继续聊里的全部消息正式落库成一个对话会话并跳转进去
   */
  const migrateGuestSessionToAccount = async () => {
    if (!session) {
      navigate("/app");
      return;
    }
    if (isMigrating) return;
    setIsMigrating(true);
    try {
      const created = await replyChatAPI.createSession({
        roleBackground: session.roleBackground || "日常聊天对象",
        mode: "reply",
      });
      const newSessionId: string | undefined = created?.data?.id;
      if (created?.code !== 200 || !newSessionId) {
        throw new Error(created?.message || "创建正式会话失败");
      }

      for (const msg of session.messages) {
        if (!msg.content?.trim()) continue;
        await replyChatAPI.appendMessage(newSessionId, {
          role: msg.role === "user" ? "user" : "opponent",
          content: msg.content.trim(),
        });
      }

      saveHomeReplyDraft({
        targetSessionId: newSessionId,
        mode: "reply",
        chatContent: opponentMessage.trim() || undefined,
        roleBackground: session.roleBackground,
        userIntent: userIntent.trim() || undefined,
        guestInsight: latestInsight,
        guestSuggestions: (session.latestSuggestions || []).map((s) => ({
          id: s.id,
          content: s.content,
          reason: s.reason,
          styleLabel: s.styleLabel,
        })),
      });

      toast.success("临时继续聊已保存到你的账号！");
      navigate(`/reply-chat/${newSessionId}`);
    } catch (err) {
      console.error("Failed to migrate guest chat session", err);
      const latestOpponent =
        opponentMessage.trim() ||
        [...session.messages].reverse().find((m) => m.role === "opponent")?.content ||
        session.messages[0]?.content ||
        "";
      saveHomeReplyDraft({
        mode: "reply",
        chatContent: latestOpponent,
        roleBackground: session.roleBackground,
        userIntent: userIntent.trim() || undefined,
        guestInsight: latestInsight,
        guestSuggestions: (session.latestSuggestions || []).map((s) => ({
          id: s.id,
          content: s.content,
          reason: s.reason,
          styleLabel: s.styleLabel,
        })),
      });
      navigate("/app");
    } finally {
      setIsMigrating(false);
    }
  };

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
    const container = messagesEndRef.current?.parentElement;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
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
    setLastCopiedReply(content.trim());
    toast.success("已复制，下次输入对方新消息会自动衔接这句");
  };

  const handleGenerate = async () => {
    if (!session) return;
    if (!opponentMessage.trim()) {
      toast.error("请输入对方说了什么");
      return;
    }
    if (remainingQuota <= 0) {
      toast.error("今日游客点数已用完，10 秒注册即可继续聊", {
        action: {
          label: "免费注册",
          onClick: () =>
            openGuestRegister(
              "今日游客点数已用完",
              "10 秒极简注册即可获得每日 5 点额度，并保留当前聊天内容",
            ),
        },
      });
      return;
    }

    let workingSession = session;
    const lastMsg = session.messages[session.messages.length - 1];
    let autoLinked = false;
    if (
      lastCopiedReply &&
      !(lastMsg?.role === "user" && lastMsg.content.trim() === lastCopiedReply)
    ) {
      workingSession = appendGuestChatMessages(session.id, [
        { role: "user", content: lastCopiedReply, source: "auto_copied" },
      ]);
      setSession(workingSession);
      setLastCopiedReply(null);
      autoLinked = true;
    }

    setIsGenerating(true);
    setStreamingStage(
      autoLinked ? "已自动衔接你上次复制的回复，正在拆解潜台词…" : "正在结合上下文拆解潜台词…",
    );
    setStreamingInsight(null);
    setStreamingSuggestions([]);
    try {
      const response = await guestApi.generateRepliesStream(
        {
          chatContent: buildGuestChatContent(workingSession, opponentMessage),
          roleBackground: workingSession.roleBackground,
          userIntent: userIntent.trim() || "结合当前聊天上下文自然回复",
        },
        {
          onStage: (nextStage) => setStreamingStage(nextStage),
          onInsight: (incInsight) => {
            setStreamingInsight(incInsight);
            setStreamingStage("潜台词已拆解，正在实时生成这一轮回复…");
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
      setLatestInsight(response.data.insight || null);
      setSession(nextSession);
      setOpponentMessage("");
      setUserIntent("");
      setRemainingQuota((prev) => Math.max(0, prev - 1));
      toast.success("已生成这一轮回复");
    } catch (error: any) {
      if (error.response?.status === 429) {
        toast.error("今日游客点数已用完，10 秒注册即可继续聊", {
          action: {
            label: "免费注册",
            onClick: () =>
              openGuestRegister(
                "今日游客点数已用完",
                "10 秒极简注册即可获得每日 5 点额度，并保留当前聊天内容",
              ),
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
      setLastCopiedReply(null);
      setOpponentMessage("");
      setUserIntent("");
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
            <span className="inline-flex items-center gap-1 rounded-full border border-tone-amber-border bg-tone-amber-soft px-2.5 py-1 text-xs font-medium text-tone-amber">
              <Zap className="size-3" />
              今日剩 {remainingQuota}/3 点
            </span>
            <Button
              size="sm"
              disabled={isMigrating}
              onClick={() => {
                if (user) {
                  void migrateGuestSessionToAccount();
                } else {
                  openGuestRegister(
                    "10 秒注册保存这段对话",
                    "注册后可永久保留多轮聊天记录，并免费获赠 2 次聊天截图识别体验",
                  );
                }
              }}
              className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
            >
              {isMigrating ? "保存中…" : user ? "保存到我的账号" : "免费注册保存对话"}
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
            <span className="inline-flex items-center rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2.5 py-0.5 text-xs font-medium text-tone-indigo">
              {isSessionEnded
                ? "临时体验已到上限"
                : `第 ${session.turnCount}/${session.maxTurnCount} 轮`}
            </span>
          </div>
        </div>

        <div className="mb-4 rounded-2xl border border-tone-indigo-border bg-tone-indigo-soft/65 px-4 py-2.5 text-xs leading-5 text-tone-indigo">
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
              streamingInsight || streamingSuggestions.length > 0 ? (
                <StreamingReplyDeck
                  insight={streamingInsight}
                  items={streamingSuggestions}
                  mode="reply"
                  stage={streamingStage}
                  onCopy={handleCopy}
                />
              ) : (
                <ReplySkeletonList subtitle={streamingStage || "正在结合当前对话脉络，为你生成这一轮回复…"} />
              )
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
                {latestInsight && <SubtextInsightCard insight={latestInsight} mode="reply" compact />}
                <ReplyDeck key={suggestions[0].id} items={suggestions}>
                  {(suggestion) => (
                    <ReplySuggestionCard
                      key={suggestion.id}
                      suggestion={suggestion}
                      onCopy={handleCopy}
                      onContinue={handleOpenAdopt}
                      continueLabel="采用并继续"
                      continueDisabled={isSessionEnded}
                      onRefine={async (_s, goal) => {
                        openGuestRegister(
                          "注册解锁单条原地微调",
                          `想把这句话改得「${goal.slice(0, 10)}…」？10 秒注册即可解锁微调并保存当前对话`,
                        );
                        return null;
                      }}
                      onSavePhrase={() =>
                        openGuestRegister(
                          "注册保存到个人话术库",
                          "10 秒注册后即可收藏好用话术，并自动保留当前聊天记录",
                        )
                      }
                      compact
                    />
                  )}
                </ReplyDeck>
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
      <QuickAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        defaultMode="register"
        title={authReason.title}
        description={authReason.description}
        onSuccess={() => {
          void migrateGuestSessionToAccount();
        }}
      />
    </div>
  );
}
