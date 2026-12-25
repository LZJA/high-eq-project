import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { paymentAPI, PaymentOrder } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useQuota } from "@/contexts/QuotaContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  emitPaymentActivated,
  forgetPaymentAttempt,
  isActivatedOrderStatus,
  isPaymentDialogCurrentlyOpen,
  PAYMENT_ACTIVATED_EVENT,
  PAYMENT_SUBMITTED_EVENT,
  PaymentLifecycleDetail,
  PaymentTier,
  shouldRedirectToWorkspaceAfterPayment,
} from "./paymentDialogState";

/**
 * 全局支付核账生效监听器：
 * 只要当前登录账号存在「等待核账（SUBMITTED）」的订单，无论用户切换到哪个页面，
 * 都会在后台每 10 秒（以及切回 App/标签页时立即）检测是否已核账生效。
 * 一旦生效：立即停止轮询、刷新全局配额，并在支付弹窗未打开时弹出「升级成功」提示弹窗。
 */
export function PaymentActivationWatcher() {
  const { isAuthenticated, user } = useAuth();
  const { refresh: refreshQuota } = useQuota();
  const [location, setLocation] = useLocation();
  const [activatedTier, setActivatedTier] = useState<PaymentTier | null>(null);
  const [watchTick, setWatchTick] = useState(0);

  const trackedSubmittedIdsRef = useRef<Set<string>>(new Set());
  const handledActivatedIdsRef = useRef<Set<string>>(new Set());
  const checkingRef = useRef(false);
  const stopPollingRef = useRef<() => void>(() => {});

  // 用户退出或切换账号时清空状态
  useEffect(() => {
    trackedSubmittedIdsRef.current.clear();
    handledActivatedIdsRef.current.clear();
    setActivatedTier(null);
  }, [isAuthenticated, user?.id]);

  // 监听支付提交/弹窗已处理的生效事件
  useEffect(() => {
    if (!isAuthenticated) return;

    const onSubmitted = (event: Event) => {
      const detail = (event as CustomEvent<PaymentLifecycleDetail>).detail;
      if (detail?.orderId) {
        trackedSubmittedIdsRef.current.add(detail.orderId);
      }
      setWatchTick((tick) => tick + 1);
    };

    const onActivated = (event: Event) => {
      const detail = (event as CustomEvent<PaymentLifecycleDetail>).detail;
      if (detail?.orderId) {
        trackedSubmittedIdsRef.current.delete(detail.orderId);
        handledActivatedIdsRef.current.add(detail.orderId);
        if (trackedSubmittedIdsRef.current.size === 0) {
          stopPollingRef.current();
        }
      }
    };

    window.addEventListener(PAYMENT_SUBMITTED_EVENT, onSubmitted);
    window.addEventListener(PAYMENT_ACTIVATED_EVENT, onActivated);
    return () => {
      window.removeEventListener(PAYMENT_SUBMITTED_EVENT, onSubmitted);
      window.removeEventListener(PAYMENT_ACTIVATED_EVENT, onActivated);
    };
  }, [isAuthenticated]);

  // 登录初始化 & 提交订单后检查是否存在 SUBMITTED 订单，仅在有待核账订单时才启动轮询
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    let intervalId: number | null = null;

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };
    stopPollingRef.current = stopPolling;

    const checkOrders = async () => {
      if (cancelled || checkingRef.current || document.hidden) return;
      checkingRef.current = true;
      try {
        const res = await paymentAPI.getMyOrders();
        if (cancelled) return;
        const list: PaymentOrder[] = res?.data || [];

        const currentSubmitted = list.filter((item) => item.status === "SUBMITTED");
        for (const item of currentSubmitted) {
          trackedSubmittedIdsRef.current.add(item.id);
        }

        // 查找已由 SUBMITTED 变为已开通生效的订单
        const newlyActivated = list.find(
          (item) =>
            trackedSubmittedIdsRef.current.has(item.id) &&
            !handledActivatedIdsRef.current.has(item.id) &&
            isActivatedOrderStatus(item.status),
        );

        // 清理已不再是 SUBMITTED 的跟踪 ID（如被拒绝/取消/已生效）
        const activeSubmittedIds = new Set(currentSubmitted.map((item) => item.id));
        for (const trackedId of Array.from(trackedSubmittedIdsRef.current)) {
          if (!activeSubmittedIds.has(trackedId)) {
            trackedSubmittedIdsRef.current.delete(trackedId);
          }
        }

        if (newlyActivated) {
          handledActivatedIdsRef.current.add(newlyActivated.id);
          const nextTier: PaymentTier = newlyActivated.tier === "pro" ? "pro" : "lite";
          forgetPaymentAttempt(sessionStorage);
          await refreshQuota();
          emitPaymentActivated({ orderId: newlyActivated.id, tier: nextTier });

          // 如果 PaymentDialog 正在展示，由 PaymentDialog 自己切换为升级成功视图，避免双弹窗
          if (!isPaymentDialogCurrentlyOpen()) {
            setActivatedTier(nextTier);
            toast.success(`${nextTier === "pro" ? "PRO" : "Lite"} 会员已开通生效！`);
          }
        }

        // 若已无待核账订单，立即停止轮询
        if (trackedSubmittedIdsRef.current.size === 0) {
          stopPolling();
        } else if (intervalId === null && !cancelled) {
          intervalId = window.setInterval(() => {
            void checkOrders();
          }, 10000);
        }
      } catch {
        // ignore transient network errors
      } finally {
        checkingRef.current = false;
      }
    };

    void checkOrders();

    const onVisibleOrFocus = () => {
      if (!document.hidden && trackedSubmittedIdsRef.current.size > 0) {
        void checkOrders();
      }
    };

    document.addEventListener("visibilitychange", onVisibleOrFocus);
    window.addEventListener("focus", onVisibleOrFocus);

    return () => {
      cancelled = true;
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibleOrFocus);
      window.removeEventListener("focus", onVisibleOrFocus);
    };
  }, [isAuthenticated, user?.id, watchTick, refreshQuota]);

  const shouldNavigateToWorkspace = shouldRedirectToWorkspaceAfterPayment(location);

  return (
    <Dialog
      open={activatedTier !== null}
      onOpenChange={(open) => {
        if (!open) setActivatedTier(null);
      }}
    >
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border-border p-6 text-center">
        <DialogHeader className="items-center text-center">
          <CheckCircle2 className="mx-auto mb-2 size-12 text-tone-sage" />
          <DialogTitle className="text-base font-semibold text-foreground">
            {activatedTier === "pro" ? "PRO" : "Lite"} 会员已升级成功！
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-5 text-muted-foreground">
            {shouldNavigateToWorkspace
              ? "您的会员权益与每日点数已立即生效，点击下方按钮即可前往回复工作台使用。"
              : "您的会员权益与每日点数已立即生效，现在就可以继续使用高级模型与截图识别。"}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-2 flex-col gap-2 sm:flex-col">
          <Button
            type="button"
            className="h-10 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/92"
            onClick={() => {
              setActivatedTier(null);
              if (shouldNavigateToWorkspace) {
                setLocation("/app");
              }
            }}
          >
            立即去使用
          </Button>
          {shouldNavigateToWorkspace && (
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full rounded-xl text-xs text-muted-foreground"
              onClick={() => setActivatedTier(null)}
            >
              留在本页
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
