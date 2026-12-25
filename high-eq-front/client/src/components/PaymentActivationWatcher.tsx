import { useCallback, useEffect, useRef, useState } from "react";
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
  getInitialPollAttemptFromSubmittedTime,
  getNextPaymentPollDelayMs,
  isActivatedOrderStatus,
  isPaymentDialogCurrentlyOpen,
  PAYMENT_ACTIVATED_EVENT,
  PAYMENT_EVENT_CHECK_THROTTLE_MS,
  PAYMENT_POLL_MAX_ATTEMPTS,
  PAYMENT_SUBMITTED_EVENT,
  PaymentLifecycleDetail,
  PaymentTier,
  shouldRedirectToWorkspaceAfterPayment,
} from "./paymentDialogState";

/**
 * 全局支付核账生效监听器（低资源占用）：
 * 1. 无待核账（SUBMITTED）订单时：0 定时轮询。
 * 2. 有待核账订单时：前 2 分钟每 15s 查一次、第 2~5 分钟每 30s 查一次，满 5 分钟自动停止定时轮询；
 * 3. 超过 5 分钟后转为纯事件按需检测：仅在用户切回 App/标签页或切换路由时（15s 节流）查 1 次；
 * 4. 任一途径检测到核账生效后：立即停止一切轮询、刷新全局配额，并在支付弹窗未打开时弹出升级成功弹窗（不自动跳转）。
 */
export function PaymentActivationWatcher() {
  const { isAuthenticated, user } = useAuth();
  const { refresh: refreshQuota } = useQuota();
  const [location, setLocation] = useLocation();
  const [activatedTier, setActivatedTier] = useState<PaymentTier | null>(null);

  const trackedSubmittedIdsRef = useRef<Set<string>>(new Set());
  const handledActivatedIdsRef = useRef<Set<string>>(new Set());
  const pollAttemptRef = useRef(0);
  const timerIdRef = useRef<number | null>(null);
  const checkingRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const mountedRef = useRef(true);

  const clearScheduledPoll = useCallback(() => {
    if (timerIdRef.current !== null) {
      window.clearTimeout(timerIdRef.current);
      timerIdRef.current = null;
    }
  }, []);

  const checkOrdersRef = useRef<(scheduleNext: boolean) => Promise<void>>(async () => {});

  const scheduleNextPoll = useCallback(() => {
    clearScheduledPoll();
    if (!mountedRef.current || trackedSubmittedIdsRef.current.size === 0) return;
    const delayMs = getNextPaymentPollDelayMs(pollAttemptRef.current);
    if (delayMs === null) return;
    pollAttemptRef.current += 1;
    timerIdRef.current = window.setTimeout(() => {
      timerIdRef.current = null;
      void checkOrdersRef.current(true);
    }, delayMs);
  }, [clearScheduledPoll]);

  const checkOrders = useCallback(
    async (scheduleNext: boolean) => {
      if (!mountedRef.current || !isAuthenticated || checkingRef.current || document.hidden) {
        return;
      }
      checkingRef.current = true;
      lastCheckAtRef.current = Date.now();
      try {
        const res = await paymentAPI.getMyOrders();
        if (!mountedRef.current) return;
        const list: PaymentOrder[] = res?.data || [];

        const currentSubmitted = list.filter((item) => item.status === "SUBMITTED");
        const hadTrackedBefore = trackedSubmittedIdsRef.current.size > 0;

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

          if (!isPaymentDialogCurrentlyOpen()) {
            setActivatedTier(nextTier);
            toast.success(`${nextTier === "pro" ? "PRO" : "Lite"} 会员已开通生效！`);
          }
        }

        if (trackedSubmittedIdsRef.current.size === 0) {
          clearScheduledPoll();
          pollAttemptRef.current = 0;
          return;
        }

        // 首次从历史列表发现待核账订单时，按提交时间对齐退避进度，避免给几小时前的旧单重启 5 分钟定时轮询
        if (!hadTrackedBefore && currentSubmitted.length > 0) {
          const newestSubmitted = currentSubmitted[0];
          pollAttemptRef.current = getInitialPollAttemptFromSubmittedTime(
            newestSubmitted.submittedTime || newestSubmitted.createTime,
          );
        }

        if (scheduleNext) {
          scheduleNextPoll();
        }
      } catch {
        // 瞬时网络异常时若仍在退避窗口内，继续按计划尝试下一次
        if (scheduleNext && trackedSubmittedIdsRef.current.size > 0) {
          scheduleNextPoll();
        }
      } finally {
        checkingRef.current = false;
      }
    },
    [isAuthenticated, refreshQuota, clearScheduledPoll, scheduleNextPoll],
  );

  checkOrdersRef.current = checkOrders;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduledPoll();
    };
  }, [clearScheduledPoll]);

  // 登录或切换账号时初始化一次检查
  useEffect(() => {
    clearScheduledPoll();
    trackedSubmittedIdsRef.current.clear();
    handledActivatedIdsRef.current.clear();
    pollAttemptRef.current = 0;
    lastCheckAtRef.current = 0;
    setActivatedTier(null);

    if (!isAuthenticated) return;
    void checkOrders(true);
  }, [isAuthenticated, user?.id, clearScheduledPoll, checkOrders]);

  // 监听提交支付 / 弹窗手动刷出已生效事件
  useEffect(() => {
    if (!isAuthenticated) return;

    const onSubmitted = (event: Event) => {
      const detail = (event as CustomEvent<PaymentLifecycleDetail>).detail;
      if (detail?.orderId) {
        trackedSubmittedIdsRef.current.add(detail.orderId);
      }
      // 新提交的核账订单开启新一轮 5 分钟退避窗口
      pollAttemptRef.current = 0;
      scheduleNextPoll();
    };

    const onActivated = (event: Event) => {
      const detail = (event as CustomEvent<PaymentLifecycleDetail>).detail;
      if (detail?.orderId) {
        trackedSubmittedIdsRef.current.delete(detail.orderId);
        handledActivatedIdsRef.current.add(detail.orderId);
        if (trackedSubmittedIdsRef.current.size === 0) {
          clearScheduledPoll();
          pollAttemptRef.current = 0;
        }
      }
    };

    window.addEventListener(PAYMENT_SUBMITTED_EVENT, onSubmitted);
    window.addEventListener(PAYMENT_ACTIVATED_EVENT, onActivated);
    return () => {
      window.removeEventListener(PAYMENT_SUBMITTED_EVENT, onSubmitted);
      window.removeEventListener(PAYMENT_ACTIVATED_EVENT, onActivated);
    };
  }, [isAuthenticated, clearScheduledPoll, scheduleNextPoll]);

  // 事件按需检测 1：切回 App / 浏览器标签页时（15s 节流），若有待核账订单则立刻查 1 次
  useEffect(() => {
    if (!isAuthenticated) return;

    const triggerEventCheck = () => {
      if (document.hidden || trackedSubmittedIdsRef.current.size === 0) return;
      if (Date.now() - lastCheckAtRef.current < PAYMENT_EVENT_CHECK_THROTTLE_MS) return;
      const shouldResumeTimer = pollAttemptRef.current < PAYMENT_POLL_MAX_ATTEMPTS;
      void checkOrders(shouldResumeTimer);
    };

    document.addEventListener("visibilitychange", triggerEventCheck);
    window.addEventListener("focus", triggerEventCheck);
    return () => {
      document.removeEventListener("visibilitychange", triggerEventCheck);
      window.removeEventListener("focus", triggerEventCheck);
    };
  }, [isAuthenticated, checkOrders]);

  // 事件按需检测 2：用户切换页面时（15s 节流），若有待核账订单则顺带查 1 次
  useEffect(() => {
    if (!isAuthenticated || trackedSubmittedIdsRef.current.size === 0) return;
    if (Date.now() - lastCheckAtRef.current < PAYMENT_EVENT_CHECK_THROTTLE_MS) return;
    const shouldResumeTimer = pollAttemptRef.current < PAYMENT_POLL_MAX_ATTEMPTS;
    void checkOrders(shouldResumeTimer);
  }, [location, isAuthenticated, checkOrders]);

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
