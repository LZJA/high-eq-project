import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  profileAPI,
  roleplayAPI,
  type RoleplayCoachHint,
  type RoleplayMessage,
  type RoleplayPreset,
  type RoleplayReview,
  type RoleplaySessionDetail,
  type RoleplaySessionSummary,
} from "@/lib/api";
import type { PersonProfile } from "@/types";
import { useQuota } from "@/contexts/QuotaContext";
import { useMobileKeyboard } from "@/hooks/useMobileKeyboard";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UpgradePromptDialog } from "@/components/UpgradePromptDialog";
import { VoiceInputButton, VoiceTextareaShell, appendVoiceText } from "@/components/VoiceInputButton";
import {
  isPresetCompatibleWithProfile,
  resolveScenarioForProfile,
} from "@/lib/roleplayProfileMatch";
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
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flame,
  History,
  Info,
  Lightbulb,
  Lock,
  Plus,
  RotateCcw,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trash2,
} from "lucide-react";

function ReviewReportCard({
  review,
  scenarioTitle,
  opponentRole,
  onRetrySame,
  onRestart,
}: {
  review: RoleplayReview;
  scenarioTitle: string;
  opponentRole: string;
  onRetrySame?: () => void;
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
    <section className="overflow-hidden rounded-2xl border border-tone-purple-border bg-gradient-to-br from-card via-tone-purple-soft/30 to-tone-indigo-soft/25 p-4 sm:p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-purple">
            <Award className="size-3.5" />
            PRO 情商实战复盘
          </div>
          <h2 className="text-base font-bold tracking-tight text-foreground sm:text-xl">
            {review.headline}
          </h2>
          <p className="text-xs text-muted-foreground">
            {scenarioTitle} · {opponentRole}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-border/80 bg-card/90 px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
          <div className="text-right">
            <div className="text-[10px] text-muted-foreground sm:text-[11px]">综合分</div>
            <div className="text-xl font-bold tabular-nums leading-none text-foreground sm:text-2xl">
              {review.score}
            </div>
          </div>
          <span
            className={`inline-flex size-9 items-center justify-center rounded-xl border text-base font-extrabold sm:size-10 sm:text-lg ${gradeStyle}`}
          >
            {review.grade}
          </span>
        </div>
      </div>

      <p className="mt-3.5 rounded-xl border border-border/80 bg-card/85 p-3 text-xs leading-6 text-foreground/90 sm:p-3.5 sm:text-sm">
        {review.summary}
      </p>

      <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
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
            最易踩坑 / 可拔高一句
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
        <div className="mt-3.5 rounded-xl border border-border/80 bg-card/85 p-3.5">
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

      <div className="mt-4 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCopySummary()}
          className="h-9 rounded-xl px-2 text-xs whitespace-nowrap sm:px-3"
        >
          {copied ? <Check className="mr-1 size-3.5 shrink-0 text-tone-sage" /> : <Copy className="mr-1 size-3.5 shrink-0" />}
          {copied ? "已复制" : "复制战报"}
        </Button>
        {onRetrySame && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetrySame}
            className="h-9 rounded-xl border-tone-purple-border bg-tone-purple-soft/50 px-2 text-xs font-medium whitespace-nowrap text-tone-purple hover:bg-tone-purple-soft sm:px-3"
          >
            <RotateCcw className="mr-1 size-3.5 shrink-0" />
            再练一局
          </Button>
        )}
        {onRestart && (
          <Button
            type="button"
            size="sm"
            onClick={onRestart}
            className="h-9 rounded-xl bg-primary px-2 text-xs whitespace-nowrap text-primary-foreground sm:px-3"
          >
            <Plus className="mr-1 size-3.5 shrink-0" />
            换个场景
          </Button>
        )}
      </div>
    </section>
  );
}

export default function RoleplayPractice({ sessionId: routeSessionId }: { sessionId?: string }) {
  useMobileKeyboard();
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
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);

  const [replyInput, setReplyInput] = useState("");
  const [showCoachHints, setShowCoachHints] = useState(true);
  const [showArenaBrief, setShowArenaBrief] = useState(false);
  const [coachHints, setCoachHints] = useState<RoleplayCoachHint[]>([]);
  const [loadingHints, setLoadingHints] = useState(false);

  // Lobby mobile-friendly UX states
  const [mobileLobbyTab, setMobileLobbyTab] = useState<"setup" | "history">("setup");
  const [activeCategory, setActiveCategory] = useState<string>("全部");
  const [customExpanded, setCustomExpanded] = useState(false);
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
  const setupCardRef = useRef<HTMLElement | null>(null);
  const categoryBarRef = useRef<HTMLDivElement | null>(null);
  const categoryBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const queryProfileId = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("profileId") || "";
  }, []);

  const categories = useMemo(() => {
    const badges = Array.from(new Set(presets.map((p) => p.badge)));
    return ["全部", ...badges];
  }, [presets]);

  const visiblePresets = useMemo(() => {
    if (activeCategory === "全部") return presets;
    return presets.filter((p) => p.badge === activeCategory);
  }, [presets, activeCategory]);

  useEffect(() => {
    const container = categoryBarRef.current;
    const item = categoryBtnRefs.current[activeCategory];
    if (!container || !item) return;
    const targetLeft = item.offsetLeft - container.clientWidth / 2 + item.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [activeCategory]);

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
        } else if (queryProfileId && loadedProfiles.some((p) => p.id === queryProfileId)) {
          const target = loadedProfiles.find((p) => p.id === queryProfileId)!;
          const resolved = resolveScenarioForProfile(target, loadedPresets);
          setSelectedProfileId(target.id);
          setScenarioTitle(resolved.scenarioTitle);
          setOpponentRole(resolved.opponentRole);
          setOpponentPersona(resolved.opponentPersona);
          setUserGoal(resolved.userGoal);
          setDifficulty(resolved.difficulty);
          if (resolved.matchedPreset) {
            setActiveCategory(resolved.matchedPreset.badge);
          }
          setCustomExpanded(true);
        } else if (loadedPresets.length > 0 && !scenarioTitle) {
          applyPreset(loadedPresets[0]);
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
  }, [activeSession?.messages?.length, pendingUserText, activeSession?.status]);

  const applyPreset = (p: RoleplayPreset) => {
    const currentProfile = selectedProfileId
      ? profiles.find((item) => item.id === selectedProfileId)
      : null;

    if (currentProfile) {
      if (isPresetCompatibleWithProfile(p, currentProfile)) {
        // 关系相容：保留所选人物档案的称呼与性格，仅同步场景主题与目标
        setScenarioTitle(p.title.replace(/伴侣|领导|客户|亲戚\s*\/\s*朋友|暧昧对象/, currentProfile.name));
        setUserGoal(p.userGoal);
        setDifficulty(p.difficulty);
        return;
      }
      // 关系冲突（例如选了「伴侣」档案又点了「找领导谈涨薪」）：自动解绑避免违和
      setSelectedProfileId("");
      toast.info(`已切换为「${p.title}」默认对手，如需用「${currentProfile.name}」演练可在下方重新绑定`);
    }

    setScenarioTitle(p.title);
    setOpponentRole(p.opponentRole);
    setOpponentPersona(p.opponentPersona);
    setUserGoal(p.userGoal);
    setDifficulty(p.difficulty);
  };

  const handleSelectProfile = (pid: string) => {
    const cleanId = pid === "__NONE__" ? "" : pid;
    setSelectedProfileId(cleanId);
    const matched = profiles.find((p) => p.id === cleanId);
    if (matched) {
      const resolved = resolveScenarioForProfile(matched, presets);
      setScenarioTitle(resolved.scenarioTitle);
      setOpponentRole(resolved.opponentRole);
      setOpponentPersona(resolved.opponentPersona);
      setUserGoal(resolved.userGoal);
      setDifficulty(resolved.difficulty);
      if (resolved.matchedPreset) {
        setActiveCategory(resolved.matchedPreset.badge);
      }
      toast.success(`已为「${matched.name}」自动匹配对应演练主题与目标`);
    } else if (presets.length > 0) {
      // 取消绑定档案时，还原为当前高亮预设或默认第一个预设
      const fallback = presets[0];
      setScenarioTitle(fallback.title);
      setOpponentRole(fallback.opponentRole);
      setOpponentPersona(fallback.opponentPersona);
      setUserGoal(fallback.userGoal);
      setDifficulty(fallback.difficulty);
    }
  };

  const startWithPayload = async (payload: {
    scenarioTitle: string;
    opponentRole: string;
    opponentPersona: string;
    userGoal: string;
    difficulty: "normal" | "hard";
    personProfileId?: string;
  }) => {
    if (!isPro) {
      setUpgradeOpen(true);
      return;
    }
    setStarting(true);
    try {
      const res = await roleplayAPI.startSession({
        ...payload,
        maxTurns: 5,
      });
      setActiveSession(res.data);
      setReplyInput("");
      setCoachHints([]);
      setShowArenaBrief(false);
      const listRes = await roleplayAPI.listSessions().catch(() => null);
      if (listRes?.data) setSessions(listRes.data);
      toast.success("对手已入场，请像真实发微信一样回复");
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

  const handleStart = async () => {
    if (!scenarioTitle.trim() || !opponentRole.trim() || !userGoal.trim()) {
      toast.error("请先选择一个演练场景，或展开填写完整设定");
      return;
    }
    await startWithPayload({
      scenarioTitle: scenarioTitle.trim(),
      opponentRole: opponentRole.trim(),
      opponentPersona: opponentPersona.trim(),
      userGoal: userGoal.trim(),
      difficulty,
      personProfileId: selectedProfileId || undefined,
    });
  };

  const handleSendTurn = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = replyInput.trim();
    if (!activeSession || sending || !text) return;
    setSending(true);
    setPendingUserText(text);
    setReplyInput("");
    setCoachHints([]);
    try {
      const res = await roleplayAPI.sendTurn(activeSession.id, text);
      setActiveSession(res.data);
      if (res.data.status === "completed") {
        toast.success("5 轮实战演练完成，已为你生成情商复盘报告！");
        const listRes = await roleplayAPI.listSessions().catch(() => null);
        if (listRes?.data) setSessions(listRes.data);
      }
    } catch (err: any) {
      setReplyInput(text);
      toast.error(err?.response?.data?.message || "发送回复失败，请重试");
    } finally {
      setPendingUserText(null);
      setSending(false);
    }
  };

  const handleRequestHints = async () => {
    if (!activeSession || loadingHints || sending) return;
    setLoadingHints(true);
    try {
      const res = await roleplayAPI.getCoachHints(activeSession.id);
      setCoachHints(res?.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "获取军师灵感失败");
    } finally {
      setLoadingHints(false);
    }
  };

  const handleFinishNow = async () => {
    if (!activeSession || finishing) return;
    setFinishing(true);
    try {
      const res = await roleplayAPI.finishSession(activeSession.id);
      setActiveSession(res.data);
      setCoachHints([]);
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
      setCoachHints([]);
      setShowArenaBrief(false);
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

  const displayMessages: RoleplayMessage[] = useMemo(() => {
    if (!activeSession) return [];
    if (!pendingUserText) return activeSession.messages;
    return [
      ...activeSession.messages,
      { role: "user", content: pendingUserText, createdAt: "刚刚" },
    ];
  }, [activeSession, pendingUserText]);

  const renderHistoryList = () => (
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
                <div className="flex shrink-0 items-center gap-1.5">
                  {item.score != null ? (
                    <span className="rounded-lg border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-bold text-tone-purple">
                      {item.score}分 {item.grade}
                    </span>
                  ) : (
                    <span className="rounded-lg border border-tone-amber-border bg-tone-amber-soft px-2 py-0.5 text-[10.5px] font-medium text-tone-amber">
                      继续练
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteSession(item.id)}
                    aria-label="删除对练记录"
                    className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground opacity-80 transition-colors hover:bg-destructive/10 hover:text-destructive hover:opacity-100 active:scale-95"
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
  );

  return (
    <PageShell activePage="roleplay" maxWidthClass="max-w-5xl">
      {/* Header (collapsed in active arena on mobile for maximum chat space) */}
      {!activeSession && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 sm:mb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                <Swords className="size-5 text-tone-purple sm:size-6" />
                重要场景模拟对练
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-semibold text-tone-purple">
                <Crown className="size-3" />
                PRO 0点无限练
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
              重要消息发送前先和 AI 扮演的「领导 / 客户 / 伴侣」演练 3～5 轮，实时给小抄并输出逐句复盘
            </p>
          </div>

          {sampleReview && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSampleDialogOpen(true)}
              className="h-8.5 rounded-xl text-xs"
            >
              <Award className="mr-1.5 size-3.5 text-tone-purple" />
              示例复盘报告
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : activeSession ? (
        /* ============ Mobile-First Immersive Rehearsal Arena ============ */
        <div className="space-y-3 sm:space-y-4">
          {/* Compact Sticky Arena Header */}
          <section className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-20 rounded-2xl border border-border/90 bg-card p-3 shadow-xs md:top-[calc(3.75rem+env(safe-area-inset-top))] md:bg-card/95 md:backdrop-blur-md sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  aria-label="返回场景大厅"
                  onClick={() => {
                    setActiveSession(null);
                    setCoachHints([]);
                    if (routeSessionId) setLocation("/roleplay");
                  }}
                  className="inline-flex size-8.5 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/45 text-foreground transition-transform hover:bg-secondary active:scale-95"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">
                    {activeSession.scenarioTitle}
                  </h2>
                  <p className="truncate text-[11px] text-muted-foreground">
                    对手：{activeSession.opponentRole} · 第 {activeSession.turnCount}/{activeSession.maxTurns} 轮
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-1.5">
                {latestOpponentMsg?.tension != null && (
                  <span
                    title="当前对话紧张度"
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold tabular-nums ${
                      latestOpponentMsg.tension >= 70
                        ? "border-tone-coral-border bg-tone-coral-soft text-tone-coral"
                        : latestOpponentMsg.tension >= 45
                          ? "border-tone-amber-border bg-tone-amber-soft text-tone-amber"
                          : "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                    }`}
                  >
                    <Flame className="size-3" />
                    <span>紧张 {latestOpponentMsg.tension}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowArenaBrief((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors active:scale-95 ${
                    showArenaBrief
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Info className="size-3.5" />
                  <span>目标</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCoachHints((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors active:scale-95 ${
                    showCoachHints
                      ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {showCoachHints ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                  <span>小抄</span>
                </button>
                {activeSession.status === "active" && activeSession.turnCount >= 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={finishing || sending}
                    onClick={() => void handleFinishNow()}
                    className="h-8 rounded-lg border-tone-purple-border bg-tone-purple-soft/75 px-2.5 text-[11px] font-semibold text-tone-purple hover:bg-tone-purple-soft active:scale-95"
                  >
                    {finishing ? <Spinner className="size-3" /> : <Award className="mr-1 size-3.5" />}
                    复盘
                  </Button>
                )}
              </div>
            </div>

            {showArenaBrief && (
              <div className="mt-2.5 space-y-1 rounded-xl border border-border/80 bg-secondary/40 px-3 py-2 text-xs leading-5 text-muted-foreground">
                <p>
                  <span className="font-semibold text-foreground">你的目标：</span>
                  {activeSession.userGoal}
                </p>
                {activeSession.opponentPersona && (
                  <p>
                    <span className="font-semibold text-foreground">对手特点：</span>
                    {activeSession.opponentPersona}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Chat Timeline */}
          <section className="warm-card space-y-3.5 p-3.5 sm:space-y-4 sm:p-5">
            {displayMessages.map((msg, idx) => {
              const isUser = msg.role === "user";
              return (
                <div key={idx} className="space-y-2">
                  <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed sm:max-w-[76%] sm:px-4 sm:py-3 ${
                        isUser
                          ? "rounded-tr-sm bg-primary text-primary-foreground shadow-xs"
                          : "rounded-tl-sm border border-border bg-secondary/55 text-foreground"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px] opacity-80">
                        <span className="font-semibold">
                          {isUser ? "你" : activeSession.opponentRole}
                        </span>
                        {!isUser && msg.mood && (
                          <span className="rounded-full bg-card/85 px-2 py-0.2 text-[10px] font-medium text-foreground/80">
                            {msg.mood}
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                    </div>
                  </div>

                  {/* 军师实时小抄 */}
                  {!isUser && showCoachHints && (msg.coachTip || msg.suggestedAngle) && (
                    <div className="ml-1 max-w-[94%] rounded-xl border border-tone-indigo-border/75 bg-tone-indigo-soft/45 px-3 py-2 text-xs leading-5 text-foreground/90 sm:ml-2 sm:max-w-[78%]">
                      {msg.coachTip && (
                        <p>
                          <span className="font-semibold text-tone-indigo">军师点评：</span>
                          {msg.coachTip}
                        </p>
                      )}
                      {msg.suggestedAngle && activeSession.status === "active" && (
                        <p className="mt-1 text-muted-foreground">
                          <span className="font-medium text-foreground/80">下一句思路：</span>
                          {msg.suggestedAngle}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Optimistic Typing Bubble */}
            {sending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border bg-secondary/55 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <Spinner className="size-3.5" />
                  <span>{activeSession.opponentRole} 正在输入中…</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </section>

          {/* Mobile-Friendly Sticky Composer (--tab-height 已包含 safe-area-inset-bottom，勿重复叠加) */}
          {activeSession.status === "active" && (
            <section className="roleplay-composer sticky bottom-[calc(var(--tab-height,52px)+0.35rem)] z-20 rounded-2xl border border-border/90 bg-card p-3 shadow-md md:bottom-4 md:bg-card/96 md:backdrop-blur-md sm:p-3.5">
              {/* 军师救急灵感卡片 */}
              {coachHints.length > 0 && (
                <div className="mb-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-tone-purple">
                      <Sparkles className="size-3 shrink-0" />
                      <span>点击下方灵感直接填入回复框（可微调）</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCoachHints([])}
                      className="shrink-0 rounded-md px-1.5 py-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      收起
                    </button>
                  </div>
                  <div className="grid max-h-[38dvh] grid-cols-1 gap-2 overflow-y-auto overscroll-contain pr-0.5 sm:grid-cols-2">
                    {coachHints.map((opt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setReplyInput(opt.content);
                          setCoachHints([]);
                          toast.success("已填入参考话术，可按自己口吻微调发送");
                        }}
                        className="flex flex-col gap-1.5 rounded-xl border border-tone-purple-border/80 bg-tone-purple-soft/40 p-3 text-left transition-colors hover:bg-tone-purple-soft/75"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-tone-purple-border/60 bg-card px-2 py-0.5 text-[11px] font-semibold text-tone-purple">
                            {opt.label}
                          </span>
                          <span className="shrink-0 text-[10.5px] font-medium text-tone-purple/80">
                            点击填入
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-foreground">
                          {opt.content}
                        </p>
                        {opt.tip && (
                          <p className="whitespace-pre-wrap break-words rounded-lg bg-card/75 px-2 py-1 text-[11px] leading-4.5 text-muted-foreground">
                            <span className="font-semibold text-tone-purple">军师建议：</span>
                            {opt.tip}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick action row above input */}
              <div className="mb-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={loadingHints || sending}
                  onClick={() => void handleRequestHints()}
                  className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft/65 px-2.5 py-1 text-[11px] font-medium text-tone-purple transition-colors hover:bg-tone-purple-soft disabled:opacity-50"
                >
                  {loadingHints ? (
                    <Spinner className="size-3" />
                  ) : (
                    <Lightbulb className="size-3" />
                  )}
                  <span>{loadingHints ? "军师构思中…" : "卡壳了？求救军师想一句"}</span>
                </button>
                <span className="text-[11px] text-muted-foreground">
                  剩余 {Math.max(0, activeSession.maxTurns - activeSession.turnCount)} 轮自动复盘
                </span>
              </div>

              <form onSubmit={handleSendTurn} className="flex items-end gap-2">
                <div className="relative flex-1">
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
                    placeholder="输入你准备怎么回 TA…"
                    className="min-h-[48px] max-h-32 resize-none rounded-xl border-border bg-secondary/35 py-2.5 pr-11 text-base leading-snug focus-visible:bg-card sm:text-sm"
                  />
                  <div className="absolute right-1.5 bottom-1.5">
                    <VoiceInputButton
                      variant="icon"
                      label="语音输入演练回复"
                      disabled={sending || finishing}
                      onTranscript={(t) =>
                        setReplyInput((prev) => appendVoiceText(prev, t, 600, " "))
                      }
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={sending || finishing || !replyInput.trim()}
                  aria-label="发送演练回复"
                  className="h-11 shrink-0 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
                >
                  <Send className="size-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">发送</span>
                </Button>
              </form>
            </section>
          )}

          {/* Review Report */}
          {activeSession.review && (
            <ReviewReportCard
              review={activeSession.review}
              scenarioTitle={activeSession.scenarioTitle}
              opponentRole={activeSession.opponentRole}
              onRetrySame={() => {
                void startWithPayload({
                  scenarioTitle: activeSession.scenarioTitle,
                  opponentRole: activeSession.opponentRole,
                  opponentPersona: activeSession.opponentPersona || "",
                  userGoal: activeSession.userGoal,
                  difficulty: activeSession.difficulty === "hard" ? "hard" : "normal",
                  personProfileId: activeSession.personProfileId || undefined,
                });
              }}
              onRestart={() => {
                setActiveSession(null);
                setCoachHints([]);
              }}
            />
          )}
        </div>
      ) : (
        /* ============ Mobile-First Lobby ============ */
        <div className="space-y-4">
          {/* Mobile Tab Switcher: 场景开练 vs 历史复盘 */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileLobbyTab("setup")}
              className={`inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                mobileLobbyTab === "setup"
                  ? "bg-tone-purple-soft text-tone-purple"
                  : "text-muted-foreground"
              }`}
            >
              <Swords className="size-3.5" />
              选择场景开练
            </button>
            <button
              type="button"
              onClick={() => setMobileLobbyTab("history")}
              className={`inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                mobileLobbyTab === "history"
                  ? "bg-tone-purple-soft text-tone-purple"
                  : "text-muted-foreground"
              }`}
            >
              <History className="size-3.5" />
              历史复盘 ({sessions.length})
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 pb-20 lg:grid-cols-12 lg:pb-0">
            {/* Main Scenario Picker + Quick Launch */}
            <div className={`space-y-4 lg:col-span-8 ${mobileLobbyTab === "history" ? "hidden lg:block" : ""}`}>
              <section className="warm-card p-4 sm:p-5">
                {/* Auto-centering horizontal category chips */}
                <div
                  ref={categoryBarRef}
                  className="mb-3.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 scroll-smooth"
                >
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      ref={(el) => {
                        categoryBtnRefs.current[cat] = el;
                      }}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        activeCategory === cat
                          ? "border-tone-purple-border bg-tone-purple-soft text-tone-purple"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visiblePresets.map((p) => {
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

              {/* Quick Start Bar + Collapsible Custom Settings */}
              <section ref={setupCardRef} className="warm-card scroll-mt-16 space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">已选演练场景</div>
                    <div className="truncate text-sm font-semibold text-foreground">
                      {scenarioTitle || "请从上方选择或下方自定义"}
                    </div>
                  </div>
                  <div className="inline-flex shrink-0 rounded-xl border border-border bg-secondary/50 p-0.5">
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

                {/* Primary CTA right up front for 2-tap mobile start */}
                <Button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleStart()}
                  className="h-11 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm"
                >
                  {starting ? (
                    <>
                      <Spinner className="mr-2 size-4" />
                      正在请对手入场…
                    </>
                  ) : isPro ? (
                    <>
                      <Swords className="mr-1.5 size-4" />
                      立即开始 5 轮实战模拟对练（PRO 免费）
                    </>
                  ) : (
                    <>
                      <Lock className="mr-1.5 size-4" />
                      升级 PRO 解锁无限次模拟对练
                    </>
                  )}
                </Button>

                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Shield className="size-3.5 shrink-0 text-tone-purple" />
                    <span>{isPro ? "PRO 会员 0 点无限畅练" : "¥9.99/月 解锁模拟对练 + 专家拆局"}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setCustomExpanded((v) => !v)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    <span>{customExpanded ? "收起定制" : "定制人设 / 绑定档案"}</span>
                    {customExpanded ? (
                      <ChevronUp className="size-3.5" />
                    ) : (
                      <ChevronDown className="size-3.5" />
                    )}
                  </button>
                </div>

                {customExpanded && (
                  <div className="space-y-3 border-t border-border/70 pt-3">
                    {profiles.length > 0 && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium">
                          代入已有的人物档案（自动带入 TA 的雷区与性格）
                        </Label>
                        <Select
                          value={selectedProfileId || "__NONE__"}
                          onValueChange={handleSelectProfile}
                        >
                          <SelectTrigger className="h-10 w-full rounded-xl border-input bg-card text-xs sm:text-sm">
                            <SelectValue placeholder="不绑定档案（按下方角色设定演练）" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="__NONE__">不绑定档案（按下方角色设定演练）</SelectItem>
                            {profiles.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                                {p.relationship ? ` · ${p.relationship}` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="rp-title" className="text-xs font-medium">
                          演练主题 *
                        </Label>
                        <div className="flex items-center gap-1.5">
                          <Input
                            id="rp-title"
                            value={scenarioTitle}
                            onChange={(e) => setScenarioTitle(e.target.value)}
                            placeholder="如：找领导谈涨薪"
                            className="h-10 flex-1 rounded-xl text-base sm:text-sm"
                          />
                          <VoiceInputButton
                            variant="icon"
                            label="语音输入演练主题"
                            disabled={starting}
                            onTranscript={(t) =>
                              setScenarioTitle((prev) => appendVoiceText(prev, t, 100, ""))
                            }
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rp-role" className="text-xs font-medium">
                          AI 扮演的对手角色 *
                        </Label>
                        <div className="flex items-center gap-1.5">
                          <Input
                            id="rp-role"
                            value={opponentRole}
                            onChange={(e) => setOpponentRole(e.target.value)}
                            placeholder="如：预算吃紧的直属领导"
                            className="h-10 flex-1 rounded-xl text-base sm:text-sm"
                          />
                          <VoiceInputButton
                            variant="icon"
                            label="语音输入对手角色"
                            disabled={starting}
                            onTranscript={(t) =>
                              setOpponentRole((prev) => appendVoiceText(prev, t, 80, ""))
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="rp-persona" className="text-xs font-medium">
                        对方性格、顾虑或口吻特点
                      </Label>
                      <VoiceTextareaShell
                        label="语音输入对方性格与特点"
                        disabled={starting}
                        onTranscript={(t) =>
                          setOpponentPersona((prev) => appendVoiceText(prev, t, 500, "，"))
                        }
                      >
                        <Textarea
                          id="rp-persona"
                          rows={3}
                          value={opponentPersona}
                          onChange={(e) => setOpponentPersona(e.target.value)}
                          placeholder="描述对方平时怎么说话、最在意什么…"
                          className="resize-none rounded-xl pr-11 pb-11 text-base leading-relaxed sm:text-sm"
                        />
                      </VoiceTextareaShell>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="rp-goal" className="text-xs font-medium">
                        你本场想达成的目标 *
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <Input
                          id="rp-goal"
                          value={userGoal}
                          onChange={(e) => setUserGoal(e.target.value)}
                          placeholder="如：不伤和气的前提下守住边界，把额外需求转为二期排期"
                          className="h-10 flex-1 rounded-xl text-base sm:text-sm"
                        />
                        <VoiceInputButton
                          variant="icon"
                          label="语音输入演练目标"
                          disabled={starting}
                          onTranscript={(t) =>
                            setUserGoal((prev) => appendVoiceText(prev, t, 220, "，"))
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Right Sidebar (Desktop) / Second Tab (Mobile): Drill History */}
            <aside className={`space-y-4 lg:col-span-4 ${mobileLobbyTab === "setup" ? "hidden lg:block" : ""}`}>
              {renderHistoryList()}
            </aside>
          </div>

          {/* 移动端底部一键开练悬浮栏：选中任一场景后无需下滑到底部即可立即开练 */}
          {mobileLobbyTab === "setup" && (
            <div className="fixed inset-x-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-30 border-t border-border/85 bg-card px-3 py-2 shadow-[0_-6px_20px_-8px_rgba(32,33,46,0.12)] lg:hidden">
              <div className="mx-auto flex max-w-5xl items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCustomExpanded(true);
                    requestAnimationFrame(() => {
                      setupCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    });
                  }}
                  className="min-w-0 flex-1 rounded-xl border border-border/80 bg-secondary/45 px-2.5 py-1.5 text-left active:scale-[0.99]"
                >
                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    <span>已选场景</span>
                    <span>·</span>
                    <span className="text-primary">点此定制</span>
                  </div>
                  <div className="truncate text-xs font-semibold text-foreground">
                    {scenarioTitle || "请选择演练场景"}
                  </div>
                </button>
                <Button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleStart()}
                  className="h-10 shrink-0 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm shadow-primary/20 active:scale-[0.98]"
                >
                  {starting ? (
                    <>
                      <Spinner className="mr-1.5 size-3.5" />
                      入场中…
                    </>
                  ) : isPro ? (
                    <>
                      <Swords className="mr-1.5 size-3.5" />
                      开始对练
                    </>
                  ) : (
                    <>
                      <Lock className="mr-1.5 size-3.5" />
                      升级解锁
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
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
        customSubtitle="「重要谈判 / 难聊场景模拟对练」为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可 0 点无限次实战演练并获取逐句情商复盘报告。"
      />
    </PageShell>
  );
}
