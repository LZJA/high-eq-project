import { Suspense, lazy, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { PageShell } from "@/components/PageShell";
import { Spinner } from "@/components/ui/spinner";
import { AdminHighEqAnalytics } from "@/components/AdminHighEqAnalytics";

const AdminCostSharingAnalytics = lazy(() =>
  import("@/components/AdminCostSharingAnalytics").then((m) => ({
    default: m.AdminCostSharingAnalytics,
  })),
);
const AdminCostSharingThemes = lazy(() =>
  import("@/components/AdminCostSharingThemes").then((m) => ({
    default: m.AdminCostSharingThemes,
  })),
);

export default function AdminStatistics() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [productTab, setProductTab] = useState<"higheq" | "costSharing">("higheq");
  const [costSharingSubTab, setCostSharingSubTab] = useState<"analytics" | "themes">("analytics");

  useEffect(() => {
    if (!user || user?.role?.toUpperCase() !== "ADMIN") {
      setLocation("/404");
    }
  }, [setLocation, user]);

  if (!user || user?.role?.toUpperCase() !== "ADMIN") {
    return null;
  }

  return (
    <PageShell activePage="admin" maxWidthClass="max-w-7xl">
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              管理后台 · 运营控制台
            </h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {productTab === "higheq"
                ? "查看高情商回复 DAU、商业化转化漏斗、营收 GMV、功能热力与高意向用户轨迹"
                : costSharingSubTab === "themes"
                  ? "控制小脑瓜提审期装修升级开关、动态管理主题类目与官方主题上下架"
                  : "查看小脑瓜共享记账分账 DAU、活跃频次、转化漏斗、功能热力与用户轨迹"}
            </p>
          </div>
          <div className="grid w-full grid-cols-2 items-center gap-1 rounded-xl border border-border bg-secondary/70 p-1 sm:inline-flex sm:w-auto">
            <button
              type="button"
              onClick={() => setProductTab("higheq")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:py-1.5 ${
                productTab === "higheq"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              高情商回复
            </button>
            <button
              type="button"
              onClick={() => setProductTab("costSharing")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:py-1.5 ${
                productTab === "costSharing"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              小脑瓜记账分账
            </button>
          </div>
        </div>

        {productTab === "costSharing" ? (
          <div className="space-y-4">
            <div className="grid w-full grid-cols-2 items-center gap-1 rounded-xl border border-border bg-card p-1 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => setCostSharingSubTab("analytics")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  costSharingSubTab === "analytics"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                数据统计看板
              </button>
              <button
                type="button"
                onClick={() => setCostSharingSubTab("themes")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  costSharingSubTab === "themes"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                主题商店 &amp; 提审开关
              </button>
            </div>
            <Suspense
              fallback={
                <div className="warm-card flex justify-center py-16">
                  <Spinner />
                </div>
              }
            >
              {costSharingSubTab === "themes" ? (
                <AdminCostSharingThemes />
              ) : (
                <AdminCostSharingAnalytics />
              )}
            </Suspense>
          </div>
        ) : (
          <AdminHighEqAnalytics />
        )}
      </div>
    </PageShell>
  );
}
