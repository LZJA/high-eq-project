import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { profileAPI, replyAPI, replyChatAPI } from "@/lib/api";
import { AI_MODELS, PersonProfile } from "@/types";
import { PageShell } from "@/components/PageShell";
import { QuotaIndicator } from "@/components/QuotaIndicator";
import { ModelSelector } from "@/components/ModelSelector";
import { useQuota } from "@/hooks/useQuota";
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
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { ArrowLeft, Heart, RefreshCw, X } from "lucide-react";
import { ImagePreview } from "@/components/ImagePreview";
import { uploadChatImageToOss } from "@/lib/oss";
import {
  IconCompose,
  IconScreenshot,
  IllustrationEmptyReplies,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";
import {
  ReplySuggestionCard,
  ReplySkeletonList,
  type SuggestionCardData,
} from "@/components/ReplySuggestionCard";

interface PersonProfileChatProps {
  profileId: string;
}

const QUICK_INTENTS = [
  "委婉拒绝，不伤关系",
  "先安抚情绪再沟通",
  "礼貌推进，明确节点",
  "轻松幽默化解尴尬",
  "拉近距离，自然升温",
];

export default function PersonProfileChat({ profileId }: PersonProfileChatProps) {
  const [, setLocation] = useLocation();
  const { remainingQuota, isUnlimited, tier, refresh: refreshQuota } = useQuota();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [chatContent, setChatContent] = useState("");
  const [userIntent, setUserIntent] = useState("");
  const [modelPreference, setModelPreference] = useState("deepseek-v4-flash");
  const [suggestions, setSuggestions] = useState<SuggestionCardData[]>([]);
  const [generatedHistoryId, setGeneratedHistoryId] = useState<string | null>(null);
  const [continueSuggestion, setContinueSuggestion] = useState<SuggestionCardData | null>(null);
  const [sentReplyDraft, setSentReplyDraft] = useState("");
  const [isGeneratedFavorite, setIsGeneratedFavorite] = useState(false);
  const [chatImage, setChatImage] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const selectedModel = AI_MODELS.find((m) => m.value === modelPreference);
  const supportsImage = selectedModel?.supportsImage || false;
  const selectedModelCost = selectedModel?.costPoints ?? 1;
  const canUseImageModels = tier === "lite" || tier === "pro";

  useEffect(() => {
    loadProfile();
  }, [profileId]);

  useEffect(() => {
    if (!supportsImage && chatImage) {
      setChatImage(null);
    }
  }, [supportsImage, chatImage]);

  const loadProfile = async () => {
    try {
      const response = await profileAPI.getProfile(profileId);
      setProfile(response.data);
    } catch {
      toast.error("加载人物档案失败");
      setLocation("/profiles");
    } finally {
      setIsLoading(false);
    }
  };

  const buildRoleBackground = () => {
    if (!profile) return "";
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
        toast.success("图片上传成功");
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
        onClick: () => setLocation("/orders"),
      },
    });
  };

  const handleQuickIntent = (intent: string) => {
    setUserIntent((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return intent;
      if (trimmed.includes(intent)) return prev;
      return `${trimmed}，${intent}`;
    });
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
    if (!userIntent.trim()) {
      toast.error("请输入您的真实意图");
      return;
    }
    if (!isUnlimited && remainingQuota < selectedModelCost) {
      const upgradeMessage =
        tier === "free"
          ? "今日点数不足，请升级到 Lite 获取更多点数"
          : `当前模型需要 ${selectedModelCost} 点，今日剩余 ${remainingQuota} 点，请切换模型或升级会员`;
      toast.error(upgradeMessage);
      return;
    }

    setIsGenerating(true);
    setSuggestions([]);
    try {
      const response = await replyAPI.generateReplies({
        chatContent,
        roleBackground: buildRoleBackground(),
        userIntent,
        modelPreference,
        personProfileId: profileId,
        chatImage,
      });

      setSuggestions(response.data.suggestions || []);
      setGeneratedHistoryId(response.data.historyId || null);
      setIsGeneratedFavorite(false);
      refreshQuota();
      toast.success("回复建议已生成");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "生成失败，请稍后重试");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const handleRegenerate = async () => {
    if (!generatedHistoryId) {
      toast.error("请先生成回复");
      return;
    }
    if (!isUnlimited && remainingQuota < selectedModelCost) {
      toast.error(`当前模型需要 ${selectedModelCost} 点，今日剩余 ${remainingQuota} 点`);
      return;
    }

    setIsRegenerating(true);
    try {
      const response = await replyAPI.regenerateReplies(generatedHistoryId, {
        modelPreference,
        excludeSuggestionIds: suggestions.map((s) => s.id),
        excludeContents: suggestions.map((s) => s.content),
      });
      setSuggestions(response.data.suggestions || []);
      refreshQuota();
      toast.success("已换一批新的表达");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "换一批失败，请稍后重试");
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleOpenContinue = (suggestion: SuggestionCardData) => {
    if (!generatedHistoryId) {
      toast.error("请先生成回复");
      return;
    }
    setContinueSuggestion(suggestion);
    setSentReplyDraft(suggestion.content);
  };

  const handleCreateContinueChat = async () => {
    if (!generatedHistoryId || !continueSuggestion) return;
    if (!sentReplyDraft.trim()) {
      toast.error("请输入你实际发给对方的话");
      return;
    }

    setIsCreatingChat(true);
    try {
      const response = await replyChatAPI.createSession({
        historyId: generatedHistoryId,
        suggestionId: continueSuggestion.id,
        sentReply: sentReplyDraft,
      });
      toast.success("已开启继续聊");
      setLocation(`/reply-chat/${response.data.id}`);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "开启继续聊失败");
    } finally {
      setIsCreatingChat(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (!generatedHistoryId) {
      toast.error("请先生成回复");
      return;
    }
    try {
      await profileAPI.toggleProfileHistoryFavorite(profileId, generatedHistoryId);
      const nextFavorite = !isGeneratedFavorite;
      setIsGeneratedFavorite(nextFavorite);
      toast.success(nextFavorite ? "已加入收藏" : "已取消收藏");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "收藏失败");
    }
  };

  const handleReset = () => {
    setChatContent("");
    setChatImage(null);
    setUserIntent("");
    setSuggestions([]);
    setGeneratedHistoryId(null);
    setIsGeneratedFavorite(false);
  };

  const handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    setLocation("/profiles");
  };

  if (isLoading) {
    return (
      <PageShell activePage="profiles">
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </PageShell>
    );
  }

  if (!profile) return null;

  const palette = getRelationshipPalette(profile.relationship);

  return (
    <PageShell activePage="profiles">
      {/* 顶部档案上下文条 */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleGoBack}
            className="h-9 rounded-lg px-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <ArrowLeft className="mr-1.5 size-4" />
            返回
          </Button>

          <div className="flex items-center gap-2.5">
            <div
              className={`flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${palette.avatarBg} ${palette.avatarText}`}
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="size-10 rounded-full object-cover"
                />
              ) : (
                profile.name.slice(0, 1)
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-foreground sm:text-lg">
                  {profile.name}
                </h1>
                {profile.relationship && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${palette.badgeClass}`}
                  >
                    {profile.relationship}
                  </span>
                )}
              </div>
              {profile.personality && (
                <p className="line-clamp-1 max-w-md text-xs text-muted-foreground">
                  {profile.personality}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation(`/profiles/${profileId}`)}
            className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
          >
            查看完整档案
          </Button>
          <QuotaIndicator overrideRemainingQuota={remainingQuota} />
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        {/* 左侧输入卡片 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="space-y-5">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                {profile.name} 说了什么 <span className="text-tone-coral">*</span>
              </label>
              <div className="overflow-hidden rounded-xl border border-input bg-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                <Textarea
                  placeholder={`输入 ${profile.name} 对你说的话...`}
                  value={chatContent}
                  onChange={(e) => setChatContent(e.target.value)}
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
                        className="h-20 w-20 cursor-pointer rounded-lg border border-border object-cover"
                        onClick={() => setPreviewImage(chatImage)}
                      />
                      <button
                        type="button"
                        onClick={() => setChatImage(null)}
                        disabled={isGenerating || isUploadingImage}
                        className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-foreground text-background shadow-sm"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border/80 bg-secondary/45 px-3 py-2">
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary"
                  >
                    {isUploadingImage ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <IconScreenshot className="size-3.5 text-primary" />
                    )}
                    <span>{isUploadingImage ? "图片上传中..." : "上传聊天截图"}</span>
                  </button>
                  <span className="text-xs text-muted-foreground">{chatContent.length} 字</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                您的真实意图 <span className="text-tone-coral">*</span>
              </label>
              <Textarea
                placeholder="描述您想要达到的目的，比如：委婉拒绝、表达感谢、缓和气氛..."
                value={userIntent}
                onChange={(e) => setUserIntent(e.target.value)}
                rows={2}
                disabled={isGenerating}
                className="resize-none rounded-xl border-input bg-card px-3.5 py-2.5 text-sm shadow-none"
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
                disabled={isGenerating || isUploadingImage}
              />
            </div>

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
                    正在结合档案生成...
                  </>
                ) : isUploadingImage ? (
                  <>
                    <Spinner className="mr-2" />
                    图片上传中...
                  </>
                ) : (
                  <>
                    <IconCompose className="mr-1.5 size-4" />
                    生成回复建议
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={handleReset}
                disabled={isGenerating || isUploadingImage}
                className="h-11 rounded-xl border-border bg-card px-4 text-sm text-muted-foreground shadow-none"
              >
                清空
              </Button>
            </div>
          </div>
        </section>

        {/* 右侧建议列表 */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">回复建议</h2>
              {suggestions.length > 0 && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {suggestions.length} 条
                </span>
              )}
            </div>
            {suggestions.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerate}
                  disabled={isGenerating || isRegenerating || isUploadingImage}
                  className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
                >
                  {isRegenerating ? (
                    <Spinner className="mr-1.5 size-3.5" />
                  ) : (
                    <RefreshCw className="mr-1.5 size-3.5" />
                  )}
                  换一批
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToggleFavorite}
                  className={`h-8 rounded-lg border-border text-xs shadow-none ${
                    isGeneratedFavorite
                      ? "border-tone-coral-border bg-tone-coral-soft text-tone-coral"
                      : "bg-card"
                  }`}
                >
                  <Heart
                    className={`mr-1.5 size-3.5 ${
                      isGeneratedFavorite ? "fill-[#D96B4F] text-tone-coral" : ""
                    }`}
                  />
                  {isGeneratedFavorite ? "已收藏" : "收藏本次"}
                </Button>
              </div>
            )}
          </div>

          {isGenerating ? (
            <ReplySkeletonList subtitle={`正在结合「${profile.name}」的性格与关系，整理 5 条回复…`} />
          ) : suggestions.length === 0 ? (
            <div className="warm-card flex flex-col items-center px-6 py-12 text-center">
              <IllustrationEmptyReplies className="mb-4 size-18" />
              <p className="text-sm font-medium text-foreground">
                输入 {profile.name} 说的话后点击生成
              </p>
              <p className="mt-1.5 max-w-xs text-xs leading-5 text-muted-foreground">
                AI 会参考你保存的关系、性格和相处细节，给出更贴近你们日常分寸的回复。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {suggestions.map((suggestion) => (
                <ReplySuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  onCopy={handleCopy}
                  onContinue={handleOpenContinue}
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
              先确认你实际发给 {profile.name} 的话。按自己的习惯改一下，后续上下文会更准确。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium">我实际发出的内容</label>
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
              className="rounded-xl bg-primary text-primary-foreground"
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
