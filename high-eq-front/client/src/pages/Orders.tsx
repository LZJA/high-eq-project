import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import { paymentAPI, redemptionAPI } from "@/lib/api";
import { analytics } from "@/lib/analytics";
import { useQuota } from "@/contexts/QuotaContext";
import { PageShell } from "@/components/PageShell";
import { QuotaIndicator } from "@/components/QuotaIndicator";
import { PaymentDialog } from "@/components/PaymentDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { Check, Crown, Ticket } from "lucide-react";
import { PRICING_PLANS } from "@/data/pricingPlans";
import { IconMembership, IllustrationEmptyRecords } from "@/components/icons/BrandIcons";

type Order = {
  id: string;
  orderNo: string;
  tier: string;
  amountCents: number;
  status: string;
  createTime?: string;
};

function getOrderStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case "PENDING":
      return {
        label: "待支付",
        className: "border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312]",
      };
    case "SUBMITTED":
      return {
        label: "等待核账",
        className: "border-[#D5DDF7] bg-[#EEF1FB] text-[#3444B5]",
      };
    case "ISSUED":
    case "MAILED":
      return {
        label: "兑换码已发送",
        className: "border-[#CCE5D6] bg-[#EEF6F1] text-[#2C6E4F]",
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
        className: "border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A]",
      };
    default:
      return {
        label: status,
        className: "border-border bg-secondary text-muted-foreground",
      };
  }
}

export default function Orders() {
  const [, navigate] = useLocation();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paymentTier, setPaymentTier] = useState<"lite" | "pro" | null>(null);
  const { quota, refresh } = useQuota();

  const handleOpenPayment = (targetTier: "lite" | "pro") => {
    void analytics.trackUpgradeClick(targetTier);
    setPaymentTier(targetTier);
  };

  const loadOrders = () => {
    setIsLoadingOrders(true);
    paymentAPI
      .getMyOrders()
      .then((result) => setOrders(result.data || []))
      .catch(() => toast.error("加载订单失败"))
      .finally(() => setIsLoadingOrders(false));
  };

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    if (!orders.some((o) => ["SUBMITTED", "PENDING"].includes(o.status))) return;
    const id = setInterval(() => {
      if (!document.hidden)
        paymentAPI
          .getMyOrders()
          .then((r) => {
            if (r.code === 200) setOrders(r.data || []);
          })
          .catch(() => {});
    }, 15000);
    return () => clearInterval(id);
  }, [orders]);
  const redeem = async () => {
    if (!code.trim()) {
      toast.error("请输入兑换码");
      return;
    }
    setSubmitting(true);
    try {
      const result = await redemptionAPI.redeem(code.trim());
      if (result.code !== 200) throw new Error(result.message);
      await refresh();
      setCode("");
      toast.success("兑换成功，会员权益已生效");
      navigate("/app");
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || "兑换失败，请核对兑换码");
    } finally {
      setSubmitting(false);
    }
  };

  const currentTierName =
    quota?.tier === "pro" ? "PRO 专业会员" : quota?.tier === "lite" ? "Lite 轻享会员" : "免费体验版";

  return (
    <PageShell activePage="orders" maxWidthClass="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">会员与兑换中心</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理您的会员权益、每日点数，或使用兑换码激活订阅
        </p>
      </div>

      <div className="space-y-6">
        {/* 当前权益概览 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF6E7] text-[#A56312] border border-[#F4DFB4]">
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

            <div className="flex flex-wrap gap-2">
              {quota?.tier !== "lite" && quota?.tier !== "pro" && (
                <Button
                  variant="outline"
                  onClick={() => handleOpenPayment("lite")}
                  className="rounded-xl border-border bg-card shadow-none hover:bg-secondary"
                >
                  升级 Lite
                </Button>
              )}
              {quota?.tier !== "pro" && (
                <Button
                  onClick={() => handleOpenPayment("pro")}
                  className="rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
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
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    plan.emphasis ? "border-[#D5DDF7] bg-[#EEF1FB]/45" : "border-border bg-secondary/35"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{plan.name}</span>
                      <span className="text-base font-bold text-foreground">{plan.priceLabel}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{plan.description}</p>
                    <ul className="mt-3 space-y-1.5">
                      {plan.features.slice(0, 4).map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-1.5 text-xs text-foreground/85"
                        >
                          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Button
                    size="sm"
                    variant={plan.emphasis ? "default" : "outline"}
                    onClick={() => handleOpenPayment(targetTier)}
                    className={`mt-4 w-full rounded-lg ${
                      plan.emphasis
                        ? "bg-primary text-primary-foreground hover:bg-primary/92"
                        : "border-border bg-card shadow-none"
                    }`}
                  >
                    {plan.ctaLabel}
                  </Button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 兑换码激活 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="mb-3 flex items-center gap-2">
            <Ticket className="size-4.5 text-[#D96B4F]" />
            <h2 className="text-base font-semibold text-foreground">兑换码开通</h2>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            收到邮件或活动发放的兑换码后，在此粘贴即可立即到账。
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && redeem()}
              placeholder="粘贴或输入会员兑换码…"
              className="h-10 rounded-xl border-input bg-card shadow-none"
            />
            <Button
              onClick={redeem}
              disabled={submitting || !code.trim()}
              className="h-10 shrink-0 rounded-xl bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/92"
            >
              {submitting ? (
                <>
                  <Spinner className="mr-1.5 size-4" />
                  兑换中...
                </>
              ) : (
                "立即兑换"
              )}
            </Button>
          </div>
        </section>

        {/* 我的订单 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">我的订单</h2>
            <span className="text-xs text-muted-foreground">
              {orders.some((o) => ["SUBMITTED", "PENDING"].includes(o.status)) ? "每 15 秒更新 · " : ""}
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
              loadOrders();
            }
          }}
        />
      )}
    </PageShell>
  );
}
