import { useState } from "react";
import { Check, Crown, Sparkles, Swords, BookOpen, ScanEye, Zap } from "lucide-react";
import { MEMBERSHIP_FEATURED_PERKS, PRICING_PLANS } from "@/data/pricingPlans";
import { analytics } from "@/lib/analytics";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PaymentDialog } from "@/components/PaymentDialog";
import { getLiteToProConversionPreview } from "@/components/paymentDialogState";

export type UpgradeReason =
  | "screenshot"
  | "quota"
  | "model_lite"
  | "model_pro"
  | "general";

const REASON_COPY: Record<
  UpgradeReason,
  { title: string; subtitle: string; recommended: "lite" | "pro" }
> = {
  screenshot: {
    title: "免费截图体验次数已用完",
    subtitle: "升级 Lite（¥4.99/月）即可每天识别约 20 次聊天截图，省去复制粘贴烦恼",
    recommended: "lite",
  },
  quota: {
    title: "今日免费点数不足",
    subtitle: "升级后每日享 60～150 点额度，扫码核账后自动生效，当前对话不中断",
    recommended: "lite",
  },
  model_lite: {
    title: "解锁高级模型，回复更像真人",
    subtitle: "Lite 仅 ¥4.99/月，解锁高级文字与聊天截图模型，更懂潜台词和人情分寸",
    recommended: "lite",
  },
  model_pro: {
    title: "解锁 PRO 专家军师模式",
    subtitle: "局势博弈拆解 + 3 步军师推演 + 发送时机 + 下一步冷/暖反应预演，每日 150 点 + 无限人物档案",
    recommended: "pro",
  },
  general: {
    title: "升级会员，解锁全部高情商回复能力",
    subtitle: "扫码付款核账后直接自动生效，畅享全部高情商回复能力",
    recommended: "lite",
  },
};

export function UpgradePromptDialog({
  open,
  onOpenChange,
  reason = "general",
  customSubtitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason?: UpgradeReason;
  customSubtitle?: string;
}) {
  const { quota, tier } = useQuota();
  const [paymentTier, setPaymentTier] = useState<"lite" | "pro" | null>(null);
  const copy = REASON_COPY[reason];

  const paidPlans = PRICING_PLANS.filter((p) => p.id !== "free").filter(
    (p) => !((tier === "lite" || tier === "pro") && p.id === "lite"),
  );

  const handleSelectTier = (targetTier: "lite" | "pro") => {
    if (tier === "pro" && targetTier === "lite") return;
    void analytics.trackUpgradeClick(targetTier);
    onOpenChange(false);
    setPaymentTier(targetTier);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-2xl border-border p-4 sm:p-6">
          <DialogHeader className="text-left">
            <div className="mb-1 flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-tone-amber-border bg-tone-amber-soft text-tone-amber">
                {reason === "model_pro" ? (
                  <Crown className="size-4" />
                ) : (
                  <Sparkles className="size-4" />
                )}
              </span>
              <DialogTitle className="text-base font-semibold text-foreground sm:text-lg">
                {copy.title}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs leading-5 text-muted-foreground sm:text-sm">
              {customSubtitle || copy.subtitle}
            </DialogDescription>
          </DialogHeader>

          {/* 会员核心特色功能速览 */}
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-border/80 bg-secondary/35 p-3 sm:grid-cols-2">
            {MEMBERSHIP_FEATURED_PERKS.map((perk) => {
              const Icon =
                perk.id === "roleplay"
                  ? Swords
                  : perk.id === "pro-strategist"
                    ? Crown
                    : perk.id === "playbook"
                      ? BookOpen
                      : ScanEye;
              const toneClass =
                perk.tone === "purple"
                  ? "text-tone-purple bg-tone-purple-soft border-tone-purple-border"
                  : perk.tone === "indigo"
                    ? "text-tone-indigo bg-tone-indigo-soft border-tone-indigo-border"
                    : perk.tone === "coral"
                      ? "text-tone-coral bg-tone-coral-soft border-tone-coral-border"
                      : "text-tone-sage bg-tone-sage-soft border-tone-sage-border";
              return (
                <div
                  key={perk.id}
                  className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-card/90 p-2.5"
                >
                  <span
                    className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-lg border ${toneClass}`}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground">{perk.title}</span>
                      <span className="rounded-full bg-secondary px-1.5 py-0.2 text-[9.5px] font-medium text-muted-foreground">
                        {perk.tierLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                      {perk.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className={`grid gap-3 ${paidPlans.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
            {paidPlans.map((plan) => {
              const targetTier = plan.id === "lite" ? "lite" : "pro";
              const isHighlighted = targetTier === copy.recommended;
              const conversionPreview = getLiteToProConversionPreview(
                quota?.tier,
                quota?.subscriptionRemainingSeconds,
                targetTier,
              );
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                    isHighlighted
                      ? "border-primary/45 bg-tone-indigo-soft/45 ring-1 ring-primary/15"
                      : "border-border bg-secondary/30"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{plan.name}</span>
                      <span className="text-base font-bold text-primary">{plan.priceLabel}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{plan.description}</p>
                    {plan.highlights && plan.highlights.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {plan.highlights.map((tag) => (
                          <span
                            key={tag}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              plan.emphasis
                                ? "border-tone-purple-border bg-tone-purple-soft text-tone-purple"
                                : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                            }`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <ul className="mt-3 space-y-1.5">
                      {plan.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-1.5 text-xs leading-5 text-foreground/85"
                        >
                          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    {conversionPreview && (
                      <p className="mt-3 rounded-lg border border-tone-indigo-border bg-tone-indigo-soft/70 px-2.5 py-1.5 text-[11px] leading-4 text-tone-indigo">
                        当前 Lite 剩约 {conversionPreview.remainingLiteLabel}，升级将按价值折算约{" "}
                        <strong>{conversionPreview.convertedProLabel}</strong> Pro 与新购 1 个月叠加
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={isHighlighted ? "default" : "outline"}
                    onClick={() => handleSelectTier(targetTier)}
                    className={`mt-4 h-9 w-full rounded-xl text-xs font-medium ${
                      isHighlighted
                        ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
                        : "border-border bg-card shadow-none hover:bg-secondary"
                    }`}
                  >
                    <Zap className="mr-1 size-3.5" />
                    {tier === targetTier
                      ? `续费会员（${plan.priceLabel}）`
                      : `立即开通 ${plan.name}（${plan.priceLabel}）`}
                  </Button>
                </div>
              );
            })}
          </div>

          <p className="text-center text-[11px] text-muted-foreground">
            直接弹出支付宝收款码，无需填邮箱；核账后会员自动生效到当前账号
          </p>
        </DialogContent>
      </Dialog>

      {paymentTier && (
        <PaymentDialog
          tier={paymentTier}
          open={true}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setPaymentTier(null);
          }}
        />
      )}
    </>
  );
}
