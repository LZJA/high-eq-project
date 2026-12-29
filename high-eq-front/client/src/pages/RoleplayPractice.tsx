import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  profileAPI,
  roleplayAPI,
  type RoleplayCoachHint,
  type RoleplayEntitlement,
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
import { UpgradePromptDialog, type UpgradeReason } from "@/components/UpgradePromptDialog";
import { EmailVerifyTrialDialog } from "@/components/EmailVerifyTrialDialog";
import { VoiceInputButton, VoiceTextareaShell, appendVoiceText } from "@/components/VoiceInputButton";
import {
  isPresetCompatibleWithProfile,
  pickPresetBatch,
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
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Target,
  Trash2,
  UserCheck,
  Wand2,
} from "lucide-react";

const DECK_BATCH_SIZE = 3;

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
            情商实战复盘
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
          {copied ? (
            <Check className="mr-1 size-3.5 shrink-0 text-tone-sage" />
          ) : (
            <Copy className="mr-1 size-3.5 shrink-0" />
          )}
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

  const [serverCategories, setServerCategories] = useState<string[]>([]);
  const [presets, setPresets] = useState<RoleplayPreset[]>([]);
  const [entitlement, setEntitlement] = useState<RoleplayEntitlement | null>(null);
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

  // Lobby discovery & dynamic scenario states
  const [mobileLobbyTab, setMobileLobbyTab] = useState<"setup" | "history">("setup");
  const [activeCategory, setActiveCategory] = useState<string>("全部");
  const [curatedDeck, setCuratedDeck] = useState<RoleplayPreset[]>([]);
  const [seenPresetIdsByCat, setSeenPresetIdsByCat] = useState<Record<string, string[]>>({});
  const [aiDeck, setAiDeck] = useState<RoleplayPreset[] | null>(null);
  const [recentAiTitles, setRecentAiTitles] = useState<string[]>([]);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiKeyword, setAiKeyword] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);

  const [customExpanded, setCustomExpanded] = useState(false);
  const [sampleDialogOpen, setSampleDialogOpen] = useState(false);
  const [emailVerifyOpen, setEmailVerifyOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<UpgradeReason>("model_lite");
  const [upgradeSubtitle, setUpgradeSubtitle] = useState<string | undefined>(undefined);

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

  // Safe fallback entitlement derived from QuotaContext until server entitlement arrives
  const effectiveEntitlement: RoleplayEntitlement = useMemo(() => {
    if (entitlement) return entitlement;
    const tier: "free" | "lite" | "pro" =
      quota?.tier === "pro" ? "pro" : quota?.tier === "lite" ? "lite" : "free";
    const emailVerified = Boolean(quota?.emailVerified);
    if (tier === "pro") {
      return {
        tier: "pro",
        emailVerified,
        requiresEmailVerification: false,
        periodType: "day",
        sessionLimit: 9,
        sessionsUsed: 0,
        sessionsRemaining: 9,
        canStartSession: true,
        canUseAiGenerate: true,
        aiGenerateLimit: 50,
        aiGenerateUsed: 0,
        aiGenerateRemaining: 50,
        canUseHardDifficulty: true,
        canBindProfile: true,
      };
    }
    if (tier === "lite") {
      return {
        tier: "lite",
        emailVerified,
        requiresEmailVerification: false,
        periodType: "day",
        sessionLimit: 3,
        sessionsUsed: 0,
        sessionsRemaining: 3,
        canStartSession: true,
        canUseAiGenerate: true,
        aiGenerateLimit: 10,
        aiGenerateUsed: 0,
        aiGenerateRemaining: 10,
        canUseHardDifficulty: false,
        canBindProfile: false,
      };
    }
    return {
      tier: "free",
      emailVerified,
      requiresEmailVerification: !emailVerified,
      periodType: "week",
      sessionLimit: 2,
      sessionsUsed: 0,
      sessionsRemaining: 2,
      canStartSession: emailVerified,
      canUseAiGenerate: false,
      aiGenerateLimit: 0,
      aiGenerateUsed: 0,
      aiGenerateRemaining: 0,
      canUseHardDifficulty: false,
      canBindProfile: false,
    };
  }, [entitlement, quota?.tier, quota?.emailVerified]);

  const categories = useMemo(() => {
    if (serverCategories.length > 0) return ["全部", ...serverCategories];
    const badges = Array.from(new Set(presets.map((p) => p.badge)));
    return ["全部", ...badges];
  }, [serverCategories, presets]);

  const categoryPool = useMemo(() => {
    if (activeCategory === "全部") return presets;
    return presets.filter((p) => p.badge === activeCategory);
  }, [presets, activeCategory]);

  const displayedDeck = aiDeck && aiDeck.length > 0 ? aiDeck : curatedDeck;

  const openUpgradeDialog = useCallback((reason: UpgradeReason, subtitle?: string) => {
    setUpgradeReason(reason);
    setUpgradeSubtitle(subtitle);
    setUpgradeOpen(true);
  }, []);

  const applyPreset = useCallback(
    (p: RoleplayPreset, allowHardOverride?: boolean) => {
      const canHard = allowHardOverride ?? effectiveEntitlement.canUseHardDifficulty;
      const safeDifficulty: "normal" | "hard" =
        p.difficulty === "hard" && canHard ? "hard" : "normal";

      const currentProfile = selectedProfileId
        ? profiles.find((item) => item.id === selectedProfileId)
        : null;

      if (currentProfile) {
        if (isPresetCompatibleWithProfile(p, currentProfile)) {
          setScenarioTitle(
            p.title.replace(/伴侣|领导|客户|亲戚\s*\/\s*朋友|亲戚|朋友|暧昧对象/, currentProfile.name),
          );
          setUserGoal(p.userGoal);
          setDifficulty(safeDifficulty);
          return;
        }
        setSelectedProfileId("");
        toast.info(`已切换为「${p.title}」默认对手，如需用「${currentProfile.name}」演练可在下方重新绑定`);
      }

      setScenarioTitle(p.title);
      setOpponentRole(p.opponentRole);
      setOpponentPersona(p.opponentPersona);
      setUserGoal(p.userGoal);
      setDifficulty(safeDifficulty);
    },
    [effectiveEntitlement.canUseHardDifficulty, profiles, selectedProfileId],
  );

  // Rotate curated deck cleanly whenever category or presets change
  const loadCategoryBatch = useCallback(
    (category: string, allPresets: RoleplayPreset[], resetSeen = false, autoSelect = false, canHard?: boolean) => {
      const pool = category === "全部" ? allPresets : allPresets.filter((p) => p.badge === category);
      const prevSeen = resetSeen ? [] : seenPresetIdsByCat[category] || [];
      const { items, nextSeenIds } = pickPresetBatch(pool, prevSeen, DECK_BATCH_SIZE);
      setCuratedDeck(items);
      setSeenPresetIdsByCat((prev) => ({ ...prev, [category]: nextSeenIds }));
      setAiDeck(null);
      if (autoSelect && items.length > 0) {
        applyPreset(items[0], canHard);
      }
    },
    [seenPresetIdsByCat, applyPreset],
  );

  const refreshEntitlement = useCallback(async () => {
    try {
      const res = await roleplayAPI.getPresets();
      if (res?.data?.entitlement) {
        setEntitlement(res.data.entitlement);
      }
    } catch {
      // ignore silent refresh failure
    }
  }, []);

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
        const loadedCategories = presetRes?.data?.categories || [];
        const loadedPresets = presetRes?.data?.presets || [];
        const loadedEntitlement = presetRes?.data?.entitlement || null;
        setServerCategories(loadedCategories);
        setPresets(loadedPresets);
        if (loadedEntitlement) setEntitlement(loadedEntitlement);
        setSampleReview(presetRes?.data?.sampleReview || null);
        setSessions(listRes?.data || []);
        const loadedProfiles: PersonProfile[] = profileRes?.data || [];
        setProfiles(loadedProfiles);

        const canBind = loadedEntitlement?.canBindProfile ?? quota?.tier === "pro";
        const canHard = loadedEntitlement?.canUseHardDifficulty ?? quota?.tier === "pro";

        if (detailRes?.data) {
          setActiveSession(detailRes.data);
          // Initialize initial deck for when user returns to lobby
          const initialBatch = pickPresetBatch(loadedPresets, [], DECK_BATCH_SIZE);
          setCuratedDeck(initialBatch.items);
          setSeenPresetIdsByCat({ 全部: initialBatch.nextSeenIds });
        } else if (queryProfileId && loadedProfiles.some((p) => p.id === queryProfileId)) {
          const target = loadedProfiles.find((p) => p.id === queryProfileId)!;
          const resolved = resolveScenarioForProfile(target, loadedPresets);
          if (canBind) {
            setSelectedProfileId(target.id);
          } else {
            toast.info("已按该人物关系自动匹配演练主题（升级 PRO 可自动带入档案雷区）");
          }
          setScenarioTitle(resolved.scenarioTitle);
          setOpponentRole(resolved.opponentRole);
          setOpponentPersona(resolved.opponentPersona);
          setUserGoal(resolved.userGoal);
          setDifficulty(resolved.difficulty === "hard" && canHard ? "hard" : "normal");

          const initCat = resolved.matchedPreset?.badge || "全部";
          setActiveCategory(initCat);
          const pool =
            initCat === "全部"
              ? loadedPresets
              : loadedPresets.filter((p) => p.badge === initCat);
          const initialBatch = pickPresetBatch(pool, [], DECK_BATCH_SIZE);
          setCuratedDeck(initialBatch.items);
          setSeenPresetIdsByCat({ [initCat]: initialBatch.nextSeenIds });
          setCustomExpanded(true);
        } else if (loadedPresets.length > 0) {
          const initialBatch = pickPresetBatch(loadedPresets, [], DECK_BATCH_SIZE);
          setCuratedDeck(initialBatch.items);
          setSeenPresetIdsByCat({ 全部: initialBatch.nextSeenIds });
          if (!scenarioTitle && initialBatch.items.length > 0) {
            const first = initialBatch.items[0];
            setScenarioTitle(first.title);
            setOpponentRole(first.opponentRole);
            setOpponentPersona(first.opponentPersona);
            setUserGoal(first.userGoal);
            setDifficulty(first.difficulty === "hard" && canHard ? "hard" : "normal");
          }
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

  const handleCategoryChange = (cat: string) => {
    setActiveCategory(cat);
    const pool = cat === "全部" ? presets : presets.filter((p) => p.badge === cat);
    const prevSeen = seenPresetIdsByCat[cat] || [];
    const { items, nextSeenIds } = pickPresetBatch(pool, prevSeen, DECK_BATCH_SIZE);
    setCuratedDeck(items);
    setSeenPresetIdsByCat((prev) => ({ ...prev, [cat]: nextSeenIds }));
    setAiDeck(null);
  };

  const handleShuffleDeck = () => {
    if (categoryPool.length === 0) return;
    loadCategoryBatch(activeCategory, presets, false, true);
  };

  const handleAiButtonClick = () => {
    if (!effectiveEntitlement.canUseAiGenerate) {
      openUpgradeDialog(
        "model_lite",
        "「✨ AI 现编新场景」为 Lite / PRO 会员专属能力。升级 Lite（¥4.99/月）即可每天 10 次按你的真实痛点现编场景 + 每天 3 局对练。",
      );
      return;
    }
    if (effectiveEntitlement.aiGenerateRemaining <= 0) {
      if (effectiveEntitlement.tier === "lite") {
        openUpgradeDialog(
          "model_pro",
          "今日 10 次 Lite AI 现编场景额度已用完，升级 PRO（¥9.99/月）畅享每日无限现编场景与每天 9 局对练。",
        );
      } else {
        toast.info("今日 AI 现编场景已达安全上限，明天 00:00 自动重置");
      }
      return;
    }
    setAiPanelOpen((v) => !v);
  };

  const handleGenerateAiScenarios = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (generatingAi) return;
    if (!effectiveEntitlement.canUseAiGenerate) {
      openUpgradeDialog(
        "model_lite",
        "「✨ AI 现编新场景」为 Lite / PRO 会员专属能力，升级 Lite（¥4.99/月）即可解锁。",
      );
      return;
    }
    setGeneratingAi(true);
    try {
      const excludeTitles = Array.from(
        new Set([
          ...displayedDeck.map((p) => p.title),
          ...recentAiTitles,
        ]),
      ).slice(0, 18);

      const res = await roleplayAPI.generateScenarios({
        category: activeCategory === "全部" ? undefined : activeCategory,
        excludeTitles,
        keyword: aiKeyword.trim() || undefined,
        personProfileId:
          effectiveEntitlement.canBindProfile && selectedProfileId
            ? selectedProfileId
            : undefined,
        count: DECK_BATCH_SIZE,
      });

      const generated = res?.data?.scenarios || [];
      if (res?.data?.entitlement) {
        setEntitlement(res.data.entitlement);
      }
      if (generated.length > 0) {
        setAiDeck(generated);
        setRecentAiTitles((prev) =>
          Array.from(new Set([...generated.map((g) => g.title), ...prev])).slice(0, 20),
        );
        applyPreset(generated[0]);
        toast.success(`已为你现编 ${generated.length} 个新场景，点击卡片预览后即可开练`);
      }
    } catch (err: any) {
      handleAccessError(err, "现编场景失败，请稍后重试");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleAccessError = (err: any, fallbackMsg: string) => {
    const status = err?.response?.status;
    const msg: string = err?.response?.data?.message || fallbackMsg;
    const reasonCode: string | undefined = err?.response?.data?.data?.reasonCode;
    const requiredTier: string | undefined = err?.response?.data?.data?.requiredTier;

    if (status === 403) {
      if (reasonCode === "EMAIL_VERIFY_REQUIRED") {
        setEmailVerifyOpen(true);
        return;
      }
      if (requiredTier === "none") {
        toast.info(msg);
        return;
      }
      if (reasonCode === "PRO_FEATURE_REQUIRED" || requiredTier === "pro") {
        openUpgradeDialog("model_pro", msg);
        return;
      }
      openUpgradeDialog("model_lite", msg);
      return;
    }
    toast.error(msg);
  };

  const handleSelectProfile = (pid: string) => {
    if (!effectiveEntitlement.canBindProfile) {
      openUpgradeDialog(
        "model_pro",
        "「绑定人物档案」自动代入 TA 的真实性格与历史沟通雷区为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可解锁。",
      );
      return;
    }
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
    } else if (displayedDeck.length > 0) {
      applyPreset(displayedDeck[0]);
    }
  };

  const handleSelectDifficulty = (next: "normal" | "hard") => {
    if (next === "hard" && !effectiveEntitlement.canUseHardDifficulty) {
      openUpgradeDialog(
        "model_pro",
        "「高压难缠」模式为 PRO 专业会员专属，升级 PRO（¥9.99/月）即可体验高压实战、绑定人物档案并享每天 9 局畅练。",
      );
      return;
    }
    setDifficulty(next);
  };

  const startWithPayload = async (payload: {
    scenarioTitle: string;
    opponentRole: string;
    opponentPersona: string;
    userGoal: string;
    difficulty: "normal" | "hard";
    personProfileId?: string;
  }) => {
    if (effectiveEntitlement.requiresEmailVerification) {
      setEmailVerifyOpen(true);
      return;
    }
    if (effectiveEntitlement.sessionsRemaining <= 0) {
      if (effectiveEntitlement.tier === "free") {
        openUpgradeDialog(
          "model_lite",
          "本周 2 局免费模拟对练额度已用完。升级 Lite（¥4.99/月）享每天 3 局 + AI 现编场景，或升级 PRO 享每天 9 局。",
        );
      } else if (effectiveEntitlement.tier === "lite") {
        openUpgradeDialog(
          "model_pro",
          "今日 3 局 Lite 模拟对练额度已用完。升级 PRO（¥9.99/月）享每天 9 局 + 绑定人物档案 + 高压难缠模式。",
        );
      } else {
        toast.info("今日 9 局对练额度已用完，明天 00:00 自动重置，先复盘消化今天的战果吧");
      }
      return;
    }
    if (payload.difficulty === "hard" && !effectiveEntitlement.canUseHardDifficulty) {
      openUpgradeDialog(
        "model_pro",
        "「高压难缠」模式为 PRO 专业会员专属，升级 PRO（¥9.99/月）即可体验高压实战。",
      );
      return;
    }
    if (payload.personProfileId && !effectiveEntitlement.canBindProfile) {
      openUpgradeDialog(
        "model_pro",
        "「绑定人物档案」为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可解锁。",
      );
      return;
    }

    setStarting(true);
    try {
      const res = await roleplayAPI.startSession({
        ...payload,
        maxTurns: 5,
      });
      if (res.data.entitlement) {
        setEntitlement(res.data.entitlement);
      }
      setActiveSession(res.data);
      setReplyInput("");
      setCoachHints([]);
      setShowArenaBrief(false);
      const listRes = await roleplayAPI.listSessions().catch(() => null);
      if (listRes?.data) setSessions(listRes.data);
      toast.success("对手已入场，请像真实发微信一样回复");
    } catch (err: any) {
      handleAccessError(err, "开启模拟对练失败");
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
      difficulty: effectiveEntitlement.canUseHardDifficulty ? difficulty : "normal",
      personProfileId:
        effectiveEntitlement.canBindProfile && selectedProfileId
          ? selectedProfileId
          : undefined,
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

  const periodLabel = effectiveEntitlement.periodType === "week" ? "本周" : "今日";
  const isProDailyFull =
    effectiveEntitlement.tier === "pro" && effectiveEntitlement.sessionsRemaining <= 0;

  const primaryCtaLabel = useMemo(() => {
    if (starting) return "正在请对手入场…";
    if (effectiveEntitlement.requiresEmailVerification) {
      return `验证邮箱，免费开始 5 轮对练（本周 ${effectiveEntitlement.sessionLimit} 局）`;
    }
    if (effectiveEntitlement.sessionsRemaining <= 0) {
      if (effectiveEntitlement.tier === "free") {
        return "本周 2 局已用完 · 升级 Lite 每天 3 局";
      }
      if (effectiveEntitlement.tier === "lite") {
        return "今日 3 局已用完 · 升级 PRO 每天 9 局";
      }
      return "今日 9 局已练满（明日 00:00 重置）";
    }
    return `立即开始 5 轮模拟对练（${periodLabel}剩 ${effectiveEntitlement.sessionsRemaining}/${effectiveEntitlement.sessionLimit} 局）`;
  }, [starting, effectiveEntitlement, periodLabel]);

  const mobileBarCtaLabel = useMemo(() => {
    if (starting) return "入场中…";
    if (effectiveEntitlement.requiresEmailVerification) return "验邮箱免费练";
    if (effectiveEntitlement.sessionsRemaining <= 0) {
      return effectiveEntitlement.tier === "pro" ? "今日已满" : "升级解锁";
    }
    return `开始对练 (${effectiveEntitlement.sessionsRemaining}/${effectiveEntitlement.sessionLimit})`;
  }, [starting, effectiveEntitlement]);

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
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                <Swords className="size-5 text-tone-purple sm:size-6" />
                重要场景模拟对练
              </h1>
              {effectiveEntitlement.tier === "pro" ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-purple">
                  <Crown className="size-3" />
                  PRO · 今日剩 {effectiveEntitlement.sessionsRemaining}/{effectiveEntitlement.sessionLimit} 局（0点）
                </span>
              ) : effectiveEntitlement.tier === "lite" ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-indigo">
                  <Sparkles className="size-3" />
                  Lite · 今日剩 {effectiveEntitlement.sessionsRemaining}/{effectiveEntitlement.sessionLimit} 局（0点）
                </span>
              ) : effectiveEntitlement.requiresEmailVerification ? (
                <button
                  type="button"
                  onClick={() => setEmailVerifyOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-tone-amber-border bg-tone-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-amber transition-colors hover:opacity-90"
                >
                  <Mail className="size-3" />
                  验邮箱领每周 2 局免费练
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-tone-sage-border bg-tone-sage-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-sage">
                  免费体验 · 本周剩 {effectiveEntitlement.sessionsRemaining}/{effectiveEntitlement.sessionLimit} 局
                </span>
              )}
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
              重要消息发送前先和 AI 扮演的「领导 / 伴侣 / 客户 / 亲友」演练 5 轮，实时给小抄并输出逐句情商复盘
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
                  difficulty:
                    activeSession.difficulty === "hard" && effectiveEntitlement.canUseHardDifficulty
                      ? "hard"
                      : "normal",
                  personProfileId:
                    effectiveEntitlement.canBindProfile && activeSession.personProfileId
                      ? activeSession.personProfileId
                      : undefined,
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
        /* ============ Mobile-First Dynamic Discovery Lobby ============ */
        <div className="space-y-4">
          {/* Unverified Free User Nudge Banner */}
          {effectiveEntitlement.requiresEmailVerification && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tone-amber-border bg-tone-amber-soft/55 px-4 py-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-xl border border-tone-amber-border bg-card text-tone-amber">
                  <Mail className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground sm:text-sm">
                    验证邮箱，每周免费练 2 局模拟对练（满 5 轮 + 完整情商复盘）
                  </div>
                  <p className="mt-0.5 text-[11px] leading-4.5 text-muted-foreground">
                    15 秒防刷验证，同时免费解锁 2 次 PRO 专家军师拆局 + 2 次聊天截图识别，0 点消耗
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setEmailVerifyOpen(true)}
                className="h-8.5 shrink-0 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground"
              >
                去验证邮箱
              </Button>
            </div>
          )}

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
            {/* Main Dynamic Scenario Discovery + Quick Launch */}
            <div
              className={`space-y-4 lg:col-span-8 ${mobileLobbyTab === "history" ? "hidden lg:block" : ""}`}
            >
              <section className="warm-card p-4 sm:p-5">
                {/* Auto-centering horizontal category chips */}
                <div
                  ref={categoryBarRef}
                  className="mb-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 scroll-smooth"
                >
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      ref={(el) => {
                        categoryBtnRefs.current[cat] = el;
                      }}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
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

                {/* Discovery Control Bar: 换一批 + AI 现编新场景 */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {aiDeck ? (
                      <>
                        <span className="inline-flex items-center gap-1 font-semibold text-tone-purple">
                          <Sparkles className="size-3.5" />
                          AI 为你现编的新场景
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiDeck(null)}
                          className="text-[11px] text-primary underline-offset-2 hover:underline"
                        >
                          回到精选库
                        </button>
                      </>
                    ) : (
                      <span>
                        精选高频题库 · {activeCategory}（{categoryPool.length} 个）
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleShuffleDeck}
                      disabled={categoryPool.length <= DECK_BATCH_SIZE}
                      className="h-8 rounded-xl px-2.5 text-xs"
                    >
                      <RefreshCw className="mr-1 size-3.5" />
                      换一批
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAiButtonClick}
                      className={`h-8 rounded-xl px-2.5 text-xs font-medium ${
                        effectiveEntitlement.canUseAiGenerate
                          ? aiPanelOpen
                            ? "border-tone-purple-border bg-tone-purple-soft text-tone-purple"
                            : "border-tone-purple-border/80 bg-tone-purple-soft/50 text-tone-purple hover:bg-tone-purple-soft"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Wand2 className="mr-1 size-3.5" />
                      <span>AI 现编</span>
                      {!effectiveEntitlement.canUseAiGenerate && (
                        <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-secondary px-1.5 py-0.2 text-[9.5px] font-semibold text-muted-foreground">
                          <Lock className="size-2.5" />
                          Lite
                        </span>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Collapsible AI Scenario Generator Bar (Lite / PRO) */}
                {aiPanelOpen && effectiveEntitlement.canUseAiGenerate && (
                  <form
                    onSubmit={handleGenerateAiScenarios}
                    className="mb-3.5 rounded-xl border border-tone-purple-border/80 bg-tone-purple-soft/35 p-3"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-tone-purple">
                        <Sparkles className="size-3" />
                        按你的真实情况现编 3 个新场景（不扣对话点数）
                      </span>
                      <span className="text-muted-foreground">
                        {effectiveEntitlement.tier === "pro"
                          ? "PRO 无限现编"
                          : `今日剩 ${effectiveEntitlement.aiGenerateRemaining}/${effectiveEntitlement.aiGenerateLimit} 次`}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="flex flex-1 items-center gap-1.5">
                        <Input
                          value={aiKeyword}
                          onChange={(e) => setAiKeyword(e.target.value)}
                          disabled={generatingAi}
                          placeholder={
                            activeCategory === "全部"
                              ? "说下想练的具体情况，留空直接现编"
                              : `说下想练的事，留空按「${activeCategory}」现编`
                          }
                          className="h-9.5 flex-1 rounded-xl border-border bg-card text-base placeholder:text-[12px] sm:text-sm sm:placeholder:text-xs"
                        />
                        <VoiceInputButton
                          variant="icon"
                          label="语音输入想现编的场景情况"
                          disabled={generatingAi}
                          onTranscript={(t) =>
                            setAiKeyword((prev) => appendVoiceText(prev, t, 80, "，"))
                          }
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={generatingAi}
                        className="h-9.5 shrink-0 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
                      >
                        {generatingAi ? (
                          <>
                            <Spinner className="mr-1.5 size-3.5" />
                            现编中…
                          </>
                        ) : (
                          <>
                            <Sparkles className="mr-1.5 size-3.5" />
                            现编 3 个场景
                          </>
                        )}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Dynamic 3-Card Deck */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {displayedDeck.map((p) => {
                    const selected = scenarioTitle === p.title;
                    const showHardTag =
                      p.difficulty === "hard" && effectiveEntitlement.canUseHardDifficulty;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                          selected
                            ? "border-tone-purple-border bg-tone-purple-soft/50 ring-1 ring-tone-purple-border"
                            : "border-border bg-card hover:bg-secondary/45"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-foreground/80">
                                {p.badge}
                              </span>
                              {p.aiGenerated && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-tone-purple-border bg-tone-purple-soft px-1.5 py-0.5 text-[10px] font-semibold text-tone-purple">
                                  <Sparkles className="size-2.5" />
                                  AI
                                </span>
                              )}
                            </div>
                            <span
                              className={`shrink-0 text-[10.5px] font-medium ${
                                showHardTag ? "text-tone-coral" : "text-tone-indigo"
                              }`}
                            >
                              {showHardTag ? "高压难缠" : "真实自然"}
                            </span>
                          </div>
                          <div className="mt-2 text-sm font-semibold leading-snug text-foreground">
                            {p.title}
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {p.openingHint}
                          </p>
                        </div>

                        <div className="mt-2.5 truncate border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                          对手：{p.opponentRole}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Selected Scenario Preview + Quick Launch + Collapsible Custom Settings */}
              <section ref={setupCardRef} className="warm-card scroll-mt-16 space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      已选演练场景（开局前可先看清对手与目标，不消耗次数）
                    </div>
                    <div className="text-sm font-semibold text-foreground sm:text-base">
                      {scenarioTitle || "请从上方选择或下方自定义"}
                    </div>
                    {opponentRole && (
                      <p className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
                        <UserCheck className="mt-0.5 size-3.5 shrink-0 text-tone-indigo" />
                        <span>
                          <span className="font-medium text-foreground/85">对手：</span>
                          {opponentRole}
                        </span>
                      </p>
                    )}
                    {userGoal && (
                      <p className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
                        <Target className="mt-0.5 size-3.5 shrink-0 text-tone-purple" />
                        <span>
                          <span className="font-medium text-foreground/85">本场目标：</span>
                          {userGoal}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Difficulty Toggle (PRO unlocks 高压难缠) */}
                  <div className="inline-flex shrink-0 rounded-xl border border-border bg-secondary/50 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelectDifficulty("normal")}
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
                      onClick={() => handleSelectDifficulty("hard")}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        difficulty === "hard"
                          ? "bg-tone-coral-soft text-tone-coral shadow-xs"
                          : "text-muted-foreground"
                      }`}
                    >
                      <span>高压难缠</span>
                      {!effectiveEntitlement.canUseHardDifficulty && (
                        <Crown className="size-3 text-tone-purple" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Primary CTA right up front for 2-tap mobile start */}
                <Button
                  type="button"
                  disabled={starting || isProDailyFull}
                  onClick={() => void handleStart()}
                  className="h-11 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm"
                >
                  {starting ? (
                    <>
                      <Spinner className="mr-2 size-4" />
                      {primaryCtaLabel}
                    </>
                  ) : effectiveEntitlement.requiresEmailVerification ? (
                    <>
                      <Mail className="mr-1.5 size-4" />
                      {primaryCtaLabel}
                    </>
                  ) : effectiveEntitlement.sessionsRemaining <= 0 && !isProDailyFull ? (
                    <>
                      <Lock className="mr-1.5 size-4" />
                      {primaryCtaLabel}
                    </>
                  ) : (
                    <>
                      <Swords className="mr-1.5 size-4" />
                      {primaryCtaLabel}
                    </>
                  )}
                </Button>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Shield className="size-3.5 shrink-0 text-tone-purple" />
                    <span>
                      {effectiveEntitlement.tier === "pro"
                        ? "PRO 每天 9 局 0 点畅练 · 支持绑定人物档案与高压模式"
                        : effectiveEntitlement.tier === "lite"
                          ? "Lite 每天 3 局 + AI 现编场景 · 升级 PRO 享每天 9 局与档案联动"
                          : "免费绑邮箱每周 2 局 · Lite ¥4.99/月 每天 3 局 + AI 现编"}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setCustomExpanded((v) => !v)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    <span>{customExpanded ? "收起定制" : "微调场景 / 绑定档案"}</span>
                    {customExpanded ? (
                      <ChevronUp className="size-3.5" />
                    ) : (
                      <ChevronDown className="size-3.5" />
                    )}
                  </button>
                </div>

                {customExpanded && (
                  <div className="space-y-3 border-t border-border/70 pt-3">
                    {/* Person Profile Binding (PRO-exclusive) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium">
                          代入已有的人物档案（自动带入 TA 的雷区与性格）
                        </Label>
                        {!effectiveEntitlement.canBindProfile && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.2 text-[10px] font-semibold text-tone-purple">
                            <Crown className="size-2.5" />
                            PRO 专属
                          </span>
                        )}
                      </div>
                      {effectiveEntitlement.canBindProfile ? (
                        profiles.length > 0 ? (
                          <Select
                            value={selectedProfileId || "__NONE__"}
                            onValueChange={handleSelectProfile}
                          >
                            <SelectTrigger className="h-10 w-full rounded-xl border-input bg-card text-xs sm:text-sm">
                              <SelectValue placeholder="不绑定档案（按下方角色设定演练）" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="__NONE__">
                                不绑定档案（按下方角色设定演练）
                              </SelectItem>
                              {profiles.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.name}
                                  {p.relationship ? ` · ${p.relationship}` : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                            暂无人物档案，去「人物档案」建档后即可一键代入真实性格与雷区对练
                          </p>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openUpgradeDialog(
                              "model_pro",
                              "「绑定人物档案」自动代入 TA 的性格特点与历史沟通雷区为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可解锁。",
                            )
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-tone-purple-border/70 bg-tone-purple-soft/35 px-3 py-2.5 text-left text-xs text-foreground transition-colors hover:bg-tone-purple-soft/60"
                        >
                          <span className="truncate text-muted-foreground">
                            升级 PRO 自动带入「人物档案」里的性格、关系记忆与沟通雷区
                          </span>
                          <span className="shrink-0 font-semibold text-tone-purple">解锁 PRO →</span>
                        </button>
                      )}
                    </div>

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
            <aside
              className={`space-y-4 lg:col-span-4 ${mobileLobbyTab === "setup" ? "hidden lg:block" : ""}`}
            >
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
                    <span className="text-primary">点此微调</span>
                  </div>
                  <div className="truncate text-xs font-semibold text-foreground">
                    {scenarioTitle || "请选择演练场景"}
                  </div>
                </button>
                <Button
                  type="button"
                  disabled={starting || isProDailyFull}
                  onClick={() => void handleStart()}
                  className="h-10 shrink-0 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm shadow-primary/20 active:scale-[0.98]"
                >
                  {starting ? (
                    <>
                      <Spinner className="mr-1.5 size-3.5" />
                      {mobileBarCtaLabel}
                    </>
                  ) : effectiveEntitlement.requiresEmailVerification ? (
                    <>
                      <Mail className="mr-1.5 size-3.5" />
                      {mobileBarCtaLabel}
                    </>
                  ) : effectiveEntitlement.sessionsRemaining <= 0 && !isProDailyFull ? (
                    <>
                      <Lock className="mr-1.5 size-3.5" />
                      {mobileBarCtaLabel}
                    </>
                  ) : (
                    <>
                      <Swords className="mr-1.5 size-3.5" />
                      {mobileBarCtaLabel}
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

      {/* 免费用户绑邮箱防刷弹窗 */}
      <EmailVerifyTrialDialog
        open={emailVerifyOpen}
        onOpenChange={setEmailVerifyOpen}
        source="roleplay"
        onVerified={() => {
          void refreshEntitlement();
          toast.success("本周 2 局免费模拟对练已解锁，点击「开始对练」即可实战！");
        }}
        onOpenUpgrade={() => {
          setEmailVerifyOpen(false);
          openUpgradeDialog(
            "model_lite",
            "升级 Lite（¥4.99/月）享每天 3 局模拟对练 + AI 现编新场景，或 PRO 享每天 9 局 + 绑定人物档案。",
          );
        }}
      />

      <UpgradePromptDialog
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason={upgradeReason}
        customSubtitle={upgradeSubtitle}
      />
    </PageShell>
  );
}
