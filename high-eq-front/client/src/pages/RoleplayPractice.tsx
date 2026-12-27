import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  profileAPI,
  roleplayAPI,
  type RoleplayPreset,
  type RoleplayReview,
  type RoleplaySessionDetail,
  type RoleplaySessionSummary,
} from "@/lib/api";
import type { PersonProfile } from "@/types";
import { useQuota } from "@/contexts/QuotaContext";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { UpgradePromptDialog } from "@/components/UpgradePromptDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flame,
  History,
  Lightbulb,
  Lock,
  Plus,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
} from "lucide-react";

function ReviewReportCard({
  review,
  scenarioTitle,
  opponentRole,
  onRestart,
}: {
  review: RoleplayReview;
  scenarioTitle: string;
  opponentRole: string;
  onRestart?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const gradeStyle =
    review.grade === "S"
      ? "border-tone-purple-border bg-tone-purple-soft text-tone-purple"
      : review.grade === "A"
        ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
        : review.grade === "B"
          ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
          : "border-tone-amber-border bg-tone-amber-soft text-tone-amber";

  const handleCopySummary = async () => {
    const text = [
      `【HighEQ 模拟对练·情商实战复盘】${review.score}分（${review.grade}级）`,
      `场景：${scenarioTitle}（对手：${opponentRole}）`,
      `总评：${review.headline}`,
      review.summary,
      `\n✅ 最加分一句：「${review.bestMove.quote}」\n原因：${review.bestMove.why}`,
      `\n⚠️ 最可拔高一句：「${review.riskyMove.quote}」\n更优示范：${review.riskyMove.betterVersion || ""}`,
      `\n💡 实战心法：\n${review.keyTakeaways.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("已复制复盘战报，可直接分享或收藏");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-tone-purple-border bg-gradient-to-br from-card via-tone-purple-soft/30 to-tone-indigo-soft/25 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-purple">
            <Award className="size-3.5" />
            PRO 情商实战复盘报告
          </div>
          <h2 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
            {review.headline}
          </h2>
          <p className="text-xs text-muted-foreground">
            演练场景：{scenarioTitle} · 对手：{opponentRole}
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card/90 px-4 py-2.5">
          <div className="text-right">
            <div className="text-[11px] text-muted-foreground">综合情商分</div>
            <div className="text-2xl font-bold tabular-nums leading-none text-foreground">
              {review.score}
            </div>
          </div>
          <span
            className={`inline-flex size-10 items-center justify-center rounded-xl border text-lg font-extrabold ${gradeStyle}`}
          >
            {review.grade}
          </span>
        </div>
      </div>

      <p className="mt-4 rounded-xl border border-border/80 bg-card/85 p-3.5 text-sm leading-6 text-foreground/90">
        {review.summary}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-tone-sage-border bg-tone-sage-soft/45 p-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-tone-sage">
            <Sparkles className="size-3.5" />
            本场最加分一句
          </div>
          <p className="rounded-lg bg-card/85 px-2.5 py-2 text-xs font-medium leading-5 text-foreground">
            「{review.bestMove.quote}」
          </p>
          <p className="mt-2 text-xs leading-5 text-foreground/85">{review.bestMove.why}</p>
        </div>

        <div className="rounded-xl border border-tone-amber-border bg-tone-amber-soft/50 p-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-tone-amber">
            <AlertTriangle className="size-3.5" />
            最容易踩坑 / 可拔高一句
          </div>
          <p className="rounded-lg bg-card/85 px-2.5 py-2 text-xs font-medium leading-5 text-foreground">
            「{review.riskyMove.quote}」
          </p>
          <p className="mt-1.5 text-xs leading-5 text-foreground/85">{review.riskyMove.why}</p>
          {review.riskyMove.betterVersion && (
            <div className="mt-2 rounded-lg border border-tone-sage-border bg-card/90 px-2.5 py-1.5 text-xs leading-5 text-foreground">
              <span className="font-semibold text-tone-sage">更高情商示范：</span>
              {review.riskyMove.betterVersion}
            </div>
          )}
        </div>
      </div>

      {review.keyTakeaways?.length > 0 && (
        <div className="mt-4 rounded-xl border border-border/80 bg-card/85 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-tone-indigo">
            <Lightbulb className="size-3.5" />
            可直接带进实战的沟通心法
          </div>
          <ul className="space-y-1.5 text-xs leading-5 text-foreground/90">
            {review.keyTakeaways.map((tip, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="font-semibold text-tone-indigo">{i + 1}.</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCopySummary()}
          className="rounded-xl"
        >
          {copied ? <Check className="mr-1.5 size-3.5 text-tone-sage" /> : <Copy className="mr-1.5 size-3.5" />}
          {copied ? "已复制战报" : "复制复盘战报"}
        </Button>
        {onRestart && (
          <Button
            type="button"
            size="sm"
            onClick={onRestart}
            className="rounded-xl bg-primary text-primary-foreground"
          >
            <Plus className="mr-1.5 size-3.5" />
            开启新一局对练
          </Button>
        )}
      </div>
    </section>
  );
}

export default function RoleplayPractice({ sessionId: routeSessionId }: { sessionId?: string }) {
  const [, setLocation] = useLocation();
  const { quota } = useQuota();
  const isPro = quota?.tier === "pro";

  const [presets, setPresets] = useState<RoleplayPreset[]>([]);
  const [sampleReview, setSampleReview] = useState<RoleplayReview | null>(null);
  const [sessions, setSessions] = useState<RoleplaySessionSummary[]>([]);
  const [profiles, setProfiles] = useState<PersonProfile[]>([]);
  const [activeSession, setActiveSession] = useState<RoleplaySessionDetail | null>(null);

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [replyInput, setReplyInput] = useState("");
  const [showCoachHints, setShowCoachHints] = useState(true);
  const [sampleDialogOpen, setSampleDialogOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  // Setup form state
  const [scenarioTitle, setScenarioTitle] = useState("");
  const [opponentRole, setOpponentRole] = useState("");
  const [opponentPersona, setOpponentPersona] = useState("");
  const [userGoal, setUserGoal] = useState("");
  const [difficulty, setDifficulty] = useState<"normal" | "hard">("normal");
  const [selectedProfileId, setSelectedProfileId] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const queryProfileId = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("profileId") || "";
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      roleplayAPI.getPresets().catch(() => null),
      roleplayAPI.listSessions().catch(() => null),
      profileAPI.getProfiles().catch(() => null),
      routeSessionId ? roleplayAPI.getSession(routeSessionId).catch(() => null) : Promise.resolve(null),
    ])
      .then(([presetRes, listRes, profileRes, detailRes]) => {
        if (!alive) return;
        const loadedPresets = presetRes?.data?.presets || [];
        setPresets(loadedPresets);
        setSampleReview(presetRes?.data?.sampleReview || null);
        setSessions(listRes?.data || []);
        const loadedProfiles: PersonProfile[] = profileRes?.data || [];
        setProfiles(loadedProfiles);

        if (detailRes?.data) {
          setActiveSession(detailRes.data);
        } else if (loadedPresets.length > 0 && !scenarioTitle) {
          applyPreset(loadedPresets[0]);
        }

        if (queryProfileId && loadedProfiles.some((p) => p.id === queryProfileId)) {
          const target = loadedProfiles.find((p) => p.id === queryProfileId)!;
          setSelectedProfileId(target.id);
          setOpponentRole(target.relationship ? `${target.name}（${target.relationship}）` : target.name);
          if (target.personality) setOpponentPersona(target.personality);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [routeSessionId]);

  useEffect(() => {
    if (activeSession) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [activeSession?.messages?.length, activeSession?.status]);

  const applyPreset = (p: RoleplayPreset) => {
    setScenarioTitle(p.title);
    setOpponentRole(p.opponentRole);
    setOpponentPersona(p.opponentPersona);
    setUserGoal(p.userGoal);
    setDifficulty(p.difficulty);
  };

  const handleSelectProfile = (pid: string) => {
    setSelectedProfileId(pid);
    const matched = profiles.find((p) => p.id === pid);
    if (matched) {
      setOpponentRole(matched.relationship ? `${matched.name}（${matched.relationship}）` : matched.name);
      if (matched.personality) {
        setOpponentPersona(matched.personality);
      }
    }
  };

  const handleStart = async () => {
    if (!isPro) {
      setUpgradeOpen(true);
      return;
    }
    if (!scenarioTitle.trim() || !opponentRole.trim() || !userGoal.trim()) {
      toast.error("请先选择一个演练场景，或填写完整的场景、对手与目标");
      return;
    }
    setStarting(true);
    try {
      const res = await roleplayAPI.startSession({
        scenarioTitle: scenarioTitle.trim(),
        opponentRole: opponentRole.trim(),
        opponentPersona: opponentPersona.trim(),
        userGoal: userGoal.trim(),
        difficulty,
        personProfileId: selectedProfileId || undefined,
        maxTurns: 5,
      });
      setActiveSession(res.data);
      setReplyInput("");
      const listRes = await roleplayAPI.listSessions().catch(() => null);
      if (listRes?.data) setSessions(listRes.data);
      toast.success("模拟对练已开局，请像真实发微信一样回复对方");
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setUpgradeOpen(true);
      } else {
        toast.error(err?.response?.data?.message || "开启模拟对练失败");
      }
    } finally {
      setStarting(false);
    }
  };

  const handleSendTurn = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeSession || sending || !replyInput.trim()) return;
    setSending(true);
    try {
      const res = await roleplayAPI.sendTurn(activeSession.id, replyInput.trim());
      setActiveSession(res.data);
      setReplyInput("");
      if (res.data.status === "completed") {
        toast.success("5 轮实战演练已完成，已为你生成情商复盘报告！");
        const listRes = await roleplayAPI.listSessions().catch(() => null);
        if (listRes?.data) setSessions(listRes.data);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "发送回复失败");
    } finally {
      setSending(false);
    }
  };

  const handleFinishNow = async () => {
    if (!activeSession || finishing) return;
    setFinishing(true);
    try {
      const res = await roleplayAPI.finishSession(activeSession.id);
      setActiveSession(res.data);
      toast.success("情商实战复盘报告已生成");
      const listRes = await roleplayAPI.listSessions().catch(() => null);
      if (listRes?.data) setSessions(listRes.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "生成复盘失败");
    } finally {
      setFinishing(false);
    }
  };

  const handleOpenHistorySession = async (id: string) => {
    try {
      const res = await roleplayAPI.getSession(id);
      setActiveSession(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "加载对练记录失败");
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await roleplayAPI.deleteSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeSession?.id === id) setActiveSession(null);
      toast.success("已删除对练记录");
    } catch {
      toast.error("删除失败");
    }
  };

  const latestOpponentMsg = useMemo(() => {
    if (!activeSession?.messages?.length) return null;
    for (let i = activeSession.messages.length - 1; i >= 0; i--) {
      if (activeSession.messages[i].role === "opponent") return activeSession.messages[i];
    }
    return null;
  }, [activeSession]);

  return (
    <PageShell activePage="roleplay" maxWidthClass="max-w-5xl">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
              <Swords className="size-6 text-tone-purple" />
              重要场景模拟对练
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2.5 py-0.5 text-xs font-semibold text-tone-purple">
              <Crown className="size-3" />
              PRO 专属实战演练
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            发重要消息前先和 AI 扮演的「领导 / 客户 / 伴侣」真实演练 3～5 轮，实时提示情绪张力并生成情商复盘报告
          </p>
        </div>

        <div className="flex items-center gap-2">
          {sampleReview && !activeSession && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSampleDialogOpen(true)}
              className="rounded-xl text-xs"
            >
              <Award className="mr-1.5 size-3.5 text-tone-purple" />
              查看复盘报告示例
            </Button>
          )}
          {activeSession && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveSession(null);
                if (routeSessionId) setLocation("/roleplay");
              }}
              className="rounded-xl text-xs"
            >
              <ArrowLeft className="mr-1.5 size-3.5" />
              返回场景大厅
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : activeSession ? (
        /* ============ Active / Completed Rehearsal Arena ============ */
        <div className="space-y-4">
          {/* Top Status Strip */}
          <section className="warm-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">{activeSession.scenarioTitle}</h2>
                <span className="rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[11px] text-muted-foreground">
                  对手：{activeSession.opponentRole}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    activeSession.difficulty === "hard"
                      ? "border-tone-coral-border bg-tone-coral-soft text-tone-coral"
                      : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                  }`}
                >
                  {activeSession.difficulty === "hard" ? "高压难缠" : "真实自然"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">你的目标：{activeSession.userGoal}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {latestOpponentMsg?.tension != null && (
                <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-1.5 text-xs">
                  <Flame className="size-3.5 text-tone-coral" />
                  <span className="text-muted-foreground">紧张度</span>
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-border">
                    <div
                      className={`h-full rounded-full transition-all ${
                        latestOpponentMsg.tension >= 70
                          ? "bg-rose-500"
                          : latestOpponentMsg.tension >= 45
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${latestOpponentMsg.tension}%` }}
                    />
                  </div>
                  <span className="font-semibold tabular-nums">{latestOpponentMsg.tension}</span>
                </div>
              )}

              <span className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium tabular-nums text-foreground">
                第 {activeSession.turnCount} / {activeSession.maxTurns} 轮
              </span>

              <button
                type="button"
                onClick={() => setShowCoachHints((v) => !v)}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                {showCoachHints ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                {showCoachHints ? "隐藏小抄" : "显示小抄"}
              </button>

              {activeSession.status === "active" && activeSession.turnCount >= 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={finishing || sending}
                  onClick={() => void handleFinishNow()}
                  className="h-8 rounded-xl border-tone-purple-border bg-tone-purple-soft/60 text-xs font-semibold text-tone-purple hover:bg-tone-purple-soft"
                >
                  {finishing ? <Spinner className="mr-1.5 size-3" /> : <Award className="mr-1.5 size-3.5" />}
                  结束并生成复盘
                </Button>
              )}
            </div>
          </section>

          {/* Chat Timeline */}
          <section className="warm-card space-y-4 p-4 sm:p-5">
            {activeSession.messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              return (
                <div key={idx} className="space-y-2">
                  <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] ${
                        isUser
                          ? "rounded-tr-sm bg-primary text-primary-foreground shadow-xs"
                          : "rounded-tl-sm border border-border bg-secondary/55 text-foreground"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-80">
                        <span className="font-semibold">
                          {isUser ? "你（演练回复）" : activeSession.opponentRole}
                        </span>
                        {!isUser && msg.mood && (
                          <span className="rounded-full bg-card/80 px-2 py-0.2 text-[10px] font-medium text-foreground/80">
                            情绪：{msg.mood}
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>

                  {/* 军师实时小抄 */}
                  {!isUser && showCoachHints && (msg.coachTip || msg.suggestedAngle) && (
                    <div className="ml-2 max-w-[92%] rounded-xl border border-tone-indigo-border/75 bg-tone-indigo-soft/45 px-3 py-2 text-xs leading-5 text-foreground/90 sm:max-w-[78%]">
                      {msg.coachTip && (
                        <p>
                          <span className="font-semibold text-tone-indigo">军师即时点评：</span>
                          {msg.coachTip}
                        </p>
                      )}
                      {msg.suggestedAngle && activeSession.status === "active" && (
                        <p className="mt-1 text-muted-foreground">
                          <span className="font-medium text-foreground/80">切入角度参考：</span>
                          {msg.suggestedAngle}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />

            {/* Composer for active session */}
            {activeSession.status === "active" && (
              <form onSubmit={handleSendTurn} className="mt-4 border-t border-border/80 pt-4">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Textarea
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        void handleSendTurn();
                      }
                    }}
                    disabled={sending || finishing}
                    rows={2}
                    placeholder="输入你准备怎么回复 TA（按 Cmd/Ctrl + Enter 发送）…"
                    className="min-h-[68px] flex-1 resize-none rounded-xl text-base sm:text-sm"
                  />
                  <Button
                    type="submit"
                    disabled={sending || finishing || !replyInput.trim()}
                    className="h-11 shrink-0 rounded-xl bg-primary px-5 text-sm text-primary-foreground sm:h-auto"
                  >
                    {sending ? (
                      <>
                        <Spinner className="mr-1.5 size-4" />
                        对方正在输入…
                      </>
                    ) : (
                      <>
                        <Send className="mr-1.5 size-4" />
                        发送演练
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </section>

          {/* Review Report */}
          {activeSession.review && (
            <ReviewReportCard
              review={activeSession.review}
              scenarioTitle={activeSession.scenarioTitle}
              opponentRole={activeSession.opponentRole}
              onRestart={() => setActiveSession(null)}
            />
          )}
        </div>
      ) : (
        /* ============ Lobby: Scenario Picker + Custom Form + History ============ */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {/* Presets */}
            <section className="warm-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">精选高频难聊 / 谈判场景</h2>
                <span className="text-xs text-muted-foreground">点击自动填充，下方可自由修改</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {presets.map((p) => {
                  const selected = scenarioTitle === p.title;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? "border-tone-purple-border bg-tone-purple-soft/50 ring-1 ring-tone-purple-border"
                          : "border-border bg-card hover:bg-secondary/45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-foreground/80">
                          {p.badge}
                        </span>
                        <span
                          className={`text-[10.5px] font-medium ${
                            p.difficulty === "hard" ? "text-tone-coral" : "text-tone-indigo"
                          }`}
                        >
                          {p.difficulty === "hard" ? "高压难缠" : "真实自然"}
                        </span>
                      </div>
                      <div className="mt-2 text-sm font-semibold text-foreground">{p.title}</div>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {p.openingHint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Custom / Detail Setup */}
            <section className="warm-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">定制本场演练设定</h2>
                <div className="inline-flex rounded-xl border border-border bg-secondary/50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setDifficulty("normal")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      difficulty === "normal"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    真实自然
                  </button>
                  <button
                    type="button"
                    onClick={() => setDifficulty("hard")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      difficulty === "hard"
                        ? "bg-tone-coral-soft text-tone-coral shadow-xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    高压难缠
                  </button>
                </div>
              </div>

              {profiles.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">代入已有的人物档案（选填，自动带入 TA 的雷区与性格）</Label>
                  <select
                    value={selectedProfileId}
                    onChange={(e) => handleSelectProfile(e.target.value)}
                    className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="">不绑定档案（按下方角色设定演练）</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.relationship ? ` · ${p.relationship}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rp-title" className="text-xs font-medium">
                    演练主题 *
                  </Label>
                  <Input
                    id="rp-title"
                    value={scenarioTitle}
                    onChange={(e) => setScenarioTitle(e.target.value)}
                    placeholder="如：找领导谈涨薪"
                    className="h-10 rounded-xl text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rp-role" className="text-xs font-medium">
                    AI 扮演的对手角色 *
                  </Label>
                  <Input
                    id="rp-role"
                    value={opponentRole}
                    onChange={(e) => setOpponentRole(e.target.value)}
                    placeholder="如：预算吃紧的直属领导"
                    className="h-10 rounded-xl text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rp-persona" className="text-xs font-medium">
                  对方性格、顾虑或口吻特点
                </Label>
                <Textarea
                  id="rp-persona"
                  rows={2}
                  value={opponentPersona}
                  onChange={(e) => setOpponentPersona(e.target.value)}
                  placeholder="描述对方平时怎么说话、最在意什么…"
                  className="resize-none rounded-xl text-base sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rp-goal" className="text-xs font-medium">
                  你本场想达成的目标 *
                </Label>
                <Input
                  id="rp-goal"
                  value={userGoal}
                  onChange={(e) => setUserGoal(e.target.value)}
                  placeholder="如：不伤和气的前提下守住边界，把额外需求转为二期排期"
                  className="h-10 rounded-xl text-base sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Shield className="size-3.5 text-tone-purple" />
                  {isPro
                    ? "你是 PRO 专业会员，模拟对练无限次免费畅练"
                    : "PRO 专业会员专属（¥9.99/月 无限次演练 + 情商复盘）"}
                </p>
                <Button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleStart()}
                  className="h-11 rounded-xl bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm"
                >
                  {starting ? (
                    <>
                      <Spinner className="mr-2 size-4" />
                      正在请对手入场…
                    </>
                  ) : isPro ? (
                    <>
                      <Swords className="mr-1.5 size-4" />
                      开始 5 轮实战模拟对练
                    </>
                  ) : (
                    <>
                      <Lock className="mr-1.5 size-4" />
                      升级 PRO 解锁模拟对练
                    </>
                  )}
                </Button>
              </div>
            </section>
          </div>

          {/* Right Sidebar: Recent Drill History */}
          <aside className="space-y-4 lg:col-span-4">
            <section className="warm-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <History className="size-4 text-muted-foreground" />
                  历史对练复盘 ({sessions.length})
                </h2>
              </div>
              {sessions.length === 0 ? (
                <p className="py-8 text-center text-xs leading-6 text-muted-foreground">
                  还没有对练记录。重要沟通前先演练 3 分钟，真正发微信时会稳得多。
                </p>
              ) : (
                <div className="space-y-2.5">
                  {sessions.map((item) => (
                    <div
                      key={item.id}
                      className="group rounded-xl border border-border bg-card/85 p-3 transition-colors hover:bg-secondary/45"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleOpenHistorySession(item.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-xs font-semibold text-foreground">
                            {item.scenarioTitle}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            对手：{item.opponentRole} · {item.turnCount}/{item.maxTurns} 轮
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5">
                          {item.score != null ? (
                            <span className="rounded-lg border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-bold text-tone-purple">
                              {item.score}分 {item.grade}
                            </span>
                          ) : (
                            <span className="rounded-lg border border-tone-amber-border bg-tone-amber-soft px-2 py-0.5 text-[10.5px] font-medium text-tone-amber">
                              进行中
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteSession(item.id)}
                            aria-label="删除对练记录"
                            className="rounded-md p-1 text-muted-foreground opacity-70 hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      {item.headline && (
                        <p className="mt-1.5 line-clamp-1 text-[11px] text-foreground/80">
                          {item.headline}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}

      {/* 示例复盘弹窗 */}
      <Dialog open={sampleDialogOpen} onOpenChange={setSampleDialogOpen}>
        <DialogContent className="max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>情商实战复盘报告示例</DialogTitle>
            <DialogDescription>
              每场对练结束后，AI 教练会逐句拆解你的高光金句、潜在踩坑点与更高情商示范
            </DialogDescription>
          </DialogHeader>
          {sampleReview && (
            <ReviewReportCard
              review={sampleReview}
              scenarioTitle="找领导谈涨薪 / 升职"
              opponentRole="精明且预算吃紧的直属领导"
            />
          )}
        </DialogContent>
      </Dialog>

      <UpgradePromptDialog
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="model_pro"
        customSubtitle="「重要谈判 / 难聊场景模拟对练」为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可无限次演练并获得逐句情商复盘报告。"
      />
    </PageShell>
  );
}
