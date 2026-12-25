import { useState, useEffect, useRef } from "react";
import { profileAPI, replyAPI, replyChatAPI } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { RefreshCw, X, Plus, Check, ChevronDown } from "lucide-react";
import { AI_MODELS, PersonProfile } from "@/types";
import { PageShell } from "@/components/PageShell";
import { QuotaIndicator } from "@/components/QuotaIndicator";
import { ModelSelector } from "@/components/ModelSelector";
import { useQuota } from "@/hooks/useQuota";
import { ImagePreview } from "@/components/ImagePreview";
import { uploadChatImageToOss } from "@/lib/oss";
import { consumeHomeReplyDraft } from "@/lib/homeDraft";
import { useLocation } from "wouter";
import {
  IconCompose,
  IconProfileCard,
  IconScreenshot,
  IllustrationEmptyReplies,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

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

const STARTER_EXAMPLES = [
  {
    title: "同事临时加活",
    role: "同事",
    chatContent: "这个方案今天下班前能不能先给我？老板明天一早要看。",
    userIntent: "想说明今天时间不够，但不想显得在推脱，愿意先给框架",
  },
  {
    title: "伴侣说「没事」",
    role: "伴侣",
    chatContent: "没事，你先忙你的吧，不用管我。",
    userIntent: "察觉到对方有点委屈，想温柔接住情绪并给足安全感",
  },
  {
    title: "朋友想借钱",
    role: "朋友",
    chatContent: "最近手头有点紧，能不能先周转两万块，下个月发工资就还你。",
    userIntent: "不想借大额，想温和拒绝且尽量不伤感情",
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
    // ignore storage errors
  }
}

function buildProfileRoleBackground(profile: PersonProfile) {
  const parts: string[] = [profile.name || "对方"];
  if (profile.relationship) parts.push(profile.relationship);
  if (profile.gender) parts.push(profile.gender);
  if (profile.age) parts.push(`${profile.age}岁`);
  if (profile.occupation) parts.push(profile.occupation);
  if (profile.personality) parts.push(`性格：${profile.personality}`);
  if (profile.hobbies) parts.push(`兴趣爱好：${profile.hobbies}`);
  if (profile.zodiacSign) parts.push(profile.zodiacSign);
  if (profile.chineseZodiac) parts.push(profile.chineseZodiac);
  return parts.join("，");
}

export default function ReplyApp() {
  const [, navigate] = useLocation();
  const {
    remainingQuota: hookRemainingQuota,
    isUnlimited,
    tier,
    refresh: refreshQuota,
  } = useQuota();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const suggestionsSectionRef = useRef<HTMLElement | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [chatContent, setChatContent] = useState("");
  const [chatImage, setChatImage] = useState<string | null>(null);
  const [roleBackground, setRoleBackground] = useState(() => {
    const saved = loadSavedReplyPrefs().role;
    return saved && PRESET_ROLES.includes(saved) ? saved : "";
  });
  const [selectedProfile, setSelectedProfile] = useState<PersonProfile | null>(null);
  const [profiles, setProfiles] = useState<PersonProfile[]>([]);
  const [userIntent, setUserIntent] = useState("");
  const [modelPreference, setModelPreference] = useState(() => {
    const saved = loadSavedReplyPrefs().model;
    return saved && AI_MODELS.some((m) => m.value === saved)
      ? saved
      : "deepseek-v4-flash";
  });
  const [suggestions, setSuggestions] = useState<SuggestionCardData[]>([]);
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null);
  const [continueSuggestion, setContinueSuggestion] = useState<SuggestionCardData | null>(null);
  const [sentReplyDraft, setSentReplyDraft] = useState("");
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [remainingQuota, setRemainingQuota] = useState(hookRemainingQuota);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const selectedModel = AI_MODELS.find((m) => m.value === modelPreference);
  const supportsImage = selectedModel?.supportsImage || false;
  const selectedModelCost = selectedModel?.costPoints ?? 1;
  const canUseImageModels = tier === "lite" || tier === "pro";

  useEffect(() => {
    setRemainingQuota(hookRemainingQuota);
  }, [hookRemainingQuota]);

  useEffect(() => {
    if (!supportsImage && chatImage) {
      setChatImage(null);
    }
  }, [supportsImage, chatImage]);

  useEffect(() => {
    const current = AI_MODELS.find((m) => m.value === modelPreference);
    if (current && tier && !current.tier.includes(tier as "free" | "lite" | "pro")) {
      setModelPreference("deepseek-v4-flash");
    }
  }, [tier, modelPreference]);

  useEffect(() => {
    saveReplyPrefs({ model: modelPreference });
  }, [modelPreference]);

  useEffect(() => {
    profileAPI
      .getProfiles()
      .then((res) => setProfiles(res.data || []))
      .catch(() => setProfiles([]));

    const draft = consumeHomeReplyDraft();
    if (draft) {
      if (draft.chatContent) setChatContent(draft.chatContent);
      if (draft.roleBackground) setRoleBackground(draft.roleBackground);
      if (draft.userIntent) setUserIntent(draft.userIntent);
    }
  }, []);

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

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    uploadImageFile(file);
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
    const imageItem = Array.from(items).find((item) => item.type.startsWith("image/"));
    if (!imageItem) return;

    const file = imageItem.getAsFile();
    if (!file) return;

    if (!supportsImage) {
      if (canUseImageModels) {
        setModelPreference("qwen3-vl-plus");
        toast.message("已自动切换到「高级截图模型」并上传粘贴的截图");
        uploadImageFile(file);
      } else {
        toast.message("粘贴聊天截图识别支持 Lite / PRO 会员", {
          action: {
            label: "去开通",
            onClick: () => navigate("/orders"),
          },
        });
      }
      return;
    }

    uploadImageFile(file);
  };

  const handleSelectRole = (role: string) => {
    setSelectedProfile(null);
    setRoleBackground(role);
    saveReplyPrefs({ role });
  };

  const handleSelectProfile = (profile: PersonProfile) => {
    setSelectedProfile(profile);
    setRoleBackground(buildProfileRoleBackground(profile));
  };

  const handleQuickIntent = (intent: string) => {
    setUserIntent((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return intent;
      if (trimmed.includes(intent)) return prev;
      return `${trimmed}，${intent}`;
    });
  };

  const handleApplyExample = (example: (typeof STARTER_EXAMPLES)[number]) => {
    setSelectedProfile(null);
    setChatContent(example.chatContent);
    setRoleBackground(example.role);
    setUserIntent(example.userIntent);
    toast.success(`已填入示例「${example.title}」，点击生成即可体验`);
  };

  const handleGenerate = async () => {
    if (!chatContent.trim() && !chatImage) {
      toast.error("请输入对方聊天内容或上传聊天截图");
      return;
    }
    if (isUploadingImage) {
      toast.error("图片上传中，请稍后再试");
      return;
    }
    if (!roleBackground) {
      toast.error("请选择对方角色或人物档案");
      return;
    }
    if (!userIntent.trim()) {
      toast.error("请输入您的真实意图");
      return;
    }

    if (!isUnlimited && remainingQuota < selectedModelCost) {
      const upgradeMessage =
        tier === "free"
          ? "今日点数不足，请升级到 Lite 获取更多点数"
          : `当前模型需要 ${selectedModelCost} 点，今日剩余 ${remainingQuota} 点，请切换模型或升级会员`;
      toast.error(upgradeMessage, {
        action: {
          label: "去升级",
          onClick: () => navigate("/orders"),
        },
      });
      return;
    }

    setIsGenerating(true);
    setSuggestions([]);
    try {
      const response = await replyAPI.generateReplies({
        chatContent,
        chatImage,
        roleBackground,
        userIntent,
        modelPreference,
        personProfileId: selectedProfile?.id,
      });

      setSuggestions(response.data.suggestions || []);
      setCurrentHistoryId(response.data.historyId);
      setRemainingQuota((prev) => Math.max(0, prev - selectedModelCost));
      toast.success("已为你整理好 5 条不同角度的回复");
      setTimeout(() => refreshQuota(), 300);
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

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const handleRegenerate = async () => {
    if (!currentHistoryId) {
      toast.error("请先生成回复");
      return;
    }
    if (!isUnlimited && remainingQuota < selectedModelCost) {
      toast.error(`当前模型需要 ${selectedModelCost} 点，今日剩余 ${remainingQuota} 点`);
      return;
    }

    setIsRegenerating(true);
    try {
      const response = await replyAPI.regenerateReplies(currentHistoryId, {
        modelPreference,
        excludeSuggestionIds: suggestions.map((s) => s.id),
        excludeContents: suggestions.map((s) => s.content),
      });
      setSuggestions(response.data.suggestions || []);
      setRemainingQuota((prev) => Math.max(0, prev - selectedModelCost));
      toast.success("已换一批新的表达");
      setTimeout(() => refreshQuota(), 300);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "换一批失败，请稍后重试");
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleOpenContinue = (suggestion: SuggestionCardData) => {
    if (!currentHistoryId) {
      toast.error("请先生成回复");
      return;
    }
    setContinueSuggestion(suggestion);
    setSentReplyDraft(suggestion.content);
  };

  const handleCreateContinueChat = async () => {
    if (!currentHistoryId || !continueSuggestion) return;
    if (!sentReplyDraft.trim()) {
      toast.error("请输入你实际发给对方的话");
      return;
    }

    setIsCreatingChat(true);
    try {
      const response = await replyChatAPI.createSession({
        historyId: currentHistoryId,
        suggestionId: continueSuggestion.id,
        sentReply: sentReplyDraft,
      });
      toast.success("已开启继续聊");
      navigate(`/reply-chat/${response.data.id}`);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "开启继续聊失败");
    } finally {
      setIsCreatingChat(false);
    }
  };

  const handleToggleFavorite = async (suggestionId: string) => {
    if (!currentHistoryId) return;

    try {
      await replyAPI.toggleFavorite(currentHistoryId);
      setFavorites((prev) => {
        const next = new Set(prev);
        if (next.has(suggestionId)) {
          next.delete(suggestionId);
          toast.success("已取消收藏");
        } else {
          next.add(suggestionId);
          toast.success("已加入收藏");
        }
        return next;
      });
    } catch (error: any) {
      toast.error(error.response?.data?.message || "操作失败");
    }
  };

  const handleReset = () => {
    setChatContent("");
    setChatImage(null);
    setUserIntent("");
    setSuggestions([]);
    setCurrentHistoryId(null);
    setFavorites(new Set());
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !isGenerating && !isUploadingImage) {
      e.preventDefault();
      handleGenerate();
    }
  };

  return (
    <PageShell activePage="app" showLogout>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        {/* 左侧：输入工作台 */}
        <section className="warm-card p-5 sm:p-6 animate-fade-in-up">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <IconCompose className="size-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-foreground">
                  生成高情商回复
                </h1>
                <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                  贴入对话或截图，结合关系与真实想法生成 5 种表达
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                handleApplyExample(
                  STARTER_EXAMPLES[Math.floor(Math.random() * STARTER_EXAMPLES.length)]
                )
              }
              className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-accent"
            >
              试个示例
            </button>
          </div>

          <div className="space-y-5" onKeyDown={handleKeyDown}>
            {/* 对方聊天内容 + 一体化截图工具栏 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground">
                  对方说了什么 <span className="text-tone-coral">*</span>
                </label>
                <span className="text-xs text-muted-foreground">支持直接粘贴截图</span>
              </div>

              <div className="overflow-hidden rounded-xl border border-input bg-card transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                <Textarea
                  placeholder="粘贴对方发来的消息，或直接 Ctrl+V 粘贴聊天截图…"
                  value={chatContent}
                  onChange={(e) => setChatContent(e.target.value)}
                  onPaste={handlePasteImage}
                  rows={4}
                  disabled={isGenerating || isUploadingImage}
                  className="resize-none border-0 bg-transparent px-3.5 py-3 text-sm leading-6 shadow-none focus-visible:ring-0"
                />

                {chatImage && (
                  <div className="px-3.5 pb-3">
                    <div className="relative inline-block">
                      <img
                        src={chatImage}
                        alt="聊天截图"
                        className="h-20 w-20 cursor-pointer rounded-lg border border-border object-cover transition-opacity hover:opacity-85"
                        onClick={() => setPreviewImage(chatImage)}
                      />
                      <button
                        type="button"
                        aria-label="移除截图"
                        onClick={() => setChatImage(null)}
                        disabled={isGenerating || isUploadingImage}
                        className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-foreground text-background shadow-sm transition-transform hover:scale-105"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-border/80 bg-secondary/45 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                      disabled={isGenerating || isUploadingImage}
                    />
                    <button
                      type="button"
                      onClick={handleScreenshotClick}
                      disabled={isGenerating || isUploadingImage}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary disabled:opacity-50"
                    >
                      {isUploadingImage ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <IconScreenshot className="size-3.5 text-primary" />
                      )}
                      <span>
                        {isUploadingImage
                          ? "截图上传中..."
                          : chatImage
                            ? "更换聊天截图"
                            : "上传聊天截图"}
                      </span>
                      {!canUseImageModels && (
                        <span className="rounded bg-tone-amber-soft px-1 text-[10px] text-tone-amber">
                          Lite+
                        </span>
                      )}
                    </button>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {chatContent.length} 字
                  </span>
                </div>
              </div>
            </div>

            {/* 对方角色 Chips + 人物档案联动 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground">
                  对方角色 <span className="text-tone-coral">*</span>
                </label>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      disabled={isGenerating || isUploadingImage}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-accent"
                    >
                      <IconProfileCard className="size-3.5" />
                      <span>{selectedProfile ? `档案：${selectedProfile.name}` : "从人物档案选"}</span>
                      <ChevronDown className="size-3" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56 rounded-xl border-border p-1.5">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                      选择已保存的人物档案
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {profiles.length === 0 ? (
                      <div className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                        还没有人物档案
                      </div>
                    ) : (
                      profiles.map((profile) => {
                        const isSelected = selectedProfile?.id === profile.id;
                        const palette = getRelationshipPalette(profile.relationship);
                        return (
                          <DropdownMenuItem
                            key={profile.id}
                            onClick={() => handleSelectProfile(profile)}
                            className="flex items-center justify-between gap-2 rounded-lg py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${palette.avatarBg} ${palette.avatarText}`}
                              >
                                {profile.name.slice(0, 1)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-foreground">
                                  {profile.name}
                                </p>
                                {profile.relationship && (
                                  <p className="truncate text-[11px] text-muted-foreground">
                                    {profile.relationship}
                                  </p>
                                )}
                              </div>
                            </div>
                            {isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
                          </DropdownMenuItem>
                        );
                      })
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => navigate("/profiles/new")}
                      className="rounded-lg text-xs font-medium text-primary"
                    >
                      <Plus className="size-3.5" />
                      <span>新建人物档案</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {selectedProfile && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/75 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-semibold text-tone-indigo">
                      已关联档案：{selectedProfile.name}
                    </span>
                    {selectedProfile.relationship && (
                      <span className="rounded-full bg-card px-2 py-0.5 text-[11px] text-muted-foreground">
                        {selectedProfile.relationship}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProfile(null);
                      setRoleBackground("");
                    }}
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                    aria-label="取消关联档案"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {PRESET_ROLES.map((role) => {
                  const isActive = !selectedProfile && roleBackground === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={isGenerating || isUploadingImage}
                      onClick={() => handleSelectRole(role)}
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
              </div>
            </div>

            {/* 真实意图 + 快捷灵感胶囊 */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                您的真实意图 <span className="text-tone-coral">*</span>
              </label>
              <Textarea
                placeholder="说一句你心里真实想达到的效果，不用纠结措辞…"
                value={userIntent}
                onChange={(e) => setUserIntent(e.target.value)}
                rows={2}
                disabled={isGenerating}
                className="resize-none rounded-xl border-input bg-card px-3.5 py-2.5 text-sm shadow-none focus-visible:border-primary focus-visible:ring-primary/15"
              />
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

            {/* 模型选择 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground">AI 模型</label>
                <span className="text-xs text-muted-foreground">
                  本次消耗 {selectedModelCost} 点 · 今日剩 {remainingQuota} 点
                </span>
              </div>
              <ModelSelector
                value={modelPreference}
                onChange={setModelPreference}
                disabled={isGenerating}
              />
            </div>

            {/* 操作按钮 */}
            <div className="flex items-center gap-2.5 pt-1">
              <Button
                onClick={handleGenerate}
                disabled={
                  isGenerating ||
                  isUploadingImage ||
                  (!isUnlimited && remainingQuota < selectedModelCost)
                }
                className="h-11 flex-1 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
              >
                {isGenerating ? (
                  <>
                    <Spinner className="mr-2" />
                    正在组织措辞...
                  </>
                ) : isUploadingImage ? (
                  <>
                    <Spinner className="mr-2" />
                    图片上传中...
                  </>
                ) : (
                  <>
                    <IconCompose className="mr-1.5 size-4" />
                    生成 5 条回复建议
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleReset}
                disabled={isGenerating || isUploadingImage}
                className="h-11 rounded-xl border-border bg-card px-4 text-sm text-muted-foreground shadow-none hover:bg-secondary hover:text-foreground"
              >
                清空
              </Button>
            </div>
          </div>
        </section>

        {/* 右侧：回复建议列表 */}
        <section
          ref={suggestionsSectionRef}
          className="space-y-4 scroll-mt-20 animate-fade-in-up animation-delay-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                回复建议
              </h2>
              {suggestions.length > 0 && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {suggestions.length} 条
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {suggestions.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerate}
                  disabled={isGenerating || isRegenerating || isUploadingImage}
                  className="h-8 rounded-lg border-border bg-card text-xs shadow-none hover:bg-secondary"
                >
                  {isRegenerating ? (
                    <Spinner className="mr-1.5 size-3.5" />
                  ) : (
                    <RefreshCw className="mr-1.5 size-3.5" />
                  )}
                  换一批
                </Button>
              )}
              <QuotaIndicator overrideRemainingQuota={remainingQuota} />
            </div>
          </div>

          {isGenerating ? (
            <ReplySkeletonList
              subtitle={
                selectedProfile
                  ? `正在结合「${selectedProfile.name}」的档案，拆解 5 种表达角度…`
                  : "正在结合关系与语境，拆解 5 种表达角度…"
              }
            />
          ) : suggestions.length === 0 ? (
            <div className="warm-card flex flex-col items-center px-6 py-11 text-center">
              <IllustrationEmptyReplies className="mb-4 size-18" />
              <p className="text-sm font-medium text-foreground">
                填好左侧内容，这里会为你展开 5 种不同分寸的回复
              </p>
              <p className="mt-1.5 max-w-xs text-xs leading-5 text-muted-foreground">
                每条回复都会标注表达风格与推荐理由，选中后还能一键进入「继续聊」留存上下文。
              </p>

              <div className="mt-6 w-full border-t border-border/80 pt-5">
                <p className="mb-2.5 text-xs font-medium text-muted-foreground">
                  也可以点下面常见场景直接试一下：
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {STARTER_EXAMPLES.map((example) => (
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
            </div>
          ) : (
            <div className="space-y-3">
              {suggestions.map((suggestion) => (
                <ReplySuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  onCopy={handleCopy}
                  onContinue={handleOpenContinue}
                  isFavorite={favorites.has(suggestion.id)}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <Dialog
        open={!!continueSuggestion}
        onOpenChange={(open) => !open && setContinueSuggestion(null)}
      >
        <DialogContent className="rounded-2xl border-border">
          <DialogHeader>
            <DialogTitle>开启继续聊</DialogTitle>
            <DialogDescription>
              先确认你实际发给对方的话。你可以按自己的语气微调，后续 AI 会按这段真实对话继续衔接上下文。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              我实际发出的内容
            </label>
            <Textarea
              value={sentReplyDraft}
              onChange={(event) => setSentReplyDraft(event.target.value)}
              rows={5}
              maxLength={500}
              disabled={isCreatingChat}
              className="resize-none rounded-xl border-input"
            />
            <p className="text-right text-xs text-muted-foreground">
              {sentReplyDraft.length}/500
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setContinueSuggestion(null)}
              disabled={isCreatingChat}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              onClick={handleCreateContinueChat}
              disabled={isCreatingChat || !sentReplyDraft.trim()}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {isCreatingChat && <Spinner className="mr-2" />}
              进入继续聊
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
