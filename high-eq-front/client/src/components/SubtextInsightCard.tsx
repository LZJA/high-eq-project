import type { SubtextInsight } from "@/lib/api";

interface SubtextInsightCardProps {
  insight?: SubtextInsight | null;
  mode?: "reply" | "rewrite" | string;
  compact?: boolean;
}

function IconInsightCompass({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle
        cx="10"
        cy="10"
        r="7.2"
        fill="#D96B4F"
        fillOpacity="0.14"
        stroke="#C4553A"
        strokeWidth="1.5"
      />
      <path
        d="M13.2 6.8L11.2 11.2L6.8 13.2L8.8 8.8L13.2 6.8Z"
        fill="#C4553A"
      />
    </svg>
  );
}

/**
 * 潜台词与情绪诊断卡（v2.0 核心认知价值卡片）
 */
export function SubtextInsightCard({
  insight,
  mode = "reply",
  compact = false,
}: SubtextInsightCardProps) {
  if (!insight) return null;
  const emotion = insight.emotion?.trim();
  const subtext = insight.subtext?.trim();
  const warning = insight.warning?.trim();

  if (!emotion && !subtext && !warning) return null;

  const isRewrite = mode === "rewrite";

  return (
    <section
      aria-label={isRewrite ? "原草稿语气诊断" : "潜台词与情绪诊断"}
      className={`rounded-2xl border border-tone-coral-border bg-gradient-to-br from-card to-tone-coral-soft/65 shadow-[0_1px_2px_rgba(31,29,26,0.03)] ${
        compact ? "p-3.5" : "p-4 sm:p-4.5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconInsightCompass className="size-4 shrink-0" />
          <h3 className="text-xs font-semibold tracking-wide text-tone-coral">
            {isRewrite ? "原草稿诊断" : "潜台词与情绪诊断"}
          </h3>
        </div>
        {emotion && (
          <span className="inline-flex items-center rounded-full border border-tone-coral-border bg-tone-coral-soft px-2.5 py-0.5 text-[11px] font-medium text-tone-coral">
            {emotion}
          </span>
        )}
      </div>

      <div className="mt-2.5 space-y-2 text-[13px] leading-relaxed">
        {subtext && (
          <p className="text-foreground/90">
            <span className="mr-1.5 font-medium text-foreground">
              {isRewrite ? "核心立场：" : "对方潜台词："}
            </span>
            {subtext}
          </p>
        )}
        {warning && (
          <div className="flex items-start gap-2 rounded-xl border border-tone-amber-border bg-tone-amber-soft px-3 py-2 text-xs leading-5 text-tone-amber">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#C98524]" />
            <p>
              <span className="font-semibold">
                {isRewrite ? "避坑提醒：" : "回复避坑："}
              </span>
              {warning}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
