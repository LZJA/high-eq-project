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
import { Check, Copy, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { IconMembership } from "@/components/icons/BrandIcons";
import {
  forgetPaymentAttempt,
  getInitialPaymentEmail,
  getPaymentButtonLabel,
  getPaymentDialogStage,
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
  const [copiedUser, setCopiedUser] = useState(false);

  useEffect(() => {
    if (!open) return;

    setEmail(getInitialPaymentEmail(sessionStorage, user?.email));
    setOrder(null);
    setCopiedUser(false);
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

  const openMobilePayment = () => {
    if (!order) return;
    if (!order.paymentUrl) {
      toast.error("付款链接未生成，请重新打开支付弹窗后再试");
      return;
    }
    rememberCurrentPaymentAttempt();
    openAlipayPayment(window.location, order.paymentUrl);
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
      <DialogContent className="max-w-sm rounded-2xl border-border p-5 sm:p-6">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312]">
              <IconMembership className="size-4.5" />
            </span>
            <div className="text-left">
              <DialogTitle className="text-base font-semibold">
                {tier === "lite" ? "Lite 月度会员" : "Pro 月度会员"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                付款核对后，兑换码将自动发送至您的邮箱
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* 3 步状态进度条 */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-secondary/55 p-1.5 text-center text-[11px]">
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

        {!order ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/35 px-3.5 py-2.5">
              <span className="text-xs text-muted-foreground">
                {tier === "lite" ? "支持聊天截图识别 + 每日更多点数" : "无限点数 + 全部专业模型与截图识别"}
              </span>
              <span className="ml-2 shrink-0 text-base font-bold text-primary">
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
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-10 rounded-xl border-input shadow-none"
              />
            </div>

            <Button
              className="h-10 w-full rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
              onClick={createOrder}
              disabled={loading}
            >
              继续支付 ¥{amount}
            </Button>
          </div>
        ) : stage === "submitted" ? (
          <div className="space-y-3 py-4 text-center">
            <CheckCircle2 className="mx-auto size-11 text-[#2C6E4F]" />
            <p className="text-sm font-medium text-foreground">已提交付款核账通知</p>
            <p className="text-xs leading-5 text-muted-foreground">
              人工核对到账后，兑换码将发送至 <span className="font-medium text-foreground">{order.email || email}</span>，您也可以在「会员与兑换中心」查看订单状态。
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-2 w-full rounded-xl"
              onClick={closePaymentDialog}
            >
              知道了
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-center">
              <span className="text-xs text-muted-foreground">需支付金额</span>
              <p className="text-2xl font-bold tracking-tight text-foreground">
                ¥{amount}
              </p>
            </div>

            {order.status === "SUBMITTED" && (
              <p className="rounded-xl border border-[#F4DFB4] bg-[#FEF6E7] px-3 py-2 text-xs leading-5 text-[#A56312]">
                这笔订单已提交核账通知。若刚才没有完成付款，可以继续打开支付宝付款；付款后等待人工核账即可。
              </p>
            )}

            <div className="space-y-2 rounded-xl border border-border bg-secondary/45 p-3">
              <p className="text-xs leading-5 text-muted-foreground">
                支付宝付款时，请在<strong className="font-semibold text-foreground">备注中填写用户名</strong>，方便第一时间核对开通：
              </p>
              <div className="flex items-center gap-2">
                <Input
                  value={user?.username || ""}
                  readOnly
                  placeholder="未获取到用户名"
                  aria-label="付款备注用户名"
                  className="h-9 rounded-lg border-border bg-card text-xs font-medium shadow-none"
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
                  {copiedUser ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedUser ? "已复制" : "复制"}
                </Button>
              </div>
            </div>

            <Button
              className="h-10 w-full rounded-xl bg-primary text-primary-foreground md:hidden"
              onClick={openMobilePayment}
              disabled={loading}
            >
              {getPaymentButtonLabel(order.status)}
            </Button>

            <div className="hidden rounded-2xl border border-border bg-card p-3 shadow-xs md:block">
              <img
                className="mx-auto size-52 rounded-lg object-contain"
                src={order.qrImageUrl}
                alt="支付宝付款码"
              />
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                请使用支付宝扫一扫完成支付
              </p>
            </div>

            {shouldShowPausePayment(order.status) ? (
              <div className="space-y-2">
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
                  className="h-9 w-full rounded-xl text-xs text-muted-foreground"
                  onClick={pausePayment}
                  disabled={loading}
                >
                  暂不支付
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-center text-xs leading-5 text-muted-foreground">
                  已通知核账，完成付款后无需重复提交；若刚才未支付成功，可重新支付。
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
        )}
      </DialogContent>
    </Dialog>
  );
}
