import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import axios from "axios";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Users, UserCheck, TrendingUp, Activity } from "lucide-react";
import { AdminPaymentOrders } from "@/components/AdminPaymentOrders";
import { AdminCostSharingAnalytics } from "@/components/AdminCostSharingAnalytics";

interface OverviewData {
  todayNewGuests: number;
  todayNewUsers: number;
  totalGuests: number;
  totalUsers: number;
  freeUsers: number;
  liteUsers: number;
  proUsers: number;
}

interface StatisticsData {
  id: string;
  userId?: string;
  username?: string;
  clientIp?: string;
  userType: "GUEST" | "REGISTERED";
  subscriptionTier?: string;
  replyCount: number;
  profileReplyCount: number;
  upgradeClickCount?: number;
  liteUpgradeClickCount?: number;
  proUpgradeClickCount?: number;
  totalCount: number;
  createTime: string;
  updateTime: string;
}

const formatUserIdentifier = (item: StatisticsData) => {
  if (item.username) {
    return item.username;
  }

  const clientIp = item.clientIp || "";
  let displayIp = clientIp;

  if (item.userType === "GUEST") {
    const guestIdSeparatorIndex = clientIp.lastIndexOf(":");
    const guestIdPart =
      guestIdSeparatorIndex > -1 ? clientIp.slice(guestIdSeparatorIndex + 1) : "";
    const hasGuestIdSuffix =
      guestIdPart === "anonymous" ||
      guestIdPart.includes("-") ||
      guestIdPart.includes("_") ||
      /^[a-zA-Z0-9]{16,}$/.test(guestIdPart);

    if (guestIdSeparatorIndex > -1 && hasGuestIdSuffix) {
      displayIp = clientIp.slice(0, guestIdSeparatorIndex);
    }
  }

  if (displayIp === "0:0:0:0:0:0:0:1" || displayIp === "127.0.0.1") {
    return "localhost";
  }

  return displayIp;
};

export default function AdminStatistics() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [stats, setStats] = useState<StatisticsData[]>([]);
  const [loading, setLoading] = useState(true);
  const [productTab, setProductTab] = useState<"higheq" | "costSharing">("higheq");
  const [filter, setFilter] = useState<"ALL" | "GUEST" | "REGISTERED">("ALL");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  useEffect(() => {
    if (!user || user?.role?.toUpperCase() !== "ADMIN") {
      setLocation("/404");
      return;
    }

    const fetchData = async () => {
      try {
        const token = localStorage.getItem("access_token");

        const [overviewRes, statsRes] = await Promise.all([
          axios.get(`/api/statistics/overview`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get(`/api/statistics/all`, {
            headers: { Authorization: `Bearer ${token}` },
            params: { userType: filter, page, pageSize },
          }),
        ]);

        setOverview(overviewRes.data.data);
        setStats(statsRes.data.data.data);
        setTotalCount(statsRes.data.data.total);
      } catch (error: any) {
        if (error.response?.status === 403) {
          setLocation("/404");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [setLocation, user, filter, page]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const paginatedStats = stats || [];

  if (loading) {
    return (
      <PageShell activePage="admin" maxWidthClass="max-w-7xl">
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      </PageShell>
    );
  }

  const kpiCards = [
    {
      label: "今日新增游客",
      value: overview?.todayNewGuests || 0,
      icon: Users,
      box: "border-[#D5DDF7] bg-[#EEF1FB] text-[#3444B5]",
    },
    {
      label: "今日新增注册用户",
      value: overview?.todayNewUsers || 0,
      icon: UserCheck,
      box: "border-[#CCE5D6] bg-[#EEF6F1] text-[#2C6E4F]",
    },
    {
      label: "总游客数",
      value: overview?.totalGuests || 0,
      icon: Activity,
      box: "border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312]",
    },
    {
      label: "总注册用户数",
      value: overview?.totalUsers || 0,
      icon: TrendingUp,
      box: "border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A]",
    },
  ];

  return (
    <PageShell activePage="admin" maxWidthClass="max-w-7xl">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              管理后台 · 数据统计
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {productTab === "higheq"
                ? "查看高情商回复全站增长趋势、会员分布与待核账订单"
                : "查看小脑瓜共享记账分账 DAU、活跃频次、转化漏斗、功能热力与用户轨迹"}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/70 p-1">
            <button
              type="button"
              onClick={() => setProductTab("higheq")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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
          <AdminCostSharingAnalytics />
        ) : (
          <>

        {/* KPI 指标 */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="warm-card p-5">
                <div className="mb-3 flex items-center gap-2.5">
                  <span
                    className={`flex size-9 items-center justify-center rounded-xl border ${item.box}`}
                  >
                    <Icon className="size-4.5" />
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {item.label}
                  </span>
                </div>
                <p className="text-3xl font-bold tracking-tight text-foreground">
                  {item.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* 订阅分布 */}
        <section className="warm-card p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-foreground sm:text-lg">
            订阅分布
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-xl border border-border bg-secondary/45 p-4 text-center">
              <p className="text-xs text-muted-foreground">免费用户</p>
              <p className="mt-1.5 text-2xl font-bold text-foreground">
                {overview?.freeUsers || 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#D5DDF7] bg-[#EEF1FB]/65 p-4 text-center">
              <p className="text-xs text-[#3444B5]">Lite 用户</p>
              <p className="mt-1.5 text-2xl font-bold text-[#3444B5]">
                {overview?.liteUsers || 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#F4DFB4] bg-[#FEF6E7]/75 p-4 text-center">
              <p className="text-xs text-[#A56312]">Pro 用户</p>
              <p className="mt-1.5 text-2xl font-bold text-[#A56312]">
                {overview?.proUsers || 0}
              </p>
            </div>
          </div>
        </section>

        {/* 待核账订单提前至更顺手的位置 */}
        <section className="warm-card p-5 sm:p-6">
          <AdminPaymentOrders />
        </section>

        {/* 用户列表 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                用户活跃列表
              </h2>
              <p className="text-xs text-muted-foreground">共 {totalCount} 条记录</p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1">
              {(
                [
                  { key: "ALL", label: "全部" },
                  { key: "GUEST", label: "游客" },
                  { key: "REGISTERED", label: "注册用户" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setFilter(tab.key);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                    filter === tab.key
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-3 py-2.5 text-left font-medium">类型</th>
                  <th className="px-3 py-2.5 text-left font-medium">用户名 / IP</th>
                  <th className="px-3 py-2.5 text-left font-medium">普通回复</th>
                  <th className="px-3 py-2.5 text-left font-medium">档案回复</th>
                  <th className="px-3 py-2.5 text-left font-medium">Lite 点击</th>
                  <th className="px-3 py-2.5 text-left font-medium">Pro 点击</th>
                  <th className="px-3 py-2.5 text-left font-medium">上次使用</th>
                  <th className="px-3 py-2.5 text-left font-medium">创建时间</th>
                </tr>
              </thead>
              <tbody>
                {paginatedStats.length > 0 ? (
                  paginatedStats.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-border/70 transition-colors hover:bg-secondary/35"
                    >
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                            item.userType === "GUEST"
                              ? "border-border bg-secondary text-muted-foreground"
                              : "border-[#D5DDF7] bg-[#EEF1FB] text-[#3444B5]"
                          }`}
                        >
                          {item.userType === "GUEST" ? "游客" : "注册用户"}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-medium text-foreground">
                        {formatUserIdentifier(item)}
                        {item.userType === "REGISTERED" && item.subscriptionTier && (
                          <span
                            className={`ml-2 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                              item.subscriptionTier.toUpperCase() === "PRO"
                                ? "border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312]"
                                : item.subscriptionTier.toUpperCase() === "LITE"
                                  ? "border-[#D5DDF7] bg-[#EEF1FB] text-[#3444B5]"
                                  : "border-border bg-secondary text-muted-foreground"
                            }`}
                          >
                            {item.subscriptionTier.toUpperCase() === "PRO"
                              ? "Pro"
                              : item.subscriptionTier.toUpperCase() === "LITE"
                                ? "Lite"
                                : "免费"}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-foreground">{item.replyCount}</td>
                      <td className="px-3 py-3 text-foreground">{item.profileReplyCount}</td>
                      <td className="px-3 py-3 text-foreground">
                        {item.liteUpgradeClickCount || 0}
                      </td>
                      <td className="px-3 py-3 text-foreground">
                        {item.proUpgradeClickCount || 0}
                      </td>
                      <td className="px-3 py-3 text-xs text-muted-foreground">
                        {new Date(item.updateTime).toLocaleString("zh-CN")}
                      </td>
                      <td className="px-3 py-3 text-xs text-muted-foreground">
                        {new Date(item.createTime).toLocaleString("zh-CN")}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalCount > 0 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
              >
                上一页
              </Button>
              <span className="text-xs text-muted-foreground">
                第 {page} / {totalPages} 页（共 {totalCount} 条）
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
              >
                下一页
              </Button>
            </div>
          )}
        </section>
          </>
        )}
      </div>
    </PageShell>
  );
}
