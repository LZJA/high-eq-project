import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Activity,
  Clock,
  Coins,
  Filter,
  Flame,
  RefreshCw,
  Search,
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
import { AdminPaymentOrders } from "@/components/AdminPaymentOrders";
import ConversionFunnel, { type FunnelStepCopy } from "@/components/ConversionFunnel";

const HIGH_EQ_FUNNEL_COPY: Record<string, FunnelStepCopy> = {
  visitors: {
    title: "进站访问",
    hint: "所选时间段内的游客 + 活跃注册用户",
  },
  replied: {
    title: "体验 AI 回复",
    hint: "至少生成过 1 次高情商回复",
  },
  registered: {
    title: "新注册账号",
    hint: "在区间内完成注册（老客可直接跳过本步去升级）",
  },
  upgrade_click: {
    title: "点击升级会员",
    hint: "进入会员页或点击过 Lite / Pro 升级按钮",
  },
  order_submitted: {
    title: "提交付款订单",
    hint: "发起扫码付款并提交了核账订单",
  },
  paid_effective: {
    title: "核账发码成交",
    hint: "已审核通过并实际发放邀请码生效",
  },
};

const TRIAL_EMAIL_FUNNEL_COPY: Record<string, FunnelStepCopy> = {
  prompt_opened: {
    title: "看到绑邮箱引导",
    hint: "点击 PRO 体验 / 传截图 / 模型切换时弹出验证弹窗",
  },
  code_sent: {
    title: "发送邮箱验证码",
    hint: "填写常用邮箱并通过防薅检查、成功发出验证码",
  },
  email_verified: {
    title: "完成验证领体验",
    hint: "成功核验验证码，解锁 2 次 PRO 军师 + 2 次识图",
  },
  trial_used: {
    title: "实际使用免费体验",
    hint: "至少实际使用过 1 次免费 PRO 专家军师或聊天截图识别",
  },
  paid_after_verify: {
    title: "体验后付费成交",
    hint: "绑邮箱领体验的用户中，最终付费开通 Lite/Pro 的人数",
  },
};

const BLOCK_REASON_LABELS: Record<string, string> = {
  disposable_email: "临时邮箱",
  email_already_used: "邮箱已领过",
  device_already_claimed: "同设备复领",
  ip_limit_reached: "同 IP 达上限",
  email_send_rate_limit: "发信频控",
  ip_send_rate_limit: "IP 发信频控",
};

const SOURCE_LABELS: Record<string, string> = {
  pro_compare: "同题 PRO 对比",
  screenshot: "传聊天截图",
  model_selector: "模型选择器",
  workspace_banner: "工作台入口",
};

interface TrialEmailFunnelSummary {
  steps: FunnelStep[];
  promptOpenCount: number;
  codeSentCount: number;
  verifiedCount: number;
  verifiedUsers: number;
  proTrialUsedUsers: number;
  proTrialUsedCount: number;
  visionTrialUsedUsers: number;
  visionTrialUsedCount: number;
  blockedCount: number;
  blockedByReason: Record<string, number>;
  sourceBreakdown: Record<string, number>;
}

interface HighEqKpi {
  todayActiveUsers: number;
  wau7d: number;
  rangeActiveUsers?: number;
  totalUsers: number;
  todayNewUsers: number;
  rangeNewUsers?: number;
  totalGuests: number;
  todayNewGuests: number;
  rangeNewGuests?: number;
  totalReplies: number;
  todayReplies: number;
  rangeReplies?: number;
  freeUsers: number;
  liteUsers: number;
  proUsers: number;
  paidUsers: number;
  rangePaidUsers?: number;
  paidConversionRate: number;
  rangePaidConversionRate?: number;
  totalRevenueYuan: number;
  revenue7dYuan: number;
  rangeRevenueYuan?: number;
  paidOrderCount: number;
  rangePaidOrderCount?: number;
  pendingOrderCount: number;
  day1RetentionRate: number;
  day7RetentionRate: number;
  talkTypeReportCount: number;
  todayTalkTypeReports: number;
  rangeTalkTypeReports?: number;
}

interface DailyTrendPoint {
  date: string;
  dau: number;
  newUsers: number;
  newGuests: number;
  replies: number;
  talkTypeReports: number;
  paidOrders: number;
  revenueYuan: number;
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
  liteClickCount: number;
  proClickCount: number;
  approvalRate: number | null;
  avgSessionTurns: number;
}

interface FeatureItem {
  key: string;
  label: string;
  users: number;
  count: number;
}

interface ActorRow {
  id: string;
  userId: string | null;
  userType: "REGISTERED" | "GUEST";
  identifier: string;
  email: string | null;
  subscriptionTier: string;
  replyCount: number;
  profileReplyCount: number;
  sessionCount: number;
  profileCount: number;
  liteUpgradeClickCount: number;
  proUpgradeClickCount: number;
  upgradeClickCount: number;
  paidOrderCount: number;
  highIntent: boolean;
  createTime: string;
  lastActiveAt: string;
  lastActiveEpoch: number;
}

interface HighEqDashboardData {
  days: number;
  excludeAdmin: boolean;
  excludedAdminCount: number;
  generatedAt: string;
  kpi: HighEqKpi;
  dailyTrend: DailyTrendPoint[];
  funnel: FunnelSummary;
  trialEmailFunnel?: TrialEmailFunnelSummary;
  featureUsage: FeatureItem[];
  users: ActorRow[];
}

interface TimelineEvent {
  time: string;
  category: "ACCOUNT" | "REPLY" | "FEATURE" | "PAYMENT";
  label: string;
  detail: string;
}

interface UserTimelineData {
  userId: string;
  username: string;
  email: string | null;
  subscriptionTier: string;
  replyCount: number;
  sessionCount: number;
  profileCount: number;
  savedPhraseCount: number;
  orderCount: number;
  events: TimelineEvent[];
}

const TIMELINE_BADGE: Record<string, { label: string; cls: string }> = {
  ACCOUNT: { label: "账号", cls: "bg-secondary text-muted-foreground" },
  REPLY: { label: "AI 回复", cls: "bg-tone-indigo-soft text-tone-indigo" },
  FEATURE: { label: "功能使用", cls: "bg-tone-sage-soft text-tone-sage" },
  PAYMENT: { label: "付费订单", cls: "bg-tone-amber-soft text-tone-amber" },
};

const formatYuan = (v: number | undefined) => {
  const n = Number(v || 0);
  return Number.isInteger(n) ? `${n}` : n.toFixed(2);
};

export function AdminHighEqAnalytics() {
  const [days, setDays] = useState<0 | 1 | 7 | 14 | 30>(7);
  const [excludeAdmin, setExcludeAdmin] = useState(true);
  const [chartTab, setChartTab] = useState<"growth" | "revenue">("growth");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<HighEqDashboardData | null>(null);

  const [userFilter, setUserFilter] = useState<"ALL" | "HIGH_INTENT" | "REGISTERED" | "GUEST">("ALL");
  const [sortBy, setSortBy] = useState<"recent" | "replies" | "upgrades">("recent");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState("");
  const [timeline, setTimeline] = useState<UserTimelineData | null>(null);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("access_token");
      const res = await axios.get("/api/admin/analytics/dashboard", {
        headers: { Authorization: `Bearer ${token}` },
        params: { days, excludeAdmin },
      });
      if (res.data?.code && res.data.code !== 200) {
        throw new Error(res.data.message || "获取统计数据失败");
      }
      setData(res.data?.data ?? null);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "加载高情商回复统计数据失败");
    } finally {
      setLoading(false);
    }
  }, [days, excludeAdmin]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const openUserTimeline = async (userId: string) => {
    setSelectedUserId(userId);
    setTimeline(null);
    setTimelineError("");
    setTimelineLoading(true);
    try {
      const token = localStorage.getItem("access_token");
      const res = await axios.get(`/api/admin/analytics/users/${encodeURIComponent(userId)}/timeline`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { limit: 80 },
      });
      setTimeline(res.data?.data ?? null);
    } catch (err: any) {
      setTimelineError(err?.response?.data?.message || err?.message || "加载用户行为轨迹失败");
    } finally {
      setTimelineLoading(false);
    }
  };

  const highIntentCount = useMemo(
    () => (data?.users || []).filter((u) => u.highIntent).length,
    [data]
  );

  const filteredUsers = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = (data?.users || []).filter((u) => {
      if (userFilter === "HIGH_INTENT" && !u.highIntent) return false;
      if (userFilter === "REGISTERED" && u.userType !== "REGISTERED") return false;
      if (userFilter === "GUEST" && u.userType !== "GUEST") return false;
      if (q) {
        const hay = `${u.identifier || ""} ${u.email || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "replies") {
      sorted.sort((a, b) => b.replyCount + b.profileReplyCount - (a.replyCount + a.profileReplyCount));
    } else if (sortBy === "upgrades") {
      sorted.sort((a, b) => b.upgradeClickCount - a.upgradeClickCount);
    } else {
      sorted.sort((a, b) => b.lastActiveEpoch - a.lastActiveEpoch);
    }
    return sorted;
  }, [data, userFilter, keyword, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedUsers = useMemo(
    () => filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredUsers, safePage]
  );

  const trendChartData = useMemo(
    () =>
      (data?.dailyTrend || []).map((pt) => ({
        ...pt,
        shortDate: pt.date.includes("时") ? pt.date : pt.date.slice(5),
      })),
    [data]
  );

  const maxFeatureCount = useMemo(
    () => Math.max(1, ...(data?.featureUsage || []).map((f) => f.count)),
    [data]
  );

  useEffect(() => {
    if (selectedUserId === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedUserId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUserId]);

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
        <Button className="mt-4" size="sm" variant="outline" onClick={fetchDashboard}>
          <RefreshCw className="mr-1.5 size-3.5" />
          重新加载
        </Button>
      </div>
    );
  }

  const kpi = data?.kpi;
  const funnel = data?.funnel;
  const subTotal = Math.max(1, (kpi?.freeUsers || 0) + (kpi?.liteUsers || 0) + (kpi?.proUsers || 0));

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
      label: days === 0 ? "累计注册用户" : `${rangeLabel}新增注册`,
      value: days === 0 ? (kpi?.totalUsers ?? 0) : (kpi?.rangeNewUsers ?? kpi?.todayNewUsers ?? 0),
      sub:
        days === 0
          ? `累计游客：${kpi?.totalGuests ?? 0} 人`
          : `游客 +${kpi?.rangeNewGuests ?? 0} · 累计注册 ${kpi?.totalUsers ?? 0}`,
      icon: Users,
      box: "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo",
    },
    {
      label: `${rangeLabel}回复生成`,
      value: kpi?.rangeReplies ?? kpi?.totalReplies ?? 0,
      sub: `${rangeLabel}测评 ${kpi?.rangeTalkTypeReports ?? kpi?.talkTypeReportCount ?? 0} · 累计 ${kpi?.totalReplies ?? 0}`,
      icon: Activity,
      box: "border-tone-sage-border bg-tone-sage-soft text-tone-sage",
    },
    {
      label: `${rangeLabel}发码实收`,
      value: `¥${formatYuan(kpi?.rangeRevenueYuan ?? kpi?.totalRevenueYuan)}`,
      sub: `${rangeLabel} ${kpi?.rangePaidOrderCount ?? kpi?.paidOrderCount ?? 0} 单 · 累计 ¥${formatYuan(kpi?.totalRevenueYuan)}`,
      icon: Coins,
      box: "border-tone-amber-border bg-tone-amber-soft text-tone-amber",
    },
    {
      label: `${rangeLabel}付费转化`,
      value: `${kpi?.rangePaidConversionRate ?? kpi?.paidConversionRate ?? 0}%`,
      sub: `当前存量 Lite ${kpi?.liteUsers ?? 0} · Pro ${kpi?.proUsers ?? 0}`,
      icon: UserCheck,
      box: "border-tone-rose-border bg-tone-rose-soft text-tone-rose",
    },
    {
      label: `次日留存`,
      value: `${kpi?.day1RetentionRate ?? 0}%`,
      sub: `7 日留存 ${kpi?.day7RetentionRate ?? 0}% · ${retentionScopeLabel}`,
      icon: TrendingUp,
      box: "border-tone-purple-border bg-tone-purple-soft text-tone-purple",
    },
  ];

  const renderTierBadge = (tier: string) => {
    const t = (tier || "free").toUpperCase();
    if (t === "PRO") {
      return (
        <span className="inline-flex rounded-full border border-tone-amber-border bg-tone-amber-soft px-2 py-0.5 text-[10px] font-semibold text-tone-amber">
          Pro
        </span>
      );
    }
    if (t === "LITE") {
      return (
        <span className="inline-flex rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
          Lite
        </span>
      );
    }
    if (t === "GUEST") return null;
    return (
      <span className="inline-flex rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
        免费
      </span>
    );
  };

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
              onClick={() => setExcludeAdmin((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                excludeAdmin
                  ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Filter className="size-3.5 shrink-0" />
              <span className="truncate">
                {excludeAdmin
                  ? `已排除测试/管理员 (${data?.excludedAdminCount ?? 0})`
                  : "包含测试/管理员数据"}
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

      {/* 6 张核心 KPI 卡（手机端 2×3 紧凑网格） */}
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

      {/* 每日增长 / 营收趋势图 */}
      <section className="warm-card p-4 sm:p-6">
        <div className="mb-3 flex flex-col gap-2.5 sm:mb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                {days === 1
                  ? "今日分时段活跃与变现趋势（00时~23时）"
                  : days === 0
                    ? "近 30 天增长、活跃与变现趋势"
                    : `${rangeLabel}增长、活跃与变现趋势`}
              </h2>
              <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
                {days === 0 ? "近 30 天趋势" : rangeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
              {chartTab === "growth"
                ? "柱状为新增游客、新增注册与回复生成量，折线为当日活跃人数（DAU）"
                : "柱状为 TalkType 分享报告数与核账通过订单数，折线为当日实收金额（元）"}
            </p>
          </div>
          <div className="grid w-full grid-cols-2 items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1 sm:inline-flex sm:w-auto">
            <button
              type="button"
              onClick={() => setChartTab("growth")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:py-1 ${
                chartTab === "growth"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              活跃与增长
            </button>
            <button
              type="button"
              onClick={() => setChartTab("revenue")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:py-1 ${
                chartTab === "revenue"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              营收与测评
            </button>
          </div>
        </div>

        <div className="h-60 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            {chartTab === "growth" ? (
              <ComposedChart data={trendChartData} margin={{ top: 8, right: 0, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="shortDate" minTickGap={16} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis yAxisId="left" width={32} allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis yAxisId="right" width={28} orientation="right" allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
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
                <Bar yAxisId="left" dataKey="replies" name="回复生成" fill="#9EB0F2" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar yAxisId="left" dataKey="newGuests" name="新增游客" fill="#F2C27B" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar yAxisId="left" dataKey="newUsers" name="新增注册" fill="#E76F8B" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Line yAxisId="right" type="monotone" dataKey="dau" name="日活 DAU" stroke="#2C6E4F" strokeWidth={2.5} dot={{ r: 2.5 }} />
              </ComposedChart>
            ) : (
              <ComposedChart data={trendChartData} margin={{ top: 8, right: 0, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="shortDate" minTickGap={16} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis yAxisId="left" width={32} allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis yAxisId="right" width={34} orientation="right" allowDecimals={true} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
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
                <Bar yAxisId="left" dataKey="talkTypeReports" name="TalkType 报告" fill="#9EB0F2" radius={[4, 4, 0, 0]} maxBarSize={20} />
                <Bar yAxisId="left" dataKey="paidOrders" name="付费订单" fill="#2C6E4F" radius={[4, 4, 0, 0]} maxBarSize={20} />
                <Line yAxisId="right" type="monotone" dataKey="revenueYuan" name="实收金额(元)" stroke="#C97A16" strokeWidth={2.5} dot={{ r: 2.5 }} />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>

      {/* 商业化漏斗 + 功能热力双栏 */}
      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2">
        {/* 商业化转化漏斗 */}
        <ConversionFunnel
          title="访客到付费转化路径"
          subtitle="看用户从进站体验到最终付费成交，卡在哪一步"
          scopeLabel={rangeLabel}
          steps={funnel?.steps || []}
          stepCopyMap={HIGH_EQ_FUNNEL_COPY}
          theme="indigo"
          footer={
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4 sm:gap-3">
              <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">套餐点击对比</p>
                <p className="mt-1 text-base font-bold text-tone-indigo sm:text-lg">
                  {funnel?.liteClickCount ?? 0} / {funnel?.proClickCount ?? 0}
                </p>
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">Lite / Pro 意向</p>
              </div>
              <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">订单核账通过率</p>
                <p className="mt-1 text-base font-bold text-tone-sage sm:text-lg">
                  {funnel?.approvalRate != null ? `${funnel.approvalRate}%` : "-"}
                </p>
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                  当前待审 {kpi?.pendingOrderCount ?? 0} 单
                </p>
              </div>
              <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">平均多轮对话</p>
                <p className="mt-1 text-base font-bold text-tone-amber sm:text-lg">
                  {funnel?.avgSessionTurns ?? 0} 轮
                </p>
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">每次会话深度</p>
              </div>
            </div>
          }
        />

        {/* 会员结构 + 功能使用热力 */}
        <section className="warm-card p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground sm:text-lg">
                  会员分布与功能使用热力
                </h2>
                <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
                  热力：{rangeLabel}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground sm:text-xs">
                会员分层为当前存量，下方功能热力随「{rangeLabel}」实时变化
              </p>
            </div>
            <Sparkles className="size-4 shrink-0 text-muted-foreground" />
          </div>

          {/* 会员分层条 */}
          <div className="mb-5 rounded-xl border border-border bg-secondary/40 p-3 sm:p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-foreground">
              <span className="inline-flex items-center gap-1.5">
                注册用户订阅分层
                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  当前存量
                </span>
              </span>
              <span className="text-muted-foreground">共 {kpi?.totalUsers ?? 0} 人</span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="bg-[#94A3B8]"
                style={{ width: `${((kpi?.freeUsers || 0) * 100) / subTotal}%` }}
              />
              <div
                className="bg-[#4A68D8]"
                style={{ width: `${((kpi?.liteUsers || 0) * 100) / subTotal}%` }}
              />
              <div
                className="bg-[#D9822B]"
                style={{ width: `${((kpi?.proUsers || 0) * 100) / subTotal}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground sm:text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#94A3B8]" />
                免费 <strong className="text-foreground">{kpi?.freeUsers ?? 0}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#4A68D8]" />
                Lite <strong className="text-tone-indigo">{kpi?.liteUsers ?? 0}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#D9822B]" />
                Pro <strong className="text-tone-amber">{kpi?.proUsers ?? 0}</strong>
              </span>
            </div>
          </div>

          {/* 功能热力排行 */}
          <div className="space-y-3 sm:space-y-2.5">
            {(data?.featureUsage || []).map((feat) => (
              <div
                key={feat.key}
                className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-3"
              >
                <div className="flex items-center justify-between gap-2 sm:contents">
                  <span className="truncate font-medium text-foreground sm:w-32 sm:shrink-0">
                    {feat.label}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground sm:hidden">
                    <strong className="text-foreground">{feat.users}</strong>人 / {feat.count}次
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary sm:flex-1">
                  <div
                    className="h-full rounded-full bg-[#2C8C7C]"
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

      {/* 绑邮箱领体验转化漏斗 & 防薅监控 */}
      {data?.trialEmailFunnel && (
        <ConversionFunnel
          title="绑邮箱领体验转化漏斗"
          subtitle="追踪有多少用户愿意验证邮箱领取「2 次 PRO 军师 + 2 次识图」，以及防薅拦截效果"
          scopeLabel={rangeLabel}
          steps={data.trialEmailFunnel.steps || []}
          stepCopyMap={TRIAL_EMAIL_FUNNEL_COPY}
          theme="amber"
          footer={
            <div className="mt-4 space-y-3 border-t border-border pt-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
                <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">绑邮箱领体验</p>
                  <p className="mt-1 text-base font-bold text-tone-sage sm:text-lg">
                    {data.trialEmailFunnel.verifiedUsers} 人
                  </p>
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                    发码 {data.trialEmailFunnel.codeSentCount} 次
                  </p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">PRO 专家体验</p>
                  <p className="mt-1 text-base font-bold text-tone-purple sm:text-lg">
                    {data.trialEmailFunnel.proTrialUsedCount} 次
                  </p>
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                    {data.trialEmailFunnel.proTrialUsedUsers} 人用过
                  </p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">免费识图体验</p>
                  <p className="mt-1 text-base font-bold text-tone-indigo sm:text-lg">
                    {data.trialEmailFunnel.visionTrialUsedCount} 次
                  </p>
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                    {data.trialEmailFunnel.visionTrialUsedUsers} 人用过
                  </p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-2.5 text-center sm:p-3">
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">防薅规则拦截</p>
                  <p className="mt-1 text-base font-bold text-tone-coral sm:text-lg">
                    {data.trialEmailFunnel.blockedCount} 次
                  </p>
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                    临时邮箱/重复设备IP
                  </p>
                </div>
              </div>

              {(Object.keys(data.trialEmailFunnel.sourceBreakdown || {}).length > 0 ||
                Object.keys(data.trialEmailFunnel.blockedByReason || {}).length > 0) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  {Object.entries(data.trialEmailFunnel.sourceBreakdown || {}).map(([src, cnt]) => (
                    <span
                      key={src}
                      className="rounded-full border border-border bg-card px-2.5 py-0.5 text-foreground/85"
                    >
                      入口 · {SOURCE_LABELS[src] || src}：<strong>{cnt}</strong>
                    </span>
                  ))}
                  {Object.entries(data.trialEmailFunnel.blockedByReason || {}).map(([reason, cnt]) => (
                    <span
                      key={reason}
                      className="rounded-full border border-tone-coral-border bg-tone-coral-soft px-2.5 py-0.5 text-tone-coral"
                    >
                      拦截 · {BLOCK_REASON_LABELS[reason] || reason}：<strong>{cnt}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          }
        />
      )}

      {/* 待核账订单 */}
      <section className="warm-card p-4 sm:p-6">
        <AdminPaymentOrders />
      </section>

      {/* 活跃与高意向用户明细（支持搜索 / 排序 / 单用户轨迹） */}
      <section className="warm-card p-4 sm:p-6">
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground sm:text-lg">
                  {days === 0 ? "全部用户活跃与高意向明细" : `${rangeLabel}活跃用户明细`}
                </h2>
                <span className="rounded-full bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-semibold text-tone-indigo">
                  {rangeLabel}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                当前命中 {filteredUsers.length} 条 · 高意向未付费 {highIntentCount} 人（回复数按「{rangeLabel}」口径）
              </p>
            </div>

            <div className="grid w-full grid-cols-4 items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1 sm:inline-flex sm:w-auto">
              {(
                [
                  { key: "ALL", label: "全部" },
                  { key: "HIGH_INTENT", label: `高意向(${highIntentCount})` },
                  { key: "REGISTERED", label: "注册" },
                  { key: "GUEST", label: "游客" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setUserFilter(tab.key);
                    setPage(1);
                  }}
                  className={`truncate rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors sm:px-3 sm:py-1 sm:text-xs ${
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

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                placeholder="搜索用户名、邮箱或游客 IP…"
                className="h-9 w-full rounded-xl border border-border bg-card pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="shrink-0 text-[11px] text-muted-foreground">排序：</span>
              {(
                [
                  { key: "recent", label: "最近活跃" },
                  { key: "replies", label: "回复最多" },
                  { key: "upgrades", label: "升级点击" },
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setSortBy(s.key);
                    setPage(1);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    sortBy === s.key
                      ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 移动端用户卡片列表 */}
        <div className="space-y-3 md:hidden">
          {pagedUsers.length > 0 ? (
            pagedUsers.map((item) => (
              <div
                key={`${item.userType}-${item.id}`}
                className="rounded-xl border border-border/80 bg-secondary/25 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          item.userType === "GUEST"
                            ? "border-border bg-secondary text-muted-foreground"
                            : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                        }`}
                      >
                        {item.userType === "GUEST" ? "游客" : "注册"}
                      </span>
                      {renderTierBadge(item.subscriptionTier)}
                      {item.highIntent && (
                        <span className="inline-flex rounded-full bg-tone-amber-soft px-2 py-0.5 text-[10px] font-semibold text-tone-amber">
                          高意向
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-sm font-semibold text-foreground">
                      {item.identifier}
                    </p>
                  </div>

                  {item.userId && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0 rounded-lg border-tone-indigo-border bg-tone-indigo-soft/60 px-2.5 text-xs text-tone-indigo shadow-none"
                      onClick={() => openUserTimeline(item.userId!)}
                    >
                      <Clock className="mr-1 size-3" />
                      轨迹
                    </Button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2 rounded-lg bg-card/85 p-2 text-center">
                  <div>
                    <p className="text-[10px] text-muted-foreground">回复</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">{item.replyCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">档案/对话</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {item.profileReplyCount}/{item.sessionCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Lite点</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">{item.liteUpgradeClickCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Pro点</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">{item.proUpgradeClickCount}</p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
                  <span>最近 {item.lastActiveAt}</span>
                  <span>注册/首访 {item.createTime}</span>
                </div>
              </div>
            ))
          ) : (
            <div className="py-10 text-center text-xs text-muted-foreground">当前筛选条件下暂无记录</div>
          )}
        </div>

        {/* 桌面端明细表 */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2.5 pr-3 font-medium">用户 / IP</th>
                <th className="px-3 py-2.5 font-medium">普通回复</th>
                <th className="px-3 py-2.5 font-medium">档案回复 / 对话</th>
                <th className="px-3 py-2.5 font-medium">Lite / Pro 点击</th>
                <th className="px-3 py-2.5 font-medium">付费单</th>
                <th className="px-3 py-2.5 font-medium">最近活跃</th>
                <th className="py-2.5 pl-3 text-right font-medium">轨迹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {pagedUsers.map((item) => (
                <tr key={`${item.userType}-${item.id}`} className="hover:bg-secondary/35">
                  <td className="py-2.5 pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          item.userType === "GUEST"
                            ? "border-border bg-secondary text-muted-foreground"
                            : "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                        }`}
                      >
                        {item.userType === "GUEST" ? "游客" : "注册"}
                      </span>
                      <span className="font-medium text-foreground">{item.identifier}</span>
                      {renderTierBadge(item.subscriptionTier)}
                      {item.highIntent && (
                        <span className="rounded-full bg-tone-amber-soft px-2 py-0.5 text-[10px] font-semibold text-tone-amber">
                          高意向
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      首访/注册 {item.createTime}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 font-medium text-foreground">{item.replyCount}</td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">
                    档案 <strong className="text-foreground">{item.profileReplyCount}</strong> · 对话{" "}
                    <strong className="text-foreground">{item.sessionCount}</strong>
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <span className="text-tone-indigo">{item.liteUpgradeClickCount}</span>
                    <span className="mx-1 text-muted-foreground">/</span>
                    <span className="text-tone-amber">{item.proUpgradeClickCount}</span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-foreground">{item.paidOrderCount}</td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.lastActiveAt}</td>
                  <td className="py-2.5 pl-3 text-right">
                    {item.userId ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2.5 text-xs text-tone-indigo"
                        onClick={() => openUserTimeline(item.userId!)}
                      >
                        <Clock className="mr-1 size-3.5" />
                        查看轨迹
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </td>
                </tr>
              ))}
              {pagedUsers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                    当前筛选条件下暂无记录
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
              第 {safePage} / {totalPages} 页（共 {filteredUsers.length} 条）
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

      {/* 单用户行为轨迹抽屉弹窗（移动端底部抽屉 / 桌面居中） */}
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
                  用户行为时间轴 · {timeline?.username || "加载中…"}
                </h3>
                {timeline && (
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
                    回复 {timeline.replyCount} 次 · 对话 {timeline.sessionCount} 场 · 档案{" "}
                    {timeline.profileCount} 个 · 金句 {timeline.savedPhraseCount} 条 · 订单{" "}
                    {timeline.orderCount} 笔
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
                <p className="py-8 text-center text-xs text-muted-foreground">暂无行为轨迹记录</p>
              ) : (
                <div className="space-y-2.5">
                  {timeline.events.map((ev, idx) => {
                    const badge = TIMELINE_BADGE[ev.category] || TIMELINE_BADGE.FEATURE;
                    return (
                      <div
                        key={`${ev.time}-${ev.label}-${idx}`}
                        className="flex flex-col gap-1 rounded-xl border border-border/80 bg-secondary/35 px-3 py-2.5 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:px-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="font-semibold text-foreground">{ev.label}</span>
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
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
