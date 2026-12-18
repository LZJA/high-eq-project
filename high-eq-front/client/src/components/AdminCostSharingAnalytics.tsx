import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Activity,
  BarChart3,
  Clock,
  Filter,
  Flame,
  RefreshCw,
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
}

interface DashboardData {
  days: number;
  excludeTestAccounts: boolean;
  testAccountIds: number[];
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
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [excludeTest, setExcludeTest] = useState(true);
  const [userFilter, setUserFilter] = useState<"ALL" | "ACTIVE" | "UNACTIVATED">("ALL");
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

  const filteredUsers = useMemo(() => {
    const list = data?.activeUsers || [];
    if (userFilter === "ACTIVE") {
      return list.filter((u) => u.entryCount > 0 || u.billCount > 0 || u.calculatorCount > 0);
    }
    if (userFilter === "UNACTIVATED") {
      return list.filter((u) => u.entryCount === 0 && u.billCount === 0);
    }
    return list;
  }, [data, userFilter]);

  const maxFeatureCount = useMemo(() => {
    const items = data?.featureUsage || [];
    return Math.max(1, ...items.map((i) => i.count));
  }, [data]);

  const trendChartData = useMemo(() => {
    return (data?.dailyTrend || []).map((pt) => ({
      ...pt,
      shortDate: pt.date.slice(5),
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

  const kpiCards = [
    {
      label: "今日活跃 DAU",
      value: kpi?.todayActiveUsers ?? 0,
      sub: `近 7 日 WAU：${kpi?.wau7d ?? 0} 人`,
      icon: Flame,
      box: "border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A]",
    },
    {
      label: "累计用户数",
      value: kpi?.totalUsers ?? 0,
      sub: `今日新增：+${kpi?.todayNewUsers ?? 0} 人`,
      icon: Users,
      box: "border-[#D5DDF7] bg-[#EEF1FB] text-[#3444B5]",
    },
    {
      label: "今日记账笔数",
      value: kpi?.todayEntries ?? 0,
      sub: `累计流水：${kpi?.totalEntries ?? 0} 笔`,
      icon: Activity,
      box: "border-[#CCE5D6] bg-[#EEF6F1] text-[#2C6E4F]",
    },
    {
      label: "首笔激活率",
      value: `${kpi?.firstEntryActivationRate ?? 0}%`,
      sub: `已记账：${kpi?.activatedUsers ?? 0} 人`,
      icon: UserCheck,
      box: "border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312]",
    },
    {
      label: "次日 / 7日留存",
      value: `${kpi?.day1RetentionRate ?? 0}%`,
      sub: `7 日留存：${kpi?.day7RetentionRate ?? 0}%`,
      icon: TrendingUp,
      box: "border-[#E3D8F8] bg-[#F5F0FE] text-[#6B42C6]",
    },
    {
      label: "共享账本用户",
      value: kpi?.sharedBookUsers ?? 0,
      sub: "参与过多人共记",
      icon: Share2,
      box: "border-[#F7D3E3] bg-[#FFF0F6] text-[#C43B73]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 顶部控制栏 */}
      <div className="warm-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  days === d
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                近 {d} 天
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setExcludeTest((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              excludeTest
                ? "border-[#CCE5D6] bg-[#EEF6F1] text-[#2C6E4F]"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            <Filter className="size-3.5" />
            {excludeTest
              ? `已排除自用号 (${(data?.testAccountIds || [1, 7]).join(", ")})`
              : "包含自用测试号"}
          </button>
        </div>

        <div className="flex items-center gap-3">
          {data?.generatedAt && (
            <span className="text-xs text-muted-foreground">更新于 {data.generatedAt}</span>
          )}
          <Button size="sm" variant="outline" onClick={fetchDashboard} disabled={loading}>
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="warm-card p-4">
              <div className="mb-2.5 flex items-center gap-2">
                <span
                  className={`flex size-8 items-center justify-center rounded-xl border ${item.box}`}
                >
                  <Icon className="size-4" />
                </span>
                <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
              </div>
              <p className="text-2xl font-bold tracking-tight text-foreground">{item.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* 每日活跃与使用频率趋势图 */}
      <section className="warm-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground sm:text-lg">
              每日活跃人数、打开频次与记账量趋势
            </h2>
            <p className="text-xs text-muted-foreground">
              柱状为每日记账笔数与打开次数，折线为当日活跃人数（DAU）与人均打开次数
            </p>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trendChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
              <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: "#757068" }} />
              <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11, fill: "#757068" }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={true}
                tick={{ fontSize: 11, fill: "#757068" }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid #E8E4DC",
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="entries" name="记账笔数" fill="#E76F8B" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar yAxisId="left" dataKey="opens" name="打开次数" fill="#9EB0F2" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="dau"
                name="日活 DAU"
                stroke="#2C6E4F"
                strokeWidth={2.5}
                dot={{ r: 3 }}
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 转化漏斗与异常诊断 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                新客激活转化漏斗
              </h2>
              <p className="text-xs text-muted-foreground">定位用户流失在访问、录音授权还是解析入库</p>
            </div>
            <BarChart3 className="size-4 text-muted-foreground" />
          </div>

          <div className="space-y-3">
            {(funnel?.steps || []).map((step, idx) => (
              <div key={step.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {idx + 1}. {step.label}
                  </span>
                  <span className="text-muted-foreground">
                    <strong className="text-foreground">{step.users}</strong> 人 · 总体 {step.rateFromTop}%
                    {idx > 0 ? `（上步 ${step.rateFromPrev}%）` : ""}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#E76F8B] to-[#F3A0B4] transition-all"
                    style={{ width: `${Math.max(4, Math.min(100, step.rateFromTop))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* 语音与解析健康度 */}
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4">
            <div className="rounded-xl bg-secondary/50 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">麦克风拒权</p>
              <p className="mt-1 text-lg font-bold text-[#C4553A]">
                {funnel?.voiceMicDeniedCount ?? 0}
              </p>
              <p className="text-[11px] text-muted-foreground">
                录音触发 {funnel?.voiceStartCount ?? 0} 次
              </p>
            </div>
            <div className="rounded-xl bg-secondary/50 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">速记解析成功率</p>
              <p className="mt-1 text-lg font-bold text-[#2C6E4F]">
                {parseSuccessRate === "-" ? "-" : `${parseSuccessRate}%`}
              </p>
              <p className="text-[11px] text-muted-foreground">
                成 {funnel?.parseSuccessCount ?? 0} / 败 {funnel?.parseFailCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-secondary/50 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">平均解析耗时</p>
              <p className="mt-1 text-lg font-bold text-[#3444B5]">
                {funnel?.avgParseDurationMs ? `${(funnel.avgParseDurationMs / 1000).toFixed(1)}s` : "-"}
              </p>
              <p className="text-[11px] text-muted-foreground">语音与文字均值</p>
            </div>
          </div>
        </section>

        {/* 功能使用热力与记账来源占比 */}
        <section className="warm-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                功能使用热力与记账方式占比
              </h2>
              <p className="text-xs text-muted-foreground">按触达人数与累计使用频次排序</p>
            </div>
            <Sparkles className="size-4 text-muted-foreground" />
          </div>

          {/* 记账来源条 */}
          <div className="mb-5 rounded-xl border border-border bg-secondary/40 p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-foreground">
              <span>记账方式分布</span>
              <span className="text-muted-foreground">共 {kpi?.totalEntries ?? 0} 笔</span>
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
            <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-muted-foreground">
              {(data?.entrySourceBreakdown || []).map((s) => (
                <span key={s.source} className="inline-flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${SOURCE_COLORS[s.source] || "bg-primary"}`} />
                  {s.label} <strong className="text-foreground">{s.count}</strong> 笔 ({s.percentage}%)
                </span>
              ))}
            </div>
          </div>

          {/* 功能热力排行 */}
          <div className="space-y-2.5">
            {(data?.featureUsage || []).slice(0, 8).map((feat) => (
              <div key={feat.key} className="flex items-center gap-3 text-xs">
                <span className="w-28 shrink-0 truncate font-medium text-foreground">
                  {feat.label}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-[#4A68D8]"
                    style={{
                      width: `${feat.count > 0 ? Math.max(6, Math.round((feat.count * 100) / maxFeatureCount)) : 0}%`,
                    }}
                  />
                </div>
                <span className="w-28 shrink-0 text-right text-muted-foreground">
                  <strong className="text-foreground">{feat.users}</strong>人 / {feat.count}次
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 活跃用户明细表 */}
      <section className="warm-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground sm:text-lg">
              活跃用户明细与行为回溯
            </h2>
            <p className="text-xs text-muted-foreground">
              共 {filteredUsers.length} 位用户 · 点击「查看轨迹」查看该用户完整操作时间轴
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1">
            {(
              [
                { key: "ALL", label: "全部" },
                { key: "ACTIVE", label: "已产生数据" },
                { key: "UNACTIVATED", label: "仅浏览未记账" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setUserFilter(tab.key)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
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

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2.5 pr-3 font-medium">用户</th>
                <th className="px-3 py-2.5 font-medium">近7天活跃</th>
                <th className="px-3 py-2.5 font-medium">打开频次(区间/日均)</th>
                <th className="px-3 py-2.5 font-medium">记账笔数(语/文/手)</th>
                <th className="px-3 py-2.5 font-medium">分账/共享</th>
                <th className="px-3 py-2.5 font-medium">最常用功能</th>
                <th className="px-3 py-2.5 font-medium">最近活跃</th>
                <th className="py-2.5 pl-3 text-right font-medium">轨迹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filteredUsers.map((u) => (
                <tr key={u.accountId} className="hover:bg-secondary/35">
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">{u.displayName}</span>
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        #{u.accountId}
                      </span>
                      {u.testAccount && (
                        <span className="rounded bg-[#FEF6E7] px-1.5 py-0.5 text-[11px] text-[#A56312]">
                          自用
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">首访 {u.firstSeenAt}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                        u.activeDays7d >= 3
                          ? "bg-[#EEF6F1] text-[#2C6E4F]"
                          : u.activeDays7d >= 1
                            ? "bg-[#EEF1FB] text-[#3444B5]"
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
                    计算器 {u.calculatorCount} · 账单 {u.billCount} · 共享 {u.sharedBookCount}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-lg border border-border bg-secondary/60 px-2 py-0.5 text-xs text-foreground">
                      {u.topFeature}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{u.lastActiveAt}</td>
                  <td className="py-2.5 pl-3 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2.5 text-xs text-[#3444B5]"
                      onClick={() => openUserTimeline(u.accountId)}
                    >
                      <Clock className="mr-1 size-3.5" />
                      查看轨迹
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                    当前筛选条件下暂无用户记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 单用户行为轨迹抽屉弹窗 */}
      {selectedUserId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setSelectedUserId(null)}
        >
          <div
            className="warm-card flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  用户行为时间轴 · {timeline?.displayName || `用户 #${selectedUserId}`}
                </h3>
                {timeline && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    记账 {timeline.entryCount} 笔 · 共享账本 {timeline.sharedBookCount} 个 · 分账计算器{" "}
                    {timeline.calculatorCount} 个 · 分账单 {timeline.billCount} 笔
                  </p>
                )}
              </div>
              <button
                type="button"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                onClick={() => setSelectedUserId(null)}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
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
                      className="flex items-start justify-between gap-3 rounded-xl border border-border/80 bg-secondary/35 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              ev.source === "LEDGER"
                                ? "bg-[#EEF6F1] text-[#2C6E4F]"
                                : "bg-[#EEF1FB] text-[#3444B5]"
                            }`}
                          >
                            {ev.source === "LEDGER" ? "业务入库" : "埋点事件"}
                          </span>
                          <span className="font-semibold text-foreground">{ev.label}</span>
                          {ev.page && (
                            <span className="text-[11px] text-muted-foreground">[{ev.page}]</span>
                          )}
                        </div>
                        {ev.detail && (
                          <p className="mt-1 break-all text-[11px] text-muted-foreground">
                            {ev.detail}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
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
