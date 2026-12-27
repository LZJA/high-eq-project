import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Flame,
  Snowflake,
  Sparkles,
} from "lucide-react";
import type { SubtextInsight } from "@/lib/api";

interface SubtextInsightCardProps {
  insight?: SubtextInsight | null;
  mode?: "reply" | "rewrite" | string;
  compact?: boolean;
  onContinueBranch?: (branch: "cold" | "warm", rawText: string) => void;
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

const STEP_LABELS = ["看破意图", "定出招", "压像真人"];

function cleanStrategyStepText(step: string): string {
  return step.replace(/^(?:第?[123一二三]步[：:、.\s]*|看破意图[：:\s]*|定出招[：:\s]*|压像真人[：:\s]*)/, "").trim();
}

function extractCopyableBranchReply(text: string): string {
  const match = text.match(/(?:建议回|直接回|可回|回)[：:]\s*[「“"]?([^」”"]+)[」”"]?/);
  return (match?.[1] || text).trim();
}

/**
 * 潜台词与情绪诊断卡（支持 Basic 基础拆解 / Advanced 高级时机建议 / PRO 专家军师拆局三层体验）
 */
export function SubtextInsightCard({
  insight,
  mode = "reply",
  compact = false,
  onContinueBranch,
}: SubtextInsightCardProps) {
  const [stepsExpanded, setStepsExpanded] = useState(true);
  const [copiedBranch, setCopiedBranch] = useState<"cold" | "warm" | null>(null);

  if (!insight) return null;
  const emotion = insight.emotion?.trim();
  const subtext = insight.subtext?.trim();
  const warning = insight.warning?.trim();
  const powerDynamic = insight.powerDynamic?.trim();
  const timingAdvice = insight.timingAdvice?.trim();
  const strategySteps = (insight.strategySteps || [])
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));
  const nextMoveIfCold = insight.nextMoveIfCold?.trim();
  const nextMoveIfWarm = insight.nextMoveIfWarm?.trim();
  const contextBadges = (insight.contextBadges || [])
    .map((b) => b?.trim())
    .filter((b): b is string => Boolean(b));

  const hasAnyContent = Boolean(
    emotion ||
      subtext ||
      warning ||
      powerDynamic ||
      timingAdvice ||
      strategySteps.length > 0 ||
      nextMoveIfCold ||
      nextMoveIfWarm,
  );
  if (!hasAnyContent) return null;

  const isRewrite = mode === "rewrite";
  const hasProFields = Boolean(
    powerDynamic || strategySteps.length > 0 || (nextMoveIfCold && nextMoveIfWarm),
  );
  const tier: "pro" | "advanced" | "basic" =
    insight.analysisTier === "pro" || hasProFields
      ? "pro"
      : insight.analysisTier === "advanced" || Boolean(timingAdvice || nextMoveIfCold)
        ? "advanced"
        : "basic";

  const handleCopyBranch = async (branch: "cold" | "warm", rawText: string) => {
    const textToCopy = extractCopyableBranchReply(rawText);
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedBranch(branch);
      toast.success("已复制预案话术");
      window.setTimeout(() => {
        setCopiedBranch((curr) => (curr === branch ? null : curr));
      }, 1600);
    } catch {
      toast.error("复制失败，请长按文字复制");
    }
  };

  const containerClass =
    tier === "pro"
      ? "border-tone-purple-border bg-gradient-to-br from-card via-tone-purple-soft/35 to-tone-indigo-soft/35 shadow-[0_2px_10px_rgba(107,66,198,0.06)]"
      : tier === "advanced"
        ? "border-tone-indigo-border bg-gradient-to-br from-card to-tone-indigo-soft/45 shadow-[0_1px_4px_rgba(52,68,181,0.04)]"
        : "border-tone-coral-border bg-gradient-to-br from-card to-tone-coral-soft/65 shadow-[0_1px_2px_rgba(31,29,26,0.03)]";

  return (
    <section
      aria-label={
        tier === "pro"
          ? "PRO 专家军师拆局"
          : isRewrite
            ? "原草稿语气诊断"
            : "潜台词与情绪诊断"
      }
      className={`rounded-2xl border ${containerClass} ${compact ? "p-3.5" : "p-4 sm:p-4.5"}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {tier === "pro" ? (
            <span className="inline-flex size-5 items-center justify-center rounded-md border border-tone-purple-border bg-tone-purple-soft text-tone-purple">
              <Crown className="size-3.5" />
            </span>
          ) : tier === "advanced" ? (
            <span className="inline-flex size-5 items-center justify-center rounded-md border border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo">
              <Sparkles className="size-3.5" />
            </span>
          ) : (
            <IconInsightCompass className="size-4 shrink-0" />
          )}
          <h3
            className={`text-xs font-semibold tracking-wide ${
              tier === "pro"
                ? "text-tone-purple"
                : tier === "advanced"
                  ? "text-tone-indigo"
                  : "text-tone-coral"
            }`}
          >
            {tier === "pro"
              ? isRewrite
                ? "PRO 军师 · 草稿博弈拆局"
                : "PRO 专家军师拆局"
              : tier === "advanced"
                ? isRewrite
                  ? "高级模型 · 草稿深度诊断"
                  : "高级模型 · 深度局势诊断"
                : isRewrite
                  ? "原草稿诊断"
                  : "潜台词与情绪诊断"}
          </h3>
        </div>
        {emotion && (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              tier === "pro"
                ? "border-tone-purple-border bg-tone-purple-soft text-tone-purple"
                : tier === "advanced"
                  ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                  : "border-tone-coral-border bg-tone-coral-soft text-tone-coral"
            }`}
          >
            {emotion}
          </span>
        )}
      </div>

      {/* Active Personalization Context Badges */}
      {contextBadges.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">已结合：</span>
          {contextBadges.map((badge) => (
            <span
              key={badge}
              className="inline-flex items-center rounded-full border border-border/80 bg-card/85 px-2 py-0.5 text-[10.5px] font-medium text-foreground/80"
            >
              {badge}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2.5 space-y-2.5 text-[13px] leading-relaxed">
        {/* PRO: 局势博弈拆解 */}
        {powerDynamic && (
          <div className="rounded-xl border border-tone-purple-border/80 bg-tone-purple-soft/55 px-3 py-2 text-xs leading-5 text-foreground/90">
            <span className="mr-1.5 font-semibold text-tone-purple">局势博弈：</span>
            {powerDynamic}
          </div>
        )}

        {/* 潜台词 */}
        {subtext && (
          <p className="text-foreground/90">
            <span className="mr-1.5 font-medium text-foreground">
              {isRewrite ? "核心立场：" : "对方潜台词："}
            </span>
            {subtext}
          </p>
        )}

        {/* PRO: 3 步军师推演（可折叠） */}
        {strategySteps.length > 0 && (
          <div className="rounded-xl border border-border/80 bg-card/85 px-3 py-2">
            <button
              type="button"
              onClick={() => setStepsExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left text-[11.5px] font-semibold text-foreground/85"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="size-3 text-tone-purple" />
                <span>军师 {strategySteps.length} 步推演思路</span>
              </span>
              {stepsExpanded ? (
                <ChevronUp className="size-3.5 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-3.5 text-muted-foreground" />
              )}
            </button>
            {stepsExpanded && (
              <ol className="mt-2 space-y-1.5">
                {strategySteps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-5 text-foreground/85"
                  >
                    <span className="mt-0.5 inline-flex shrink-0 items-center rounded bg-tone-purple-soft px-1.5 py-0.5 text-[10px] font-semibold text-tone-purple">
                      {idx + 1}. {STEP_LABELS[idx] || "策略"}
                    </span>
                    <span className="min-w-0 flex-1">{cleanStrategyStepText(step) || step}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* Advanced / PRO: 发送时机建议 */}
        {timingAdvice && (
          <div className="flex items-start gap-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/55 px-3 py-2 text-xs leading-5 text-tone-indigo">
            <Clock className="mt-0.5 size-3.5 shrink-0" />
            <p>
              <span className="font-semibold">发送时机：</span>
              <span className="text-foreground/85">{timingAdvice}</span>
            </p>
          </div>
        )}

        {/* 避坑提醒 */}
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

        {/* Advanced / PRO: 下一步反应预演（PRO 双分支 / 高级单分支兜底 + 一键复制预案话术） */}
        {(nextMoveIfCold || nextMoveIfWarm) && (
          <div className="space-y-1.5 pt-0.5">
            <div className="text-[11px] font-semibold text-muted-foreground">
              {nextMoveIfCold && nextMoveIfWarm
                ? "发出去之后，对方下一步反应预演："
                : "发出去之后，对方若冷场或追问怎么接："}
            </div>
            <div
              className={`grid grid-cols-1 gap-2 ${
                nextMoveIfCold && nextMoveIfWarm ? "sm:grid-cols-2" : ""
              }`}
            >
              {nextMoveIfCold && (
                <div className="flex flex-col justify-between gap-2 rounded-xl border border-tone-neutral-border bg-card/90 p-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-tone-indigo">
                        <Snowflake className="size-3" />
                        若对方冷淡 / 追问
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyBranch("cold", nextMoveIfCold)}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 text-[10.5px] font-medium text-foreground/80 transition-colors hover:bg-secondary"
                      >
                        {copiedBranch === "cold" ? (
                          <>
                            <Check className="size-3 text-tone-sage" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>复制预案</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs leading-5 text-foreground/85">{nextMoveIfCold}</p>
                  </div>
                  {onContinueBranch && (
                    <button
                      type="button"
                      onClick={() => onContinueBranch("cold", nextMoveIfCold)}
                      className="inline-flex w-fit items-center gap-1 rounded-lg border border-tone-indigo-border bg-tone-indigo-soft/65 px-2 py-1 text-[11px] font-medium text-tone-indigo transition-colors hover:bg-tone-indigo-soft"
                    >
                      <span>对方这样回了 · 直接续聊</span>
                      <ArrowRight className="size-3" />
                    </button>
                  )}
                </div>
              )}

              {nextMoveIfWarm && (
                <div className="flex flex-col justify-between gap-2 rounded-xl border border-tone-sage-border bg-tone-sage-soft/45 p-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-tone-sage">
                        <Flame className="size-3" />
                        若对方缓和 / 接茬
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyBranch("warm", nextMoveIfWarm)}
                        className="inline-flex items-center gap-1 rounded-md border border-tone-sage-border bg-card/85 px-1.5 py-0.5 text-[10.5px] font-medium text-tone-sage transition-colors hover:bg-card"
                      >
                        {copiedBranch === "warm" ? (
                          <>
                            <Check className="size-3" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>复制预案</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs leading-5 text-foreground/85">{nextMoveIfWarm}</p>
                  </div>
                  {onContinueBranch && (
                    <button
                      type="button"
                      onClick={() => onContinueBranch("warm", nextMoveIfWarm)}
                      className="inline-flex w-fit items-center gap-1 rounded-lg border border-tone-sage-border bg-card/85 px-2 py-1 text-[11px] font-medium text-tone-sage transition-colors hover:bg-card"
                    >
                      <span>对方这样回了 · 直接续聊</span>
                      <ArrowRight className="size-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
