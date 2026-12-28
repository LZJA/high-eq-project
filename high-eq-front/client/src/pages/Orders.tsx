import { useCallback, useEffect, useRef, useState } from "react";
import { paymentAPI } from "@/lib/api";
import { analytics } from "@/lib/analytics";
import { useQuota } from "@/contexts/QuotaContext";
import { PageShell } from "@/components/PageShell";
import { QuotaIndicator } from "@/components/QuotaIndicator";
import { PaymentDialog } from "@/components/PaymentDialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { BookOpen, Check, Crown, ScanEye, Swords } from "lucide-react";
import { MEMBERSHIP_FEATURED_PERKS, PRICING_PLANS } from "@/data/pricingPlans";
import { IconMembership, IllustrationEmptyRecords } from "@/components/icons/BrandIcons";
import {
  getLiteToProConversionPreview,
  PAYMENT_ACTIVATED_EVENT,
  PAYMENT_SUBMITTED_EVENT,
} from "@/components/paymentDialogState";

type Order = {
  id: string;
  orderNo: string;
  tier: string;
  amountCents: number;
  status: string;
  createTime?: string;
};

function formatOrderTime(value?: string): string | null {
  if (!value) return null;
  const normalized = value.replace("T", " ").replace(/\.\d+$/, "");
  return normalized.length >= 16 ? normalized.slice(0, 16) : normalized;
}

function getOrderStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case "PENDING":
      return {
        label: "待支付",
        className: "border-tone-amber-border bg-tone-amber-soft text-tone-amber",
      };
    case "SUBMITTED":
      return {
        label: "等待核账",
        className: "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo",
      };
    case "ACTIVATED":
      return {
        label: "已自动开通生效",
        className: "border-tone-sage-border bg-tone-sage-soft text-tone-sage",
      };
    case "ISSUED":
    case "MAILED":
      return {
        label: "已开通生效",
        className: "border-tone-sage-border bg-tone-sage-soft text-tone-sage",
      };
    case "EXPIRED":
      return {
        label: "已失效",
        className: "border-border bg-secondary text-muted-foreground",
      };
    case "CANCELLED":
      return {
        label: "已取消",
        className: "border-border bg-secondary text-muted-foreground",
      };
    case "REJECTED":
      return {
        label: "未通过",
        className: "border-tone-coral-border bg-tone-coral-soft text-tone-coral",
      };
    default:
      return {
        label: status,
        className: "border-border bg-secondary text-muted-foreground",
      };
  }
}

export default function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [paymentTier, setPaymentTier] = useState<"lite" | "pro" | null>(null);
  const { quota, refresh } = useQuota();
  const prevQuotaSignatureRef = useRef<string | null>(null);

  const handleOpenPayment = (targetTier: "lite" | "pro") => {
    if (quota?.tier === "pro" && targetTier === "lite") {
      toast.info("您当前已是有效期内的 PRO 会员，已包含全部 Lite 权益，无需重复购买");
      return;
    }
    void analytics.trackUpgradeClick(targetTier);
    setPaymentTier(targetTier);
  };

  const loadOrders = useCallback((silent = false) => {
    if (!silent) {
      setIsLoadingOrders(true);
    }
    paymentAPI
      .getMyOrders()
      .then((result) => setOrders(result.data || []))
      .catch(() => {
        if (!silent) toast.error("加载订单失败");
      })
      .finally(() => {
        if (!silent) setIsLoadingOrders(false);
      });
  }, []);

  // 进入会员与订单页时同时拉取最新配额与订单，确保无需手动刷新或重进 App 即可看到最新会员状态
  useEffect(() => {
    loadOrders();
    void refresh();
  }, [loadOrders, refresh]);

  // 监听全局支付提交与生效事件，实时静默刷新订单列表（核账轮询与升级成功弹窗由全局 PaymentActivationWatcher 统一承接）
  useEffect(() => {
    const syncOrders = () => loadOrders(true);
    window.addEventListener(PAYMENT_SUBMITTED_EVENT, syncOrders);
    window.addEventListener(PAYMENT_ACTIVATED_EVENT, syncOrders);
    return () => {
      window.removeEventListener(PAYMENT_SUBMITTED_EVENT, syncOrders);
      window.removeEventListener(PAYMENT_ACTIVATED_EVENT, syncOrders);
    };
  }, [loadOrders]);

  // 当配额状态发生变化时，静默同步订单列表
  useEffect(() => {
    if (!quota) return;
    const signature = `${quota.tier}|${quota.subscriptionEndTime ?? ""}|${quota.dailyQuota}`;
    if (prevQuotaSignatureRef.current === null) {
      prevQuotaSignatureRef.current = signature;
      return;
    }
    if (prevQuotaSignatureRef.current !== signature) {
      prevQuotaSignatureRef.current = signature;
      loadOrders(true);
    }
  }, [quota, loadOrders]);

  const currentTierName =
    quota?.tier === "pro" ? "PRO 专业会员" : quota?.tier === "lite" ? "Lite 轻享会员" : "免费体验版";

  return (
    <PageShell activePage="orders" maxWidthClass="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">会员与订单</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理您的会员权益与每日点数，扫码付款核账后将直接自动开通到您的账号
        </p>
      </div>

      <div className="space-y-6">
        {/* 当前权益概览 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-tone-amber-soft text-tone-amber border border-tone-amber-border">
                <IconMembership className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">当前方案</span>
                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                    {currentTierName}
                  </span>
                </div>
                <div className="mt-2">
                  <QuotaIndicator />
                </div>
              </div>
            </div>

            <div className="flex w-full gap-2 sm:w-auto sm:flex-wrap">
              {quota?.tier === "free" && (
                <Button
                  variant="outline"
                  onClick={() => handleOpenPayment("lite")}
                  className="flex-1 rounded-xl border-border bg-card shadow-none hover:bg-secondary sm:flex-initial"
                >
                  升级 Lite
                </Button>
              )}
              {quota?.tier === "lite" && (
                <Button
                  variant="outline"
                  onClick={() => handleOpenPayment("lite")}
                  className="flex-1 rounded-xl border-border bg-card shadow-none hover:bg-secondary sm:flex-initial"
                >
                  续费会员
                </Button>
              )}
              {quota?.tier === "pro" ? (
                <Button
                  onClick={() => handleOpenPayment("pro")}
                  className="flex-1 rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92 sm:flex-initial"
                >
                  <Crown className="mr-1.5 size-4" />
                  续费会员
                </Button>
              ) : (
                <Button
                  onClick={() => handleOpenPayment("pro")}
                  className="flex-1 rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92 sm:flex-initial"
                >
                  <Crown className="mr-1.5 size-4" />
                  升级 PRO
                </Button>
              )}
            </div>
          </div>

          {/* 精简套餐对比卡片 */}
          <div className="mt-5 grid gap-3 border-t border-border/80 pt-5 sm:grid-cols-2">
            {PRICING_PLANS.filter((p) => p.id !== "free").map((plan) => {
              const targetTier = plan.id === "lite" ? "lite" : "pro";
              const isCurrentPlan = quota?.tier === targetTier;
              const isLowerThanCurrent = quota?.tier === "pro" && targetTier === "lite";
              const conversionPreview = getLiteToProConversionPreview(
                quota?.tier,
                quota?.subscriptionRemainingSeconds,
                targetTier,
              );
              const ctaText = isLowerThanCurrent
                ? "无法订阅（当前已是 Pro）"
                : isCurrentPlan
                  ? "续费会员"
                  : plan.ctaLabel;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    plan.emphasis ? "border-tone-indigo-border bg-tone-indigo-soft/45" : "border-border bg-secondary/35"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{plan.name}</span>
                      <span className="text-base font-bold text-foreground">{plan.priceLabel}</span>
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
                          className="flex items-start gap-1.5 text-xs text-foreground/85"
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
                    {isLowerThanCurrent && (
                      <p className="mt-3 rounded-lg border border-border bg-secondary/45 px-2.5 py-1.5 text-[11px] leading-4 text-muted-foreground">
                        您当前已是 PRO 会员（已含全部 Lite 权益），到期后可按需选择
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant={plan.emphasis ? "default" : "outline"}
                    disabled={isLowerThanCurrent}
                    onClick={() => handleOpenPayment(targetTier)}
                    className={`mt-4 w-full rounded-lg ${
                      plan.emphasis
                        ? "bg-primary text-primary-foreground hover:bg-primary/92"
                        : "border-border bg-card shadow-none"
                    }`}
                  >
                    {ctaText}
                  </Button>
                </div>
              );
            })}
          </div>
          {/* 会员专属特色功能详细介绍 */}
          <div className="mt-5 border-t border-border/80 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">会员专属特色功能亮点</h2>
              <span className="text-xs text-muted-foreground">不只是换模型，更是懂局势的私人沟通军师</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                    className="flex items-start gap-3 rounded-xl border border-border/80 bg-secondary/25 p-3.5"
                  >
                    <span
                      className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-xl border ${toneClass}`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-foreground">{perk.title}</span>
                        <span className="rounded-full border border-border bg-card px-2 py-0.2 text-[10px] font-medium text-muted-foreground">
                          {perk.tierLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {perk.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 我的订单 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">我的订单</h2>
            <span className="text-xs text-muted-foreground">
              {orders.some((o) => o.status === "SUBMITTED") ? "核账自动检测中 · " : ""}
              共 {orders.length} 笔
            </span>
          </div>

          {isLoadingOrders ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <IllustrationEmptyRecords className="mb-3 size-14" />
              <p className="text-sm text-muted-foreground">暂无订单记录</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {orders.map((order) => {
                const statusMeta = getOrderStatusMeta(order.status);
                const formattedTime = formatOrderTime(order.createTime);
                return (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-secondary/30 px-4 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {order.tier.toUpperCase()} 月度会员
                        </span>
                        <span className="text-sm font-semibold text-primary">
                          ¥{(order.amountCents / 100).toFixed(2)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        订单号：{order.orderNo}
                      </p>
                      {formattedTime && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                          下单时间：{formattedTime}
                        </p>
                      )}
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {paymentTier && (
        <PaymentDialog
          tier={paymentTier}
          open={true}
          onOpenChange={(open) => {
            if (!open) {
              setPaymentTier(null);
              loadOrders(true);
            }
          }}
        />
      )}
    </PageShell>
  );
}
