import { useEffect, useState } from "react";
import { adminPaymentAPI } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

type Order = {
  id: string;
  orderNo: string;
  username?: string;
  email: string;
  tier: string;
  amountCents: number;
  submittedTime?: string;
};

export function AdminPaymentOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null);

  const load = async () => {
    setIsRefreshing(true);
    try {
      const result = await adminPaymentAPI.list();
      setOrders(result.data || []);
    } catch {
      toast.error("加载待核账订单失败");
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const issue = async (id: string) => {
    setLoadingId(id);
    try {
      await adminPaymentAPI.issue(id);
      toast.success("已核账并直接为用户开通会员");
      await load();
    } catch (error: any) {
      toast.error(
        error.response?.data?.message || "开通失败，请稍后重试"
      );
    } finally {
      setLoadingId(null);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    const id = rejectTarget.id;
    setRejectTarget(null);
    setLoadingId(id);
    try {
      await adminPaymentAPI.reject(id);
      toast.success("订单已标记为未通过");
      await load();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "拒绝订单失败");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground sm:text-lg">
            待核账订单
          </h2>
          <p className="text-xs text-muted-foreground">
            共 {orders.length} 笔等待确认直通开通
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={load}
          disabled={isRefreshing}
          className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
        >
          <RefreshCw
            className={`mr-1.5 size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          刷新
        </Button>
      </div>

      {/* 移动端卡片列表 */}
      <div className="space-y-3 md:hidden">
        {orders.length ? (
          orders.map((order) => (
            <div
              key={order.id}
              className="rounded-xl border border-border/80 bg-secondary/25 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        order.tier.toUpperCase() === "PRO"
                          ? "border-tone-amber-border bg-tone-amber-soft text-tone-amber"
                          : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                      }`}
                    >
                      {order.tier.toUpperCase()}
                    </span>
                    <span className="truncate text-sm font-semibold text-foreground">
                      {order.username || "-"}
                    </span>
                  </div>
                  <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                    {order.orderNo}
                  </p>
                </div>
                <span className="shrink-0 text-base font-bold text-foreground">
                  ¥{(order.amountCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                <p className="break-all">邮箱：{order.email || "直通开通（未填）"}</p>
                <p>
                  提交：
                  {order.submittedTime
                    ? new Date(order.submittedTime).toLocaleString("zh-CN")
                    : "-"}
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRejectTarget(order)}
                  disabled={loadingId === order.id}
                  className="h-9 rounded-lg border-border bg-card text-xs shadow-none hover:bg-tone-coral-soft hover:text-tone-coral"
                >
                  未到账
                </Button>
                <Button
                  size="sm"
                  onClick={() => issue(order.id)}
                  disabled={loadingId === order.id}
                  className="h-9 rounded-lg bg-primary text-xs text-primary-foreground hover:bg-primary/92"
                >
                  {loadingId === order.id ? "开通中..." : "确认并开通"}
                </Button>
              </div>
            </div>
          ))
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">
            暂无待核账订单
          </div>
        )}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="px-3 py-2.5 text-left font-medium">订单号</th>
              <th className="px-3 py-2.5 text-left font-medium">用户名</th>
              <th className="px-3 py-2.5 text-left font-medium">套餐</th>
              <th className="px-3 py-2.5 text-left font-medium">金额</th>
              <th className="px-3 py-2.5 text-left font-medium">通知邮箱</th>
              <th className="px-3 py-2.5 text-left font-medium">提交时间</th>
              <th className="px-3 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.length ? (
              orders.map((order) => (
                <tr
                  key={order.id}
                  className="border-b border-border/70 transition-colors hover:bg-secondary/35"
                >
                  <td className="px-3 py-3 font-mono text-xs text-foreground">
                    {order.orderNo}
                  </td>
                  <td className="px-3 py-3 font-medium text-foreground">
                    {order.username || "-"}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                        order.tier.toUpperCase() === "PRO"
                          ? "border-tone-amber-border bg-tone-amber-soft text-tone-amber"
                          : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                      }`}
                    >
                      {order.tier.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-3 py-3 font-semibold text-foreground">
                    ¥{(order.amountCents / 100).toFixed(2)}
                  </td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">
                    {order.email || "直通开通（未填）"}
                  </td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">
                    {order.submittedTime
                      ? new Date(order.submittedTime).toLocaleString("zh-CN")
                      : "-"}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRejectTarget(order)}
                        disabled={loadingId === order.id}
                        className="h-8 rounded-lg border-border bg-card text-xs shadow-none hover:bg-tone-coral-soft hover:text-tone-coral"
                      >
                        未到账
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => issue(order.id)}
                        disabled={loadingId === order.id}
                        className="h-8 rounded-lg bg-primary text-xs text-primary-foreground hover:bg-primary/92"
                      >
                        {loadingId === order.id ? "开通中..." : "确认并开通"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={7}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  暂无待核账订单
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={!!rejectTarget}
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <AlertDialogContent className="rounded-2xl border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>确认标记为未到账</AlertDialogTitle>
            <AlertDialogDescription>
              确定将订单 {rejectTarget?.orderNo}（{rejectTarget?.username || rejectTarget?.email}）标记为未通过吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmReject}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认标记未通过
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
