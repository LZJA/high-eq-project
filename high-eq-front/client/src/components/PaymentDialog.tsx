import { useEffect, useState } from "react";
import { paymentAPI, PaymentOrder } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, CheckCircle2, Copy, Download, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { IconMembership } from "@/components/icons/BrandIcons";
import {
  forgetPaymentAttempt,
  getInitialPaymentEmail,
  getPaymentButtonLabel,
  getPaymentDialogStage,
  getQrDownloadFilename,
  isRestrictedInAppBrowser,
  openAlipayPayment,
  rememberPaymentAttempt,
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
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [copiedUser, setCopiedUser] = useState(false);

  const inRestrictedBrowser =
    typeof navigator !== "undefined" &&
    isRestrictedInAppBrowser(navigator.userAgent);

  useEffect(() => {
    if (!open) return;

    setEmail(getInitialPaymentEmail(sessionStorage, user?.email));
    setOrder(null);
    setCopiedUser(false);
    setSavingQr(false);
    paymentAPI
      .getMyOrders()
      .then((result) => {
        const existingOrder = (result.data || []).find(
          (item: PaymentOrder) =>
            item.tier === tier && getPaymentDialogStage(item.status) === "payment"
        );
        if (existingOrder) {
          setOrder(existingOrder);
          setEmail(
            existingOrder.email || getInitialPaymentEmail(sessionStorage, user?.email)
          );
          rememberPaymentAttempt(sessionStorage, {
            tier,
            email:
              existingOrder.email || getInitialPaymentEmail(sessionStorage, user?.email),
          });
        }
      })
      .catch(() => {});
  }, [open, user?.email, tier]);

  const createOrder = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      toast.error("请输入有效邮箱");
      return;
    }
    setLoading(true);
    try {
      const response = await paymentAPI.createOrder({ tier, email });
      setOrder(response.data);
      rememberPaymentAttempt(sessionStorage, { tier, email });
    } catch (error: any) {
      toast.error(error.response?.data?.message || "创建订单失败");
    } finally {
      setLoading(false);
    }
  };

  const submitOrder = async () => {
    if (!order) return;
    setLoading(true);
    try {
      await paymentAPI.submitOrder(order.id);
      setOrder({ ...order, status: "SUBMITTED" });
      rememberPaymentAttempt(sessionStorage, { tier, email: order.email || email });
      toast.success("已提交，到账核对后将发送兑换码");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "提交失败");
    } finally {
      setLoading(false);
    }
  };

  const rememberCurrentPaymentAttempt = () => {
    if (!order) return;
    rememberPaymentAttempt(sessionStorage, { tier, email: order.email || email });
  };

  const openMobileAlipayScan = () => {
    if (!order) return;
    rememberCurrentPaymentAttempt();
    openAlipayPayment(window.location);
  };

  const saveQrImage = async () => {
    if (!order?.qrImageUrl) {
      toast.error("收款码尚未加载，请重新打开支付弹窗后再试");
      return;
    }
    rememberCurrentPaymentAttempt();
    setSavingQr(true);
    const filename = getQrDownloadFilename(tier, amount);
    try {
      const response = await fetch(order.qrImageUrl);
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
    if (!order) return;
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
  const stage = order ? getPaymentDialogStage(order.status) : null;
  const activeStep = !order ? 1 : stage === "submitted" ? 3 : 2;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) =>
        nextOpen ? onOpenChange(true) : closePaymentDialog()
      }
    >
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-sm flex-col gap-0 overflow-hidden rounded-2xl border-border p-0 sm:max-h-[90vh] sm:max-w-sm">
        <div className="shrink-0 border-b border-border/60 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5">
          <DialogHeader className="pr-7 text-left">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312] sm:size-9">
                <IconMembership className="size-4 sm:size-4.5" />
              </span>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold sm:text-base">
                  {tier === "lite" ? "Lite 月度会员" : "Pro 月度会员"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[11px] sm:text-xs">
                  付款核对后，兑换码将自动发送至您的邮箱
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* 3 步状态进度条 */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-secondary/55 p-1 text-center text-[11px]">
            {[
              { step: 1, label: "1. 填邮箱" },
              { step: 2, label: "2. 扫码备注" },
              { step: 3, label: "3. 核账发码" },
            ].map((item) => (
              <div
                key={item.step}
                className={`rounded-lg py-1 font-medium transition-colors ${
                  activeStep === item.step
                    ? "bg-card text-primary shadow-xs"
                    : activeStep > item.step
                      ? "text-[#2C6E4F]"
                      : "text-muted-foreground"
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-6 sm:py-4">
          {!order ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/35 px-3.5 py-2.5">
                <span className="text-xs leading-5 text-muted-foreground">
                  {tier === "lite"
                    ? "支持聊天截图识别 + 每日更多点数"
                    : "无限点数 + 全部专业模型与截图识别"}
                </span>
                <span className="shrink-0 text-base font-bold text-primary">
                  ¥{amount}
                </span>
              </div>

              <div className="space-y-2">
                <Label htmlFor="payment-email" className="text-xs font-medium">
                  接收兑换码的邮箱
                </Label>
                <Input
                  id="payment-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="h-10 rounded-xl border-input text-base shadow-none sm:text-sm"
                />
              </div>
            </div>
          ) : stage === "submitted" ? (
            <div className="space-y-3 py-4 text-center">
              <CheckCircle2 className="mx-auto size-11 text-[#2C6E4F]" />
              <p className="text-sm font-medium text-foreground">
                已提交付款核账通知
              </p>
              <p className="text-xs leading-5 text-muted-foreground">
                人工核对到账后，兑换码将发送至{" "}
                <span className="break-all font-medium text-foreground">
                  {order.email || email}
                </span>
                ，您也可以在「会员与兑换中心」查看订单状态。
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

              {order.status === "SUBMITTED" && (
                <p className="rounded-xl border border-[#F4DFB4] bg-[#FEF6E7] px-3 py-2 text-xs leading-5 text-[#A56312]">
                  这笔订单已提交核账通知。若刚才未完成付款，可保存下方收款码在支付宝扫码付款；付款后等待人工核账即可。
                </p>
              )}

              <div className="space-y-2 rounded-xl border border-border bg-secondary/45 p-3">
                <p className="text-xs leading-5 text-muted-foreground">
                  支付宝付款时，请在
                  <strong className="font-semibold text-foreground">
                    备注中填写用户名
                  </strong>
                  ，方便第一时间核对开通：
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
                        ? "border-[#CCE5D6] bg-[#EEF6F1] text-[#2C6E4F]"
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
              <div className="rounded-2xl border border-border bg-card p-3 shadow-xs">
                <img
                  className="mx-auto aspect-[1708/2560] w-40 max-w-full rounded-xl object-contain sm:w-44"
                  style={{ WebkitTouchCallout: "default" }}
                  src={order.qrImageUrl}
                  alt="支付宝收款码"
                />
                <p className="mt-2 hidden text-center text-[11px] text-muted-foreground md:block">
                  请使用支付宝扫一扫完成支付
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
                          {getPaymentButtonLabel(order.status)}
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
          {!order ? (
            <Button
              className="h-10 w-full rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
              onClick={createOrder}
              disabled={loading}
            >
              继续支付 ¥{amount}
            </Button>
          ) : stage === "submitted" ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full rounded-xl"
              onClick={closePaymentDialog}
            >
              知道了
            </Button>
          ) : shouldShowPausePayment(order.status) ? (
            <div className="space-y-1.5">
              <Button
                className="h-10 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/92"
                onClick={submitOrder}
                disabled={loading}
              >
                我已完成支付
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
                已通知核账，完成付款后无需重复提交；若刚才未支付成功，可重新扫码付款。
              </p>
              <Button
                type="button"
                variant="ghost"
                className="h-9 w-full rounded-xl text-sm"
                onClick={closePaymentDialog}
              >
                关闭
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
