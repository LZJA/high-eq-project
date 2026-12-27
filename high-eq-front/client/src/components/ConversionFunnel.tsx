import { ArrowDown, BarChart3, HelpCircle } from "lucide-react";
import type { ReactNode } from "react";

export interface FunnelStepInput {
  key: string;
  label: string;
  users: number;
  rateFromTop: number;
  rateFromPrev: number;
}

export interface FunnelStepCopy {
  title: string;
  hint: string;
}

interface ConversionFunnelProps {
  title: string;
  subtitle: string;
  scopeLabel: string;
  steps: FunnelStepInput[];
  stepCopyMap: Record<string, FunnelStepCopy>;
  theme: "rose" | "indigo" | "amber";
  footer?: ReactNode;
}

const THEME_STYLES = {
  rose: {
    badge: "bg-tone-rose-soft text-tone-rose",
    stepNum: "bg-tone-rose-soft text-tone-rose border-tone-rose-border",
    bar: "from-[#E76F8B] to-[#F3A0B4]",
    totalPct: "text-tone-rose bg-tone-rose-soft",
  },
  indigo: {
    badge: "bg-tone-indigo-soft text-tone-indigo",
    stepNum: "bg-tone-indigo-soft text-tone-indigo border-tone-indigo-border",
    bar: "from-[#4A68D8] to-[#8AA0F5]",
    totalPct: "text-tone-indigo bg-tone-indigo-soft",
  },
  amber: {
    badge: "bg-tone-amber-soft text-tone-amber",
    stepNum: "bg-tone-amber-soft text-tone-amber border-tone-amber-border",
    bar: "from-[#D9822B] to-[#F0B45A]",
    totalPct: "text-tone-amber bg-tone-amber-soft",
  },
};

export default function ConversionFunnel({
  title,
  subtitle,
  scopeLabel,
  steps,
  stepCopyMap,
  theme,
  footer,
}: ConversionFunnelProps) {
  const styles = THEME_STYLES[theme];

  // 找出人数流失最多的一个衔接环节（仅当最大流失 > 0 且总步数 >= 2 时标出）
  let biggestDropIdx = -1;
  let biggestDropCount = 0;
  for (let i = 1; i < steps.length; i++) {
    const prevUsers = steps[i - 1].users;
    const currUsers = steps[i].users;
    const dropped = prevUsers - currUsers;
    if (prevUsers > 0 && dropped > biggestDropCount) {
      biggestDropCount = dropped;
      biggestDropIdx = i;
    }
  }

  return (
    <section className="warm-card p-4 sm:p-6">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground sm:text-lg">
              {title}
            </h2>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${styles.badge}`}>
              {scopeLabel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
            {subtitle}
          </p>
        </div>
        <BarChart3 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      </div>

      {/* 一句话读懂图例 */}
      <div className="mb-3.5 flex items-start gap-1.5 rounded-xl bg-secondary/55 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
        <HelpCircle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/80" />
        <span>
          从上往下看：右侧是该环节人数及<strong className="font-medium text-foreground">占首步总人数</strong>的比例；步骤间箭头表示<strong className="font-medium text-foreground">进入下一步的转化率与流失人数</strong>。
        </span>
      </div>

      {/* 步进式转化路径 */}
      <div className="space-y-0">
        {steps.map((step, idx) => {
          const copy = stepCopyMap[step.key];
          const displayTitle = copy?.title ?? step.label;
          const displayHint = copy?.hint;
          const prevStep = idx > 0 ? steps[idx - 1] : null;
          const dropped = prevStep ? prevStep.users - step.users : 0;
          const isBiggestDrop = idx === biggestDropIdx && biggestDropCount > 0;
          const barWidth = step.users > 0 ? Math.max(6, Math.min(100, step.rateFromTop)) : 0;

          return (
            <div key={step.key}>
              {/* 步骤间流向箭头与流失说明 */}
              {prevStep && (
                <div className="flex items-center gap-2 py-1.5 pl-3">
                  <div className="flex items-center gap-1 text-muted-foreground/70">
                    <ArrowDown className="size-3.5" />
                  </div>
                  {prevStep.users === 0 ? (
                    <span className="text-[11px] text-muted-foreground/75">
                      上一步暂无人数
                    </span>
                  ) : dropped < 0 ? (
                    <span className="inline-flex items-center rounded-md bg-tone-indigo-soft px-2 py-0.5 text-[11px] font-medium text-tone-indigo">
                      含老客直接进入 · 较上步 +{Math.abs(dropped)} 人
                    </span>
                  ) : dropped === 0 ? (
                    <span className="inline-flex items-center rounded-md bg-tone-sage-soft px-2 py-0.5 text-[11px] font-medium text-tone-sage">
                      100% 进入下一步 · 无流失
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          isBiggestDrop
                            ? "bg-tone-coral-soft text-tone-coral"
                            : "bg-secondary/80 text-muted-foreground"
                        }`}
                      >
                        转化 {step.rateFromPrev}% · 流失 {dropped} 人
                      </span>
                      {isBiggestDrop && (
                        <span className="rounded-md bg-[#C4553A] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          主要流失环节
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 单步漏斗卡片 */}
              <div className="rounded-xl border border-border/80 bg-card/70 px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${styles.stepNum}`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground sm:text-[13px]">
                        {displayTitle}
                      </p>
                      {displayHint && (
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                          {displayHint}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold leading-tight text-foreground sm:text-base">
                      {step.users}
                      <span className="ml-0.5 text-[11px] font-normal text-muted-foreground">
                        人
                      </span>
                    </p>
                    <span
                      className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        idx === 0
                          ? "bg-secondary text-muted-foreground"
                          : step.users > 0
                            ? styles.totalPct
                            : "bg-secondary/70 text-muted-foreground"
                      }`}
                    >
                      {idx === 0 ? "基准 100%" : `占总访问 ${step.rateFromTop}%`}
                    </span>
                  </div>
                </div>

                {/* 漏斗占比条 */}
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary/90">
                  {barWidth > 0 && (
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${styles.bar} transition-all duration-300`}
                      style={{ width: `${barWidth}%` }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {footer}
    </section>
  );
}
