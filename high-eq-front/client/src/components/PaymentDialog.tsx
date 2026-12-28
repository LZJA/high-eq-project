import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { paymentAPI, PaymentOrder } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Check, CheckCircle2, Copy, Download, RefreshCw, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { IconMembership } from "@/components/icons/BrandIcons";
import {
  emitPaymentActivated,
  emitPaymentSubmitted,
  forgetPaymentAttempt,
  getDefaultQrImageUrl,
  getInitialPaymentEmail,
  getLiteToProConversionPreview,
  getPaymentButtonLabel,
  getPaymentDialogStage,
  getQrDownloadFilename,
  isActivatedOrderStatus,
  isRestrictedInAppBrowser,
  markPaymentDialogMounted,
  markPaymentDialogUnmounted,
  openAlipayPayment,
  PAYMENT_ACTIVATED_EVENT,
  PaymentLifecycleDetail,
  rememberPaymentAttempt,
  shouldRedirectToWorkspaceAfterPayment,
  shouldShowPausePayment,
} from "./paymentDialogState";

export function PaymentDialog({
  tier,
  open,
  onOpenChange,
}: {
  tier: "lite" | "pro";
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const { quota, refresh: refreshQuota } = useQuota();
  const [location, setLocation] = useLocation();
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [initializing, setInitializing] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [copiedUser, setCopiedUser] = useState(false);
  const [activated, setActivated] = useState(false);
  const handledActivationRef = useRef(false);

  const inRestrictedBrowser =
    typeof navigator !== "undefined" &&
    isRestrictedInAppBrowser(navigator.userAgent);

  const initOrder = async () => {
    setInitializing(true);
    setInitError(null);
    setActivated(false);
    if (quota?.tier === "pro" && tier === "lite") {
      setInitError("您当前已是有效期内的 PRO 会员，已包含全部 Lite 权益，无需再购买 Lite");
      setInitializing(false);
      return;
    }
    try {
      // 打开弹窗时不提前创建待支付订单，仅恢复已有的待核账/待支付记录；
      // 真正点击「我已完成支付」时再按需创建并提交核账，避免误点查看就残留待支付订单。
      const existingRes = await paymentAPI.getMyOrders().catch(() => null);
      const existingOrders: PaymentOrder[] = existingRes?.data || [];
      const submittedOrder = existingOrders.find(
        (item: PaymentOrder) => item.tier === tier && item.status === "SUBMITTED",
      );
      const pendingOrder = existingOrders.find(
        (item: PaymentOrder) =>
          item.tier === tier && getPaymentDialogStage(item.status) === "payment",
      );
      const existingOrder = submittedOrder || pendingOrder || null;
      if (existingOrder) {
        setOrder(existingOrder);
      }
    } finally {
      setInitializing(false);
    }
  };

  const finishActivation = useCallback(async (orderId?: string) => {
    if (handledActivationRef.current) return;
    handledActivationRef.current = true;
    setActivated(true);
    forgetPaymentAttempt(sessionStorage);
    emitPaymentActivated({ orderId, tier });
    await refreshQuota();
    toast.success(`${tier === "lite" ? "Lite" : "PRO"} 会员已开通生效！`);
  }, [refreshQuota, tier]);

  useEffect(() => {
    if (!open) return;
    markPaymentDialogMounted();
    return () => {
      markPaymentDialogUnmounted();
    };
  }, [open]);

  // 若全局监听器在弹窗打开期间先检测到生效，立即同步切换本弹窗为升级成功态
  useEffect(() => {
    if (!open || !order || activated) return;
    const onGlobalActivated = (event: Event) => {
      const detail = (event as CustomEvent<PaymentLifecycleDetail>).detail;
      if (detail?.orderId && detail.orderId === order.id && !handledActivationRef.current) {
        handledActivationRef.current = true;
        setActivated(true);
        setOrder((prev) => (prev ? { ...prev, status: "ACTIVATED" } : prev));
        toast.success(`${tier === "lite" ? "Lite" : "PRO"} 会员已开通生效！`);
      }
    };
    window.addEventListener(PAYMENT_ACTIVATED_EVENT, onGlobalActivated);
    return () => window.removeEventListener(PAYMENT_ACTIVATED_EVENT, onGlobalActivated);
  }, [open, order, activated, tier]);

  useEffect(() => {
    if (!open) return;
    handledActivationRef.current = false;
    setOrder(null);
    setCopiedUser(false);
    setSavingQr(false);
    setCheckingStatus(false);
    setActivated(false);
    void initOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tier]);

  // 手动点击刷新核账状态（定时退避轮询与切回页面检测统一由全局 PaymentActivationWatcher 负责）
  const checkStatusManually = async () => {
    if (!order || checkingStatus || handledActivationRef.current) return;
    setCheckingStatus(true);
    try {
      const res = await paymentAPI.getMyOrders();
      const latest = (res?.data || []).find((item: PaymentOrder) => item.id === order.id);
      if (latest && isActivatedOrderStatus(latest.status)) {
        setOrder(latest);
        await finishActivation(latest.id);
        return;
      }
      if (latest) {
        setOrder(latest);
      }
      toast.info("管理员正在核账中，到账后会自动为您开通");
    } catch {
      toast.error("刷新状态失败，请稍后重试");
    } finally {
      setCheckingStatus(false);
    }
  };

  const submitOrder = async () => {
    if (loading) return;
    setLoading(true);
    try {
      let targetOrder = order;
      if (!targetOrder) {
        const defaultEmail = getInitialPaymentEmail(sessionStorage, user?.email);
        const created = await paymentAPI.createOrder({
          tier,
          email: defaultEmail || undefined,
        });
        targetOrder = created.data;
      }
      if (!targetOrder) {
        throw new Error("创建支付订单失败，请重试");
      }
      if (targetOrder.status === "SUBMITTED") {
        setOrder(targetOrder);
        rememberPaymentAttempt(sessionStorage, { tier, email: targetOrder.email || "" });
        emitPaymentSubmitted({ orderId: targetOrder.id, tier });
        toast.success("已提交核账，核对到账后将自动为您开通会员");
        return;
      }
      const submitted = await paymentAPI.submitOrder(targetOrder.id);
      const nextOrder: PaymentOrder = submitted?.data || {
        ...targetOrder,
        status: "SUBMITTED",
      };
      setOrder(nextOrder);
      rememberPaymentAttempt(sessionStorage, { tier, email: nextOrder.email || "" });
      emitPaymentSubmitted({ orderId: nextOrder.id, tier });
      toast.success("已提交核账，核对到账后将自动为您开通会员");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "提交失败");
    } finally {
      setLoading(false);
    }
  };

  const rememberCurrentPaymentAttempt = () => {
    const email = order?.email || getInitialPaymentEmail(sessionStorage, user?.email);
    rememberPaymentAttempt(sessionStorage, { tier, email });
  };

  const openMobileAlipayScan = () => {
    rememberCurrentPaymentAttempt();
    openAlipayPayment(window.location);
  };

  const saveQrImage = async () => {
    const activeQrUrl = order?.qrImageUrl || getDefaultQrImageUrl(tier);
    rememberCurrentPaymentAttempt();
    setSavingQr(true);
    const filename = getQrDownloadFilename(tier, amount);
    try {
      const response = await fetch(activeQrUrl);
      if (!response.ok) throw new Error("Failed to fetch QR image");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      toast.success("已开始保存；若相册未出现，请长按上方二维码保存或截图");
    } catch {
      toast.info("请长按上方收款码图片保存，或截图保存到相册");
    } finally {
      setSavingQr(false);
    }
  };

  const pausePayment = async () => {
    if (!order || order.status !== "PENDING") {
      closePaymentDialog();
      return;
    }
    setLoading(true);
    try {
      await paymentAPI.cancelOrder(order.id);
      toast.success("本次支付已取消");
      closePaymentDialog();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "取消支付失败");
    } finally {
      setLoading(false);
    }
  };

  const closePaymentDialog = () => {
    forgetPaymentAttempt(sessionStorage);
    onOpenChange(false);
  };

  const handleActivatedAction = () => {
    closePaymentDialog();
    if (shouldRedirectToWorkspaceAfterPayment(location)) {
      setLocation("/app");
    }
  };

  const copyUsername = async () => {
    if (!user?.username) {
      toast.error("未获取到用户名，请重新登录后再试");
      return;
    }

    try {
      await navigator.clipboard.writeText(user.username);
      setCopiedUser(true);
      toast.success("用户名已复制，可在支付宝备注中粘贴");
      window.setTimeout(() => setCopiedUser(false), 1800);
    } catch {
      toast.error("复制失败，请手动复制用户名");
    }
  };

  const amount = order
    ? (order.amountCents / 100).toFixed(2)
    : tier === "lite"
      ? "4.99"
      : "9.99";
  const qrImageUrl = order?.qrImageUrl || getDefaultQrImageUrl(tier);
  const isSubmitted = order?.status === "SUBMITTED";
  const activeStep = activated ? 3 : isSubmitted ? 2 : 1;
  const liteConversionPreview = getLiteToProConversionPreview(
    quota?.tier,
    quota?.subscriptionRemainingSeconds,
    tier,
  );
  const isSameTierRenewal =
    quota?.tier === tier &&
    Boolean(quota?.subscriptionRemainingSeconds && quota.subscriptionRemainingSeconds > 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) =>
        nextOpen ? onOpenChange(true) : closePaymentDialog()
      }
    >
      <DialogContent
        data-scroll-layout="internal"
        className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-sm flex-col gap-0 overflow-hidden rounded-2xl border-border p-0 sm:max-h-[90vh] sm:max-w-sm"
      >
        <div className="shrink-0 border-b border-border/60 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5">
          <DialogHeader className="pr-7 text-left">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-tone-amber-border bg-tone-amber-soft text-tone-amber sm:size-9">
                <IconMembership className="size-4 sm:size-4.5" />
              </span>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold sm:text-base">
                  {tier === "lite" ? "Lite 月度会员" : "Pro 月度会员"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[11px] sm:text-xs">
                  {tier === "lite"
                    ? "每日 60 点 + 聊天截图识别 + 高级模型 · 核账直通生效"
                    : "每日 150 点 + 全部专业模型与截图识别 · 核账直通生效"}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* 2 步极简状态进度条 */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-secondary/55 p-1 text-center text-[11px]">
            {[
              { step: 1, label: "1. 扫码备注付款" },
              { step: 2, label: activated ? "2. 已自动开通 ✓" : "2. 核账自动开通" },
            ].map((item) => (
              <div
                key={item.step}
                className={`rounded-lg py-1 font-medium transition-colors ${
                  activeStep === item.step
                    ? "bg-card text-primary shadow-xs"
                    : activeStep > item.step
                      ? "text-tone-sage"
                      : "text-muted-foreground"
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-6 sm:py-4">
          {initializing ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
              <Spinner />
              <p className="text-xs text-muted-foreground">正在检查订单状态…</p>
            </div>
          ) : initError ? (
            <div className="space-y-3 py-8 text-center">
              <p className="text-sm text-destructive">{initError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void initOrder()}
                className="rounded-xl"
              >
                <RefreshCw className="mr-1.5 size-3.5" />
                重新加载
              </Button>
            </div>
          ) : activated ? (
            <div className="space-y-3 py-6 text-center">
              <CheckCircle2 className="mx-auto size-12 text-tone-sage" />
              <p className="text-base font-semibold text-foreground">
                {tier === "lite" ? "Lite" : "PRO"} 会员已升级成功！
              </p>
              <p className="text-xs leading-5 text-muted-foreground">
                您的每日点数与聊天截图模型已立即生效，点击下方「立即去使用」即可进入回复工作台。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between rounded-xl bg-secondary/35 px-3.5 py-2">
                <span className="text-xs text-muted-foreground">需支付金额</span>
                <span className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  ¥{amount}
                </span>
              </div>

              {liteConversionPreview && (
                <div className="rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/75 px-3 py-2.5 text-xs leading-5 text-tone-indigo">
                  <p className="font-semibold">原 Lite 剩余时长将自动折算叠加</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    当前 Lite 剩余约 <strong>{liteConversionPreview.remainingLiteLabel}</strong>
                    ，按套餐价值折算约 <strong>{liteConversionPreview.convertedProLabel}</strong> Pro，核账通过后将与新购 1 个月叠加生效。
                  </p>
                </div>
              )}

              {isSameTierRenewal && (
                <div className="rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/75 px-3 py-2 text-xs leading-5 text-tone-indigo">
                  本次为同级续费，核账通过后将在您当前到期时间基础上直接顺延 1 个月。
                </div>
              )}

              {order?.status === "SUBMITTED" && (
                <div className="rounded-xl border border-tone-sage-border bg-tone-sage-soft px-3 py-2.5 text-xs leading-5 text-tone-sage">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">已通知管理员核账，到账后自动开通</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void checkStatusManually()}
                      disabled={checkingStatus}
                      className="h-6 shrink-0 gap-1 rounded-md px-2 text-[11px] text-tone-sage hover:bg-card/60 hover:text-tone-sage"
                    >
                      <RefreshCw className={`size-3 ${checkingStatus ? "animate-spin" : ""}`} />
                      {checkingStatus ? "刷新中" : "刷新状态"}
                    </Button>
                  </div>
                  <p className="mt-1 text-[11px] opacity-90">
                    核对到账后会自动为账号 <strong>{user?.username}</strong> 开通会员；前 5 分钟自动检测，之后切回页面或点击「刷新状态」即可立即同步。若刚才未完成付款，可重新扫码。
                  </p>
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-border bg-secondary/45 p-3">
                <p className="text-xs leading-5 text-muted-foreground">
                  支付宝付款时，请在
                  <strong className="font-semibold text-foreground">
                    备注中填写用户名
                  </strong>
                  ，核账后直接自动开通到本账号：
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    value={user?.username || ""}
                    readOnly
                    placeholder="未获取到用户名"
                    aria-label="付款备注用户名"
                    className="h-9 min-w-0 rounded-lg border-border bg-card text-xs font-medium shadow-none"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={copyUsername}
                    disabled={!user?.username}
                    aria-label="复制用户名"
                    className={`h-9 shrink-0 gap-1 rounded-lg border-border px-2.5 text-xs shadow-none ${
                      copiedUser
                        ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                        : "bg-card"
                    }`}
                  >
                    {copiedUser ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    {copiedUser ? "已复制" : "复制"}
                  </Button>
                </div>
              </div>

              {/* 收款二维码：桌面端与移动端统一展示 */}
              <div className="rounded-2xl border border-border bg-card p-2.5 sm:p-3 shadow-xs">
                <img
                  className="mx-auto aspect-[1708/2560] w-32 max-w-full rounded-xl object-contain sm:w-44"
                  style={{ WebkitTouchCallout: "default" }}
                  src={qrImageUrl}
                  alt="支付宝收款码"
                />
                <p className="mt-2 hidden text-center text-[11px] text-muted-foreground md:block">
                  请使用支付宝扫一扫完成支付，核对后自动生效
                </p>

                {/* 移动端操作按钮与扫码指引 */}
                <div className="mt-2.5 space-y-2 md:hidden">
                  {inRestrictedBrowser ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 w-full gap-1.5 rounded-xl border-border bg-card text-xs shadow-none"
                        onClick={saveQrImage}
                        disabled={savingQr}
                      >
                        <Download className="size-3.5" />
                        {savingQr ? "保存中..." : "保存收款码"}
                      </Button>
                      <p className="text-center text-[11px] leading-4 text-muted-foreground">
                        当前在微信/应用内浏览器中，请长按或保存上方收款码，再手动打开支付宝「扫一扫」→「相册」选图付款
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 gap-1 rounded-xl border-border bg-card px-2 text-xs whitespace-nowrap shadow-none"
                          onClick={saveQrImage}
                          disabled={savingQr}
                        >
                          <Download className="size-3.5 shrink-0" />
                          {savingQr ? "保存中..." : "保存收款码"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 gap-1 rounded-xl border-primary/30 bg-primary/8 px-2 text-xs whitespace-nowrap text-primary shadow-none hover:bg-primary/15 hover:text-primary"
                          onClick={openMobileAlipayScan}
                          disabled={loading}
                        >
                          <ScanLine className="size-3.5 shrink-0" />
                          {getPaymentButtonLabel(order?.status)}
                        </Button>
                      </div>
                      <p className="text-center text-[11px] leading-4 text-muted-foreground">
                        长按保存或截图收款码 → 打开支付宝「扫一扫」→ 右下角「相册」选图付款
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border/60 bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5">
          {initializing || initError ? (
            <Button
              type="button"
              variant="ghost"
              className="h-9 w-full rounded-xl text-sm"
              onClick={closePaymentDialog}
            >
              关闭
            </Button>
          ) : activated ? (
            <Button
              type="button"
              className="h-10 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/92"
              onClick={handleActivatedAction}
            >
              立即去使用
            </Button>
          ) : shouldShowPausePayment(order?.status) ? (
            <div className="space-y-1.5">
              <Button
                className="h-10 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/92"
                onClick={submitOrder}
                disabled={loading}
              >
                {loading ? "提交中..." : "我已完成支付"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-8 w-full rounded-xl text-xs text-muted-foreground"
                onClick={pausePayment}
                disabled={loading}
              >
                暂不支付
              </Button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <p className="text-center text-[11px] leading-4 text-muted-foreground">
                已通知核账，到账后自动生效；你可以先关闭弹窗继续聊天。
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-9 w-full rounded-xl text-sm"
                onClick={closePaymentDialog}
              >
                先去聊天，稍后自动生效
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
