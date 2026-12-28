import { toast } from "sonner";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Check, Copy, Crown, Heart, ArrowRight, Bookmark, SlidersHorizontal, RotateCcw, SendHorizontal, X } from "lucide-react";
import { getStyleTone } from "@/components/icons/BrandIcons";
import { SubtextInsightCard } from "@/components/SubtextInsightCard";
import { VoiceInputButton, appendVoiceText } from "@/components/VoiceInputButton";
import type { SubtextInsight } from "@/lib/api";

export interface SuggestionCardData {
  id: string;
  content: string;
  reason?: string;
  styleLabel?: string;
  isAdopted?: boolean | number;
}

export const REFINE_GOALS = [
  { key: "缩短一点，更简洁利落", label: "缩短一点" },
  { key: "语气再柔和委婉一点，更照顾对方情绪", label: "再软一点" },
  { key: "更有边界感，不卑不亢但保持礼貌", label: "更有边界" },
  { key: "加一点自然轻松的幽默感，缓和气氛", label: "加点幽默" },
  { key: "更像真实微信聊天口语，去掉书面味", label: "更口语化" },
] as const;

interface ReplySuggestionCardProps {
  suggestion: SuggestionCardData;
  onCopy: (content: string) => void | Promise<void>;
  onChangeVersion?: (item: SuggestionCardData) => void;
  original?: SuggestionCardData;
  onContinue?: (suggestion: SuggestionCardData) => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (suggestionId: string) => void;
  onSavePhrase?: (suggestion: SuggestionCardData) => Promise<void> | void;
  isPhraseSaved?: boolean;
  onRefine?: (
    suggestion: SuggestionCardData,
    refineGoal: string,
  ) => Promise<{ content: string; reason?: string; styleLabel?: string } | null>;
  secondaryAction?: {
    label: string;
    onClick: (suggestion: SuggestionCardData) => void;
  };
  shortcutIndex?: number;
  compact?: boolean;
  isTopPick?: boolean;
  topPickReason?: string;
}

/**
 * 统一的候选回复卡片（v2.0：语义风格徽章 + 快捷键提示 + 首选力荐 + 分条逐句复制 + 单条原地微调 + 单条收藏入库）
 */
export function ReplySuggestionCard({
  suggestion,
  onCopy,
  original,
  onChangeVersion,
  onContinue,
  continueLabel = "以此继续聊",
  continueDisabled = false,
  isFavorite,
  onToggleFavorite,
  onSavePhrase,
  isPhraseSaved = false,
  onRefine,
  secondaryAction,
  shortcutIndex,
  compact = false,
  isTopPick = false,
  topPickReason,
}: ReplySuggestionCardProps) {
  const [copied, setCopied] = useState(false);
  const [copiedBubbleIdx, setCopiedBubbleIdx] = useState<number | null>(null);
  const [isRefining, setIsRefining] = useState(false);
  const [isRefineOpen, setIsRefineOpen] = useState(false);
  const [customRefineGoal, setCustomRefineGoal] = useState("");
  const [isSavingPhrase, setIsSavingPhrase] = useState(false);
  const [refinedState, setRefinedState] = useState<{
    content: string;
    reason?: string;
    styleLabel?: string;
    goalLabel: string;
  } | null>(null);

  const activeContent = refinedState?.content || suggestion.content;
  const activeReason = refinedState?.reason ?? suggestion.reason;
  const activeStyleLabel = refinedState?.styleLabel || suggestion.styleLabel;

  const tone = getStyleTone(activeStyleLabel);
  const StyleIcon = tone.icon;

  const activeSuggestion: SuggestionCardData = {
    ...suggestion,
    content: activeContent,
    reason: activeReason,
    styleLabel: activeStyleLabel,
  };

  const handleCopyClick = async () => {
    try {
      await onCopy(activeContent);
    } catch {
      toast.error("复制失败，请长按选中文字复制");
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleRefineGoal = async (goalPrompt: string, goalLabel: string) => {
    const cleanedPrompt = goalPrompt.trim();
    if (!onRefine || isRefining || !cleanedPrompt) return;
    setIsRefining(true);
    setIsRefineOpen(false);
    try {
      const result = await onRefine(activeSuggestion, cleanedPrompt);
      if (result?.content) {
        setCustomRefineGoal("");
        if (onChangeVersion) {
          onChangeVersion({
            ...activeSuggestion,
            content: result.content,
            reason: result.reason,
            styleLabel: result.styleLabel || activeStyleLabel,
          });
          return;
        }
        setRefinedState({
          content: result.content,
          reason: result.reason,
          styleLabel: result.styleLabel || activeStyleLabel,
          goalLabel,
        });
      }
    } finally {
      setIsRefining(false);
    }
  };

  const handleCustomRefineSubmit = () => {
    const trimmed = customRefineGoal.trim();
    if (!trimmed) return;
    const shortLabel = trimmed.length > 10 ? `${trimmed.slice(0, 10)}…` : trimmed;
    void handleRefineGoal(trimmed, shortLabel);
  };

  const handleSavePhraseClick = async () => {
    if (!onSavePhrase || isSavingPhrase) return;
    setIsSavingPhrase(true);
    try {
      await onSavePhrase(activeSuggestion);
    } finally {
      setIsSavingPhrase(false);
    }
  };

  const handleCopyBubbleClick = async (line: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(line);
    } catch {
      toast.error("复制失败，请长按选中文字复制");
      return;
    }
    setCopiedBubbleIdx(idx);
    toast.success(`已复制第 ${idx + 1} 条`);
    window.setTimeout(() => {
      setCopiedBubbleIdx((curr) => (curr === idx ? null : curr));
    }, 1500);
  };

  const isAdoptedFlag = suggestion.isAdopted === true || suggestion.isAdopted === 1;
  const splitMessages = activeContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const isMultiBubble = splitMessages.length >= 2 && splitMessages.length <= 3;

  return (
    <article
      className={`warm-card warm-card-hover flex flex-col ${
        compact ? "p-3 gap-2" : "p-3.5 sm:p-4 gap-2.5"
      } ${
        isAdoptedFlag
          ? "border-tone-sage-border bg-tone-sage-soft/45"
          : isTopPick
            ? "border-tone-purple-border ring-1 ring-tone-purple-border/70 bg-gradient-to-b from-tone-purple-soft/30 to-card"
            : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {typeof shortcutIndex === "number" && (
            <kbd
              title={`按键盘数字键 ${shortcutIndex} 快速复制`}
              className="hidden sm:inline-flex size-5 items-center justify-center rounded-md border border-border bg-secondary/70 font-mono text-[10px] font-medium text-muted-foreground"
            >
              {shortcutIndex}
            </kbd>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badgeClass}`}
          >
            <StyleIcon className="size-3.5 shrink-0" />
            <span>{activeStyleLabel || "自然得体"}</span>
          </span>
          {isTopPick && (
            <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-semibold text-tone-purple">
              <Crown className="size-3 shrink-0" />
              <span>本轮最稳首选</span>
            </span>
          )}
          {isMultiBubble && (
            <span
              title="建议在微信里分条发送，更有真人聊天节奏"
              className="inline-flex items-center rounded-full border border-border/80 bg-secondary/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
            >
              分 {splitMessages.length} 条连发
            </span>
          )}
          {isAdoptedFlag && (
            <span className="inline-flex items-center gap-1 rounded-full border border-tone-sage-border bg-tone-sage-soft px-2 py-0.5 text-[11px] font-medium text-tone-sage">
              <Check className="size-3" />
              已采用
            </span>
          )}
          {original && onChangeVersion && (
            <button
              type="button"
              className="rounded-lg bg-accent px-2 py-1 text-xs text-accent-foreground"
              onClick={() => onChangeVersion(original)}
            >
              还原原句 ↶
            </button>
          )}
          {refinedState && (
            <button
              type="button"
              onClick={() => setRefinedState(null)}
              className="inline-flex items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2 py-0.5 text-[11px] font-medium text-tone-indigo transition-colors hover:bg-tone-indigo-soft-hover"
              title="点击还原微调前的原句"
            >
              <span>已微调 · {refinedState.goalLabel}</span>
              <RotateCcw className="size-2.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onSavePhrase && (
            <button
              type="button"
              disabled={isSavingPhrase || isRefining}
              onClick={handleSavePhraseClick}
              aria-label={isPhraseSaved ? "已存入话术库" : "存单条到话术库"}
              title={isPhraseSaved ? "已存入话术库" : "存单条到话术库"}
              className={`inline-flex size-8 sm:h-7 sm:w-auto items-center justify-center gap-1 rounded-lg border sm:px-2 text-[11px] font-medium transition-colors active:scale-95 ${
                isPhraseSaved
                  ? "border-tone-coral-border bg-tone-coral-soft text-tone-coral"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-secondary hover:text-foreground"
              }`}
            >
              {isSavingPhrase ? (
                <Spinner className="size-3" />
              ) : (
                <Bookmark
                  className={`size-3.5 ${isPhraseSaved ? "fill-[#D96B4F] text-tone-coral" : ""}`}
                />
              )}
              <span className="hidden sm:inline">{isPhraseSaved ? "已收藏" : "存话术"}</span>
            </button>
          )}

          {onToggleFavorite && !onSavePhrase && (
            <button
              type="button"
              onClick={() => onToggleFavorite(suggestion.id)}
              aria-label={isFavorite ? "取消收藏" : "收藏"}
              title={isFavorite ? "取消收藏" : "收藏"}
              className={`inline-flex size-8 items-center justify-center rounded-lg border border-transparent transition-colors ${
                isFavorite
                  ? "bg-tone-coral-soft text-tone-coral"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <Heart
                className={`size-4 transition-transform ${
                  isFavorite ? "fill-[#D96B4F] text-tone-coral scale-105" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {isMultiBubble ? (
        <div className="space-y-1.5">
          {splitMessages.map((line, i) => (
            <div
              key={i}
              className="flex items-start gap-2 rounded-xl bg-secondary/35 px-3 py-1.5"
            >
              <span className="mt-1 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-card text-[10px] font-medium text-muted-foreground ring-1 ring-border/80">
                {i + 1}
              </span>
              <p
                className={`min-w-0 flex-1 whitespace-pre-wrap text-foreground font-normal ${
                  compact ? "text-sm leading-6" : "text-[14.5px] sm:text-[15px] leading-6"
                }`}
              >
                {line}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyBubbleClick(line, i)}
                aria-label={`复制第 ${i + 1} 条`}
                title={`单独复制第 ${i + 1} 条`}
                className={`mt-0.5 inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors active:scale-95 ${
                  copiedBubbleIdx === i
                    ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                    : "border-border/80 bg-card/85 text-muted-foreground hover:bg-card hover:text-foreground"
                }`}
              >
                {copiedBubbleIdx === i ? (
                  <Check className="size-3" />
                ) : (
                  <Copy className="size-3" />
                )}
                <span>{copiedBubbleIdx === i ? "已复制" : `第${i + 1}条`}</span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p
          className={`whitespace-pre-wrap text-foreground font-normal ${
            compact ? "text-sm leading-6" : "text-[14.5px] sm:text-[15px] leading-6 sm:leading-7"
          }`}
        >
          {activeContent}
        </p>
      )}

      {isTopPick && topPickReason?.trim() && (
        <div className="flex items-start gap-2 rounded-xl border border-tone-purple-border bg-tone-purple-soft/65 px-2.5 py-1.5 text-[12px] leading-5">
          <span className="mt-[1px] inline-flex h-[18px] shrink-0 items-center rounded bg-card/85 px-1.5 text-[10px] font-semibold leading-none text-tone-purple">
            军师力荐
          </span>
          <span className="min-w-0 flex-1 text-foreground/85">{topPickReason.trim()}</span>
        </div>
      )}

      {activeReason && (() => {
        const [effectPart, reasonPart] = activeReason
          .split(/\|\|\|推荐理由\|\|\|/)
          .map((part) => part.trim());
        return (
          <div className="space-y-1.5">
            {effectPart && (
              <div className="flex items-start gap-2 rounded-xl bg-secondary/50 px-2.5 py-1.5 text-[12px] leading-5">
                <span className="mt-[1px] inline-flex h-[18px] shrink-0 items-center rounded bg-tone-indigo-soft px-1.5 text-[10px] font-semibold leading-none text-tone-indigo dark:bg-primary/15 dark:text-primary">
                  预判效果
                </span>
                <span className="min-w-0 flex-1 text-foreground/80">{effectPart}</span>
              </div>
            )}
            {reasonPart && (
              <div className="flex items-start gap-2 rounded-xl bg-secondary/35 px-2.5 py-1.5 text-[12px] leading-5">
                <span className="mt-[1px] inline-flex h-[18px] shrink-0 items-center rounded bg-tone-sage-soft px-1.5 text-[10px] font-semibold leading-none text-tone-sage">
                  推荐理由
                </span>
                <span className="min-w-0 flex-1 text-foreground/80">{reasonPart}</span>
              </div>
            )}
          </div>
        );
      })()}

      <div className="reply-actions flex flex-wrap items-center justify-end gap-1.5 border-t border-border/80 pt-2.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isRefining}
          onClick={handleCopyClick}
          className={`h-8.5 sm:h-8 gap-1 rounded-lg border-border bg-card px-3 text-xs font-medium shadow-none transition-all active:scale-[0.97] ${
            copied
              ? "!border-tone-sage-border !bg-tone-sage-soft !text-tone-sage hover:!bg-tone-sage-soft hover:!text-tone-sage"
              : "hover:bg-secondary"
          }`}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "已复制" : "复制"}
        </Button>

        {onRefine && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefining || isAdoptedFlag}
            aria-expanded={isRefineOpen}
            onClick={() => setIsRefineOpen((open) => !open)}
            className={`h-8.5 sm:h-8 gap-1 rounded-lg border px-3 text-xs font-medium shadow-none transition-all active:scale-[0.97] ${
              isRefineOpen
                ? "border-primary/40 bg-tone-indigo-soft/80 text-primary hover:bg-tone-indigo-soft dark:bg-primary/15"
                : "border-border bg-card text-foreground/85 hover:bg-secondary"
            }`}
          >
            {isRefining ? (
              <Spinner className="size-3" />
            ) : (
              <SlidersHorizontal
                className={`size-3.5 ${isRefineOpen ? "text-primary" : "text-muted-foreground"}`}
              />
            )}
            {isRefining ? "微调中..." : "微调"}
          </Button>
        )}

        {onContinue && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={continueDisabled || isAdoptedFlag || isRefining}
            onClick={() => onContinue(activeSuggestion)}
            className="h-8.5 sm:h-8 gap-1 rounded-lg bg-tone-indigo-soft px-3 text-xs font-medium text-tone-indigo shadow-none transition-all active:scale-[0.97] hover:bg-tone-indigo-soft-hover dark:bg-accent dark:text-accent-foreground"
          >
            <span>{isAdoptedFlag ? "已记入" : continueLabel}</span>
            <ArrowRight className="size-3" />
          </Button>
        )}

        {secondaryAction && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => secondaryAction.onClick(activeSuggestion)}
            className="h-8.5 sm:h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            {secondaryAction.label}
          </Button>
        )}
      </div>

      {onRefine && isRefineOpen && !isAdoptedFlag && (
        <div className="space-y-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/45 p-2.5 dark:border-primary/25 dark:bg-primary/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">
              单条原地微调 · 1 点（点标签或输入自定义改法）
            </span>
            <button
              type="button"
              aria-label="收起微调面板"
              onClick={() => setIsRefineOpen(false)}
              className="rounded-md p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {REFINE_GOALS.map((goal) => (
              <button
                key={goal.label}
                type="button"
                disabled={isRefining}
                onClick={() => handleRefineGoal(goal.key, goal.label)}
                className="rounded-full border border-border/90 bg-card px-3 py-1.5 text-xs font-medium text-foreground/85 transition-colors active:scale-[0.97] hover:border-primary/40 hover:bg-tone-indigo-soft/70 hover:text-primary dark:hover:bg-primary/15"
              >
                {goal.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              maxLength={160}
              value={customRefineGoal}
              disabled={isRefining}
              onChange={(e) => setCustomRefineGoal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && customRefineGoal.trim()) {
                  e.preventDefault();
                  handleCustomRefineSubmit();
                }
              }}
              placeholder="输入或口述想法，如：顺便约周末吃饭…"
              className="h-9 min-w-[160px] flex-1 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <VoiceInputButton
              variant="icon"
              label="语音输入微调想法"
              disabled={isRefining}
              className="size-9 rounded-lg"
              onTranscript={(spoken) =>
                setCustomRefineGoal((prev) => appendVoiceText(prev, spoken, 160))
              }
            />
            <Button
              type="button"
              size="sm"
              disabled={isRefining || !customRefineGoal.trim()}
              onClick={handleCustomRefineSubmit}
              className="h-9 shrink-0 gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90"
            >
              <SendHorizontal className="size-3.5" />
              <span>微调</span>
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

/**
 * 生成中的温润骨架屏（与最终「1 张潜台词卡 + 上下并列回复流」一致：先占位潜台词卡与第 1 条回复卡，后续流式自然向下生长，零跳动）
 */
export function ReplySkeletonList({
  subtitle = "正在解读潜台词并准备 5 种表达角度…",
}: {
  subtitle?: string;
}) {
  return (
    <div className="space-y-2.5 sm:space-y-3" role="status" aria-live="polite">
      {/* 潜台词诊断卡骨架 */}
      <div className="rounded-2xl border border-tone-coral-border bg-gradient-to-br from-card to-tone-coral-soft/65 p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-tone-coral">
            <span className="relative flex size-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C4553A]/55 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-[#C4553A]" />
            </span>
            <span>{subtitle}</span>
          </div>
          <div className="h-5 w-16 animate-pulse rounded-full bg-tone-coral-soft/70" />
        </div>
        <div className="h-3.5 w-11/12 animate-pulse rounded bg-tone-coral-soft/55" />
        <div className="h-8 w-full animate-pulse rounded-xl bg-tone-amber-soft/90" />
      </div>

      {/* 第 1 条回复轻占位（后续流式向下自然生长，不造成屏幕塌缩跳动） */}
      <div className="warm-card space-y-3 p-3.5 sm:p-4">
        <div className="h-5 w-20 animate-pulse rounded-full bg-secondary" />
        <div className="space-y-2">
          <div className="h-4 w-full animate-pulse rounded bg-secondary" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-secondary" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-secondary/75" />
        </div>
        <div className="flex gap-2 border-t border-border/80 pt-2.5">
          <div className="h-8 w-16 animate-pulse rounded-lg bg-secondary/80" />
          <div className="h-8 w-16 animate-pulse rounded-lg bg-secondary/60" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-secondary/60" />
        </div>
      </div>
    </div>
  );
}

export interface StreamingReplyItem extends SuggestionCardData {
  index: number;
  complete?: boolean;
}

/**
 * 垂直流式输出实时列表（与最终上下并列布局完全一致：顶部潜台词逐字输出，下方 5 条回复自上而下依次逐字生长，零跳动）
 */
export function StreamingReplyDeck({
  insight,
  items,
  mode = "reply",
  stage,
  onCopy,
}: {
  insight?: SubtextInsight | null;
  items: StreamingReplyItem[];
  mode?: "reply" | "rewrite" | string;
  stage?: string;
  onCopy?: (content: string) => void | Promise<void>;
}) {
  const ordered = [...items].sort((a, b) => a.index - b.index);
  const completedCount = ordered.filter((i) => i.complete).length;
  const lastItem = ordered[ordered.length - 1];
  const showNextPlaceholder = ordered.length < 5 && (!lastItem || lastItem.complete);

  return (
    <div className="space-y-2.5 sm:space-y-3" role="status" aria-live="polite">
      {insight ? (
        <SubtextInsightCard insight={insight} mode={mode} />
      ) : (
        <div className="rounded-2xl border border-tone-coral-border bg-gradient-to-br from-card to-tone-coral-soft/65 p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-tone-coral">
            <span className="relative flex size-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C4553A]/55 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-[#C4553A]" />
            </span>
            <span>{stage || "正在拆解潜台词…"}</span>
          </div>
          <div className="h-3.5 w-10/12 animate-pulse rounded bg-tone-coral-soft/55" />
        </div>
      )}

      <div className="flex items-center justify-between px-0.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-primary">
          <span className="relative flex size-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-primary" />
          </span>
          <span>
            {ordered.length > 0
              ? `正在生成回复（${Math.min(5, Math.max(completedCount, ordered.length))}/5）…`
              : stage || "正在构思 5 条回复…"}
          </span>
        </span>
        <span>完成后解锁微调与收藏</span>
      </div>

      {ordered.map((item) => {
        const tone = getStyleTone(item.styleLabel);
        const StyleIcon = tone.icon;
        const itemIsTopPick = insight?.topPickIndex === item.index;
        return (
          <article
            key={item.id || item.index}
            className={`warm-card flex flex-col gap-2.5 p-3.5 sm:p-4 ${
              itemIsTopPick
                ? "border-tone-purple-border ring-1 ring-tone-purple-border/70 bg-gradient-to-b from-tone-purple-soft/30 to-card"
                : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <kbd className="hidden sm:inline-flex size-5 items-center justify-center rounded-md border border-border bg-secondary/70 font-mono text-[10px] font-medium text-muted-foreground">
                  {item.index + 1}
                </kbd>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badgeClass}`}
                >
                  <StyleIcon className="size-3.5 shrink-0" />
                  <span>{item.styleLabel || "生成中"}</span>
                </span>
                {itemIsTopPick && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-semibold text-tone-purple">
                    <Crown className="size-3 shrink-0" />
                    <span>本轮最稳首选</span>
                  </span>
                )}
              </div>
              {!item.complete && (
                <span className="text-[11px] text-muted-foreground">正在输入…</span>
              )}
            </div>

            <p className="whitespace-pre-wrap text-[14.5px] sm:text-[15px] leading-6 sm:leading-7 text-foreground font-normal">
              {item.content}
              {!item.complete && (
                <span className="ml-0.5 inline-block h-4 w-1.5 align-middle bg-primary/70 animate-pulse rounded-xs" />
              )}
            </p>

            {item.reason && (
              <div className="flex items-start gap-2 rounded-xl bg-secondary/50 px-2.5 py-1.5 text-[12px] leading-5">
                <span className="mt-[1px] inline-flex h-[18px] shrink-0 items-center rounded bg-tone-indigo-soft px-1.5 text-[10px] font-semibold leading-none text-tone-indigo dark:bg-primary/15 dark:text-primary">
                  预判效果
                </span>
                <span className="min-w-0 flex-1 text-foreground/80">{item.reason}</span>
              </div>
            )}

            {onCopy && item.complete && (
              <div className="flex items-center justify-end gap-2 border-t border-border/80 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void onCopy(item.content)}
                  className="h-7.5 gap-1 rounded-lg border-border bg-card px-2.5 text-xs font-medium shadow-none hover:bg-secondary"
                >
                  <Copy className="size-3.5" />
                  复制
                </Button>
              </div>
            )}
          </article>
        );
      })}

      {showNextPlaceholder && (
        <div className="warm-card space-y-2.5 p-3.5 sm:p-4 opacity-80">
          <div className="flex items-center justify-between">
            <div className="h-5 w-20 animate-pulse rounded-full bg-secondary" />
            <span className="text-[11px] text-muted-foreground">
              正在准备第 {ordered.length + 1} 条…
            </span>
          </div>
          <div className="space-y-2">
            <div className="h-4 w-11/12 animate-pulse rounded bg-secondary" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-secondary/75" />
          </div>
        </div>
      )}
    </div>
  );
}
