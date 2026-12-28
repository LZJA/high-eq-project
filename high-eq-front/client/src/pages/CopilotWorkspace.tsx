import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import {
  Plus,
  Search,
  RefreshCw,
  X,
  Check,
  Pencil,
  MessageSquarePlus,
  PanelLeft,
  Compass,
  ChevronDown,
  ChevronUp,
  Bookmark,
  History as HistoryIcon,
  UserPlus,
  MoreHorizontal,
  Trash2,
  SlidersHorizontal,
  Crown,
  Sparkles,
  Copy,
  Swords,
} from "lucide-react";
import {
  profileAPI,
  replyAPI,
  replyChatAPI,
  savedPhraseAPI,
  type ReplyChatMessageItem,
  type ReplyChatSessionDetail,
  type ReplyChatSessionListItem,
  type SavedPhrase,
  type SubtextInsight,
} from "@/lib/api";
import { AI_MODELS, type PersonProfile } from "@/types";
import { useQuota } from "@/hooks/useQuota";
import { useMobileKeyboard } from "@/hooks/useMobileKeyboard";
import { useAuth } from "@/contexts/AuthContext";
import { usePwaInstall } from "@/contexts/PwaInstallContext";
import { assistantAPI, type Memory } from "@/lib/api";
import {
  readLocal,
  storeLocal,
  draftKey,
  remember,
  stylePrompt,
  transcript,
  type Style,
} from "@/lib/workspace";
import { parseScreenshotTranscript } from "@/lib/screenshotTranscript";
import { AssistantTools } from "@/components/AssistantTools";
import {
  MemoryPanel,
  MemoryCandidateBanner,
  formatMemoriesForPrompt,
} from "@/components/RelationshipMemoryPanel";
import { ScreenReaderDialog } from "@/components/ScreenReaderDialog";
import { ReplyDeck } from "@/components/ReplyDeck";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { consumeHomeReplyDraft } from "@/lib/homeDraft";
import {
  inferSceneTag,
  loadCopilotTalkTypeProfile,
  loadUseTalkTypePref,
  saveUseTalkTypePref,
} from "@/lib/talktypeCopilot";
import { AppNav } from "@/components/AppNav";
import { ModelSelector } from "@/components/ModelSelector";
import { UpgradePromptDialog, type UpgradeReason } from "@/components/UpgradePromptDialog";
import {
  EmailVerifyTrialDialog,
  type EmailVerifyTriggerSource,
} from "@/components/EmailVerifyTrialDialog";
import { analytics } from "@/lib/analytics";
import { getDeviceId } from "@/lib/deviceId";

import { SubtextInsightCard } from "@/components/SubtextInsightCard";
import { ConvertSessionToProfileDialog } from "@/components/ConvertSessionToProfileDialog";
import { matchSavedPhrases } from "@/lib/phraseRecall";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  StreamingReplyDeck,
  type StreamingReplyItem,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";
import {
  BrandMark,
  IconCompose,
  IconProfileCard,
  IconScreenshot,
  IconSupplement,
  IllustrationEmptyReplies,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";
import {
  VoiceInputButton,
  VoiceTextareaShell,
  appendVoiceText,
} from "@/components/VoiceInputButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PRESET_ROLES = ["同事", "领导", "伴侣", "朋友", "客户", "家人", "老师", "陌生人"];

const QUICK_INTENTS = [
  "委婉拒绝，不伤关系",
  "先安抚情绪再沟通",
  "礼貌推进，明确节点",
  "轻松幽默化解尴尬",
  "表达关心但不给压力",
  "温和坚定亮明边界",
];

const REWRITE_GOALS = ["更温柔克制", "更有边界感", "更像微信口语", "精简字数", "更专业正式"];

const QUICK_SUPPLEMENTS = [
  "平时很熟，别太客气",
  "顺便委婉拒绝一下",
  "多带点关心和体谅",
];

const STARTER_SCENARIOS: Array<{
  title: string;
  badge: string;
  mode: "reply" | "rewrite";
  role: string;
  chatContent: string;
  userIntent?: string;
  draftReply?: string;
  rewriteGoals?: string[];
}> = [
  {
    title: "同事下班前临时加活",
    badge: "帮我回消息",
    mode: "reply",
    role: "同事",
    chatContent: "这个方案今天下班前能不能先给我？老板明天一早要看。",
    userIntent: "今天时间不够，但不想显得在推脱，愿意先给框架",
  },
  {
    title: "伴侣语气平淡说「没事」",
    badge: "潜台词拆解",
    mode: "reply",
    role: "伴侣",
    chatContent: "没事，你先忙你的吧，不用管我。",
    userIntent: "",
  },
  {
    title: "把生硬拒绝改得更体面",
    badge: "草稿润色",
    mode: "rewrite",
    role: "客户",
    chatContent: "这周能不能顺便把另外两页改版也一起做了？",
    draftReply: "这周真的太忙了，这个需求不在原计划里，我做不了，下周再说吧。",
    rewriteGoals: ["更有边界感", "更专业正式"],
  },
];

function prefsKey() {
  return "higheq:reply_prefs_v2:" + JSON.parse(localStorage.getItem("user") || "{}").id;
}

function loadSavedReplyPrefs(): { role?: string; model?: string } {
  try {
    const raw = localStorage.getItem(prefsKey());
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveReplyPrefs(patch: { role?: string; model?: string }) {
  try {
    const current = loadSavedReplyPrefs();
    localStorage.setItem(prefsKey(), JSON.stringify({ ...current, ...patch }));
  } catch {
    // ignore
  }
}

function buildProfileRoleBackground(profile: PersonProfile) {
  const parts: string[] = [profile.name || "对方"];
  if (profile.relationship) parts.push(profile.relationship);
  if (profile.gender) parts.push(profile.gender);
  if (profile.age) parts.push(`${profile.age}岁`);
  if (profile.occupation) parts.push(profile.occupation);
  if (profile.personality) parts.push(`性格：${profile.personality}`);
  if (profile.hobbies) parts.push(`兴趣：${profile.hobbies}`);
  if (profile.zodiacSign) parts.push(profile.zodiacSign);
  if (profile.notes) parts.push(`备注：${profile.notes}`);
  return parts.join("，");
}

function getSessionDisplayTitle(item: {
  title?: string | null;
  latestMessage?: string | null;
  initialChatContent?: string | null;
  roleBackground?: string | null;
}) {
  if (item.title && item.title.trim()) return item.title.trim();
  const sample = (item.initialChatContent || item.latestMessage || "").trim();
  if (sample) {
    return sample.length > 22 ? `${sample.slice(0, 22)}…` : sample;
  }
  return item.roleBackground?.split("，")[0] || "未命名对话";
}

function formatShortTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isToday) {
    return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  }
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

interface CopilotWorkspaceProps {
  initialSessionId?: string;
  initialProfileId?: string;
}

export default function CopilotWorkspace({ initialSessionId, initialProfileId }: CopilotWorkspaceProps) {
  const [location, navigate] = useLocation();
  const uid = useAuth().user!.id;
  const { isLoading: isQuotaLoading } = useQuota();
  const {
    remainingQuota: hookRemainingQuota,
    isUnlimited,
    tier,
    freeVisionTrialRemaining,
    freeProTrialRemaining,
    emailVerified,
    refresh: refreshQuota,
  } = useQuota();
  const { showBanner: showPwaBanner, dismissBanner: dismissPwaBanner, triggerInstall: triggerPwaInstall } = usePwaInstall();

  // Sidebar & directory state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [profiles, setProfiles] = useState<PersonProfile[]>([]);
  const [sessions, setSessions] = useState<ReplyChatSessionListItem[]>([]);
  const [isLoadingSidebar, setIsLoadingSidebar] = useState(true);

  // Active session state
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialSessionId || null);
  const [activeSession, setActiveSession] = useState<ReplyChatSessionDetail | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(Boolean(initialSessionId));
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const [mobileTab, setMobileTab] = useState<"compose" | "timeline">("compose");
  const [rolePickerOpen, setRolePickerOpen] = useState(false);

  // Composer state
  const [mode, setMode] = useState<"reply" | "rewrite">("reply");
  const [selectedProfile, setSelectedProfile] = useState<PersonProfile | null>(null);
  const [roleBackground, setRoleBackground] = useState(() => {
    const saved = loadSavedReplyPrefs().role;
    return saved || "";
  });
  const [isCustomRoleOpen, setIsCustomRoleOpen] = useState(false);
  const [customRoleInput, setCustomRoleInput] = useState("");

  const [opponentMessage, setOpponentMessage] = useState("");
  const [userIntent, setUserIntent] = useState("");
  const [draftReply, setDraftReply] = useState("");
  const [supplementInput, setSupplementInput] = useState("");
  const [showSupplementComposer, setShowSupplementComposer] = useState(false);
  const supplementSectionRef = useRef<HTMLDivElement | null>(null);
  const [rewriteGoals, setRewriteGoals] = useState<string[]>(["更温柔克制"]);
  const [rewriteContextOpen, setRewriteContextOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [extra, setExtra] = useState(false);
  const [ready, setReady] = useState(false);
  const [auto, setAuto] = useState(false);
  const [style, setStyle] = useState<Style>(() => readLocal(uid + ":style", {}));
  const [memories, setMemories] = useState<Memory[]>([]);
  const [dismissedMemoryKeys, setDismissedMemoryKeys] = useState<Set<string>>(() => new Set());
  const [loadingStage, setStage] = useState("");
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [originals, setOriginals] = useState<Record<string, SuggestionCardData>>({});
  const [copied, setCopied] = useState<SuggestionCardData | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [batch, setBatch] = useState(0);
  const [batches, setBatches] = useState<
    { suggestions: SuggestionCardData[]; insight: SubtextInsight | null }[]
  >([]);
  const [term, setTerm] = useState("");
  const [more, setMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  const [searchResults, setSearchResults] = useState<ReplyChatSessionListItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [phase, setPhase] = useState<"reply" | "rewrite">("reply");
  const [lastDraft, setLastDraft] = useState("");
  const [lastIntent, setLastIntent] = useState("");

  const [modelPreference, setModelPreference] = useState(() => {
    const saved = loadSavedReplyPrefs().model;
    return saved && AI_MODELS.some((m) => m.value === saved) ? saved : "deepseek-v4-flash";
  });

  // TalkType integration
  const talkTypeProfile = useMemo(() => loadCopilotTalkTypeProfile(), []);
  const [useTalkType, setUseTalkType] = useState<boolean>(() => loadUseTalkTypePref(true));

  // Results state
  const [latestInsight, setLatestInsight] = useState<SubtextInsight | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionCardData[]>([]);
  const [streamingInsight, setStreamingInsight] = useState<SubtextInsight | null>(null);
  const [streamingSuggestions, setStreamingSuggestions] = useState<StreamingReplyItem[]>([]);
  const [savedSuggestionIds, setSavedSuggestionIds] = useState<Set<string>>(new Set());
  const [savedPhrases, setSavedPhrases] = useState<SavedPhrase[]>([]);
  const [convertProfileOpen, setConvertProfileOpen] = useState(false);
  const [dismissedConvertSessionIds, setDismissedConvertSessionIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState<{
    open: boolean;
    reason: UpgradeReason;
    subtitle?: string;
  }>({ open: false, reason: "general" });
  const [emailVerifyPrompt, setEmailVerifyPrompt] = useState<{
    open: boolean;
    source: EmailVerifyTriggerSource;
    pendingAction?: "pro_compare" | "screenshot" | "select_pro";
    pendingFiles?: File[];
  }>({ open: false, source: "pro_compare" });

  const openUpgrade = (reason: UpgradeReason, subtitle?: string) => {
    setUpgradePrompt({ open: true, reason, subtitle });
  };

  // 加载个人话术库用于输入时零延迟自动召回（0 点直接复用）
  useEffect(() => {
    let alive = true;
    savedPhraseAPI
      .list()
      .then((res) => {
        if (alive && Array.isArray(res?.data)) {
          setSavedPhrases(res.data);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [uid]);

  const recalledPhrases = useMemo(
    () => (mode === "reply" ? matchSavedPhrases(opponentMessage, savedPhrases, roleBackground, 2) : []),
    [mode, opponentMessage, savedPhrases, roleBackground],
  );

  const handleContinueFromBranch = (branch: "cold" | "warm", rawText: string) => {
    const clean = rawText.trim();
    const replyMarker = clean.search(/(?:建议回|直接回|可回|回)[：:]/);
    const reactionPart = replyMarker > 0 ? clean.slice(0, replyMarker).replace(/[，,。；;、\s]+$/, "") : "";
    const hintPart = replyMarker >= 0 ? clean.slice(replyMarker).trim() : "";

    setMode("reply");
    setOpponentMessage(
      reactionPart ||
        (branch === "cold"
          ? "对方态度偏冷淡或继续追问："
          : "对方态度缓和并顺势接了茬："),
    );
    if (hintPart) {
      setUserIntent(`顺着预演方向继续接话（${hintPart.slice(0, 80)}）`);
    }
    toast.success("已带入预演分支，可微调成对方实际回复后直接生成下一句");
    window.setTimeout(() => {
      const el = document.getElementById("copilot-opponent-msg");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    }, 60);
  };

  const openEmailVerify = (
    source: EmailVerifyTriggerSource,
    pendingAction?: "pro_compare" | "screenshot" | "select_pro",
    pendingFiles?: File[],
  ) => {
    void analytics.trackTrialEvent("email_prompt_open", source, getDeviceId());
    setEmailVerifyPrompt({ open: true, source, pendingAction, pendingFiles });
  };

  // Dialog states
  const [adoptTarget, setAdoptTarget] = useState<SuggestionCardData | null>(null);
  const [adoptDraft, setAdoptDraft] = useState("");
  const [isAdopting, setIsAdopting] = useState(false);

  const [manualLogOpen, setManualLogOpen] = useState(false);
  const [manualLogRole, setManualLogRole] = useState<"opponent" | "user">("opponent");
  const [manualLogContent, setManualLogContent] = useState("");
  const [isAppendingLog, setIsAppendingLog] = useState(false);
  const [isImportingScreenshot, setIsImportingScreenshot] = useState(false);

  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultsSectionRef = useRef<HTMLDivElement | null>(null);
  const timelineEndRef = useRef<HTMLDivElement | null>(null);

  const selectedModel = AI_MODELS.find((m) => m.value === modelPreference);
  const supportsImage = selectedModel?.supportsImage || false;
  const selectedModelCost = selectedModel?.costPoints ?? 1;
  const canUseImageModels = tier === "lite" || tier === "pro";
  const needsEmailForVisionTrial =
    !canUseImageModels && freeVisionTrialRemaining > 0 && !emailVerified;
  const canUseScreenshot = canUseImageModels || (freeVisionTrialRemaining > 0 && emailVerified);
  const isProModelSelected = modelPreference === "doubao-seed-2.0-pro";
  const isUsingFreeProTrial =
    isProModelSelected && tier !== "pro" && freeProTrialRemaining > 0 && emailVerified;

  const effectiveRoleBackground = selectedProfile
    ? buildProfileRoleBackground(selectedProfile)
    : roleBackground.trim() || "日常聊天对象";

  // Keep model valid for current tier (allowing PRO model while verified free PRO trials remain)
  useEffect(() => {
    const current = AI_MODELS.find((m) => m.value === modelPreference);
    if (!isQuotaLoading && current && tier) {
      const allowedByTier = current.tier.includes(tier as "free" | "lite" | "pro");
      const allowedByProTrial =
        current.value === "doubao-seed-2.0-pro" &&
        tier !== "pro" &&
        freeProTrialRemaining > 0 &&
        emailVerified;
      if (!allowedByTier && !allowedByProTrial) {
        setModelPreference(tier === "lite" ? "deepseek-v4-pro" : "deepseek-v4-flash");
      }
    }
  }, [tier, modelPreference, isQuotaLoading, freeProTrialRemaining, emailVerified]);

  useMobileKeyboard();

  useEffect(() => {
    function updateScroll() {
      setShowBackToTop(window.scrollY > 360);
    }

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateScroll);
    };
  }, []);
  const personalContext = [
    useTalkType ? talkTypeProfile?.contextPrompt : "",
    stylePrompt(style),
    ...formatMemoriesForPrompt(memories),
  ]
    .filter(Boolean)
    .join("\n");
  const busy =
    isAppendingLog ||
    isImportingScreenshot ||
    isGenerating ||
    isRegenerating ||
    isAdopting ||
    summaryBusy;
  const pendingCopyKey = (sessionId?: string | null) =>
    sessionId ? `${uid}:pending_copied:${sessionId}` : "";
  const currentKey = draftKey(uid, activeSessionId, selectedProfile?.id);
  const activeKey = uid + ":current";
  const bottom = useRef<HTMLDivElement | null>(null);
  const mobileTabsAnchorRef = useRef<HTMLDivElement | null>(null);
  const hydrate = (id?: string | null, profile?: string) => {
    const data = readLocal<{
      mode: "reply" | "rewrite";
      message: string;
      draft: string;
      intent: string;
      goals: string[];
      role: string;
    } | null>(draftKey(uid, id, profile), null, true);
    if (data) {
      setMode(data.mode);
      setOpponentMessage(data.message);
      setDraftReply(data.draft);
      setUserIntent(data.intent);
      setRewriteGoals(data.goals);
      if (!profile && data.role) setRoleBackground(data.role);
    } else if (id) {
      setOpponentMessage("");
      setDraftReply("");
      setUserIntent("");
    }
  };
  useEffect(() => {
    if (!ready || isLoadingSession) return;
    storeLocal(
      currentKey,
      {
        mode,
        message: opponentMessage,
        draft: draftReply,
        intent: userIntent,
        goals: rewriteGoals,
        role: selectedProfile ? "" : roleBackground,
      },
      true,
    );
    storeLocal(
      activeKey,
      activeSessionId
        ? "/reply-chat/" + activeSessionId
        : selectedProfile
          ? "/profiles/" + selectedProfile.id + "/chat"
          : null,
      true,
    );
  }, [
    currentKey,
    ready,
    isLoadingSession,
    mode,
    opponentMessage,
    draftReply,
    userIntent,
    rewriteGoals,
    roleBackground,
  ]);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );
  useEffect(() => {
    const id = setTimeout(() => setTerm(sidebarSearch.trim()), 240);
    return () => clearTimeout(id);
  }, [sidebarSearch]);
  useEffect(() => {
    let live = true;
    if (!term) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    replyChatAPI
      .listSessions(1, 40, term)
      .then((r) => {
        if (live) {
          setSearchResults(r.data.items);
          setMore(r.data.total > r.data.items.length);
        }
      })
      .catch(() => toast.error("搜索失败"))
      .finally(() => {
        if (live) setSearching(false);
      });
    return () => {
      live = false;
    };
  }, [term]);
  async function loadMore() {
    const list = term ? searchResults : sessions;
    setMoreBusy(true);
    try {
      const r = await replyChatAPI.listSessions(Math.floor(list.length / 40) + 1, 40, term);
      const next = Array.from(new Map([...list, ...r.data.items].map((s) => [s.id, s])).values());
      if (term) setSearchResults(next);
      else setSessions(next);
      if (term) setMore(next.length < r.data.total);
      else setHasMore(next.length < r.data.total);
    } catch {
      toast.error("无法加载更多对话");
    } finally {
      setMoreBusy(false);
    }
  }
  useEffect(() => {
    if (!isQuotaLoading && !isImportingScreenshot && auto && ready && opponentMessage && !isGenerating) {
      setAuto(false);
      void handleGenerate();
    }
  }, [isQuotaLoading, isImportingScreenshot, auto, ready, opponentMessage]);

  useEffect(() => {
    saveReplyPrefs({ model: modelPreference });
  }, [modelPreference]);

  const loadSidebarData = useCallback(async () => {
    try {
      setIsLoadingSidebar(true);
      const [profilesRes, sessionsRes] = await Promise.all([
        profileAPI.getProfiles().catch(() => ({ data: [] })),
        replyChatAPI.listSessions(1, 40).catch(() => ({ data: { items: [] } })),
      ]);
      const loadedProfiles: PersonProfile[] = profilesRes?.data || [];
      const loadedSessions: ReplyChatSessionListItem[] = sessionsRes?.data?.items || [];
      setProfiles(loadedProfiles);
      setSessions(loadedSessions);
      setHasMore(sessionsRes?.data?.total > loadedSessions.length);
      return { loadedProfiles, loadedSessions };
    } finally {
      setIsLoadingSidebar(false);
    }
  }, []);

  const loadSessionDetail = useCallback(
    async (sessionId: string, loadedProfiles?: PersonProfile[]) => {
      setIsLoadingSession(true);
      try {
        const res = await replyChatAPI.getSession(sessionId);
        const detail: ReplyChatSessionDetail | undefined = res?.data;
        if (!detail) {
          storeLocal(activeKey, null, true);
          toast.error("会话不存在或已删除");
          setActiveSessionId(null);
          setActiveSession(null);
          return false;
        }
        setActiveSessionId(detail.id);
        setActiveSession(detail);
        setLastDraft(detail.lastDraft || "");
        setLastIntent(detail.lastIntent || "");
        setPhase(detail.mode === "rewrite" ? "rewrite" : "reply");
        if (detail.lastGoals) setRewriteGoals(detail.lastGoals.split("、"));
        if (detail.modelPreference && AI_MODELS.some((m) => m.value === detail.modelPreference))
          setModelPreference(detail.modelPreference);
        window.setTimeout(() => {
          const el = timelineEndRef.current?.parentElement;
          if (el) el.scrollTop = el.scrollHeight;
        }, 60);
        setLatestInsight(detail.latestInsight || null);
        setSuggestions(
          (detail.latestSuggestions || []).map((item) => ({
            id: item.id,
            content: item.content,
            reason: item.reason,
            styleLabel: item.styleLabel,
            isAdopted: item.isAdopted === 1 || item.isAdopted === true,
          })),
        );
        if (detail.mode === "rewrite" || detail.mode === "reply") {
          setMode(detail.mode);
        }
        if (detail.roleBackground) {
          setRoleBackground(detail.roleBackground);
        }
        const profileList = loadedProfiles || profiles;
        if (detail.personProfileId) {
          const matched = profileList.find((p) => p.id === detail.personProfileId) || null;
          setSelectedProfile(matched);
        } else {
          setSelectedProfile(null);
        }
        return true;
      } catch (err: any) {
        setActiveSessionId(null);
        storeLocal(activeKey, null, true);
        toast.error(err?.response?.data?.message || "加载会话失败");
      } finally {
        setIsLoadingSession(false);
      }
    },
    [profiles],
  );

  // Initial load: profiles + sessions + draft + route params
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { loadedProfiles } = await loadSidebarData();
      if (cancelled) return;

      const rawDraft = !initialProfileId ? consumeHomeReplyDraft() : null;
      const draft =
        rawDraft &&
        (!rawDraft.targetSessionId || rawDraft.targetSessionId === initialSessionId)
          ? rawDraft
          : null;
      const resume = readLocal(activeKey, "", true);
      if (
        !draft &&
        !initialSessionId &&
        !initialProfileId &&
        /^\/(reply-chat\/[\w-]+|profiles\/[\w-]+\/chat)$/.test(resume)
      ) {
        navigate(resume, { replace: true });
        return;
      }

      if (initialSessionId) {
        if (await loadSessionDetail(initialSessionId, loadedProfiles)) {
          hydrate(initialSessionId);
          if (draft && draft.targetSessionId === initialSessionId) {
            if (draft.chatContent) setOpponentMessage(draft.chatContent);
            if (draft.userIntent) setUserIntent(draft.userIntent);
            if (draft.guestInsight) setLatestInsight(draft.guestInsight);
            if (draft.guestSuggestions && draft.guestSuggestions.length > 0) {
              setSuggestions(
                draft.guestSuggestions.map((item) => ({
                  id: item.id.startsWith("guest-restored-") ? item.id : `guest-restored-${item.id}`,
                  content: item.content,
                  reason: item.reason,
                  styleLabel: item.styleLabel,
                  isAdopted: false,
                })),
              );
            }
          }
        } else {
          navigate("/app", { replace: true });
          return;
        }
      } else if (draft) {
        if (draft.autoGenerate) {
          setAuto(true);
          setModelPreference("deepseek-v4-flash");
        }
        if (draft.mode === "rewrite") {
          setMode("rewrite");
          setPhase("rewrite");
        }
        if (draft.chatContent) setOpponentMessage(draft.chatContent);
        if (draft.draftReply) setDraftReply(draft.draftReply);
        if (draft.roleBackground) setRoleBackground(draft.roleBackground);
        if (draft.userIntent) setUserIntent(draft.userIntent);
        if (draft.guestInsight) setLatestInsight(draft.guestInsight);
        if (draft.guestSuggestions && draft.guestSuggestions.length > 0) {
          setSuggestions(
            draft.guestSuggestions.map((item) => ({
              id: item.id,
              content: item.content,
              reason: item.reason,
              styleLabel: item.styleLabel,
              isAdopted: false,
            })),
          );
        }
        if (draft.postAuthAction === "screenshot") {
          toast.success("已为你解锁 2 次免费聊天截图体验，点击「传截图」即可上传");
        }
        if (draft.personProfileId) {
          const matched = loadedProfiles.find((p) => p.id === draft.personProfileId) || null;
          if (matched) setSelectedProfile(matched);
        }
      } else if (initialProfileId) {
        const matchedProfile = loadedProfiles.find((p) => p.id === initialProfileId) || null;
        if (matchedProfile) {
          setSelectedProfile(matchedProfile);
          setRoleBackground(buildProfileRoleBackground(matchedProfile));
          hydrate(null, initialProfileId);
        }
      } else {
        hydrate();
      }
      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId, initialProfileId]);

  // Keyboard shortcuts: 1-5 to quick-copy suggestions when not typing in input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('[role="dialog"]') ||
        isGenerating
      )
        return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (/^[1-5]$/.test(e.key) && suggestions.length > 0) {
        const index = Number(e.key) - 1;
        const item = suggestions[index];
        if (item) {
          e.preventDefault();
          handleCopySuggestion(item).catch(() => toast.error("复制失败，请手动选择文字"));
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [suggestions, isGenerating]);

  const startNewChat = (profile?: PersonProfile | null) => {
    if (busy) return;
    storeLocal(activeKey, null, true);
    const target = profile ? "/profiles/" + profile.id + "/chat" : "/app";
    if (location !== target) {
      navigate(target);
      return;
    }
    setMobileSidebarOpen(false);
    setMobileTab("compose");
    setActiveSessionId(null);
    setActiveSession(null);
    setSuggestions([]);
    setLatestInsight(null);
    setSavedSuggestionIds(new Set());
    setBatches([]);
    setBatch(0);
    setOriginals({});
    setCopied(null);
    setOpponentMessage("");
    setDraftReply("");
    setUserIntent("");
    setLastDraft("");
    setLastIntent("");
    setMode("reply");
    setRewriteGoals(["更温柔克制"]);
    setFiles([]);
    setSelectedProfile(profile || null);
    setRoleBackground(profile ? buildProfileRoleBackground(profile) : "");
    setMemories([]);
    setFailed(false);
    if (activeSessionId) hydrate(null, profile?.id);
  };
  const handleSelectProfile = async (profile: PersonProfile) => {
    if (busy) return;
    const res = await replyChatAPI.listSessions(1, 1, undefined, profile.id).catch(() => null);
    const recent = res?.data?.items?.[0];
    setMobileSidebarOpen(false);
    if (recent?.status === "active") navigate("/reply-chat/" + recent.id);
    else startNewChat(profile);
  };

  const handleToggleTalkType = (checked: boolean) => {
    setUseTalkType(checked);
    saveUseTalkTypePref(checked);
  };

  function chooseImages(list: File[]) {
    if (needsEmailForVisionTrial) {
      openEmailVerify("screenshot", "screenshot", list);
      return;
    }
    if (!canUseScreenshot) {
      openUpgrade("screenshot");
      return;
    }
    if (list.length > 5 || list.some((f) => !f.type.startsWith("image/") || f.size > 10485760)) {
      toast.error("最多 5 张，每张不超过 10MB");
      return;
    }
    setFiles(list);
  }
  function handleScreenshotClick() {
    if (needsEmailForVisionTrial) {
      openEmailVerify("screenshot", "screenshot");
      return;
    }
    if (!canUseScreenshot) {
      openUpgrade("screenshot");
      return;
    }
    fileInputRef.current?.click();
  }
  function handlePasteImage(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const images = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
    if (images.length) {
      e.preventDefault();
      chooseImages(images);
    }
  }
  const toggleRewriteGoal = (goal: string) => {
    setRewriteGoals((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal],
    );
  };

  const handleApplyCustomRole = () => {
    const trimmed = customRoleInput.trim();
    if (!trimmed) {
      setIsCustomRoleOpen(false);
      return;
    }
    setSelectedProfile(null);
    setRoleBackground(trimmed);
    saveReplyPrefs({ role: trimmed });
    setCustomRoleInput("");
    setIsCustomRoleOpen(false);
  };

  const handleGenerate = async () => {
    if (busy || !ready || isQuotaLoading || activeSession?.status === "completed") return;
    setMobileTab("compose");
    if (
      opponentMessage.length > 5000 ||
      (mode === "rewrite" ? draftReply.length > 5000 : userIntent.length > 600)
    ) {
      toast.error("消息和草稿最多 5000 字，真实想法最多 300 字");
      return;
    }

    if (mode === "rewrite") {
      if (!draftReply.trim()) {
        document.getElementById("copilot-draft-reply")?.focus();
        toast.error("请输入你想润色的原始草稿");
        return;
      }
    } else {
      if (!opponentMessage.trim()) {
        document.getElementById("copilot-opponent-msg")?.focus();
        toast.error("请输入对方发来的消息，或上传聊天截图");
        return;
      }
    }

    if (!isUnlimited && !isUsingFreeProTrial && hookRemainingQuota < selectedModelCost) {
      openUpgrade(
        "quota",
        `当前需要 ${selectedModelCost} 点，今日剩余 ${hookRemainingQuota} 点。升级后每日享 60～150 点，核账后直通生效。`,
      );
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setStage(activeSessionId ? "正在整理上下文…" : "正在创建会话…");
    setFailed(false);
    setStreamingInsight(null);
    setStreamingSuggestions([]);
    setIsGenerating(true);

    const prevFirstSuggestionId = suggestions[0]?.id ?? null;
    const generatePayload = {
      opponentMessage: opponentMessage.trim() || undefined,
      userIntent: mode === "reply" ? userIntent.trim() || undefined : undefined,
      modelPreference,
      mode,
      draftReply: mode === "rewrite" ? draftReply.trim() : undefined,
      rewriteGoals: mode === "rewrite" ? rewriteGoals : undefined,
      talkTypeContext: personalContext || undefined,
      roleBackground: effectiveRoleBackground,
    };
    let prevMessageCount = activeSession?.messages?.length ?? 0;
    let autoLinkedCopiedReply = false;

    const applyGeneratedResult = async (
      targetSessionId: string,
      payload: { insight?: SubtextInsight | null; suggestions?: any[] } | null,
      preloadedDetail?: ReplyChatSessionDetail | null,
      successToast?: string,
    ) => {
      if (controller.signal.aborted) return;
      setStage("正在同步对话记录…");
      setCopied(null);
      if (activeSessionId) storeLocal(pendingCopyKey(activeSessionId), null);
      setOriginals({});
      setBatches([]);
      setBatch(0);
      setPhase(mode);
      setLastDraft(mode === "rewrite" ? draftReply : "");
      setLastIntent(mode === "reply" ? userIntent : "");
      setLatestInsight(payload?.insight || preloadedDetail?.latestInsight || null);
      const nextSuggestions = payload?.suggestions || preloadedDetail?.latestSuggestions || [];
      setSuggestions(
        nextSuggestions.map((item: any) => ({
          id: item.id,
          content: item.content,
          reason: item.reason,
          styleLabel: item.styleLabel,
          isAdopted: item.isAdopted === 1 || item.isAdopted === true,
        })),
      );
      setSavedSuggestionIds(new Set());

      const [detailRes, sessionsRes] = await Promise.all([
        preloadedDetail
          ? Promise.resolve({ data: preloadedDetail })
          : replyChatAPI.getSession(targetSessionId).catch(() => null),
        replyChatAPI.listSessions(1, 40).catch(() => null),
        refreshQuota(),
      ]);
      if (controller.signal.aborted) return;
      if (detailRes?.data) {
        setActiveSession(detailRes.data);
      }
      if (sessionsRes?.data?.items) {
        setSessions(sessionsRes.data.items);
        setHasMore(sessionsRes.data.total > sessionsRes.data.items.length);
      }

      setOpponentMessage("");
      setUserIntent("");
      setSupplementInput("");
      setTimelineExpanded(false);
      if (mode === "rewrite") {
        setDraftReply("");
      }
      storeLocal(draftKey(uid, targetSessionId, selectedProfile?.id), null, true);

      toast.success(successToast || (mode === "rewrite" ? "草稿润色完成" : "回复已生成"));
    };

    let targetSessionId = activeSessionId;
    try {
      // Auto-create unified session on first generate so every flow is multi-turn ready
      if (!targetSessionId) {
        const created = await replyChatAPI.createSession({
          personProfileId: selectedProfile?.id,
          roleBackground: effectiveRoleBackground,
          mode,
          modelPreference,
        });
        if (created?.code !== 200 || !created?.data?.id) {
          throw new Error(created?.message || "创建会话失败");
        }
        targetSessionId = created.data.id;
        if (controller.signal.aborted) return;
        storeLocal(currentKey, null, true);
        setActiveSessionId(targetSessionId);
      } else if (mode === "reply" && !suggestions.some((s) => s.isAdopted)) {
        // 复制即自动续上下文：若上一批用户点过「复制」但没手动点「记为已发送」，自动补录为我已发出的话
        const storedPending = readLocal<{ id?: string; content?: string } | null>(
          pendingCopyKey(targetSessionId),
          null,
        );
        const pendingItem =
          copied && !copied.isAdopted && copied.content?.trim()
            ? { id: copied.id, content: copied.content.trim() }
            : storedPending?.content?.trim()
              ? { id: storedPending.id, content: storedPending.content.trim() }
              : null;

        const existingMessages = activeSession?.messages || [];
        const lastMsg = existingMessages[existingMessages.length - 1];
        const alreadyRecorded =
          Boolean(pendingItem) &&
          lastMsg?.role === "user" &&
          lastMsg.content?.trim() === pendingItem!.content;

        if (pendingItem && !alreadyRecorded) {
          setStage("已自动衔接你上次复制的回复…");
          try {
            let linkRes: any = null;
            if (pendingItem.id && !pendingItem.id.startsWith("guest-restored-")) {
              linkRes = await replyChatAPI
                .adoptSuggestion(targetSessionId, {
                  suggestionId: pendingItem.id,
                  finalContent: pendingItem.content,
                })
                .catch(() => null);
            }
            if (!linkRes || linkRes.code !== 200) {
              linkRes = await replyChatAPI
                .appendMessage(targetSessionId, {
                  role: "user",
                  content: pendingItem.content,
                })
                .catch(() => null);
            }
            if (linkRes?.code === 200) {
              autoLinkedCopiedReply = true;
              prevMessageCount = linkRes.data?.messages?.length ?? prevMessageCount + 1;
              if (linkRes.data) setActiveSession(linkRes.data);
            }
          } finally {
            storeLocal(pendingCopyKey(targetSessionId), null);
            setCopied(null);
          }
        } else if (pendingItem) {
          storeLocal(pendingCopyKey(targetSessionId), null);
          setCopied(null);
        }
      }

      setStage(
        isProModelSelected
          ? mode === "rewrite"
            ? "PRO 专家军师正在拆解局势与草稿风险…"
            : "PRO 专家军师正在拆解局势与博弈筹码…"
          : autoLinkedCopiedReply
            ? "已衔接上次复制的回复，正在拆解对方潜台词…"
            : mode === "rewrite"
              ? "正在诊断原草稿语气风险…"
              : "正在拆解对方潜台词…",
      );
      const res = await replyChatAPI.generateSuggestionsStream(
        targetSessionId!,
        generatePayload,
        {
          onStage: (nextStage) => {
            if (!controller.signal.aborted) setStage(nextStage);
          },
          onInsight: (incInsight) => {
            if (!controller.signal.aborted) {
              setStreamingInsight(incInsight);
              setStage("潜台词已拆解，正在生成 5 条自然回复…");
            }
          },
          onSuggestion: (incSuggestion) => {
            if (!controller.signal.aborted) {
              setStreamingSuggestions((prev) => {
                const next = [...prev];
                const idx = next.findIndex((item) => item.index === incSuggestion.index);
                const updated: StreamingReplyItem = {
                  index: incSuggestion.index,
                  id: incSuggestion.id,
                  content: incSuggestion.content,
                  reason: incSuggestion.reason,
                  styleLabel: incSuggestion.styleLabel,
                  complete: incSuggestion.complete,
                  isAdopted: false,
                };
                if (idx >= 0) next[idx] = updated;
                else next.push(updated);
                next.sort((a, b) => a.index - b.index);
                setStage(`正在生成回复（${next.length}/5）…`);
                return next;
              });
            }
          },
        },
        controller.signal,
      );

      if (res?.code !== 200) {
        throw new Error(res?.message || "生成失败，请稍后重试");
      }

      await applyGeneratedResult(
        targetSessionId!,
        res.data,
        undefined,
        autoLinkedCopiedReply ? "已自动衔接你上次复制的回复" : undefined,
      );
    } catch (err: any) {
      if (controller.signal.aborted) {
        toast.message("已停止等待，已提交的任务可能继续执行，请先查看会话和点数");
        if (targetSessionId) {
          void replyChatAPI.getSession(targetSessionId).then((r) => r?.data && setActiveSession(r.data)).catch(() => {});
          void refreshQuota();
        }
        return;
      }

      // 流式异常兜底：先核对服务端是否已落库（避免重复扣点与视图停在旧卡片），未落库再自动回退普通模式
      if (err?.streamInterrupted && targetSessionId) {
        try {
          setStage("流式连接波动，正在核对最新结果…");
          const hasNewTurn = (detail: ReplyChatSessionDetail | undefined | null) => {
            if (!detail) return false;
            const msgGrew = (detail.messages?.length ?? 0) > prevMessageCount;
            const latestId = detail.latestSuggestions?.[0]?.id ?? null;
            const suggChanged = Boolean(latestId && latestId !== prevFirstSuggestionId);
            return msgGrew || suggChanged;
          };

          let checkRes = await replyChatAPI.getSession(targetSessionId).catch(() => null);
          if (!hasNewTurn(checkRes?.data) && err?.receivedContent) {
            await new Promise((resolve) => window.setTimeout(resolve, 1200));
            if (controller.signal.aborted) return;
            checkRes = await replyChatAPI.getSession(targetSessionId).catch(() => null);
          }

          if (hasNewTurn(checkRes?.data)) {
            await applyGeneratedResult(
              targetSessionId,
              {
                insight: checkRes!.data.latestInsight || null,
                suggestions: checkRes!.data.latestSuggestions || [],
              },
              checkRes!.data,
              "已自动同步最新生成结果",
            );
            return;
          }

          // 服务端确认未生成/未落库，自动回退普通非流式接口
          setStage("流式连接异常，正在自动切换普通模式生成…");
          setStreamingInsight(null);
          setStreamingSuggestions([]);
          const fallbackRes = await replyChatAPI.generateSuggestions(
            targetSessionId,
            generatePayload,
            controller.signal,
          );
          if (fallbackRes?.code === 200) {
            await applyGeneratedResult(targetSessionId, fallbackRes.data);
            return;
          }
          throw new Error(fallbackRes?.message || "生成失败，请稍后重试");
        } catch (fallbackErr: any) {
          if (controller.signal.aborted) return;
          setFailed(true);
          toast.error(fallbackErr?.response?.data?.message || fallbackErr?.message || "生成回复失败");
          void refreshQuota();
          return;
        }
      }

      setFailed(true);
      const msg = err?.response?.data?.message || err?.message || "生成回复失败";
      toast.error(msg);
      if (targetSessionId) {
        void replyChatAPI.getSession(targetSessionId).then((r) => r?.data && setActiveSession(r.data)).catch(() => {});
        void refreshQuota();
      }
    } finally {
      setIsGenerating(false);
      setStreamingInsight(null);
      setStreamingSuggestions([]);
    }
  };

  const handleRegenerate = async (
    supplementNote?: string,
    modelOverride?: string,
    bypassEmailVerifiedCheck = false,
  ) => {
    if (!activeSessionId || busy) return;
    const effectiveModel = modelOverride || modelPreference;
    const effectiveModelObj = AI_MODELS.find((m) => m.value === effectiveModel);
    const effectiveCost = effectiveModelObj?.costPoints ?? selectedModelCost;
    const effectiveIsPro = effectiveModel === "doubao-seed-2.0-pro";
    const effectiveIsFreeProTrial =
      effectiveIsPro &&
      tier !== "pro" &&
      freeProTrialRemaining > 0 &&
      (emailVerified || bypassEmailVerifiedCheck);

    if (!isUnlimited && !effectiveIsFreeProTrial && hookRemainingQuota < effectiveCost) {
      openUpgrade(
        "quota",
        supplementNote
          ? `按补充重写需要 ${effectiveCost} 点，当前剩余 ${hookRemainingQuota} 点`
          : `换一批需要 ${effectiveCost} 点，当前剩余 ${hookRemainingQuota} 点`,
      );
      return;
    }

    const trimmedSupplement = supplementNote?.trim() || "";
    const mergedIntent = trimmedSupplement
      ? (lastIntent
          ? `${lastIntent}；额外补充要求：${trimmedSupplement}`
          : trimmedSupplement
        ).slice(0, 600)
      : lastIntent || undefined;

    const controller = new AbortController();
    request.current = controller;
    const prevFirstSuggestionId = suggestions[0]?.id ?? null;
    const regeneratePayload = {
      userIntent: mergedIntent,
      modelPreference: effectiveModel,
      excludeSuggestionIds: suggestions.map((s) => s.id),
      mode: phase,
      draftReply: lastDraft || undefined,
      rewriteGoals: phase === "rewrite" ? rewriteGoals : undefined,
      talkTypeContext: personalContext || undefined,
      roleBackground: effectiveRoleBackground,
    };

    const applyRegeneratedResult = async (
      payload: { insight?: SubtextInsight | null; suggestions?: any[] } | null,
      successMsg?: string,
    ) => {
      if (controller.signal.aborted) return;
      setBatches((prev) => [...prev.slice(0, batch), { suggestions, insight: latestInsight }]);
      setBatch(batch + 1);
      setCopied(null);
      if (activeSessionId) storeLocal(pendingCopyKey(activeSessionId), null);
      if (trimmedSupplement) {
        setLastIntent(mergedIntent || "");
        setSupplementInput("");
        setShowSupplementComposer(false);
      }
      if (payload?.insight) {
        setLatestInsight(payload.insight);
      }
      setSuggestions(
        (payload?.suggestions || []).map((item: any) => ({
          id: item.id,
          content: item.content,
          reason: item.reason,
          styleLabel: item.styleLabel,
          isAdopted: false,
        })),
      );
      await refreshQuota();
      toast.success(
        successMsg ||
          (modelOverride === "doubao-seed-2.0-pro"
            ? "PRO 专家军师同题拆局完成，可点「← 上一批」直接对比差距"
            : trimmedSupplement
              ? "已按你的补充想法重新生成"
              : "已为你换了一批新角度"),
      );
    };

    setStage(
      modelOverride === "doubao-seed-2.0-pro"
        ? "PRO 专家军师正在同题深度拆局，对比差距立现…"
        : effectiveIsPro
          ? trimmedSupplement
            ? "PRO 专家军师正在结合你的补充重新拆局…"
            : "PRO 专家军师正在换个角度重新拆局推演…"
          : trimmedSupplement
            ? "正在结合你的补充想法重新构思…"
            : "正在换个角度重新构思 5 条回复…",
    );
    setStreamingInsight(null);
    setStreamingSuggestions([]);
    setIsRegenerating(true);
    try {
      const res = await replyChatAPI.regenerateSuggestionsStream(
        activeSessionId,
        regeneratePayload,
        {
          onStage: (nextStage) => {
            if (!controller.signal.aborted) setStage(nextStage);
          },
          onInsight: (incInsight) => {
            if (!controller.signal.aborted) {
              setStreamingInsight(incInsight);
              setStage("潜台词已更新，正在实时生成新一批回复…");
            }
          },
          onSuggestion: (incSuggestion) => {
            if (!controller.signal.aborted) {
              setStreamingSuggestions((prev) => {
                const next = [...prev];
                const idx = next.findIndex((item) => item.index === incSuggestion.index);
                const updated: StreamingReplyItem = {
                  index: incSuggestion.index,
                  id: incSuggestion.id,
                  content: incSuggestion.content,
                  reason: incSuggestion.reason,
                  styleLabel: incSuggestion.styleLabel,
                  complete: incSuggestion.complete,
                  isAdopted: false,
                };
                if (idx >= 0) next[idx] = updated;
                else next.push(updated);
                next.sort((a, b) => a.index - b.index);
                setStage(`正在生成新一批回复（${next.length}/5）…`);
                return next;
              });
            }
          },
        },
        controller.signal,
      );

      if (res?.code !== 200) {
        throw new Error(res?.message || (trimmedSupplement ? "按补充重写失败" : "换一批失败"));
      }

      await applyRegeneratedResult(res.data);
    } catch (err: any) {
      if (controller.signal.aborted) {
        toast.message("已停止等待");
        void refreshQuota();
        return;
      }

      if (err?.streamInterrupted && activeSessionId) {
        try {
          setStage("流式连接波动，正在核对最新批次…");
          let checkRes = await replyChatAPI.getSession(activeSessionId).catch(() => null);
          const hasNewBatch = (detail: ReplyChatSessionDetail | undefined | null) => {
            const latestId = detail?.latestSuggestions?.[0]?.id ?? null;
            return Boolean(latestId && latestId !== prevFirstSuggestionId);
          };
          if (!hasNewBatch(checkRes?.data) && err?.receivedContent) {
            await new Promise((resolve) => window.setTimeout(resolve, 1200));
            if (controller.signal.aborted) return;
            checkRes = await replyChatAPI.getSession(activeSessionId).catch(() => null);
          }
          if (hasNewBatch(checkRes?.data)) {
            await applyRegeneratedResult(
              {
                insight: checkRes!.data.latestInsight || null,
                suggestions: checkRes!.data.latestSuggestions || [],
              },
              "已自动同步最新一批回复",
            );
            return;
          }

          setStage("流式连接异常，正在切换普通模式换一批…");
          setStreamingInsight(null);
          setStreamingSuggestions([]);
          const fallbackRes = await replyChatAPI.regenerateSuggestions(
            activeSessionId,
            regeneratePayload,
            controller.signal,
          );
          if (fallbackRes?.code === 200) {
            await applyRegeneratedResult(fallbackRes.data);
            return;
          }
          throw new Error(fallbackRes?.message || "换一批失败");
        } catch (fallbackErr: any) {
          if (controller.signal.aborted) return;
          toast.error(fallbackErr?.response?.data?.message || fallbackErr?.message || "换一批失败");
          void refreshQuota();
          return;
        }
      }

      toast.error(err?.response?.data?.message || err?.message || "换一批失败");
    } finally {
      setIsRegenerating(false);
      setStreamingInsight(null);
      setStreamingSuggestions([]);
    }
  };

  async function handleCopySuggestion(item: SuggestionCardData) {
    await navigator.clipboard.writeText(item.content);
    remember(uid, item.content, "复制");
    setCopied(item);
    if (activeSessionId && !item.isAdopted) {
      storeLocal(pendingCopyKey(activeSessionId), {
        id: item.id,
        content: item.content,
        copiedAt: Date.now(),
      });
    }
    toast.success("已复制，下次发对方新消息会自动衔接这句");
  }

  const handleScreenshotImported = async (rawText: string, autoGenerateAfter: boolean) => {
    const parsed = parseScreenshotTranscript(rawText);
    const shouldSwitchToTextModel = supportsImage || !canUseImageModels;
    if (shouldSwitchToTextModel) {
      setModelPreference("deepseek-v4-flash");
    }

    if (!parsed.hasStructuredTurns) {
      const nextText = parsed.latestOpponentMessage || rawText.trim();
      setOpponentMessage((prev) => (prev ? prev + "\n" + nextText : nextText));
      if (autoGenerateAfter) setAuto(true);
      return;
    }

    setIsImportingScreenshot(true);
    try {
      let targetSessionId = activeSessionId;
      let existingMessages: ReplyChatMessageItem[] = activeSession?.messages || [];
      if (!targetSessionId) {
        const created = await replyChatAPI.createSession({
          personProfileId: selectedProfile?.id,
          roleBackground: effectiveRoleBackground,
          mode: "reply",
          modelPreference: shouldSwitchToTextModel ? "deepseek-v4-flash" : modelPreference,
        });
        if (created?.code !== 200 || !created?.data?.id) {
          throw new Error(created?.message || "创建会话失败");
        }
        targetSessionId = created.data.id;
        existingMessages = [];
        storeLocal(currentKey, null, true);
        setActiveSessionId(targetSessionId);
      }

      // 跳过与当前会话末尾完全重复的历史消息，避免用户重复上传同一张截图时重复入库
      const tailKeys = new Set(
        existingMessages.slice(-6).map((m) => `${m.role}:${m.content.trim()}`),
      );
      let importedCount = 0;
      let latestDetail: ReplyChatSessionDetail | null = null;
      for (const turn of parsed.historyMessages) {
        const content = turn.content.trim();
        if (!content) continue;
        if (tailKeys.has(`${turn.role}:${content}`)) continue;
        const res = await replyChatAPI.appendMessage(targetSessionId!, {
          role: turn.role,
          content,
        });
        if (res?.code === 200 && res.data) {
          latestDetail = res.data;
          importedCount += 1;
        }
      }

      if (latestDetail) {
        setActiveSession(latestDetail);
      } else if (targetSessionId && !activeSession) {
        const detailRes = await replyChatAPI.getSession(targetSessionId).catch(() => null);
        if (detailRes?.data) setActiveSession(detailRes.data);
      }

      const sessionsRes = await replyChatAPI.listSessions(1, 40).catch(() => null);
      if (sessionsRes?.data?.items) {
        setSessions(sessionsRes.data.items);
        setHasMore(sessionsRes.data.total > sessionsRes.data.items.length);
      }

      setMode("reply");
      setOpponentMessage(parsed.latestOpponentMessage);
      if (importedCount > 0) {
        toast.success(`已将截图中 ${importedCount} 条上文导入「对话脉络」`);
      }
      if (autoGenerateAfter) {
        setAuto(true);
      }
    } catch (err: any) {
      toast.error(err?.message || "截图导入对话脉络失败，已回填到输入框");
      setOpponentMessage((prev) => (prev ? prev + "\n" + rawText : rawText));
      if (autoGenerateAfter) setAuto(true);
    } finally {
      setIsImportingScreenshot(false);
    }
  };
  function switchBatch(index: number) {
    const target = batches[index];
    if (!target || busy) return;
    setBatches((prev) => {
      const next = prev.slice();
      next[batch] = { suggestions, insight: latestInsight };
      return next;
    });
    setSuggestions(target.suggestions);
    setLatestInsight(target.insight);
    setBatch(index);
    setCopied(null);
  }
  function changeVersion(next: SuggestionCardData) {
    const current = suggestions.find((s) => s.id === next.id);
    if (!current) return;
    setOriginals((prev) => {
      const map = { ...prev };
      if (map[next.id]?.content === next.content) delete map[next.id];
      else map[next.id] ??= current;
      return map;
    });
    setSuggestions((prev) => prev.map((s) => (s.id === next.id ? next : s)));
    setCopied(null);
  }
  async function continueSummary() {
    if (!activeSession || busy) return;
    setSummaryBusy(true);
    try {
      const summary = await assistantAPI.analyze("summary", transcript(activeSession.messages));
      const created = await replyChatAPI.createSession({
        personProfileId: selectedProfile?.id,
        roleBackground: effectiveRoleBackground,
        mode: "reply",
        modelPreference,
        title: "续聊 · " + getSessionDisplayTitle(activeSession).slice(0, 50),
      });
      if (!created?.data?.id) throw new Error(created.message);
      const updated = await replyChatAPI.appendMessage(created.data.id, {
        role: "user",
        content: "【上段对话摘要】" + summary,
      });
      if (updated.code !== 200) throw new Error(updated.message);
      await refreshQuota();
      navigate("/reply-chat/" + created.data.id);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSummaryBusy(false);
    }
  }

  const handleRefineSuggestion = async (suggestion: SuggestionCardData, refineGoal: string) => {
    if (!isUnlimited && hookRemainingQuota < 1) {
      openUpgrade("quota", "单条微调需消耗 1 点，今日免费点数已用完");
      return null;
    }
    try {
      const lastOpponent = [...(activeSession?.messages || [])]
        .reverse()
        .find((m) => m.role === "opponent")?.content;
      const res = await replyAPI.refineSuggestion({
        originalContent: suggestion.content,
        refineGoal,
        opponentMessage: lastOpponent || opponentMessage || undefined,
        roleBackground: effectiveRoleBackground,
      });
      if (res?.code !== 200 || !res?.data?.content) {
        throw new Error(res?.message || "微调失败");
      }
      await refreshQuota();
      toast.success("已完成单条微调");
      return res.data;
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "微调失败");
      return null;
    }
  };

  const handleSavePhrase = async (suggestion: SuggestionCardData) => {
    if (savedSuggestionIds.has(suggestion.id + "|" + suggestion.content)) {
      toast.message("这条话术已存入个人话术库", {
        action: { label: "去查看", onClick: () => navigate("/favorites") },
      });
      return;
    }
    try {
      const res = await savedPhraseAPI.create({
        sourceSuggestionId: suggestion.id,
        content: suggestion.content,
        reason: suggestion.reason,
        styleLabel: suggestion.styleLabel,
        sceneTag: inferSceneTag(suggestion.styleLabel, suggestion.content),
        roleBackground: effectiveRoleBackground.split("，")[0],
      });
      if (res?.code !== 200) {
        throw new Error(res?.message || "收藏失败");
      }
      if (res?.data) {
        setSavedPhrases((prev) => [res.data, ...prev.filter((p) => p.id !== res.data.id)]);
      }
      setSavedSuggestionIds((prev) => new Set(prev).add(suggestion.id + "|" + suggestion.content));
      toast.success("已存入个人话术库", {
        action: { label: "去查看", onClick: () => navigate("/favorites") },
      });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "收藏失败");
    }
  };

  const handleOpenAdopt = (suggestion: SuggestionCardData) => {
    setAdoptTarget(suggestion);
    setAdoptDraft(suggestion.content);
  };

  const handleConfirmAdopt = async (adoptTarget: SuggestionCardData | null, adoptDraft: string) => {
    if (isAdopting || !activeSessionId || !adoptTarget || !adoptDraft.trim()) return;
    setIsAdopting(true);
    try {
      const res = adoptTarget.id.startsWith("guest-restored-")
        ? await replyChatAPI.appendMessage(activeSessionId, {
            role: "user",
            content: adoptDraft.trim(),
          })
        : await replyChatAPI.adoptSuggestion(activeSessionId, {
            suggestionId: adoptTarget.id,
            finalContent: adoptDraft.trim(),
          });
      if (res?.code !== 200) {
        throw new Error(res?.message || "记录失败");
      }
      setActiveSession(res.data);
      setSuggestions((prev) =>
        prev.map((item) =>
          item.id === adoptTarget.id ? { ...item, content: adoptDraft.trim(), isAdopted: true } : item,
        ),
      );
      remember(uid, adoptDraft.trim(), "已发送");
      setCopied(null);
      if (activeSessionId) storeLocal(pendingCopyKey(activeSessionId), null);
      setOriginals((prev) => {
        const map = { ...prev };
        delete map[adoptTarget.id];
        return map;
      });
      setAdoptTarget(null);
      setOpponentMessage("");
      setUserIntent("");
      setSupplementInput("");
      storeLocal(currentKey, null, true);
      toast.success("已记入对话脉络，收到对方新消息后直接接着发吧");
      window.setTimeout(() => {
        const el = timelineEndRef.current?.parentElement;
        if (el) el.scrollTop = el.scrollHeight;
      }, 80);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "记录失败");
    } finally {
      setIsAdopting(false);
    }
  };

  const handleAppendManualMessage = async () => {
    if (!manualLogContent.trim()) {
      toast.error("请输入要补录的消息内容");
      return;
    }
    setIsAppendingLog(true);
    try {
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        const created = await replyChatAPI.createSession({
          personProfileId: selectedProfile?.id,
          roleBackground: effectiveRoleBackground,
          mode,
          modelPreference,
        });
        targetSessionId = created?.data?.id;
        if (!targetSessionId) throw new Error("创建会话失败");
        storeLocal(currentKey, null, true);
        setActiveSessionId(targetSessionId);
      }
      const res = await replyChatAPI.appendMessage(targetSessionId!, {
        role: manualLogRole,
        content: manualLogContent.trim(),
      });
      if (res?.code !== 200) {
        throw new Error(res?.message || "补录失败");
      }
      setActiveSession(res.data);
      setCopied(null);
      setManualLogContent("");
      setManualLogOpen(false);
      const sessionsRes = await replyChatAPI.listSessions(1, 40);
      if (sessionsRes?.data?.items) {
        setSessions(sessionsRes.data.items);
      }
      toast.success("已补录到对话上下文");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "补录失败");
    } finally {
      setIsAppendingLog(false);
    }
  };

  const handleConfirmRename = async () => {
    if (!renameTarget || !renameDraft.trim()) return;
    setIsRenaming(true);
    try {
      const res = await replyChatAPI.updateSession(renameTarget.id, {
        title: renameDraft.trim(),
      });
      if (res?.code !== 200) {
        throw new Error(res?.message || "重命名失败");
      }
      setSessions((prev) =>
        prev.map((item) =>
          item.id === renameTarget.id ? { ...item, title: renameDraft.trim() } : item,
        ),
      );
      if (activeSession?.id === renameTarget.id) {
        setActiveSession((prev) => (prev ? { ...prev, title: renameDraft.trim() } : prev));
      }
      setRenameTarget(null);
      toast.success("会话标题已更新");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "重命名失败");
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      const result = await replyChatAPI.deleteSession(sessionId);
      if (result.code !== 200) throw new Error(result.message);
      storeLocal(draftKey(uid, sessionId), null, true);
      setSearchResults((prev) => prev.filter((s) => s.id !== sessionId));
      setConfirmDelete(null);
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      if (activeSessionId === sessionId) {
        startNewChat();
      }
      toast.success("对话已删除");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "删除对话失败");
    }
  };

  const handleApplyStarter = (scenario: (typeof STARTER_SCENARIOS)[number]) => {
    setMode(scenario.mode);
    setMemories([]);
    setSelectedProfile(null);
    setRoleBackground(scenario.role);
    setOpponentMessage(scenario.chatContent);
    setUserIntent(scenario.userIntent || "");
    if (scenario.draftReply) setDraftReply(scenario.draftReply);
    if (scenario.rewriteGoals) setRewriteGoals(scenario.rewriteGoals);
    toast.message(`已填入示例：${scenario.title}`);
  };

  // Filtered sidebar data
  const normalizedSearch = sidebarSearch.trim().toLowerCase();
  const filteredProfiles = useMemo(() => {
    if (!normalizedSearch) return profiles.slice(0, 6);
    return profiles.filter((p) =>
      `${p.name} ${p.relationship || ""} ${p.occupation || ""}`.toLowerCase().includes(normalizedSearch),
    );
  }, [profiles, normalizedSearch]);

  const filteredSessions = term ? searchResults : sessions;
  const messages: ReplyChatMessageItem[] = activeSession?.messages || [];
  const visibleMessages = timelineExpanded || messages.length <= 4 ? messages : messages.slice(-4);
  const effectiveMobileTab: "compose" | "timeline" = messages.length > 0 ? mobileTab : "compose";
  const switchMobileTab = (nextTab: "compose" | "timeline", nextMode?: "reply" | "rewrite") => {
    setMobileTab(nextTab);
    if (nextMode) setMode(nextMode);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const anchor = mobileTabsAnchorRef.current;
        if (!anchor) return;
        const headerHeight =
          document.querySelector("header")?.getBoundingClientRect().height ?? 48;
        const stickyTopY = Math.max(
          0,
          Math.round(anchor.getBoundingClientRect().top + window.scrollY - headerHeight),
        );
        if (window.scrollY > stickyTopY) {
          window.scrollTo({ top: stickyTopY, behavior: "auto" });
        }
      });
    }
  };

  // 「更多设置」折叠行：左侧是可点击的设置入口，右侧仅以只读标签概括当前生效的模型配置
  const settingsToggle = (
    <button
      type="button"
      aria-expanded={extra}
      onClick={() => setExtra(!extra)}
      className="group flex w-full min-h-8 items-center gap-1.5 rounded-lg px-0.5 py-1 text-left transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <SlidersHorizontal className="size-3.5 shrink-0 text-primary" />
      <span className="shrink-0 text-xs font-medium text-primary">
        {extra ? "收起设置" : "更多设置"}
      </span>
      {!extra && (
        <span className="ml-auto flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
          <span className="truncate">
            {selectedModel?.label ?? "基础模型"}
          </span>
          <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
            {selectedModelCost}点
          </span>
        </span>
      )}
      <ChevronDown
        className={`size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${
          extra ? "ml-auto rotate-180" : ""
        }`}
      />
    </button>
  );

  const renderSidebar = (mobile: boolean) => (
    <div className="flex h-full flex-col">
      {mobile && (
        <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-1">
          <div className="min-w-0">
            <SheetTitle className="text-[15px] font-semibold leading-tight">
              对话与人物
            </SheetTitle>
            <SheetDescription className="mt-0.5 text-xs">
              切换对话、选择常联系的人
            </SheetDescription>
          </div>
          <SheetClose
            aria-label="关闭侧栏"
            className="-mr-1.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <X className="size-5" />
          </SheetClose>
        </div>
      )}
      {/* Top actions */}
      <div className="space-y-2.5 p-3.5 border-b border-border/80">
        <Button
          type="button"
          onClick={() => startNewChat()}
          className="h-9 w-full justify-center gap-1.5 rounded-xl bg-primary text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90"
        >
          <Plus className="size-4" />
          <span>新建沟通对话</span>
        </Button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            maxLength={100}
            placeholder="搜索人物或历史对话…"
            className="h-9 sm:h-8 rounded-lg border-border bg-secondary/45 pl-8 text-xs shadow-none"
          />
        </div>
      </div>

      {/* Scrollable directory */}
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-3.5">
        {/* Frequent Profiles */}
        <div>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold tracking-wide text-muted-foreground">
              常联系的人
            </span>
            <Link
              href="/profiles/new"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <UserPlus className="size-3" />
              新建
            </Link>
          </div>

          {filteredProfiles.length === 0 ? (
            <Link
              href="/profiles/new"
              className="flex items-center gap-2 rounded-xl border border-dashed border-border/90 bg-secondary/30 px-3 py-2.5 text-xs text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
            >
              <IconProfileCard className="size-4 shrink-0" />
              <span>建一个人物档案，记住对方性格</span>
            </Link>
          ) : (
            <div className="space-y-1">
              {filteredProfiles.map((profile) => {
                const palette = getRelationshipPalette(profile.relationship);
                const isSelected = selectedProfile?.id === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => handleSelectProfile(profile)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? "bg-tone-indigo-soft text-tone-indigo"
                        : "text-foreground/90 hover:bg-secondary/75"
                    }`}
                  >
                    <span
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${palette.avatarBg} ${palette.avatarText}`}
                    >
                      {(profile.name || "TA").slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{profile.name}</p>
                      {profile.relationship && (
                        <p className="truncate text-[10px] text-muted-foreground">
                          {profile.relationship}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
              {profiles.length > 6 && !normalizedSearch && (
                <Link
                  href="/profiles"
                  className="block px-2.5 pt-1 text-[11px] text-muted-foreground hover:text-primary"
                >
                  查看全部 {profiles.length} 个人物档案 →
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Unified Recent Sessions */}
        <div>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold tracking-wide text-muted-foreground">
              最近对话（{filteredSessions.length}）
            </span>
          </div>

          {isLoadingSidebar || searching ? (
            <div className="space-y-2 px-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-secondary/70" />
              ))}
            </div>
          ) : filteredSessions.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-muted-foreground">
              {term ? "没有匹配的对话" : "生成第一条回复后，对话将自动保存"}
            </p>
          ) : (
            <div className="space-y-1">
              {filteredSessions.map((item) => {
                const isActive = activeSessionId === item.id;
                const displayTitle = getSessionDisplayTitle(item);
                const roleTag = item.roleBackground?.split("，")[0];
                return (
                  <div
                    key={item.id}
                    className={`group relative flex items-center gap-1 rounded-xl py-1.5 pl-2.5 pr-1 transition-colors ${
                      isActive
                        ? "bg-tone-indigo-soft text-tone-indigo"
                        : "text-foreground/90 hover:bg-secondary/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        if (!busy) navigate("/reply-chat/" + item.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="truncate text-xs font-medium">{displayTitle}</p>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {formatShortTime(item.updateTime || item.createTime)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        {roleTag && (
                          <span className="truncate max-w-20 rounded bg-card/80 px-1.5 py-0.5 border border-border/60">
                            {roleTag}
                          </span>
                        )}
                        {item.mode === "rewrite" && (
                          <span className="rounded bg-tone-coral-soft px-1.5 py-0.5 text-tone-coral">润色</span>
                        )}
                        <span>{item.turnCount || 0} 轮</span>
                      </div>
                    </button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground/80 transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 data-[state=open]:bg-card data-[state=open]:text-foreground"
                          aria-label="更多对话操作"
                        >
                          <MoreHorizontal className="size-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-36 rounded-xl border-border p-1">
                        <DropdownMenuItem
                          className="gap-2 rounded-lg text-[13px]"
                          onClick={() => {
                            setRenameTarget({ id: item.id, title: displayTitle });
                            setRenameDraft(displayTitle);
                          }}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                          重命名
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={busy}
                          className="gap-2 rounded-lg text-[13px] text-destructive focus:text-destructive"
                          onClick={() => setConfirmDelete(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                          删除对话
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {(term ? more : hasMore) && (
        <Button variant="ghost" disabled={moreBusy} onClick={loadMore}>
          {moreBusy ? "读取中…" : "加载更多对话"}
        </Button>
      )}
      {/* Bottom quick utility links */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-border/80 p-3">
        <Link
          href="/favorites"
          className="flex items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-card px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Bookmark className="size-3.5 text-tone-coral" />
          <span>话术库</span>
        </Link>
        <Link
          href="/reply-chat-history"
          className="flex items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-card px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <HistoryIcon className="size-3.5 text-primary" />
          <span>历史归档</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="workspace min-h-screen warm-canvas flex flex-col">
      <AppNav activePage="app" />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 md:pb-6">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex lg:w-[276px] lg:shrink-0 lg:flex-col border-r border-border/80 bg-card/75 backdrop-blur-sm">
          <div className="sticky top-[61px] h-[calc(100vh-61px)]">{renderSidebar(false)}</div>
        </aside>

        {/* Mobile Left Drawer */}
        <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
          <SheetContent
            side="left"
            hideClose
            className="h-auto w-[86vw] max-w-[320px] gap-0 p-0 bg-card pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          >
            {renderSidebar(true)}
          </SheetContent>
        </Sheet>

        {/* Main Copilot Canvas */}
        <main className="min-w-0 flex-1 px-3 pt-2.5 pb-[calc(var(--tab-height,52px)+74px)] sm:px-6 md:pt-4 md:pb-6 lg:px-8 lg:py-6">
          {/* Mobile PWA Add-to-Home-Screen Banner (compact single-line) */}
          {showPwaBanner && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-primary/20 bg-card/95 px-2.5 py-1.5 shadow-xs lg:hidden">
              <BrandMark className="size-6 shrink-0 rounded-md" />
              <p className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                添加到桌面，像 App 一样秒开
              </p>
              <button
                type="button"
                onClick={() => void triggerPwaInstall()}
                className="inline-flex h-6 shrink-0 items-center justify-center rounded-full bg-primary px-2.5 text-[11px] font-medium text-primary-foreground"
              >
                添加
              </button>
              <button
                type="button"
                onClick={dismissPwaBanner}
                aria-label="暂时关闭桌面添加提示"
                className="-mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          {/* Top Context Header Bar */}
          <div className="mb-2 sm:mb-4 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="打开历史对话与人物侧栏"
                className="inline-flex h-8.5 sm:h-9 shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary active:scale-[0.97] lg:hidden"
              >
                <PanelLeft className="size-3.5 sm:size-4 text-primary" />
                <span>历史</span>
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <h1 className="truncate text-sm sm:text-lg font-semibold tracking-tight text-foreground">
                    {activeSession ? getSessionDisplayTitle(activeSession) : "高情商回复"}
                  </h1>
                  {activeSession && (
                    <button
                      type="button"
                      onClick={() => {
                        const t = getSessionDisplayTitle(activeSession);
                        setRenameTarget({ id: activeSession.id, title: t });
                        setRenameDraft(t);
                      }}
                      title="重命名对话"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  )}
                </div>
                <p className="hidden sm:block truncate text-xs text-muted-foreground">
                  {selectedProfile
                    ? `已关联「${selectedProfile.name}」${
                        selectedProfile.relationship ? ` · ${selectedProfile.relationship}` : ""
                      }`
                    : "拆解潜台词 · 记住上下文 · 润色高情商回复"}
                </p>
              </div>
            </div>

            {activeSession && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => startNewChat()}
                className="h-8.5 sm:h-9 shrink-0 gap-1 rounded-xl border-border bg-card px-2.5 text-xs font-medium text-foreground/85 shadow-none hover:bg-secondary active:scale-[0.97]"
              >
                <Plus className="size-3.5 text-primary" />
                <span>新对话</span>
              </Button>
            )}
          </div>

          {isLoadingSession || !ready ? (
            <div className="py-12">
              <ReplySkeletonList subtitle="正在加载这段沟通上下文…" />
            </div>
          ) : (
            <>
              <div ref={mobileTabsAnchorRef} className="xl:hidden" aria-hidden="true" />
              {/* Unified Mobile Compact Top Underline Tabs: 帮回消息 | 润色草稿 | 对话脉络 */}
              <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] md:top-[calc(3.75rem+env(safe-area-inset-top))] z-20 -mx-3 mb-2.5 border-b border-border/80 bg-background px-3 sm:-mx-6 sm:px-6 xl:hidden">
                <div
                  role="tablist"
                  aria-label="对话页面视图切换"
                  className="flex items-center gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveMobileTab === "compose" && mode === "reply"}
                    onClick={() => switchMobileTab("compose", "reply")}
                    className={`relative flex h-10 flex-1 items-center justify-center gap-1 text-[13px] outline-none focus-visible:text-primary transition-colors active:bg-secondary/50 ${
                      effectiveMobileTab === "compose" && mode === "reply"
                        ? "font-semibold text-primary"
                        : "font-medium text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>帮回消息</span>
                    {isGenerating && mode === "reply" ? (
                      <span className="size-1.5 rounded-full bg-primary animate-pulse" />
                    ) : suggestions.length > 0 && phase === "reply" ? (
                      <span className="rounded-full bg-tone-indigo-soft px-1.5 py-0.2 text-[10px] leading-tight font-semibold text-tone-indigo">
                        {suggestions.length}
                      </span>
                    ) : null}
                    {effectiveMobileTab === "compose" && mode === "reply" && (
                      <span className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-primary" />
                    )}
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveMobileTab === "compose" && mode === "rewrite"}
                    onClick={() => switchMobileTab("compose", "rewrite")}
                    className={`relative flex h-10 flex-1 items-center justify-center gap-1 text-[13px] outline-none focus-visible:text-primary transition-colors active:bg-secondary/50 ${
                      effectiveMobileTab === "compose" && mode === "rewrite"
                        ? "font-semibold text-primary"
                        : "font-medium text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>润色草稿</span>
                    {isGenerating && mode === "rewrite" ? (
                      <span className="size-1.5 rounded-full bg-primary animate-pulse" />
                    ) : suggestions.length > 0 && phase === "rewrite" ? (
                      <span className="rounded-full bg-tone-indigo-soft px-1.5 py-0.2 text-[10px] leading-tight font-semibold text-tone-indigo">
                        {suggestions.length}
                      </span>
                    ) : null}
                    {effectiveMobileTab === "compose" && mode === "rewrite" && (
                      <span className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-primary" />
                    )}
                  </button>

                  {messages.length > 0 && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveMobileTab === "timeline"}
                      onClick={() => switchMobileTab("timeline")}
                      className={`relative flex h-10 flex-1 items-center justify-center gap-1 text-[13px] outline-none focus-visible:text-primary transition-colors active:bg-secondary/50 ${
                        effectiveMobileTab === "timeline"
                          ? "font-semibold text-primary"
                          : "font-medium text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>对话脉络</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] leading-tight tabular-nums ${
                          effectiveMobileTab === "timeline"
                            ? "bg-tone-indigo-soft font-semibold text-tone-indigo"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {messages.length}
                      </span>
                      {effectiveMobileTab === "timeline" && (
                        <span className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-primary" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid min-h-[calc(100dvh-5.25rem)] content-start grid-cols-1 gap-3 xl:min-h-0 xl:grid-cols-12 xl:items-start xl:gap-5">
              {/* Left Column: Context & Dual-Mode Composer */}
              <section
                className={`xl:col-span-5 xl:sticky xl:top-[76px] space-y-3 ${
                  effectiveMobileTab === "timeline" ? "hidden xl:block" : ""
                }`}
              >
                <fieldset disabled={busy} className="min-w-0 warm-card p-3 sm:p-5 space-y-2.5 sm:space-y-4">
                  {/* Dual Mode Switcher (Desktop only — mobile uses unified top tabs) */}
                  <div className="hidden xl:grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-secondary/55 p-1">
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

                  {selectedProfile && (
                    <MemoryPanel
                      key={selectedProfile.id}
                      profile={selectedProfile.id}
                      variant="compact"
                      source={transcript(messages)}
                      externalMemories={memories}
                      onChange={setMemories}
                    />
                  )}
                  {/* Role / Relationship Selection (compact 1-line chip in existing chat, horizontal scroll on mobile) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <label className="text-xs font-medium text-foreground/85 shrink-0">沟通对象</label>
                        {!selectedProfile && messages.length > 0 && !rolePickerOpen && (
                          <span className="inline-flex items-center rounded-full border border-primary/30 bg-tone-indigo-soft px-2 py-0.5 text-[11px] font-medium text-tone-indigo">
                            {roleBackground || "日常聊天对象"}
                          </span>
                        )}
                      </div>
                      {selectedProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (activeSessionId) startNewChat();
                            else {
                              setSelectedProfile(null);
                              setRoleBackground("");
                              setMemories([]);
                              setOpponentMessage("");
                              setDraftReply("");
                              setUserIntent("");
                              hydrate();
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2 py-0.5 text-[11px] font-medium text-tone-indigo hover:bg-tone-indigo-soft-hover"
                        >
                          <span>档案：{selectedProfile.name}</span>
                          <X className="size-3" />
                        </button>
                      ) : messages.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setRolePickerOpen((v) => !v)}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          {rolePickerOpen ? "收起" : "切换"}
                        </button>
                      ) : null}
                    </div>

                    {!selectedProfile && (messages.length === 0 || rolePickerOpen) && (
                      <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-0.5">
                        {PRESET_ROLES.map((role) => {
                          const active = roleBackground === role;
                          return (
                            <button
                              key={role}
                              type="button"
                              onClick={() => {
                                setRoleBackground(role);
                                saveReplyPrefs({ role });
                                if (messages.length > 0) setRolePickerOpen(false);
                              }}
                              className={`shrink-0 rounded-full border px-3 py-1.5 sm:py-1 text-xs transition-colors active:scale-[0.97] ${
                                active
                                  ? "border-primary/40 bg-tone-indigo-soft font-medium text-tone-indigo"
                                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                              }`}
                            >
                              {role}
                            </button>
                          );
                        })}

                        {roleBackground &&
                          !PRESET_ROLES.includes(roleBackground) &&
                          !isCustomRoleOpen && (
                            <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-primary/40 bg-tone-indigo-soft px-2.5 py-0.5 text-xs font-medium text-tone-indigo">
                              <span>{roleBackground}</span>
                              <button
                                type="button"
                                onClick={() => setRoleBackground("")}
                                aria-label="清除自定义对象"
                              >
                                <X className="size-3" />
                              </button>
                            </span>
                          )}

                        {isCustomRoleOpen ? (
                          <div className="shrink-0 flex items-center gap-1">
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
                              className="h-9 sm:h-7 w-36 rounded-full border-border bg-card px-3 text-xs shadow-none"
                            />
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleApplyCustomRole}
                              className="h-9 sm:h-7 rounded-full px-3 text-xs sm:text-[11px]"
                            >
                              确定
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsCustomRoleOpen(true)}
                            className="shrink-0 inline-flex items-center gap-0.5 rounded-full border border-dashed border-border px-3 py-1.5 sm:py-1 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground active:scale-[0.97]"
                          >
                            <Plus className="size-3" />
                            <span>自定义</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Mode-specific Inputs */}
                  {mode === "reply" ? (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="copilot-opponent-msg"
                            className="text-xs font-medium text-foreground/85"
                          >
                            {messages.length > 0 ? "对方最新回复" : "对方发来的消息"}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*"
                              multiple
                              hidden
                              onChange={(e) => {
                                chooseImages(Array.from(e.target.files || []));
                                e.target.value = "";
                              }}
                            />
                            <button
                              type="button"
                              onClick={handleScreenshotClick}
                              className="inline-flex items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft/75 px-2.5 py-1.5 text-xs font-medium text-tone-indigo transition-colors hover:bg-tone-indigo-soft-hover active:scale-[0.97]"
                            >
                              <IconScreenshot className="size-3.5" />
                              <span>传截图</span>
                              {!canUseImageModels && freeVisionTrialRemaining > 0 && (
                                <span className="rounded-full bg-primary px-1.5 py-0.2 text-[10px] text-primary-foreground">
                                  {emailVerified ? `赠 ${freeVisionTrialRemaining} 次` : `领 ${freeVisionTrialRemaining} 次`}
                                </span>
                              )}
                              {!canUseScreenshot && !needsEmailForVisionTrial && (
                                <span className="rounded-full bg-tone-amber-soft px-1.5 py-0.2 text-[10px] text-tone-amber border border-tone-amber-border">
                                  Lite
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  selectedProfile
                                    ? `/roleplay?profileId=${selectedProfile.id}`
                                    : "/roleplay",
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft/75 px-2.5 py-1.5 text-xs font-medium text-tone-purple transition-colors hover:bg-tone-purple-soft active:scale-[0.97]"
                            >
                              <Swords className="size-3.5" />
                              <span className="hidden sm:inline">模拟对练</span>
                              <span className="sm:hidden">对练</span>
                            </button>
                          </div>
                        </div>

                        <VoiceTextareaShell
                          label="语音输入对方消息"
                          disabled={busy}
                          onTranscript={(t) =>
                            setOpponentMessage((prev) => appendVoiceText(prev, t, 5000, "\n"))
                          }
                        >
                          <Textarea
                            id="copilot-opponent-msg"
                            value={opponentMessage}
                            onChange={(e) => setOpponentMessage(e.target.value)}
                            onPaste={handlePasteImage}
                            onKeyDown={(e) => {
                              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                e.preventDefault();
                                handleGenerate();
                              }
                            }}
                            rows={3}
                            placeholder={
                              messages.length > 0
                                ? "粘贴对方刚回的话，或点右下角麦克风口述…"
                                : "粘贴对方消息、传截图，或点麦克风口述…"
                            }
                            className="resize-none rounded-xl border-border bg-secondary/35 pb-10 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                          />
                        </VoiceTextareaShell>

                        {recalledPhrases.length > 0 && (
                          <div className="rounded-xl border border-tone-sage-border bg-tone-sage-soft/45 px-3 py-2">
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1 font-semibold text-tone-sage">
                                <Bookmark className="size-3" />
                                个人话术库召回 · 0 点直接复用
                              </span>
                              <Link
                                href="/favorites"
                                className="text-[11px] text-muted-foreground hover:text-foreground"
                              >
                                管理话术库
                              </Link>
                            </div>
                            <div className="space-y-1.5">
                              {recalledPhrases.map(({ phrase, matchReason }) => (
                                <div
                                  key={phrase.id}
                                  className="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-card/90 px-2.5 py-1.5"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="line-clamp-2 text-xs leading-5 text-foreground">
                                      {phrase.content}
                                    </p>
                                    <span className="text-[10.5px] text-muted-foreground">
                                      {matchReason}
                                      {phrase.sceneTag ? ` · ${phrase.sceneTag}` : ""}
                                    </span>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await navigator.clipboard.writeText(phrase.content);
                                          toast.success("已复制收藏话术（0 点消耗）");
                                        } catch {
                                          toast.error("复制失败");
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md border border-tone-sage-border bg-tone-sage-soft/70 px-2 py-1 text-[11px] font-medium text-tone-sage hover:bg-tone-sage-soft"
                                    >
                                      <Copy className="size-3" />
                                      复制
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMode("rewrite");
                                        setDraftReply(phrase.content);
                                        toast.success("已填入草稿润色框，可微调后再发");
                                      }}
                                      className="inline-flex items-center rounded-md border border-border bg-secondary/60 px-2 py-1 text-[11px] font-medium text-foreground/80 hover:bg-secondary"
                                    >
                                      微调
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 我的真实想法：常驻显示，不折叠 */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="copilot-intent"
                            className="text-xs font-medium text-foreground/85"
                          >
                            我的真实想法
                          </label>
                          <span className="text-[11px] text-muted-foreground">
                            选填
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Input
                            id="copilot-intent"
                            value={userIntent}
                            onChange={(e) => setUserIntent(e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                e.preventDefault();
                                handleGenerate();
                              }
                            }}
                            placeholder="如：婉拒不尴尬 / 先安抚情绪…"
                            className="h-10 sm:h-9 flex-1 rounded-xl border-border bg-secondary/35 text-xs shadow-none focus-visible:bg-card"
                          />
                          <VoiceInputButton
                            variant="icon"
                            label="语音说想法"
                            disabled={busy}
                            onTranscript={(t) =>
                              setUserIntent((prev) => (prev.trim() ? `${prev.trim()}，${t}` : t).slice(0, 600))
                            }
                          />
                        </div>
                        <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-0.5">
                          {QUICK_INTENTS.map((intent) => (
                            <button
                              key={intent}
                              type="button"
                              onClick={() => setUserIntent((prev) => (prev === intent ? "" : intent))}
                              className={`shrink-0 rounded-full border px-2.5 py-1.5 sm:py-1 text-xs sm:text-[11px] transition-colors active:scale-[0.97] ${
                                userIntent === intent
                                  ? "border-tone-coral-border bg-tone-coral-soft font-medium text-tone-coral"
                                  : "border-border/80 bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
                              }`}
                            >
                              {intent}
                            </button>
                          ))}
                        </div>
                      </div>

                      {settingsToggle}
                    </>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="copilot-draft-reply"
                            className="text-xs font-medium text-foreground/85"
                          >
                            想润色的草稿
                          </label>
                          {draftReply.trim() ? (
                            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="tabular-nums">{draftReply.length} 字</span>
                              <button
                                type="button"
                                onClick={() => setDraftReply("")}
                                className="font-medium text-muted-foreground transition-colors hover:text-foreground"
                              >
                                清空
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setDraftReply(
                                  "这周手上活已经排满了，我实在接不了这个，要不你找别人吧",
                                );
                                document.getElementById("copilot-draft-reply")?.focus();
                              }}
                              className="inline-flex items-center rounded-full border border-tone-indigo-border bg-tone-indigo-soft/75 px-2.5 py-0.5 text-[11px] font-medium text-tone-indigo transition-colors hover:bg-tone-indigo-soft-hover"
                            >
                              试个示例
                            </button>
                          )}
                        </div>
                        <VoiceTextareaShell
                          label="语音说草稿"
                          disabled={busy}
                          onTranscript={(t) =>
                            setDraftReply((prev) => (prev.trim() ? `${prev.trim()} ${t}` : t))
                          }
                        >
                          <Textarea
                            id="copilot-draft-reply"
                            value={draftReply}
                            onChange={(e) => setDraftReply(e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                e.preventDefault();
                                handleGenerate();
                              }
                            }}
                            rows={3}
                            placeholder="写下原本想发的大白话，或点右下角麦克风口述…"
                            className="resize-none rounded-xl border-border bg-secondary/35 pb-10 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                          />
                        </VoiceTextareaShell>

                        {recalledPhrases.length > 0 && (
                          <div className="rounded-xl border border-tone-sage-border bg-tone-sage-soft/45 px-3 py-2">
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1 font-semibold text-tone-sage">
                                <Bookmark className="size-3" />
                                个人话术库召回 · 0 点直接复用
                              </span>
                              <Link
                                href="/favorites"
                                className="text-[11px] text-muted-foreground hover:text-foreground"
                              >
                                管理话术库
                              </Link>
                            </div>
                            <div className="space-y-1.5">
                              {recalledPhrases.map(({ phrase, matchReason }) => (
                                <div
                                  key={phrase.id}
                                  className="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-card/90 px-2.5 py-1.5"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="line-clamp-2 text-xs leading-5 text-foreground">
                                      {phrase.content}
                                    </p>
                                    <span className="text-[10.5px] text-muted-foreground">
                                      {matchReason}
                                      {phrase.sceneTag ? ` · ${phrase.sceneTag}` : ""}
                                    </span>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await navigator.clipboard.writeText(phrase.content);
                                          toast.success("已复制收藏话术（0 点消耗）");
                                        } catch {
                                          toast.error("复制失败");
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md border border-tone-sage-border bg-tone-sage-soft/70 px-2 py-1 text-[11px] font-medium text-tone-sage hover:bg-tone-sage-soft"
                                    >
                                      <Copy className="size-3" />
                                      复制
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMode("rewrite");
                                        setDraftReply(phrase.content);
                                        toast.success("已填入草稿润色框，可微调后再发");
                                      }}
                                      className="inline-flex items-center rounded-md border border-border bg-secondary/60 px-2 py-1 text-[11px] font-medium text-foreground/80 hover:bg-secondary"
                                    >
                                      微调
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground/85">润色方向</span>
                          <span className="text-[11px] text-muted-foreground">
                            {rewriteGoals.length > 0
                              ? `已选 ${rewriteGoals.length} 项 · 可多选`
                              : "未选则自动匹配"}
                          </span>
                        </div>
                        <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-0.5">
                          {REWRITE_GOALS.map((goal) => {
                            const active = rewriteGoals.includes(goal);
                            return (
                              <button
                                key={goal}
                                type="button"
                                aria-pressed={active}
                                onClick={() => toggleRewriteGoal(goal)}
                                className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 sm:py-1 text-xs sm:text-[11px] transition-colors active:scale-[0.97] ${
                                  active
                                    ? "border-tone-coral-border bg-tone-coral-soft font-medium text-tone-coral"
                                    : "border-border/80 bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                }`}
                              >
                                {active && <Check className="size-3 shrink-0" />}
                                <span>{goal}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {rewriteContextOpen || opponentMessage.trim() ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="copilot-rewrite-context"
                              className="text-xs font-medium text-foreground/85"
                            >
                              对方刚才说了什么
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setOpponentMessage("");
                                setRewriteContextOpen(false);
                              }}
                              className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                            >
                              {opponentMessage.trim() ? "清除" : "收起"}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Input
                              id="copilot-rewrite-context"
                              value={opponentMessage}
                              onChange={(e) => setOpponentMessage(e.target.value)}
                              placeholder="补充对方原话，润色会更贴合语境…"
                              className="h-10 sm:h-9 flex-1 rounded-xl border-border bg-secondary/35 text-xs shadow-none focus-visible:bg-card"
                            />
                            <VoiceInputButton
                              variant="icon"
                              label="语音输入对方原话"
                              disabled={busy}
                              onTranscript={(t) =>
                                setOpponentMessage((prev) => appendVoiceText(prev, t, 5000))
                              }
                            />
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRewriteContextOpen(true)}
                          className="inline-flex items-center gap-1 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
                        >
                          <Plus className="size-3 text-primary" />
                          <span>补充对方刚才说了什么（选填）</span>
                        </button>
                      )}
                    </>
                  )}

                  {mode === "rewrite" && settingsToggle}
                  {extra && (
                    <>
                      <AssistantTools
                        user={uid}
                        draft={draftReply}
                        onStyle={setStyle}
                        onScenario={(role, intent) => {
                          setMode("reply");
                          if (!selectedProfile && !activeSessionId) setRoleBackground(role);
                          setUserIntent(intent);
                        }}
                        onUse={(text) => {
                          setMode("rewrite");
                          setDraftReply(text);
                        }}
                      />
                      {/* TalkType Personalization Strip */}
                      {talkTypeProfile ? (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-secondary/45 px-3 py-2.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                              <Compass className="size-3.5 shrink-0 text-primary" />
                              <span className="truncate">
                                按我的 TalkType 风格生成 · {talkTypeProfile.personaName}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {useTalkType
                                ? `自动贴合你的表达优势，规避「${talkTypeProfile.primaryBlindSpot}」`
                                : "已关闭个性化风格注入"}
                            </p>
                          </div>
                          <Switch
                            checked={useTalkType}
                            onCheckedChange={handleToggleTalkType}
                            aria-label="按我的 TalkType 风格生成"
                          />
                        </div>
                      ) : (
                        <Link
                          href="/talktype"
                          className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-border/90 bg-secondary/30 px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                        >
                          <span className="flex items-center gap-1.5">
                            <Compass className="size-3.5 text-primary" />
                            <span>测一下 TalkType 沟通人格，让建议更像你本人</span>
                          </span>
                          <span className="shrink-0 font-medium text-primary">去测试 →</span>
                        </Link>
                      )}

                      {/* Model + Generate Button */}

                      <ModelSelector
                        value={modelPreference}
                        onChange={setModelPreference}
                        disabled={busy}
                        onLockedSelect={(requiredTier) =>
                          openUpgrade(requiredTier === "pro" ? "model_pro" : "model_lite")
                        }
                        onRequireEmailVerify={() => openEmailVerify("model_selector", "select_pro")}
                      />
                    </>
                  )}
                </fieldset>
                <div className="compose-action">
                  {isGenerating || isRegenerating ? (
                    <Button className="w-full h-11" onClick={() => request.current?.abort()}>
                      {loadingStage} · 停止等待
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={handleGenerate}
                      disabled={busy || isQuotaLoading || activeSession?.status === "completed"}
                      className="h-10 w-full gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-none hover:bg-primary/90"
                    >
                      <>
                        <IconCompose className="size-4" />
                        <span>
                          {failed ? "重试" : mode === "rewrite" ? "润色草稿" : "生成回复"} ·{" "}
                          {isUsingFreeProTrial
                            ? `PRO 免费体验（剩 ${freeProTrialRemaining} 次）`
                            : isUnlimited
                              ? "不限量"
                              : selectedModelCost + " 点"}
                        </span>
                        <span className="ml-1 hidden text-[11px] opacity-75 sm:inline">⌘↵</span>
                      </>
                    </Button>
                  )}
                </div>
              </section>

              {/* Right Column: Timeline + Insight + Suggestions */}
              <section className="xl:col-span-7 flex flex-col gap-3 min-w-0">
                {activeSession && activeSession.turnCount >= (activeSession.warnTurnCount || 85) && (
                  <div className="warm-card p-4 text-sm space-y-2">
                    <p>
                      本段已用 {activeSession.turnCount} / {activeSession.maxTurnCount}{" "}
                      轮，可提取最近对话摘要后继续。
                    </p>
                    <Button disabled={busy} onClick={continueSummary}>
                      {summaryBusy ? "整理中…" : "带摘要开启新对话 · 1 点"}
                    </Button>
                  </div>
                )}
                {/* Conversation Timeline (when active session has messages) */}
                {messages.length > 0 && (
                  <div
                    className={`warm-card p-4 sm:p-5 ${
                      effectiveMobileTab === "timeline" ? "block" : "hidden xl:block"
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <h2 className="shrink-0 whitespace-nowrap text-[13px] font-semibold tracking-wide text-foreground/90">
                          对话脉络
                        </h2>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-secondary px-2 py-0.5 text-[12px] leading-none tabular-nums text-muted-foreground">
                          {messages.length}条 · {activeSession?.turnCount || 1}轮
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={busy || activeSession?.status === "completed"}
                          onClick={() => setManualLogOpen(true)}
                          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-primary/25 bg-primary/[0.06] px-2 text-[12px] font-medium text-primary transition-colors hover:bg-primary/12 disabled:opacity-40"
                        >
                          <MessageSquarePlus className="size-3.5 shrink-0" />
                          <span>补录消息</span>
                        </button>
                        {messages.length > 4 && (
                          <button
                            type="button"
                            onClick={() => setTimelineExpanded((v) => !v)}
                            className="hidden xl:inline-flex h-7 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-2 text-[12px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                          >
                            {timelineExpanded ? (
                              <>
                                <span>收起</span>
                                <ChevronUp className="size-3.5 shrink-0" />
                              </>
                            ) : (
                              <>
                                <span>展开</span>
                                <ChevronDown className="size-3.5 shrink-0" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2.5 pr-1 xl:max-h-[280px] xl:overflow-y-auto">
                      {!timelineExpanded && messages.length > 4 && (
                        <button
                          type="button"
                          onClick={() => setTimelineExpanded(true)}
                          className="hidden xl:flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                        >
                          <span>展开更早的 {messages.length - 4} 条记录</span>
                          <ChevronDown className="size-3.5" />
                        </button>
                      )}
                      {(effectiveMobileTab === "timeline" ? messages : visibleMessages).map((msg) => {
                        const isUser = msg.role === "user";
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                          >
                            <span className="mb-1 px-1 text-[10px] text-muted-foreground">
                              {msg.role === "draft"
                                ? "我的草稿 · 未发送"
                                : isUser
                                  ? msg.source === "manual_log"
                                    ? "我（手动补录）"
                                    : "我已发出"
                                  : msg.source === "manual_log"
                                    ? "对方（手动补录）"
                                    : "对方说"}
                            </span>
                            <div
                              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                                isUser
                                  ? "rounded-tr-sm bg-tone-indigo-soft text-tone-indigo border border-tone-indigo-border"
                                  : "rounded-tl-sm bg-secondary/75 text-foreground border border-border/70"
                              }`}
                            >
                              {msg.content}
                            </div>
                          </div>
                        );
                      })}
                      <div ref={timelineEndRef} />
                    </div>

                    {/* Mobile quick action back to 帮回消息 */}
                    <div className="mt-4 border-t border-border/75 pt-3 xl:hidden">
                      <Button
                        type="button"
                        onClick={() => {
                          switchMobileTab("compose");
                          window.setTimeout(() => {
                            document.getElementById("copilot-opponent-msg")?.focus();
                          }, 60);
                        }}
                        className="h-10 w-full gap-1.5 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-none hover:bg-primary/90"
                      >
                        <IconCompose className="size-4" />
                        <span>继续帮回消息</span>
                      </Button>
                    </div>
                  </div>
                )}

                <div
                  className={
                    effectiveMobileTab === "timeline" ? "hidden xl:block space-y-4" : "space-y-4"
                  }
                >
                <div ref={resultsSectionRef} className="scroll-mt-[98px]" />
                {/* Generating / Regenerating Skeleton or Live Stream Preview */}
                {(isGenerating || isRegenerating) && (
                  streamingInsight || streamingSuggestions.length > 0 ? (
                    <StreamingReplyDeck
                      insight={streamingInsight}
                      items={streamingSuggestions}
                      mode={isRegenerating ? phase : mode}
                      stage={loadingStage}
                      onCopy={async (content) => {
                        await navigator.clipboard.writeText(content);
                        toast.success("已复制");
                      }}
                    />
                  ) : (
                    <ReplySkeletonList
                      subtitle={
                        loadingStage ||
                        (mode === "rewrite"
                          ? "正在诊断原草稿语气风险，准备 5 种得体版本…"
                          : "正在拆解对方潜台词，准备 5 种表达角度…")
                      }
                    />
                  )
                )}

                {/* Rewrite Original Draft Card */}
                {phase === "rewrite" && lastDraft && !isGenerating && !isRegenerating && (
                  <div className="rounded-2xl border border-border/80 bg-secondary/45 px-4 py-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground ring-1 ring-border/70">
                        润色原稿
                      </span>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                        onClick={() => {
                          setMode("rewrite");
                          setDraftReply(lastDraft);
                          document.getElementById("copilot-draft-reply")?.focus();
                        }}
                      >
                        <Pencil className="size-3" />
                        <span>回填修改</span>
                      </button>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground/85 whitespace-pre-wrap break-words">
                      {lastDraft}
                    </p>
                  </div>
                )}
                {!isGenerating && !isRegenerating && latestInsight && (
                  <SubtextInsightCard
                    insight={latestInsight}
                    mode={phase}
                    onContinueBranch={handleContinueFromBranch}
                  />
                )}
                {!isGenerating &&
                  !isRegenerating &&
                  activeSessionId &&
                  !selectedProfile &&
                  messages.length >= 2 &&
                  !dismissedConvertSessionIds.has(activeSessionId) && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-tone-indigo-border bg-tone-indigo-soft/55 px-4 py-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-xl bg-card text-tone-indigo shadow-xs ring-1 ring-tone-indigo-border">
                          <UserPlus className="size-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground">
                            把 TA 存为专属人物档案，后续自动记住 TA 的性格与雷区
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            AI 将自动从本段多轮对话提炼人物特征与关系记忆，0 点免费建档并关联当前会话
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setConvertProfileOpen(true)}
                          className="h-8 rounded-xl bg-primary px-3 text-xs text-primary-foreground"
                        >
                          <Sparkles className="mr-1 size-3.5" />
                          AI 一键建档
                        </Button>
                        <button
                          type="button"
                          aria-label="暂不需要"
                          onClick={() =>
                            setDismissedConvertSessionIds((prev) =>
                              new Set(prev).add(activeSessionId),
                            )
                          }
                          className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-card/80 hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                {!isGenerating &&
                  !isRegenerating &&
                  selectedProfile &&
                  latestInsight?.memoryContent &&
                  (() => {
                    const candidateText = latestInsight.memoryContent.trim();
                    const candidateKey = `${selectedProfile.id}|${candidateText}`;
                    const alreadyExists = memories.some(
                      (m) => m.content.trim().toLowerCase() === candidateText.toLowerCase(),
                    );
                    if (!candidateText || alreadyExists || dismissedMemoryKeys.has(candidateKey)) {
                      return null;
                    }
                    return (
                      <MemoryCandidateBanner
                        profileId={selectedProfile.id}
                        profileName={selectedProfile.name}
                        category={latestInsight.memoryCategory}
                        content={candidateText}
                        onSaved={(rows) => {
                          setMemories(rows);
                          setDismissedMemoryKeys((prev) => new Set(prev).add(candidateKey));
                        }}
                        onDismiss={() =>
                          setDismissedMemoryKeys((prev) => new Set(prev).add(candidateKey))
                        }
                      />
                    );
                  })()}

                {/* Suggestions List */}
                {!isGenerating && !isRegenerating && suggestions.length > 0 && (
                  <div className="space-y-3 scroll-mt-24" ref={supplementSectionRef}>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">
                          {phase === "rewrite" ? "润色结果" : "回复建议"}
                        </h2>
                        <span className="hidden sm:inline text-[11px] text-muted-foreground">
                          数字键 1–5 快捷复制
                        </span>
                      </div>
                      {activeSessionId &&
                        activeSession?.status !== "completed" &&
                        !suggestions.some((s) => s.isAdopted) && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-expanded={showSupplementComposer}
                              onClick={() => setShowSupplementComposer((open) => !open)}
                              disabled={busy}
                              className={`h-8 gap-1.5 rounded-lg border text-xs font-medium shadow-none transition-colors ${
                                showSupplementComposer
                                  ? "border-primary/45 bg-tone-indigo-soft text-primary hover:bg-tone-indigo-soft-hover dark:bg-primary/15"
                                  : "border-tone-indigo-border bg-tone-indigo-soft/45 text-primary hover:bg-tone-indigo-soft/70 dark:border-primary/30 dark:bg-primary/10"
                              }`}
                            >
                              <IconSupplement className="size-3.5" />
                              <span>{showSupplementComposer ? "收起补充" : "补充想法重写"}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleRegenerate()}
                              disabled={busy}
                              className="h-8 gap-1.5 rounded-lg border-border bg-card text-xs font-medium shadow-none hover:bg-secondary"
                            >
                              <RefreshCw className={`size-3.5 ${isRegenerating ? "animate-spin" : ""}`} />
                              <span>
                                {isRegenerating ? (
                                  "生成中..."
                                ) : isUsingFreeProTrial ? (
                                  <>
                                    <span className="sm:hidden">换一批 · PRO免费({freeProTrialRemaining})</span>
                                    <span className="hidden sm:inline">
                                      换一批 · PRO 免费体验（剩 {freeProTrialRemaining} 次）
                                    </span>
                                  </>
                                ) : (
                                  "换一批 · " + (isUnlimited ? "不限量" : selectedModelCost + " 点")
                                )}
                              </span>
                            </Button>
                          </div>
                        )}
                    </div>

                    {/* 觉得不太妥？置顶可展开的补充想法重写区（支持语音输入） */}
                    {activeSessionId &&
                      activeSession?.status !== "completed" &&
                      !suggestions.some((s) => s.isAdopted) &&
                      showSupplementComposer && (
                        <div className="rounded-2xl border border-tone-indigo-border bg-gradient-to-b from-tone-indigo-soft/45 to-card p-3.5 sm:p-4 shadow-xs dark:border-primary/25 dark:from-primary/[0.07] dark:to-card">
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex size-7 sm:size-8 shrink-0 items-center justify-center rounded-xl bg-tone-indigo-soft text-primary dark:bg-primary/15">
                              <IconSupplement className="size-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-[13px] font-semibold text-foreground">
                                觉得回复不太妥？补充你的想法
                              </h3>
                              <p className="text-[11px] text-muted-foreground">
                                可打字或语音口述，重写整批并保留上一批随时对比
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {QUICK_SUPPLEMENTS.map((tip) => (
                              <button
                                key={tip}
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setSupplementInput((prev) =>
                                    prev.includes(tip)
                                      ? prev
                                      : (prev.trim() ? `${prev.trim()}，${tip}` : tip).slice(0, 400),
                                  )
                                }
                                className="rounded-full border border-border/85 bg-card px-2.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/35 hover:bg-tone-indigo-soft/60 hover:text-primary dark:hover:bg-primary/15"
                              >
                                + {tip}
                              </button>
                            ))}
                          </div>

                          <div className="mt-2.5 space-y-2.5">
                            <VoiceTextareaShell
                              label="语音补充想法"
                              disabled={busy}
                              onTranscript={(t) =>
                                setSupplementInput((prev) => appendVoiceText(prev, t, 400))
                              }
                            >
                              <Textarea
                                rows={2}
                                maxLength={400}
                                value={supplementInput}
                                onChange={(e) => setSupplementInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && supplementInput.trim()) {
                                    e.preventDefault();
                                    handleRegenerate(supplementInput);
                                  }
                                }}
                                placeholder="例如：太客气了，我们平时很熟，而且我想顺便提一句下周请他吃饭…"
                                className="resize-none rounded-xl border-border bg-card pb-11 text-sm leading-relaxed shadow-none focus-visible:ring-primary/30"
                              />
                            </VoiceTextareaShell>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-muted-foreground">
                                可打字或点右下角麦克风口述
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                disabled={busy || !supplementInput.trim()}
                                onClick={() => handleRegenerate(supplementInput)}
                                className="h-8.5 shrink-0 gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
                              >
                                <RefreshCw
                                  className={`size-3.5 ${isRegenerating ? "animate-spin" : ""}`}
                                />
                                <span>
                                  {isRegenerating
                                    ? "正在重写…"
                                    : isUsingFreeProTrial
                                      ? `按补充重写 · PRO 免费体验（剩 ${freeProTrialRemaining} 次）`
                                      : `按补充重写 · ${isUnlimited ? "不限量" : selectedModelCost + " 点"}`}
                                </span>
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                    {activeSessionId && copied && !copied.isAdopted && activeSession?.status !== "completed" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tone-indigo-border bg-accent/85 px-3 py-2 text-xs text-accent-foreground">
                        <span className="font-medium">已复制这句回复</span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => handleConfirmAdopt(copied, copied.content)}
                            className="h-8 rounded-lg px-2.5 text-xs"
                          >
                            记为已发送
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => handleOpenAdopt(copied)}
                            className="h-8 rounded-lg px-2.5 text-xs"
                          >
                            修改内容
                          </Button>
                          <button
                            type="button"
                            aria-label="关闭提示"
                            onClick={() => setCopied(null)}
                            className="inline-flex size-7 items-center justify-center rounded-lg text-accent-foreground/75 transition-colors hover:bg-card/60 hover:text-accent-foreground"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                    {batches.length > 0 && (
                      <div className="flex justify-between items-center text-sm">
                        <Button
                          variant="ghost"
                          disabled={!batch || busy}
                          onClick={() => switchBatch(batch - 1)}
                        >
                          ← 上一批
                        </Button>
                        第 {batch + 1} 批
                        <Button
                          variant="ghost"
                          disabled={!batches[batch + 1] || busy}
                          onClick={() => switchBatch(batch + 1)}
                        >
                          下一批 →
                        </Button>
                      </div>
                    )}
                    <ReplyDeck key={suggestions[0].id} items={suggestions}>
                      {(suggestion, index) => (
                        <ReplySuggestionCard
                          key={suggestion.id}
                          suggestion={suggestion}
                          shortcutIndex={index + 1}
                          isTopPick={latestInsight?.topPickIndex === index}
                          topPickReason={latestInsight?.topPickReason}
                          onCopy={() => handleCopySuggestion(suggestion)}
                          original={originals[suggestion.id]}
                          onChangeVersion={changeVersion}
                          continueDisabled={busy || activeSession?.status === "completed"}
                          onRefine={handleRefineSuggestion}
                          onSavePhrase={handleSavePhrase}
                          isPhraseSaved={savedSuggestionIds.has(
                            suggestion.id + "|" + suggestion.content,
                          )}
                          onContinue={activeSessionId ? handleOpenAdopt : undefined}
                          continueLabel="记为已发送"
                        />
                      )}
                    </ReplyDeck>

                    {/* 同题 PRO 专家军师对比入口（非 PRO 结果时展示，支持 0 点体验或一键升级） */}
                    {activeSessionId &&
                      activeSession?.status !== "completed" &&
                      !suggestions.some((s) => s.isAdopted) &&
                      latestInsight?.analysisTier !== "pro" && (
                        <div className="rounded-2xl border border-tone-purple-border bg-gradient-to-r from-tone-purple-soft/55 via-card to-tone-indigo-soft/45 p-3.5 sm:p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-semibold text-tone-purple">
                                  <Crown className="size-3" />
                                  PRO 专家军师
                                </span>
                                <span className="text-xs font-semibold text-foreground">
                                  想看更深一层的局势拆解与应对预案？
                                </span>
                              </div>
                              <p className="text-xs leading-5 text-muted-foreground">
                                同题重拆并保留当前批次随时切换对比：新增「局势博弈筹码 + 3 步军师推演 + 本轮最稳首选 + 对方冷/暖反应预演」。
                              </p>
                            </div>
                            {tier === "pro" ? (
                              <Button
                                type="button"
                                size="sm"
                                disabled={busy}
                                onClick={() => void handleRegenerate(undefined, "doubao-seed-2.0-pro")}
                                className="h-9 shrink-0 gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90"
                              >
                                <Sparkles className="size-3.5" />
                                <span>PRO 军师同题重拆 · 8 点</span>
                              </Button>
                            ) : freeProTrialRemaining > 0 ? (
                              <Button
                                type="button"
                                size="sm"
                                disabled={busy}
                                onClick={() => {
                                  if (!emailVerified) {
                                    openEmailVerify("pro_compare", "pro_compare");
                                    return;
                                  }
                                  void handleRegenerate(undefined, "doubao-seed-2.0-pro");
                                }}
                                className="h-9 shrink-0 gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90"
                              >
                                <Sparkles className="size-3.5" />
                                <span>
                                  {emailVerified
                                    ? `免费 PRO 拆局对比（剩 ${freeProTrialRemaining} 次）`
                                    : `绑邮箱领 ${freeProTrialRemaining} 次 PRO 拆局`}
                                </span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => openUpgrade("model_pro")}
                                className="h-9 shrink-0 gap-1.5 rounded-xl border-tone-purple-border bg-card px-3.5 text-xs font-medium text-tone-purple shadow-none hover:bg-tone-purple-soft"
                              >
                                <Crown className="size-3.5" />
                                <span>解锁 PRO 专家军师</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      )}

                    {/* 底部轻量入口：看完 5 条仍不满意时一键展开顶部补充重写框 */}
                    {activeSessionId &&
                      activeSession?.status !== "completed" &&
                      !suggestions.some((s) => s.isAdopted) &&
                      !showSupplementComposer && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/45 px-3 py-2.5 dark:border-primary/25 dark:bg-primary/[0.06]">
                          <span className="text-xs text-muted-foreground">
                            这几条都不太合适？说说你的想法
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setShowSupplementComposer(true);
                              window.setTimeout(() => {
                                supplementSectionRef.current?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "start",
                                });
                              }, 40);
                            }}
                            className="h-7.5 shrink-0 gap-1 rounded-lg border-primary/35 bg-card px-2.5 text-xs font-medium text-primary shadow-none hover:bg-tone-indigo-soft"
                          >
                            <IconSupplement className="size-3.5" />
                            <span>补充想法重写</span>
                          </Button>
                        </div>
                      )}
                    <div ref={bottom} />
                  </div>
                )}

                {/* Empty Starter State */}
                {!isGenerating && suggestions.length === 0 && messages.length === 0 && (
                  <div className="warm-card p-6 sm:p-8 text-center space-y-5">
                    <div className="flex flex-col items-center gap-3">
                      <IllustrationEmptyReplies className="size-16" />
                      <div className="space-y-1">
                        <h2 className="text-[15px] font-semibold text-foreground sm:text-base">
                          把拿不准的话交给我，先看懂潜台词
                        </h2>
                        <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
                          支持「帮我回消息」与「帮我润色草稿」双模式，每一轮对话自动衔接上下文；点开单条卡片还可原地微调或存进个人话术库。
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 text-left">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        点击下方常见场景，一键体验高情商回复：
                      </p>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {STARTER_SCENARIOS.map((scenario) => (
                          <button
                            key={scenario.title}
                            type="button"
                            onClick={() => handleApplyStarter(scenario)}
                            className="group rounded-xl border border-border/90 bg-secondary/35 p-3 text-left transition-all hover:border-primary/40 hover:bg-card"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-medium text-tone-indigo">
                                {scenario.badge}
                              </span>
                              <span className="text-[10px] text-muted-foreground">{scenario.role}</span>
                            </div>
                            <p className="mt-2 text-xs font-semibold text-foreground group-hover:text-primary">
                              {scenario.title}
                            </p>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                              {scenario.draftReply || scenario.chatContent}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                </div>
              </section>
            </div>
            </>
          )}
        </main>
      </div>

      {/* Adopt & Record into Timeline Dialog */}
      <Dialog open={!!adoptTarget} onOpenChange={(open) => !open && setAdoptTarget(null)}>
        <DialogContent className="rounded-2xl border-border sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">采用并记入这段对话</DialogTitle>
            <DialogDescription className="text-xs">
              你可以先微调一两个字再确认；记入后下一轮对方回复时，AI 会结合你实际发出的这句话继续接力。
            </DialogDescription>
          </DialogHeader>
          <VoiceTextareaShell
            label="语音输入实际发出的回复"
            disabled={isAdopting}
            onTranscript={(t) => setAdoptDraft((prev) => appendVoiceText(prev, t))}
          >
            <Textarea
              value={adoptDraft}
              onChange={(e) => setAdoptDraft(e.target.value)}
              rows={4}
              className="rounded-xl border-border bg-secondary/35 pb-11 text-sm leading-relaxed"
            />
          </VoiceTextareaShell>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAdoptTarget(null)}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={isAdopting || !adoptDraft.trim()}
              onClick={() => handleConfirmAdopt(adoptTarget, adoptDraft)}
              className="rounded-xl bg-primary text-primary-foreground"
            >
              {isAdopting ? "记录中..." : "确认记入对话"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Message Logging Dialog */}
      <Dialog open={manualLogOpen} onOpenChange={setManualLogOpen}>
        <DialogContent className="rounded-2xl border-border sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">补录对话消息</DialogTitle>
            <DialogDescription className="text-xs">
              如果你在线下聊过几句，或者自己手打发了别的内容，补录进来即可让后续回复保持连贯。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-secondary/50 p-1">
              <button
                type="button"
                onClick={() => setManualLogRole("opponent")}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  manualLogRole === "opponent"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
              >
                对方说的话
              </button>
              <button
                type="button"
                onClick={() => setManualLogRole("user")}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  manualLogRole === "user"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
              >
                我自己发的话
              </button>
            </div>
            <VoiceTextareaShell
              label="语音补录对话内容"
              disabled={isAppendingLog}
              onTranscript={(t) => setManualLogContent((prev) => appendVoiceText(prev, t))}
            >
              <Textarea
                value={manualLogContent}
                onChange={(e) => setManualLogContent(e.target.value)}
                rows={4}
                placeholder={
                  manualLogRole === "opponent" ? "输入对方发来的消息内容…" : "输入你实际发出去的消息内容…"
                }
                className="rounded-xl border-border bg-secondary/35 pb-11 text-sm leading-relaxed"
              />
            </VoiceTextareaShell>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setManualLogOpen(false)}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={isAppendingLog || !manualLogContent.trim()}
              onClick={handleAppendManualMessage}
              className="rounded-xl bg-primary text-primary-foreground"
            >
              {isAppendingLog ? "保存中..." : "补录到上下文"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Session Dialog */}
      <Dialog open={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent className="rounded-2xl border-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">重命名对话</DialogTitle>
            <DialogDescription className="text-xs">
              给这段沟通起个好记的名字，方便以后在左侧列表快速找到。
            </DialogDescription>
          </DialogHeader>
          <Input
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleConfirmRename();
              }
            }}
            maxLength={60}
            placeholder="例如：和张总谈项目延期"
            className="rounded-xl border-border"
          />
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRenameTarget(null)}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={isRenaming || !renameDraft.trim()}
              onClick={handleConfirmRename}
              className="rounded-xl bg-primary text-primary-foreground"
            >
              {isRenaming ? "保存中..." : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {files.length > 0 && (
        <ScreenReaderDialog
          initial={files}
          model={supportsImage ? modelPreference : "qwen3-vl-plus"}
          isFreeTrial={!canUseImageModels && freeVisionTrialRemaining > 0}
          freeTrialRemaining={freeVisionTrialRemaining}
          close={() => setFiles([])}
          onRead={(text) => {
            void handleScreenshotImported(text, false);
          }}
          onReadAndGenerate={(text) => {
            void handleScreenshotImported(text, true);
          }}
        />
      )}
      <UpgradePromptDialog
        open={upgradePrompt.open}
        onOpenChange={(open) => setUpgradePrompt((prev) => ({ ...prev, open }))}
        reason={upgradePrompt.reason}
        customSubtitle={upgradePrompt.subtitle}
      />
      <ConvertSessionToProfileDialog
        open={convertProfileOpen}
        sessionId={activeSessionId}
        onOpenChange={setConvertProfileOpen}
        onLimitExceeded={(message) => openUpgrade("general", message)}
        onConverted={(created) => {
          setProfiles((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
          setSelectedProfile(created);
          setRoleBackground(
            [created.name, created.relationship, created.personality]
              .filter(Boolean)
              .join("，")
              .slice(0, 120),
          );
          void replyChatAPI
            .listSessions(1, 40)
            .then((res) => {
              if (res?.data?.items) setSessions(res.data.items);
            })
            .catch(() => {});
        }}
      />
      <EmailVerifyTrialDialog
        open={emailVerifyPrompt.open}
        onOpenChange={(open) => setEmailVerifyPrompt((prev) => ({ ...prev, open }))}
        source={emailVerifyPrompt.source}
        onOpenUpgrade={() =>
          openUpgrade(emailVerifyPrompt.source === "screenshot" ? "screenshot" : "model_pro")
        }
        onVerified={() => {
          const action = emailVerifyPrompt.pendingAction;
          const pendingFiles = emailVerifyPrompt.pendingFiles;
          if (action === "pro_compare") {
            void handleRegenerate(undefined, "doubao-seed-2.0-pro", true);
          } else if (action === "select_pro") {
            window.setTimeout(() => setModelPreference("doubao-seed-2.0-pro"), 60);
          } else if (action === "screenshot") {
            if (pendingFiles && pendingFiles.length > 0) {
              setFiles(pendingFiles);
            } else {
              window.setTimeout(() => fileInputRef.current?.click(), 80);
            }
          }
        }}
      />
      <Dialog
        open={!!confirmDelete}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除这段对话？</DialogTitle>
            <DialogDescription>消息和所有候选都将删除，无法恢复。已存话术不受影响。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => confirmDelete && handleDeleteSession(confirmDelete)}
            >
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {showBackToTop && (
        <button
          type="button"
          aria-label="回到顶部"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed right-3 bottom-[calc(var(--tab-height,52px)+68px)] z-30 inline-flex items-center gap-1 rounded-full border border-border/90 bg-card px-3 py-1.5 text-xs font-medium text-primary shadow-sm transition-colors hover:bg-secondary md:right-6 md:bottom-8"
        >
          <span>回到顶部 ↑</span>
        </button>
      )}
    </div>
  );
}
