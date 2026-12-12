import { toast } from "sonner";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Check, Copy, Heart, ArrowRight, Bookmark, SlidersHorizontal, RotateCcw } from "lucide-react";
import { getStyleTone } from "@/components/icons/BrandIcons";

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
}

/**
 * 统一的候选回复卡片（v2.0：语义风格徽章 + 快捷键提示 + 单条原地微调 + 单条收藏入库）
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
}: ReplySuggestionCardProps) {
  const [copied, setCopied] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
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
    if (!onRefine || isRefining) return;
    setIsRefining(true);
    try {
      const result = await onRefine(activeSuggestion, goalPrompt);
      if (result?.content) {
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

  const handleSavePhraseClick = async () => {
    if (!onSavePhrase || isSavingPhrase) return;
    setIsSavingPhrase(true);
    try {
      await onSavePhrase(activeSuggestion);
    } finally {
      setIsSavingPhrase(false);
    }
  };

  const isAdoptedFlag = suggestion.isAdopted === true || suggestion.isAdopted === 1;

  return (
    <article
      className={`warm-card warm-card-hover flex flex-col ${
        compact ? "p-3.5 gap-2.5" : "p-4 sm:p-5 gap-3"
      } ${isAdoptedFlag ? "border-[#CCE5D6] bg-[#FBFEFC]" : ""}`}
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
          {isAdoptedFlag && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#CCE5D6] bg-[#EEF6F1] px-2 py-0.5 text-[11px] font-medium text-[#2C6E4F]">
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
              className="inline-flex items-center gap-1 rounded-full border border-[#D5DDF7] bg-[#EEF1FB] px-2 py-0.5 text-[11px] font-medium text-[#3444B5] transition-colors hover:bg-[#E1E7FA]"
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
              className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
                isPhraseSaved
                  ? "border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A]"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-secondary hover:text-foreground"
              }`}
            >
              {isSavingPhrase ? (
                <Spinner className="size-3" />
              ) : (
                <Bookmark
                  className={`size-3.5 ${isPhraseSaved ? "fill-[#D96B4F] text-[#D96B4F]" : ""}`}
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
                  ? "bg-[#FDF2EE] text-[#C4553A]"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <Heart
                className={`size-4 transition-transform ${
                  isFavorite ? "fill-[#D96B4F] text-[#D96B4F] scale-105" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>

      <p
        className={`whitespace-pre-wrap text-foreground font-normal ${
          compact ? "text-sm leading-6" : "text-[15px] leading-7"
        }`}
      >
        {activeContent}
      </p>

      {activeReason && (
        <details className="text-[13px] text-muted-foreground leading-6">
          <summary className="cursor-pointer">为什么这样回</summary>
          {activeReason}
        </details>
      )}

      <div className="reply-actions flex flex-wrap items-center gap-2 border-t border-border/80 pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isRefining}
          onClick={handleCopyClick}
          className={`h-8 gap-1.5 rounded-lg border-border bg-card text-xs font-medium shadow-none transition-colors ${
            copied
              ? "border-[#CCE5D6] bg-[#EEF6F1] text-[#2C6E4F] hover:bg-[#EEF6F1] hover:text-[#2C6E4F]"
              : "hover:bg-secondary"
          }`}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "已复制" : "复制"}
        </Button>

        {onRefine && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isRefining || isAdoptedFlag}
                className="h-8 gap-1.5 rounded-lg border-border bg-card text-xs font-medium text-foreground/85 shadow-none hover:bg-secondary"
              >
                {isRefining ? (
                  <Spinner className="size-3" />
                ) : (
                  <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                )}
                {isRefining ? "微调中..." : "微调"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44 rounded-xl border-border p-1">
              <DropdownMenuLabel className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                单条原地微调 · 1 点
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {REFINE_GOALS.map((goal) => (
                <DropdownMenuItem
                  key={goal.label}
                  onClick={() => handleRefineGoal(goal.key, goal.label)}
                  className="cursor-pointer rounded-lg text-xs"
                >
                  {goal.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {onContinue && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={continueDisabled || isAdoptedFlag || isRefining}
            onClick={() => onContinue(activeSuggestion)}
            className="h-8 gap-1.5 rounded-lg bg-[#EEF1FB] px-3 text-xs font-medium text-[#3444B5] shadow-none hover:bg-[#E1E7FA] dark:bg-accent dark:text-accent-foreground"
          >
            <span>{isAdoptedFlag ? "已记入" : continueLabel}</span>
            <ArrowRight className="size-3.5" />
          </Button>
        )}

        {secondaryAction && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => secondaryAction.onClick(activeSuggestion)}
            className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            {secondaryAction.label}
          </Button>
        )}
      </div>
    </article>
  );
}

/**
 * 生成中的温润骨架屏卡片列表
 */
export function ReplySkeletonList({
  subtitle = "正在解读潜台词并生成 5 种表达角度…",
}: {
  subtitle?: string;
}) {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <div className="warm-card flex items-center gap-3 px-4 py-3 text-sm text-muted-foreground">
        <span className="relative flex size-2.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50 opacity-75" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        <span>{subtitle}</span>
      </div>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="warm-card space-y-3 p-4 sm:p-5"
          style={{ opacity: 1 - index * 0.16 }}
        >
          <div className="h-5 w-20 animate-pulse rounded-full bg-secondary" />
          <div className="space-y-2">
            <div className="h-4 w-full animate-pulse rounded bg-secondary" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-secondary" />
          </div>
          <div className="h-9 w-full animate-pulse rounded-lg bg-secondary/70" />
        </div>
      ))}
    </div>
  );
}
