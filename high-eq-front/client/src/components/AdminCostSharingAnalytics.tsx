import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Activity,
  Ban,
  Clock,
  Filter,
  Flame,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import ConversionFunnel, { type FunnelStepCopy } from "@/components/ConversionFunnel";

const TIMELINE_PAGE_LABELS: Record<string, string> = {
  app: "小程序全局",
  overview: "首页总览",
  ledger: "记账本",
  statistics: "统计报表",
  home: "分账首页",
  calculator: "分账计算器",
  mine: "我的",
  theme: "主题装扮商店",
  category: "分类管理",
  wallet: "攒钱荷包",
  wishes: "心愿单墙",
  billList: "历史账单",
  companions: "分账权限",
  ledgerMembers: "账本设置",
  ledgerInvite: "账本邀请页",
  invitation: "分账邀请页",
  account: "我的账号",
  export: "导出报表",
  imageCrop: "图片裁剪",
  "pages/overview/index": "首页总览",
  "pages/ledger/index": "记账本",
  "pages/statistics/index": "统计报表",
  "pages/home/home": "分账首页",
  "pages/mine/index": "我的",
  "subpackages/manage/category/index": "分类管理",
  "subpackages/manage/theme/index": "主题装扮商店",
  "subpackages/manage/wallet/detail": "攒钱荷包",
  "subpackages/manage/wallet/wishes": "心愿单墙",
  "subpackages/manage/calculator/index": "分账计算器",
  "subpackages/manage/calculator/edit": "配置分账计算器",
  "subpackages/manage/billList/index": "历史账单",
  "subpackages/manage/companions/index": "分账权限",
  "subpackages/manage/ledgerMembers/index": "账本设置",
  "subpackages/manage/account/index": "我的账号",
};

function formatTimelinePage(page?: string): string {
  const raw = (page || "").trim();
  if (!raw) return "";
  if (TIMELINE_PAGE_LABELS[raw]) return TIMELINE_PAGE_LABELS[raw];
  const lower = raw.toLowerCase();
  for (const [k, v] of Object.entries(TIMELINE_PAGE_LABELS)) {
    if (k.toLowerCase() === lower) return v;
  }
  return raw;
}

const COST_SHARING_FUNNEL_COPY: Record<string, FunnelStepCopy> = {
  visited: {
    title: "进入小程序",
    hint: "所选时间段内打开过或新访问的用户",
  },
  attempted: {
    title: "开始尝试记账",
    hint: "点过语音、打字或手动记账入口",
  },
  parsed: {
    title: "识别 / 填写就绪",
    hint: "AI 语音/文字解析成功，或手填完成待保存",
  },
  saved_1: {
    title: "完成首笔入账",
    hint: "成功保存至少 1 笔账单",
  },
  saved_2: {
    title: "养成复记习惯（≥2 笔）",
    hint: "在区间内连续记账 2 笔及以上",
  },
};

interface KpiSummary {
  totalUsers: number;
  todayNewUsers: number;
  todayActiveUsers: number;
  wau7d: number;
  todayEntries: number;
  totalEntries: number;
  activatedUsers: number;
  firstEntryActivationRate: number;
  day1RetentionRate: number;
  day7RetentionRate: number;
  sharedBookUsers: number;
  rangeActiveUsers?: number;
  rangeNewUsers?: number;
  rangeEntries?: number;
  rangeActivatedUsers?: number;
  rangeActivationRate?: number;
  rangeSharedBookUsers?: number;
}

interface DailyTrendPoint {
  date: string;
  dau: number;
  opens: number;
  avgOpensPerUser: number;
  entries: number;
  newUsers: number;
}

interface FunnelStep {
  key: string;
  label: string;
  users: number;
  rateFromTop: number;
  rateFromPrev: number;
}

interface FunnelSummary {
  steps: FunnelStep[];
  voiceStartCount: number;
  voiceMicDeniedCount: number;
  parseSuccessCount: number;
  parseFailCount: number;
  avgParseDurationMs: number;
}

interface FeatureUsageItem {
  key: string;
  label: string;
  users: number;
  count: number;
}

interface SourceBreakdownItem {
  source: string;
  label: string;
  count: number;
  percentage: number;
}

interface ActiveUserRow {
  accountId: number;
  displayName: string;
  firstSeenAt: string;
  lastActiveAt: string;
  activeDays7d: number;
  totalOpensRange: number;
  avgDailyOpens: number;
  entryCount: number;
  voiceCount: number;
  textCount: number;
  manualCount: number;
  calculatorCount: number;
  billCount: number;
  sharedBookCount: number;
  topFeature: string;
  testAccount: boolean;
  botAccount?: boolean;
  manuallyExcluded?: boolean;
  excludeReason?: string;
}

interface DashboardData {
  days: number;
  excludeTestAccounts: boolean;
  testAccountIds: number[];
  excludedBotCount?: number;
  excludedTotalCount?: number;
  generatedAt: string;
  kpi: KpiSummary;
  dailyTrend: DailyTrendPoint[];
  funnel: FunnelSummary;
  featureUsage: FeatureUsageItem[];
  entrySourceBreakdown: SourceBreakdownItem[];
  activeUsers: ActiveUserRow[];
}

interface TimelineEventItem {
  time: string;
  source: "EVENT" | "LEDGER";
  eventName: string;
  label: string;
  detail: string;
  page: string;
}

interface UserTimelineData {
  accountId: number;
  displayName: string;
  entryCount: number;
  calculatorCount: number;
  billCount: number;
  sharedBookCount: number;
  events: TimelineEventItem[];
}

const SOURCE_COLORS: Record<string, string> = {
  VOICE: "bg-[#E76F8B]",
  TEXT: "bg-[#4A68D8]",
  MANUAL: "bg-[#2C8C7C]",
};

export function AdminCostSharingAnalytics() {
  const [days, setDays] = useState<0 | 1 | 7 | 14 | 30>(7);
  const [excludeTest, setExcludeTest] = useState(true);
  const [userFilter, setUserFilter] = useState<"ALL" | "ACTIVE" | "UNACTIVATED">("ALL");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [togglingAccountId, setTogglingAccountId] = useState<number | null>(null);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [data, setData] = useState<DashboardData | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState("");
  const [timeline, setTimeline] = useState<UserTimelineData | null>(null);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("access_token");
      const res = await axios.get("/api/admin/cost-sharing/analytics/dashboard", {
        headers: { Authorization: `Bearer ${token}` },
        params: { days, excludeTest },
      });
      if (res.data?.code && res.data.code !== 200) {
        throw new Error(res.data.message || "获取统计数据失败");
      }
      setData(res.data?.data ?? null);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "加载记账分账统计失败，请检查服务端连通性与内部密钥配置"
      );
    } finally {
      setLoading(false);
    }
  }, [days, excludeTest]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    if (selectedUserId === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedUserId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUserId]);

  const openUserTimeline = async (accountId: number) => {
    setSelectedUserId(accountId);
    setTimeline(null);
    setTimelineError("");
    setTimelineLoading(true);
    try {
      const token = localStorage.getItem("access_token");
      const res = await axios.get(
        `/api/admin/cost-sharing/analytics/users/${accountId}/timeline`,
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { limit: 80 },
        }
      );
      setTimeline(res.data?.data ?? null);
    } catch (err: any) {
      setTimelineError(
        err?.response?.data?.message || err?.message || "加载用户行为轨迹失败"
      );
    } finally {
      setTimelineLoading(false);
    }
  };

  const toggleExcludeAccount = async (u: ActiveUserRow) => {
    if (togglingAccountId !== null) return;
    setTogglingAccountId(u.accountId);
    try {
      const token = localStorage.getItem("access_token");
      if (u.manuallyExcluded) {
        await axios.delete(`/api/admin/cost-sharing/analytics/exclusions/${u.accountId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } else {
        await axios.post(`/api/admin/cost-sharing/analytics/exclusions/${u.accountId}`, null, {
          headers: { Authorization: `Bearer ${token}` },
          params: { reason: "AUDIT_BOT" },
        });
      }
      await fetchDashboard();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "更新排除状态失败");
    } finally {
      setTogglingAccountId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = (data?.activeUsers || []).filter((u) => {
      if (userFilter === "ACTIVE" && !(u.entryCount > 0 || u.billCount > 0 || u.calculatorCount > 0)) {
        return false;
      }
      if (userFilter === "UNACTIVATED" && !(u.entryCount === 0 && u.billCount === 0)) {
        return false;
      }
      if (q) {
        const hay = `${u.displayName || ""} #${u.accountId} ${u.accountId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return list;
  }, [data, userFilter, keyword]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedUsers = useMemo(
    () => filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredUsers, safePage]
  );

  const botBadgeLabel = (reason?: string) => {
    if (reason === "TRIAL_BOT") return "审核沙箱";
    if (reason === "BURST_BOT") return "疑似爬虫";
    if (reason === "MANUAL_BOT") return "已排除";
    return "审核号";
  };

  const maxFeatureCount = useMemo(() => {
    const items = data?.featureUsage || [];
    return Math.max(1, ...items.map((i) => i.count));
  }, [data]);

  const trendChartData = useMemo(() => {
    return (data?.dailyTrend || []).map((pt) => ({
      ...pt,
      shortDate: pt.date.includes("时") ? pt.date : pt.date.slice(5),
    }));
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="warm-card p-6 text-center">
        <p className="text-sm font-medium text-destructive">{error}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          请确认两侧后端已部署并配置相同的环境变量 COST_SHARING_INTERNAL_ADMIN_KEY / INTERNAL_ADMIN_KEY
        </p>
        <Button className="mt-4" size="sm" variant="outline" onClick={fetchDashboard}>
          <RefreshCw className="mr-1.5 size-3.5" />
          重新加载
        </Button>
      </div>
    );
  }

  const kpi = data?.kpi;
  const funnel = data?.funnel;
  const parseTotal = (funnel?.parseSuccessCount || 0) + (funnel?.parseFailCount || 0);
  const parseSuccessRate =
    parseTotal > 0 ? (((funnel?.parseSuccessCount || 0) * 100) / parseTotal).toFixed(1) : "-";

  const rangeLabel = days === 0 ? "全量" : days === 1 ? "今日" : `近 ${days} 天`;
  const retentionScopeLabel = days === 0 || days === 1 ? "全量队列" : `${rangeLabel}新客`;

  const kpiCards = [
    {
      label: `${rangeLabel}活跃`,
      value: days === 1 ? (kpi?.todayActiveUsers ?? 0) : (kpi?.rangeActiveUsers ?? kpi?.todayActiveUsers ?? 0),
      sub: `今日 DAU ${kpi?.todayActiveUsers ?? 0} · 7日 WAU ${kpi?.wau7d ?? 0}`,
      icon: Flame,
      box: "border-tone-coral-border bg-tone-coral-soft text-tone-coral",
    },
    {
      label: days === 0 ? "累计用户数" : `${rangeLabel}新增`,
      value: days === 0 ? (kpi?.totalUsers ?? 0) : (kpi?.rangeNewUsers ?? kpi?.todayNewUsers ?? 0),
      sub: `累计总用户：${kpi?.totalUsers ?? 0} 人`,
      icon: Users,
      box: "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo",
    },
    {
      label: `${rangeLabel}记账笔数`,
      value: kpi?.rangeEntries ?? (days === 1 ? kpi?.todayEntries : kpi?.totalEntries) ?? 0,
      sub: `累计流水：${kpi?.totalEntries ?? 0} 笔`,
      icon: Activity,
      box: "border-tone-sage-border bg-tone-sage-soft text-tone-sage",
    },
    {
      label: `${rangeLabel}激活率`,
      value: `${kpi?.rangeActivationRate ?? kpi?.firstEntryActivationRate ?? 0}%`,
      sub: `${rangeLabel}记账：${kpi?.rangeActivatedUsers ?? kpi?.activatedUsers ?? 0} 人`,
      icon: UserCheck,
      box: "border-tone-amber-border bg-tone-amber-soft text-tone-amber",
    },
    {
      label: `次日留存`,
      value: `${kpi?.day1RetentionRate ?? 0}%`,
      sub: `7 日留存 ${kpi?.day7RetentionRate ?? 0}% · ${retentionScopeLabel}`,
      icon: TrendingUp,
      box: "border-tone-purple-border bg-tone-purple-soft text-tone-purple",
    },
    {
      label: `${rangeLabel}共享参与`,
      value: kpi?.rangeSharedBookUsers ?? kpi?.sharedBookUsers ?? 0,
      sub: `累计共享用户：${kpi?.sharedBookUsers ?? 0} 人`,
      icon: Share2,
      box: "border-tone-rose-border bg-tone-rose-soft text-tone-rose",
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* 顶部控制栏 */}
      <div className="warm-card flex flex-col gap-3 p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
          <div className="grid w-full grid-cols-5 items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1 sm:inline-flex sm:w-auto">
            {([1, 7, 14, 30, 0] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDays(d);
                  setPage(1);
                }}
                className={`rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-colors sm:px-3 sm:py-1 sm:text-xs ${
                  days === d
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {d === 0 ? "全部" : d === 1 ? "今日" : `近${d}天`}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 sm:contents">
            <button
              type="button"
              onClick={() => setExcludeTest((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                excludeTest
                  ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Filter className="size-3.5 shrink-0" />
              <span className="truncate">
                {excludeTest
                  ? `已排除自用/审核号 (${data?.excludedTotalCount ?? (data?.testAccountIds || [1, 7]).length}，含审核 ${data?.excludedBotCount ?? 0})`
                  : "包含自用与审核号"}
              </span>
            </button>

            <Button
              size="sm"
              variant="outline"
              onClick={fetchDashboard}
              disabled={loading}
              className="h-8 shrink-0 sm:hidden"
            >
              <RefreshCw className={`mr-1 size-3.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          {data?.generatedAt && (
            <span className="text-[11px] text-muted-foreground sm:text-xs">
              更新于 {data.generatedAt}
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={fetchDashboard}
            disabled={loading}
            className="hidden sm:inline-flex"
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} />
            刷新
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* 核心 KPI 卡 */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="warm-card p-3.5 sm:p-4">
              <div className="mb-2 flex items-center gap-2 sm:mb-2.5">
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-lg border sm:size-8 sm:rounded-xl ${item.box}`}
                >
                  <Icon className="size-3.5 sm:size-4" />
                </span>
                <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
                  {item.label}
                </span>
              </div>
              <p className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {item.value}
              </p>
              <p className="mt-1 truncate text-[11px] text-muted-foreground sm:text-xs">
                {item.sub}
              </p>
            </div>
          );
        })}
      </div>

      {/* 每日活跃与使用频率趋势图 */}
      <section className="warm-card p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                {days === 1
                  ? "今日分时段活跃、打开频次与记账量（00时~23时）"
                  : days === 0
                    ? "近 30 天活跃人数、打开频次与记账量趋势"
                    : `${rangeLabel}活跃人数、打开频次与记账量趋势`}
              </h2>
              <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
                {days === 0 ? "近 30 天趋势" : rangeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
              柱状为每日记账笔数与打开次数，折线为当日活跃人数（DAU）与人均打开次数
            </p>
          </div>
        </div>
        <div className="h-60 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trendChartData} margin={{ top: 8, right: 0, left: -4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="shortDate"
                minTickGap={16}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              />
              <YAxis
                yAxisId="left"
                width={32}
                allowDecimals={false}
                domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax))]}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              />
              <YAxis
                yAxisId="right"
                width={32}
                orientation="right"
                allowDecimals={true}
                domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax))]}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  backgroundColor: "var(--card)",
                  color: "var(--foreground)",
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
              <Bar yAxisId="left" dataKey="entries" name="记账笔数" fill="#E76F8B" radius={[4, 4, 0, 0]} maxBarSize={20} />
              <Bar yAxisId="left" dataKey="opens" name="打开次数" fill="#9EB0F2" radius={[4, 4, 0, 0]} maxBarSize={20} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="dau"
                name="日活 DAU"
                stroke="#2C6E4F"
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgOpensPerUser"
                name="人均日打开"
                stroke="#C97A16"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 转化漏斗 + 功能热力双栏 */}
      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2">
        {/* 转化漏斗与异常诊断 */}
        <ConversionFunnel
          title="记账转化路径"
          subtitle="看用户从进入小程序到养成记账习惯，卡在哪一步"
          scopeLabel={rangeLabel}
          steps={funnel?.steps || []}
          stepCopyMap={COST_SHARING_FUNNEL_COPY}
          theme="rose"
          footer={
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4 sm:gap-3">
              <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">拒绝麦克风授权</p>
                <p className="mt-1 text-base font-bold text-tone-coral sm:text-lg">
                  {funnel?.voiceMicDeniedCount ?? 0}
                </p>
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                  触发录音 {funnel?.voiceStartCount ?? 0} 次
                </p>
              </div>
              <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">AI 识别成功率</p>
                <p className="mt-1 text-base font-bold text-tone-sage sm:text-lg">
                  {parseSuccessRate === "-" ? "-" : `${parseSuccessRate}%`}
                </p>
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                  成功 {funnel?.parseSuccessCount ?? 0} / 失败 {funnel?.parseFailCount ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">AI 平均耗时</p>
                <p className="mt-1 text-base font-bold text-tone-indigo sm:text-lg">
                  {funnel?.avgParseDurationMs ? `${(funnel.avgParseDurationMs / 1000).toFixed(1)}s` : "-"}
                </p>
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">语音与文字解析</p>
              </div>
            </div>
          }
        />

        {/* 功能使用热力与记账来源占比 */}
        <section className="warm-card p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground sm:text-lg">
                  功能使用热力与记账方式占比
                </h2>
                <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
                  {rangeLabel}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground sm:text-xs">
                按{rangeLabel}触达人数与累计使用频次排序
              </p>
            </div>
            <Sparkles className="size-4 shrink-0 text-muted-foreground" />
          </div>

          {/* 记账来源条 */}
          <div className="mb-5 rounded-xl border border-border bg-secondary/40 p-3 sm:p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-foreground">
              <span>{rangeLabel}记账方式分布</span>
              <span className="text-muted-foreground">共 {kpi?.rangeEntries ?? kpi?.totalEntries ?? 0} 笔</span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              {(data?.entrySourceBreakdown || []).map((s) => (
                <div
                  key={s.source}
                  className={SOURCE_COLORS[s.source] || "bg-primary"}
                  style={{ width: `${s.percentage}%` }}
                  title={`${s.label}: ${s.count}笔 (${s.percentage}%)`}
                />
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground sm:text-xs">
              {(data?.entrySourceBreakdown || []).map((s) => (
                <span key={s.source} className="inline-flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${SOURCE_COLORS[s.source] || "bg-primary"}`} />
                  {s.label} <strong className="text-foreground">{s.count}</strong> 笔 ({s.percentage}%)
                </span>
              ))}
            </div>
          </div>

          {/* 功能热力排行（移动端上下排布让进度条 100% 展示） */}
          <div className="space-y-3 sm:space-y-2.5">
            {(data?.featureUsage || []).slice(0, 8).map((feat) => (
              <div
                key={feat.key}
                className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-3"
              >
                <div className="flex items-center justify-between gap-2 sm:contents">
                  <span className="truncate font-medium text-foreground sm:w-28 sm:shrink-0">
                    {feat.label}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground sm:hidden">
                    <strong className="text-foreground">{feat.users}</strong>人 / {feat.count}次
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary sm:flex-1">
                  <div
                    className="h-full rounded-full bg-[#4A68D8]"
                    style={{
                      width: `${feat.count > 0 ? Math.max(6, Math.round((feat.count * 100) / maxFeatureCount)) : 0}%`,
                    }}
                  />
                </div>
                <span className="hidden w-28 shrink-0 text-right text-muted-foreground sm:inline">
                  <strong className="text-foreground">{feat.users}</strong>人 / {feat.count}次
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 活跃用户明细表 */}
      <section className="warm-card p-4 sm:p-6">
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground sm:text-lg">
                  {days === 0 ? "全部用户明细与行为回溯" : `${rangeLabel}活跃用户明细与行为回溯`}
                </h2>
                <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
                  {rangeLabel}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                共 {filteredUsers.length} 位用户 · 列表次数均按「{rangeLabel}」口径统计
              </p>
            </div>
            <div className="grid w-full grid-cols-3 items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1 sm:inline-flex sm:w-auto">
              {(
                [
                  { key: "ALL", label: "全部" },
                  { key: "ACTIVE", label: "已产生数据" },
                  { key: "UNACTIVATED", label: "未记账" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setUserFilter(tab.key);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:py-1 ${
                    userFilter === tab.key
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              placeholder="搜索用户昵称或 #ID…"
              className="h-9 w-full rounded-xl border border-border bg-card pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* 移动端用户卡片列表 */}
        <div className="space-y-3 md:hidden">
          {pagedUsers.map((u) => (
            <div
              key={u.accountId}
              className="rounded-xl border border-border/80 bg-secondary/25 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {u.displayName}
                    </span>
                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      #{u.accountId}
                    </span>
                    {u.testAccount && (
                      <span className="rounded bg-tone-amber-soft px-1.5 py-0.5 text-[10px] text-tone-amber">
                        自用
                      </span>
                    )}
                    {u.botAccount && (
                      <span className="rounded bg-tone-coral-soft px-1.5 py-0.5 text-[10px] font-medium text-tone-coral">
                        {botBadgeLabel(u.excludeReason)}
                      </span>
                    )}
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        u.activeDays7d >= 3
                          ? "bg-tone-sage-soft text-tone-sage"
                          : u.activeDays7d >= 1
                            ? "bg-tone-indigo-soft text-tone-indigo"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      近7天 {u.activeDays7d}天
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    首访 {u.firstSeenAt} · 最近 {u.lastActiveAt}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 rounded-lg border-tone-indigo-border bg-tone-indigo-soft/60 px-2.5 text-xs text-tone-indigo shadow-none"
                  onClick={() => openUserTimeline(u.accountId)}
                >
                  <Clock className="mr-1 size-3" />
                  轨迹
                </Button>
              </div>

              <div className="mt-3 space-y-2 rounded-lg bg-card/85 p-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[11px] text-muted-foreground">记账笔数</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {u.entryCount} 笔
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      语音 {u.voiceCount} · 文字 {u.textCount} · 手动 {u.manualCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">小程序打开</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {u.totalOpensRange > 0 ? `共 ${u.totalOpensRange} 次` : "暂无记录"}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {u.totalOpensRange > 0 ? `日均 ${u.avgDailyOpens} 次/天` : "-"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border/60 pt-1.5 text-[11px]">
                  <span className="text-muted-foreground">分账与共享</span>
                  <span className="font-medium text-foreground">
                    计算器 {u.calculatorCount} · 分账单 {u.billCount} · 共享账本 {u.sharedBookCount}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="rounded-lg border border-border bg-card px-2 py-0.5 font-medium text-foreground">
                  {u.topFeature}
                </span>
                {!u.testAccount && (
                  <button
                    type="button"
                    disabled={togglingAccountId === u.accountId}
                    onClick={() => toggleExcludeAccount(u)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      u.manuallyExcluded
                        ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                        : "border-border bg-card text-muted-foreground hover:text-tone-coral"
                    }`}
                  >
                    {u.manuallyExcluded ? (
                      <>
                        <RotateCcw className="size-3" />
                        恢复统计
                      </>
                    ) : (
                      <>
                        <Ban className="size-3" />
                        标为审核号
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
          {pagedUsers.length === 0 && (
            <div className="py-10 text-center text-xs text-muted-foreground">
              当前筛选条件下暂无用户记录
            </div>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2.5 pr-3 font-medium">用户</th>
                <th className="px-3 py-2.5 font-medium">近7天活跃</th>
                <th className="px-3 py-2.5 font-medium">小程序打开(共/日均)</th>
                <th className="px-3 py-2.5 font-medium">记账笔数(语音/文字/手动)</th>
                <th className="px-3 py-2.5 font-medium">分账与共享</th>
                <th className="px-3 py-2.5 font-medium">最常用功能</th>
                <th className="px-3 py-2.5 font-medium">最近活跃</th>
                <th className="py-2.5 pl-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {pagedUsers.map((u) => (
                <tr key={u.accountId} className="hover:bg-secondary/35">
                  <td className="py-2.5 pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-foreground">{u.displayName}</span>
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        #{u.accountId}
                      </span>
                      {u.testAccount && (
                        <span className="rounded bg-tone-amber-soft px-1.5 py-0.5 text-[11px] text-tone-amber">
                          自用
                        </span>
                      )}
                      {u.botAccount && (
                        <span className="rounded bg-tone-coral-soft px-1.5 py-0.5 text-[11px] text-tone-coral">
                          {botBadgeLabel(u.excludeReason)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">首访 {u.firstSeenAt}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                        u.activeDays7d >= 3
                          ? "bg-tone-sage-soft text-tone-sage"
                          : u.activeDays7d >= 1
                            ? "bg-tone-indigo-soft text-tone-indigo"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {u.activeDays7d} 天
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-foreground">
                    {u.totalOpensRange > 0 ? `${u.totalOpensRange} 次 / ${u.avgDailyOpens} 次/天` : "-"}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <strong className="text-foreground">{u.entryCount}</strong>
                    <span className="ml-1.5 text-muted-foreground">
                      ({u.voiceCount}/{u.textCount}/{u.manualCount})
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">
                    计算器 {u.calculatorCount} · 分账单 {u.billCount} · 共享账本 {u.sharedBookCount}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-lg border border-border bg-secondary/60 px-2 py-0.5 text-xs text-foreground">
                      {u.topFeature}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{u.lastActiveAt}</td>
                  <td className="py-2.5 pl-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-tone-indigo"
                        onClick={() => openUserTimeline(u.accountId)}
                      >
                        <Clock className="mr-1 size-3.5" />
                        轨迹
                      </Button>
                      {!u.testAccount && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={togglingAccountId === u.accountId}
                          className={`h-7 px-2 text-xs ${
                            u.manuallyExcluded
                              ? "text-tone-sage"
                              : "text-muted-foreground hover:text-tone-coral"
                          }`}
                          onClick={() => toggleExcludeAccount(u)}
                        >
                          {u.manuallyExcluded ? "恢复" : "排除"}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {pagedUsers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                    当前筛选条件下暂无用户记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredUsers.length > pageSize && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 sm:justify-center sm:gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
            >
              上一页
            </Button>
            <span className="text-xs text-muted-foreground">
              第 {safePage} / {totalPages} 页（共 {filteredUsers.length} 位）
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="h-8 rounded-lg border-border bg-card text-xs shadow-none"
            >
              下一页
            </Button>
          </div>
        )}
      </section>

      {/* 单用户行为轨迹抽屉弹窗（移动端底部抽屉 / 桌面居中弹层） */}
      {selectedUserId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
          onClick={() => setSelectedUserId(null)}
        >
          <div
            className="warm-card flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-b-none rounded-t-2xl pb-[env(safe-area-inset-bottom)] sm:max-h-[82vh] sm:rounded-2xl sm:pb-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-card px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-semibold text-foreground sm:text-base">
                  用户行为时间轴 · {timeline?.displayName || `用户 #${selectedUserId}`}
                </h3>
                {timeline && (
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
                    记账 {timeline.entryCount} 笔 · 共享账本 {timeline.sharedBookCount} 个 · 分账计算器{" "}
                    {timeline.calculatorCount} 个 · 分账单 {timeline.billCount} 笔
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="关闭轨迹抽屉"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground active:scale-95"
                onClick={() => setSelectedUserId(null)}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
              {timelineLoading ? (
                <div className="flex justify-center py-12">
                  <Spinner />
                </div>
              ) : timelineError ? (
                <p className="py-8 text-center text-xs text-destructive">{timelineError}</p>
              ) : !timeline?.events?.length ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  暂无行为事件或入库记录（新埋点上线后该用户再次打开即可采集完整轨迹）
                </p>
              ) : (
                <div className="space-y-2.5">
                  {timeline.events.map((ev, idx) => (
                    <div
                      key={`${ev.time}-${ev.eventName}-${idx}`}
                      className="flex flex-col gap-1 rounded-xl border border-border/80 bg-secondary/35 px-3 py-2.5 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:px-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              ev.source === "LEDGER"
                                ? "bg-tone-sage-soft text-tone-sage"
                                : "bg-tone-indigo-soft text-tone-indigo"
                            }`}
                          >
                            {ev.source === "LEDGER" ? "业务入库" : "埋点事件"}
                          </span>
                          <span className="font-semibold text-foreground">
                            {ev.eventName === "page_view" && ev.page
                              ? `浏览「${formatTimelinePage(ev.page)}」`
                              : ev.label}
                          </span>
                          {ev.page && ev.eventName !== "page_view" && (
                            <span className="text-[11px] text-muted-foreground">
                              [{formatTimelinePage(ev.page)}]
                            </span>
                          )}
                        </div>
                        {ev.detail && (
                          <p className="mt-1 break-all text-[11px] text-muted-foreground">
                            {ev.detail}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground sm:text-[11px]">
                        {ev.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
