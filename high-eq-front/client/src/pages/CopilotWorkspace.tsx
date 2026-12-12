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
  Trash2,
  MessageSquarePlus,
  PanelLeft,
  Compass,
  ChevronDown,
  ChevronUp,
  Bookmark,
  History as HistoryIcon,
  UserPlus,
} from "lucide-react";
import {
  profileAPI,
  replyAPI,
  replyChatAPI,
  savedPhraseAPI,
  type ReplyChatMessageItem,
  type ReplyChatSessionDetail,
  type ReplyChatSessionListItem,
  type SubtextInsight,
} from "@/lib/api";
import { AI_MODELS, type PersonProfile } from "@/types";
import { useQuota } from "@/hooks/useQuota";
import { uploadChatImageToOss } from "@/lib/oss";
import { consumeHomeReplyDraft } from "@/lib/homeDraft";
import {
  inferSceneTag,
  loadCopilotTalkTypeProfile,
  loadUseTalkTypePref,
  saveUseTalkTypePref,
} from "@/lib/talktypeCopilot";
import { AppNav } from "@/components/AppNav";
import { ModelSelector } from "@/components/ModelSelector";
import { ImagePreview } from "@/components/ImagePreview";
import { SubtextInsightCard } from "@/components/SubtextInsightCard";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";
import {
  IconCompose,
  IconProfileCard,
  IconScreenshot,
  IllustrationEmptyReplies,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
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
  "温和坚定亮明边界",
];

const REWRITE_GOALS = [
  "更温柔克制",
  "更有边界感",
  "更像微信口语",
  "精简字数",
  "更专业正式",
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

const PREFS_STORAGE_KEY = "higheq:reply_prefs_v1";

function loadSavedReplyPrefs(): { role?: string; model?: string } {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveReplyPrefs(patch: { role?: string; model?: string }) {
  try {
    const current = loadSavedReplyPrefs();
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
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

export default function CopilotWorkspace({
  initialSessionId,
  initialProfileId,
}: CopilotWorkspaceProps) {
  const [, navigate] = useLocation();
  const {
    remainingQuota: hookRemainingQuota,
    isUnlimited,
    tier,
    refresh: refreshQuota,
  } = useQuota();

  // Sidebar & directory state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [profiles, setProfiles] = useState<PersonProfile[]>([]);
  const [sessions, setSessions] = useState<ReplyChatSessionListItem[]>([]);
  const [isLoadingSidebar, setIsLoadingSidebar] = useState(true);

  // Active session state
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialSessionId || null
  );
  const [activeSession, setActiveSession] = useState<ReplyChatSessionDetail | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(Boolean(initialSessionId));
  const [timelineExpanded, setTimelineExpanded] = useState(true);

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
  const [rewriteGoals, setRewriteGoals] = useState<string[]>(["更温柔克制"]);
  const [chatImage, setChatImage] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const [modelPreference, setModelPreference] = useState(() => {
    const saved = loadSavedReplyPrefs().model;
    return saved && AI_MODELS.some((m) => m.value === saved)
      ? saved
      : "deepseek-v4-flash";
  });

  // TalkType integration
  const talkTypeProfile = useMemo(() => loadCopilotTalkTypeProfile(), []);
  const [useTalkType, setUseTalkType] = useState<boolean>(() =>
    loadUseTalkTypePref(true)
  );

  // Results state
  const [latestInsight, setLatestInsight] = useState<SubtextInsight | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionCardData[]>([]);
  const [savedSuggestionIds, setSavedSuggestionIds] = useState<Set<string>>(new Set());
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Dialog states
  const [adoptTarget, setAdoptTarget] = useState<SuggestionCardData | null>(null);
  const [adoptDraft, setAdoptDraft] = useState("");
  const [isAdopting, setIsAdopting] = useState(false);

  const [manualLogOpen, setManualLogOpen] = useState(false);
  const [manualLogRole, setManualLogRole] = useState<"opponent" | "user">("opponent");
  const [manualLogContent, setManualLogContent] = useState("");
  const [isAppendingLog, setIsAppendingLog] = useState(false);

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

  const effectiveRoleBackground = selectedProfile
    ? buildProfileRoleBackground(selectedProfile)
    : roleBackground.trim() || "日常聊天对象";

  // Keep model valid for current tier
  useEffect(() => {
    const current = AI_MODELS.find((m) => m.value === modelPreference);
    if (current && tier && !current.tier.includes(tier as "free" | "lite" | "pro")) {
      setModelPreference("deepseek-v4-flash");
    }
  }, [tier, modelPreference]);

  useEffect(() => {
    if (!supportsImage && chatImage) {
      setChatImage(null);
    }
  }, [supportsImage, chatImage]);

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
      const loadedSessions: ReplyChatSessionListItem[] =
        sessionsRes?.data?.items || [];
      setProfiles(loadedProfiles);
      setSessions(loadedSessions);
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
          toast.error("会话不存在或已删除");
          setActiveSessionId(null);
          setActiveSession(null);
          return;
        }
        setActiveSessionId(detail.id);
        setActiveSession(detail);
        setLatestInsight(detail.latestInsight || null);
        setSuggestions(
          (detail.latestSuggestions || []).map((item) => ({
            id: item.id,
            content: item.content,
            reason: item.reason,
            styleLabel: item.styleLabel,
            isAdopted: item.isAdopted === 1 || item.isAdopted === true,
          }))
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
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "加载会话失败");
      } finally {
        setIsLoadingSession(false);
      }
    },
    [profiles]
  );

  // Initial load: profiles + sessions + draft + route params
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { loadedProfiles, loadedSessions } = await loadSidebarData();
      if (cancelled) return;

      const draft = consumeHomeReplyDraft();
      if (draft) {
        if (draft.mode === "rewrite") setMode("rewrite");
        if (draft.chatContent) setOpponentMessage(draft.chatContent);
        if (draft.draftReply) setDraftReply(draft.draftReply);
        if (draft.roleBackground) setRoleBackground(draft.roleBackground);
        if (draft.userIntent) setUserIntent(draft.userIntent);
        if (draft.personProfileId) {
          const matched = loadedProfiles.find((p) => p.id === draft.personProfileId) || null;
          if (matched) setSelectedProfile(matched);
        }
      }

      if (initialSessionId) {
        await loadSessionDetail(initialSessionId, loadedProfiles);
      } else if (initialProfileId) {
        const matchedProfile = loadedProfiles.find((p) => p.id === initialProfileId) || null;
        if (matchedProfile) {
          setSelectedProfile(matchedProfile);
          setRoleBackground(buildProfileRoleBackground(matchedProfile));
          const latestForProfile = loadedSessions.find(
            (s) => s.personProfileId === matchedProfile.id
          );
          if (latestForProfile && !draft) {
            await loadSessionDetail(latestForProfile.id, loadedProfiles);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId, initialProfileId]);

  // Keyboard shortcuts: 1-5 to quick-copy suggestions when not typing in input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (/^[1-5]$/.test(e.key) && suggestions.length > 0) {
        const index = Number(e.key) - 1;
        const item = suggestions[index];
        if (item) {
          e.preventDefault();
          navigator.clipboard?.writeText(item.content).then(() => {
            toast.success(`已快捷复制第 ${e.key} 条回复`);
          });
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [suggestions]);

  const startNewChat = (bindProfile?: PersonProfile | null) => {
    setActiveSessionId(null);
    setActiveSession(null);
    setLatestInsight(null);
    setSuggestions([]);
    setSavedSuggestionIds(new Set());
    setOpponentMessage("");
    setDraftReply("");
    setUserIntent("");
    setChatImage(null);
    if (bindProfile) {
      setSelectedProfile(bindProfile);
      setRoleBackground(buildProfileRoleBackground(bindProfile));
    } else {
      setSelectedProfile(null);
    }
    setMobileSidebarOpen(false);
  };

  const handleSelectProfile = async (profile: PersonProfile) => {
    setSelectedProfile(profile);
    setRoleBackground(buildProfileRoleBackground(profile));
    setMobileSidebarOpen(false);
    const existing = sessions.find((s) => s.personProfileId === profile.id);
    if (existing) {
      await loadSessionDetail(existing.id);
      toast.message(`已切换到与「${profile.name}」的最近对话`);
    } else {
      startNewChat(profile);
      toast.message(`已关联「${profile.name}」档案，直接开始沟通吧`);
    }
  };

  const handleToggleTalkType = (checked: boolean) => {
    setUseTalkType(checked);
    saveUseTalkTypePref(checked);
  };

  const uploadImageFile = (file: File) => {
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
      .then((publicUrl: string) => {
        setChatImage(publicUrl);
        toast.success("聊天截图已上传");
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

  const handlePasteImage = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        if (!canUseImageModels) {
          toast.message("聊天截图识别为 Lite / PRO 会员专属能力", {
            action: { label: "去开通", onClick: () => navigate("/orders") },
          });
          return;
        }
        if (!supportsImage) {
          setModelPreference("qwen3-vl-plus");
          toast.message("检测到粘贴图片，已自动切换到「高级截图模型」");
        }
        uploadImageFile(file);
        return;
      }
    }
  };

  const toggleRewriteGoal = (goal: string) => {
    setRewriteGoals((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal]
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
    if (isGenerating) return;

    if (mode === "rewrite") {
      if (!draftReply.trim()) {
        toast.error("请输入你想润色的原始草稿");
        return;
      }
    } else {
      if (!opponentMessage.trim() && !chatImage) {
        toast.error("请输入对方发来的消息，或上传聊天截图");
        return;
      }
    }

    if (!isUnlimited && hookRemainingQuota < selectedModelCost) {
      toast.error(
        `当前剩余点数不足（需要 ${selectedModelCost} 点，剩余 ${hookRemainingQuota} 点）`,
        {
          action: {
            label: "升级会员",
            onClick: () => navigate("/orders"),
          },
        }
      );
      return;
    }

    setIsGenerating(true);
    try {
      let targetSessionId = activeSessionId;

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
        setActiveSessionId(targetSessionId);
      }

      const res = await replyChatAPI.generateSuggestions(targetSessionId!, {
        opponentMessage: opponentMessage.trim() || undefined,
        chatImage: supportsImage ? chatImage : null,
        userIntent: userIntent.trim() || undefined,
        modelPreference,
        mode,
        draftReply: mode === "rewrite" ? draftReply.trim() : undefined,
        rewriteGoals: mode === "rewrite" ? rewriteGoals : undefined,
        talkTypeContext:
          useTalkType && talkTypeProfile ? talkTypeProfile.contextPrompt : undefined,
        roleBackground: effectiveRoleBackground,
      });

      if (res?.code !== 200) {
        throw new Error(res?.message || "生成失败，请稍后重试");
      }

      const payload = res.data;
      setLatestInsight(payload?.insight || null);
      setSuggestions(
        (payload?.suggestions || []).map((item: any) => ({
          id: item.id,
          content: item.content,
          reason: item.reason,
          styleLabel: item.styleLabel,
          isAdopted: item.isAdopted === 1 || item.isAdopted === true,
        }))
      );
      setSavedSuggestionIds(new Set());

      // Refresh full session timeline & sidebar list + quota
      const [detailRes, sessionsRes] = await Promise.all([
        replyChatAPI.getSession(targetSessionId!),
        replyChatAPI.listSessions(1, 40),
        refreshQuota(),
      ]);
      if (detailRes?.data) {
        setActiveSession(detailRes.data);
      }
      if (sessionsRes?.data?.items) {
        setSessions(sessionsRes.data.items);
      }

      // Clear per-turn input so user can immediately paste next reply
      setOpponentMessage("");
      setChatImage(null);
      if (mode === "rewrite") {
        setDraftReply("");
      }

      toast.success(mode === "rewrite" ? "草稿润色完成" : "已生成 5 条高情商回复");

      window.setTimeout(() => {
        resultsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "生成回复失败";
      toast.error(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeSessionId || isRegenerating) return;
    if (!isUnlimited && hookRemainingQuota < selectedModelCost) {
      toast.error("剩余点数不足，无法换一批");
      return;
    }

    setIsRegenerating(true);
    try {
      const res = await replyChatAPI.regenerateSuggestions(activeSessionId, {
        userIntent: userIntent.trim() || undefined,
        modelPreference,
        excludeSuggestionIds: suggestions.map((s) => s.id),
        mode,
        draftReply: mode === "rewrite" ? draftReply.trim() || undefined : undefined,
        rewriteGoals: mode === "rewrite" ? rewriteGoals : undefined,
        talkTypeContext:
          useTalkType && talkTypeProfile ? talkTypeProfile.contextPrompt : undefined,
        roleBackground: effectiveRoleBackground,
      });

      if (res?.code !== 200) {
        throw new Error(res?.message || "换一批失败");
      }

      if (res.data?.insight) {
        setLatestInsight(res.data.insight);
      }
      setSuggestions(
        (res.data?.suggestions || []).map((item: any) => ({
          id: item.id,
          content: item.content,
          reason: item.reason,
          styleLabel: item.styleLabel,
          isAdopted: false,
        }))
      );
      setSavedSuggestionIds(new Set());
      await refreshQuota();
      toast.success("已为你换了一批新角度");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "换一批失败");
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleCopySuggestion = (content: string) => {
    navigator.clipboard
      ?.writeText(content)
      .then(() => toast.success("已复制到剪贴板"))
      .catch(() => toast.error("复制失败，请手动选中复制"));
  };

  const handleRefineSuggestion = async (
    suggestion: SuggestionCardData,
    refineGoal: string
  ) => {
    if (!isUnlimited && hookRemainingQuota < 1) {
      toast.error("点数不足（微调需消耗 1 点）", {
        action: { label: "升级会员", onClick: () => navigate("/orders") },
      });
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
    if (savedSuggestionIds.has(suggestion.id)) {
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
      setSavedSuggestionIds((prev) => new Set(prev).add(suggestion.id));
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

  const handleConfirmAdopt = async () => {
    if (!activeSessionId || !adoptTarget || !adoptDraft.trim()) return;
    setIsAdopting(true);
    try {
      const res = await replyChatAPI.adoptSuggestion(activeSessionId, {
        suggestionId: adoptTarget.id,
        finalContent: adoptDraft.trim(),
      });
      if (res?.code !== 200) {
        throw new Error(res?.message || "记录失败");
      }
      setActiveSession(res.data);
      setSuggestions((prev) =>
        prev.map((item) =>
          item.id === adoptTarget.id
            ? { ...item, content: adoptDraft.trim(), isAdopted: true }
            : item
        )
      );
      setAdoptTarget(null);
      toast.success("已记入对话脉络，收到对方新消息后直接接着发吧");
      window.setTimeout(() => {
        timelineEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
          item.id === renameTarget.id ? { ...item, title: renameDraft.trim() } : item
        )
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
      await replyChatAPI.deleteSession(sessionId);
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
      `${p.name} ${p.relationship || ""} ${p.occupation || ""}`
        .toLowerCase()
        .includes(normalizedSearch)
    );
  }, [profiles, normalizedSearch]);

  const filteredSessions = useMemo(() => {
    if (!normalizedSearch) return sessions;
    return sessions.filter((s) =>
      `${s.title || ""} ${s.roleBackground || ""} ${s.initialChatContent || ""} ${
        s.latestMessage || ""
      }`
        .toLowerCase()
        .includes(normalizedSearch)
    );
  }, [sessions, normalizedSearch]);

  const messages: ReplyChatMessageItem[] = activeSession?.messages || [];
  const visibleMessages =
    timelineExpanded || messages.length <= 4 ? messages : messages.slice(-4);

  const sidebarContent = (
    <div className="flex h-full flex-col">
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
            placeholder="搜索人物或历史对话…"
            className="h-8 rounded-lg border-border bg-secondary/45 pl-8 text-xs shadow-none"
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
                        ? "bg-[#EEF1FB] text-[#3444B5]"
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

          {isLoadingSidebar ? (
            <div className="space-y-2 px-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-secondary/70" />
              ))}
            </div>
          ) : filteredSessions.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-muted-foreground">
              还没有对话记录，右侧发一条即可自动归档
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
                    className={`group relative flex items-start gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                      isActive
                        ? "bg-[#EEF1FB] text-[#3444B5]"
                        : "text-foreground/90 hover:bg-secondary/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        loadSessionDetail(item.id);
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
                          <span className="rounded bg-[#FDF2EE] px-1.5 py-0.5 text-[#C4553A]">
                            润色
                          </span>
                        )}
                        <span>{item.turnCount || 0} 轮</span>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        title="重命名对话"
                        onClick={() => {
                          setRenameTarget({ id: item.id, title: displayTitle });
                          setRenameDraft(displayTitle);
                        }}
                        className="rounded-md p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        title="删除对话"
                        onClick={() => handleDeleteSession(item.id)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-card hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom quick utility links */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-border/80 p-3">
        <Link
          href="/favorites"
          className="flex items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-card px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Bookmark className="size-3.5 text-[#C4553A]" />
          <span>话术库</span>
        </Link>
        <Link
          href="/history"
          className="flex items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-card px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <HistoryIcon className="size-3.5 text-primary" />
          <span>历史归档</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen warm-canvas flex flex-col">
      <AppNav activePage="app" />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 pb-20 md:pb-6">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex lg:w-[276px] lg:shrink-0 lg:flex-col border-r border-border/80 bg-card/75 backdrop-blur-sm">
          <div className="sticky top-[61px] h-[calc(100vh-61px)]">
            {sidebarContent}
          </div>
        </aside>

        {/* Mobile Left Drawer */}
        <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
          <SheetContent side="left" className="w-[300px] p-0 bg-card">
            <SheetHeader className="sr-only">
              <SheetTitle>会话与人物导航</SheetTitle>
            </SheetHeader>
            {sidebarContent}
          </SheetContent>
        </Sheet>

        {/* Main Copilot Canvas */}
        <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
          {/* Top Context Header Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMobileSidebarOpen(true)}
                className="h-8 gap-1.5 rounded-lg border-border bg-card px-2.5 text-xs shadow-none lg:hidden"
              >
                <PanelLeft className="size-3.5" />
                <span>对话</span>
              </Button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight text-foreground">
                    {activeSession
                      ? getSessionDisplayTitle(activeSession)
                      : "沟通副驾工作台"}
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
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {selectedProfile
                    ? `已关联人物档案「${selectedProfile.name}」${
                        selectedProfile.relationship ? ` · ${selectedProfile.relationship}` : ""
                      }`
                    : "自动解读潜台词 · 多轮上下文记忆 · 支持单条微调与草稿润色"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setManualLogOpen(true)}
                className="h-8 gap-1.5 rounded-lg border-border bg-card px-2.5 text-xs font-medium shadow-none hover:bg-secondary"
              >
                <MessageSquarePlus className="size-3.5 text-primary" />
                <span>补录消息</span>
              </Button>
              {activeSession && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => startNewChat()}
                  className="h-8 gap-1 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <Plus className="size-3.5" />
                  <span className="hidden sm:inline">新对话</span>
                </Button>
              )}
            </div>
          </div>

          {isLoadingSession ? (
            <div className="py-12">
              <ReplySkeletonList subtitle="正在加载这段沟通上下文…" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
              {/* Left Column: Context & Dual-Mode Composer */}
              <section className="xl:col-span-5 xl:sticky xl:top-[76px] space-y-3.5">
                <div className="warm-card p-4 sm:p-5 space-y-4">
                  {/* Dual Mode Switcher */}
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-secondary/55 p-1">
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

                  {/* Role / Relationship Selection */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-foreground/85">
                        沟通对象
                      </label>
                      {selectedProfile && (
                        <button
                          type="button"
                          onClick={() => setSelectedProfile(null)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#D5DDF7] bg-[#EEF1FB] px-2 py-0.5 text-[11px] font-medium text-[#3444B5] hover:bg-[#E1E7FA]"
                        >
                          <span>档案：{selectedProfile.name}</span>
                          <X className="size-3" />
                        </button>
                      )}
                    </div>

                    {!selectedProfile && (
                      <div className="flex flex-wrap gap-1.5">
                        {PRESET_ROLES.map((role) => {
                          const active = roleBackground === role;
                          return (
                            <button
                              key={role}
                              type="button"
                              onClick={() => {
                                setRoleBackground(role);
                                saveReplyPrefs({ role });
                              }}
                              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                                active
                                  ? "border-primary/40 bg-[#EEF1FB] font-medium text-[#3444B5]"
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
                            <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-[#EEF1FB] px-2.5 py-1 text-xs font-medium text-[#3444B5]">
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
                              className="h-7 w-36 rounded-full border-border bg-card px-2.5 text-xs shadow-none"
                            />
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleApplyCustomRole}
                              className="h-7 rounded-full px-2.5 text-[11px]"
                            >
                              确定
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsCustomRoleOpen(true)}
                            className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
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
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                if (file) uploadImageFile(file);
                              }}
                            />
                            <button
                              type="button"
                              onClick={handleScreenshotClick}
                              disabled={isUploadingImage}
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/50 px-2 py-1 text-[11px] font-medium text-foreground/80 transition-colors hover:bg-secondary"
                            >
                              {isUploadingImage ? (
                                <Spinner className="size-3" />
                              ) : (
                                <IconScreenshot className="size-3.5 text-primary" />
                              )}
                              <span>{isUploadingImage ? "上传中..." : "传截图"}</span>
                            </button>
                          </div>
                        </div>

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
                          rows={4}
                          placeholder={
                            messages.length > 0
                              ? "粘贴对方刚回的话（支持 Ctrl+V 粘贴聊天截图）…"
                              : "粘贴对方发来的消息，或按 Ctrl+V 直接粘贴聊天截图…"
                          }
                          className="resize-none rounded-xl border-border bg-secondary/35 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                        />

                        {chatImage && (
                          <div className="relative inline-flex items-center gap-2 rounded-xl border border-border bg-secondary/45 p-1.5 pr-2.5">
                            <img
                              src={chatImage}
                              alt="聊天截图预览"
                              onClick={() => setPreviewImage(chatImage)}
                              className="size-12 cursor-zoom-in rounded-lg object-cover border border-border/60"
                            />
                            <div className="text-xs">
                              <p className="font-medium text-foreground">已附带聊天截图</p>
                              <p className="text-[11px] text-muted-foreground">点击查看大图</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setChatImage(null)}
                              aria-label="移除截图"
                              className="ml-1 rounded-md p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="copilot-intent"
                            className="text-xs font-medium text-foreground/85"
                          >
                            我的真实想法
                          </label>
                          <span className="text-[11px] text-muted-foreground">
                            选填 · 不填也能直接生成
                          </span>
                        </div>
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
                          placeholder="例如：想婉拒但不想尴尬 / 想安抚情绪…"
                          className="h-9 rounded-xl border-border bg-secondary/35 text-xs shadow-none focus-visible:bg-card"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_INTENTS.map((intent) => (
                            <button
                              key={intent}
                              type="button"
                              onClick={() => setUserIntent(intent)}
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                                userIntent === intent
                                  ? "border-[#F3CFC2] bg-[#FDF2EE] font-medium text-[#C4553A]"
                                  : "border-border/80 bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
                              }`}
                            >
                              {intent}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <label
                          htmlFor="copilot-draft-reply"
                          className="text-xs font-medium text-foreground/85"
                        >
                          我原本想发的草稿（必填）
                        </label>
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
                          rows={4}
                          placeholder="写下你本来想直接发出去的大白话，比如：这周太忙了我实在接不了，要不你找别人吧…"
                          className="resize-none rounded-xl border-border bg-secondary/35 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="copilot-rewrite-context"
                            className="text-xs font-medium text-foreground/85"
                          >
                            对方刚才说了什么
                          </label>
                          <span className="text-[11px] text-muted-foreground">选填</span>
                        </div>
                        <Input
                          id="copilot-rewrite-context"
                          value={opponentMessage}
                          onChange={(e) => setOpponentMessage(e.target.value)}
                          placeholder="补充对方原话，润色会更贴合语境…"
                          className="h-9 rounded-xl border-border bg-secondary/35 text-xs shadow-none focus-visible:bg-card"
                        />
                      </div>

                      <div className="space-y-2">
                        <span className="text-xs font-medium text-foreground/85">
                          润色方向（可多选）
                        </span>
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
                                    : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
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
                  <div className="space-y-2.5 border-t border-border/80 pt-3">
                    <ModelSelector
                      value={modelPreference}
                      onChange={setModelPreference}
                      disabled={isGenerating}
                    />
                    <Button
                      type="button"
                      onClick={handleGenerate}
                      disabled={isGenerating}
                      className="h-10 w-full gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-none hover:bg-primary/90"
                    >
                      {isGenerating ? (
                        <>
                          <Spinner className="size-4" />
                          <span>
                            {mode === "rewrite"
                              ? "正在诊断并润色草稿…"
                              : "正在拆解潜台词并生成回复…"}
                          </span>
                        </>
                      ) : (
                        <>
                          <IconCompose className="size-4" />
                          <span>
                            {mode === "rewrite" ? "帮我润色成 5 个版本" : "生成 5 条高情商回复"}
                          </span>
                          <span className="ml-1 hidden text-[11px] opacity-75 sm:inline">
                            ⌘↵
                          </span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </section>

              {/* Right Column: Timeline + Insight + Suggestions */}
              <section
                ref={resultsSectionRef}
                className="xl:col-span-7 space-y-4 min-w-0"
              >
                {/* Conversation Timeline (when active session has messages) */}
                {messages.length > 0 && (
                  <div className="warm-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h2 className="text-xs font-semibold tracking-wide text-foreground/85">
                          对话脉络（{messages.length} 条）
                        </h2>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                          第 {activeSession?.turnCount || 1} 轮
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setManualLogOpen(true)}
                          className="rounded-lg px-2 py-1 text-[11px] font-medium text-primary hover:bg-[#EEF1FB]"
                        >
                          + 补录
                        </button>
                        {messages.length > 4 && (
                          <button
                            type="button"
                            onClick={() => setTimelineExpanded((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            {timelineExpanded ? (
                              <>
                                <span>收起</span>
                                <ChevronUp className="size-3" />
                              </>
                            ) : (
                              <>
                                <span>展开全部</span>
                                <ChevronDown className="size-3" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
                      {!timelineExpanded && messages.length > 4 && (
                        <p className="text-center text-[11px] text-muted-foreground">
                          已折叠更早的 {messages.length - 4} 条对话记录
                        </p>
                      )}
                      {visibleMessages.map((msg) => {
                        const isUser = msg.role === "user";
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${
                              isUser ? "items-end" : "items-start"
                            }`}
                          >
                            <span className="mb-1 px-1 text-[10px] text-muted-foreground">
                              {isUser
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
                                  ? "rounded-tr-sm bg-[#EEF1FB] text-[#243086] border border-[#DCE3FA]"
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
                  </div>
                )}

                {/* Generating Skeleton */}
                {isGenerating && (
                  <ReplySkeletonList
                    subtitle={
                      mode === "rewrite"
                        ? "正在诊断原草稿语气风险，并重写 5 种得体版本…"
                        : "正在拆解对方潜台词，为你准备 5 种表达角度…"
                    }
                  />
                )}

                {/* Subtext Insight Card */}
                {!isGenerating && latestInsight && (
                  <SubtextInsightCard insight={latestInsight} mode={mode} />
                )}

                {/* Suggestions List */}
                {!isGenerating && suggestions.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">
                          {mode === "rewrite" ? "润色后的 5 个版本" : "为你准备的 5 条回复"}
                        </h2>
                        <span className="hidden sm:inline text-[11px] text-muted-foreground">
                          按数字键 1–5 可快捷复制
                        </span>
                      </div>
                      {activeSessionId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleRegenerate}
                          disabled={isRegenerating}
                          className="h-8 gap-1.5 rounded-lg border-border bg-card text-xs font-medium shadow-none hover:bg-secondary"
                        >
                          <RefreshCw
                            className={`size-3.5 ${isRegenerating ? "animate-spin" : ""}`}
                          />
                          <span>{isRegenerating ? "生成中..." : "换一批角度"}</span>
                        </Button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {suggestions.map((suggestion, index) => (
                        <ReplySuggestionCard
                          key={suggestion.id}
                          suggestion={suggestion}
                          shortcutIndex={index + 1}
                          onCopy={handleCopySuggestion}
                          onRefine={handleRefineSuggestion}
                          onSavePhrase={handleSavePhrase}
                          isPhraseSaved={savedSuggestionIds.has(suggestion.id)}
                          onContinue={activeSessionId ? handleOpenAdopt : undefined}
                          continueLabel="采用并记入对话"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Empty Starter State */}
                {!isGenerating && suggestions.length === 0 && messages.length === 0 && (
                  <div className="warm-card p-6 sm:p-8 text-center space-y-5">
                    <div className="flex flex-col items-center gap-3">
                      <IllustrationEmptyReplies className="size-16" />
                      <div className="space-y-1">
                        <h2 className="text-base font-semibold text-foreground">
                          把拿不准的话交给我，先看懂潜台词再回复
                        </h2>
                        <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
                          支持「帮我回消息」与「帮我润色草稿」双模式，每一轮对话自动衔接上下文；点开单条卡片还可原地微调或存进个人话术库。
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 text-left">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        点击下方常见场景，一键体验 v2.0 副驾工作台：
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
                              <span className="rounded-full bg-[#EEF1FB] px-2 py-0.5 text-[10px] font-medium text-[#3444B5]">
                                {scenario.badge}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {scenario.role}
                              </span>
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
              </section>
            </div>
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
          <Textarea
            value={adoptDraft}
            onChange={(e) => setAdoptDraft(e.target.value)}
            rows={4}
            className="rounded-xl border-border bg-secondary/35 text-sm leading-relaxed"
          />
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
              onClick={handleConfirmAdopt}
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
            <Textarea
              value={manualLogContent}
              onChange={(e) => setManualLogContent(e.target.value)}
              rows={4}
              placeholder={
                manualLogRole === "opponent"
                  ? "输入对方发来的消息内容…"
                  : "输入你实际发出去的消息内容…"
              }
              className="rounded-xl border-border bg-secondary/35 text-sm leading-relaxed"
            />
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
      <Dialog
        open={!!renameTarget}
        onOpenChange={(open) => !open && setRenameTarget(null)}
      >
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

      <ImagePreview
        src={previewImage}
        open={!!previewImage}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      />
    </div>
  );
}
