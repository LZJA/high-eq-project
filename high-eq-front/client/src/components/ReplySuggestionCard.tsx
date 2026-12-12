import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Copy, Heart, ArrowRight } from "lucide-react";
import { getStyleTone } from "@/components/icons/BrandIcons";

export interface SuggestionCardData {
  id: string;
  content: string;
  reason?: string;
  styleLabel?: string;
}

interface ReplySuggestionCardProps {
  suggestion: SuggestionCardData;
  onCopy: (content: string) => void;
  onContinue?: (suggestion: SuggestionCardData) => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (suggestionId: string) => void;
  compact?: boolean;
}

/**
 * 统一的候选回复卡片：带语义化风格徽章 + 定制 SVG 图标 + 即时复制态反馈
 */
export function ReplySuggestionCard({
  suggestion,
  onCopy,
  onContinue,
  continueLabel = "以此继续聊",
  continueDisabled = false,
  isFavorite,
  onToggleFavorite,
  compact = false,
}: ReplySuggestionCardProps) {
  const [copied, setCopied] = useState(false);
  const tone = getStyleTone(suggestion.styleLabel);
  const StyleIcon = tone.icon;

  const handleCopyClick = () => {
    onCopy(suggestion.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <article
      className={`warm-card warm-card-hover flex flex-col ${
        compact ? "p-3.5 gap-2.5" : "p-4 sm:p-5 gap-3"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badgeClass}`}
        >
          <StyleIcon className="size-3.5 shrink-0" />
          <span>{suggestion.styleLabel || "自然得体"}</span>
        </span>

        {onToggleFavorite && (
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

      <p
        className={`whitespace-pre-wrap text-foreground font-normal ${
          compact ? "text-sm leading-6" : "text-[15px] leading-7"
        }`}
      >
        {suggestion.content}
      </p>

      {suggestion.reason && (
        <div className="rounded-lg bg-secondary/75 px-3 py-2 text-xs leading-5 text-muted-foreground">
          <span className="font-medium text-foreground/80">推荐理由：</span>
          {suggestion.reason}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border/80 pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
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

        {onContinue && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={continueDisabled}
            onClick={() => onContinue(suggestion)}
            className="h-8 gap-1.5 rounded-lg bg-[#EEF1FB] px-3 text-xs font-medium text-[#3444B5] shadow-none hover:bg-[#E1E7FA] dark:bg-accent dark:text-accent-foreground"
          >
            <span>{continueLabel}</span>
            <ArrowRight className="size-3.5" />
          </Button>
        )}
      </div>
    </article>
  );
}

/**
 * 生成中的温润骨架屏卡片列表
 */
export function ReplySkeletonList({ subtitle = "正在结合关系与语境，拆解 5 种表达角度…" }: { subtitle?: string }) {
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
