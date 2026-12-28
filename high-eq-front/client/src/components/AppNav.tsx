import { useState, type ReactElement, type SVGProps } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { usePwaInstall } from "@/contexts/PwaInstallContext";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { ChevronDown, LogOut, ShieldCheck, Compass, Sun, Moon, Monitor, Clock, Smartphone, Headset, Swords } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BrandMark,
  IconCompose,
  IconContinueChat,
  IconMembership,
  IconProfileCard,
  IconRecords,
} from "@/components/icons/BrandIcons";
import { QuotaIndicatorCompact } from "@/components/QuotaIndicator";
import { ContactSupportDialog } from "@/components/ContactSupportDialog";
import { useMobileKeyboard } from "@/hooks/useMobileKeyboard";
import { prefetchRoute } from "@/lib/routePrefetch";

export type ActivePage =
  | "app"
  | "history"
  | "replyChatHistory"
  | "favorites"
  | "profiles"
  | "roleplay"
  | "talktype"
  | "orders"
  | "admin";

interface AppNavProps {
  /** 当前所在页面，用于高亮对应导航项（不再隐藏，保持稳定空间记忆） */
  activePage?: ActivePage;
  /** 是否显示退出选项（保留兼容，下拉菜单中始终提供退出） */
  showLogout?: boolean;
}

interface PrimaryNavItem {
  href: string;
  label: string;
  mobileLabel: string;
  matchPages: ActivePage[];
  icon: (props: SVGProps<SVGSVGElement>) => ReactElement;
}

const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  {
    href: "/app",
    label: "高情商回复",
    mobileLabel: "回复",
    matchPages: ["app"],
    icon: IconCompose,
  },
  {
    href: "/favorites",
    label: "话术库",
    mobileLabel: "话术库",
    matchPages: ["favorites", "history", "replyChatHistory"],
    icon: IconRecords,
  },
  {
    href: "/profiles",
    label: "人物档案",
    mobileLabel: "档案",
    matchPages: ["profiles"],
    icon: IconProfileCard,
  },
  {
    href: "/roleplay",
    label: "模拟对练",
    mobileLabel: "对练",
    matchPages: ["roleplay"],
    icon: ({ className = "size-5", ...props }) => <Swords className={className} {...props} />,
  },
  {
    href: "/talktype",
    label: "TalkType",
    mobileLabel: "人格",
    matchPages: ["talktype"],
    icon: ({ className = "size-5", ...props }) => <Compass className={className} {...props} />,
  },
];

export function AppNav({ activePage }: AppNavProps) {
  useMobileKeyboard();
  const { user, logout } = useAuth();
  const { preference, theme, schedule, setPreference, setSchedule } = useTheme();
  const { isStandalone, triggerInstall } = usePwaInstall();
  const [contactOpen, setContactOpen] = useState(false);
  const [editingScheduleField, setEditingScheduleField] = useState<"start" | "end" | null>(null);
  const formatHour = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const isAdmin = user?.role?.toUpperCase() === "ADMIN";
  const initial = (user?.username || "U").slice(0, 1).toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/90 bg-card md:bg-card/92 md:backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="container mx-auto flex h-12 md:h-15 items-center justify-between gap-2 md:gap-3">
          {/* 品牌标识 */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 transition-opacity hover:opacity-90"
            aria-label="HighEQ 首页"
          >
            <BrandMark className="size-7 md:size-8 shrink-0" />
            <div className="flex flex-col">
              <span className="text-[15px] md:text-[17px] font-bold tracking-tight text-foreground leading-none">
                HighEQ
              </span>
              <span className="mt-0.5 hidden text-[10px] text-muted-foreground sm:block">
                高情商沟通助手
              </span>
            </div>
          </Link>

          {/* 桌面端稳定主导航（4 个高频核心入口，当前项高亮不隐藏） */}
          <nav className="hidden md:flex items-center gap-1" aria-label="主导航">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = !!activePage && item.matchPages.includes(activePage);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onPointerEnter={() => prefetchRoute(item.href)}
                  onFocus={() => prefetchRoute(item.href)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? "bg-accent font-semibold text-accent-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* 右侧配额胶囊 + 用户菜单 */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              href="/orders"
              title="查看会员与订单"
              className="transition-opacity hover:opacity-85"
            >
              <QuotaIndicatorCompact />
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 gap-2 rounded-full border border-border/80 bg-card px-2 pr-2.5 text-sm font-normal text-foreground shadow-none hover:bg-secondary"
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                    {initial}
                  </span>
                  <span className="hidden max-w-24 truncate text-xs font-medium sm:inline">
                    {user?.username || "我的账户"}
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl border-border p-1.5">
                <DropdownMenuLabel className="px-2.5 py-1.5">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {user?.username || "当前用户"}
                  </p>
                  <p className="text-xs font-normal text-muted-foreground">高情商回复助手</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>外观主题</span>
                    <span>
                      {preference === "system"
                        ? `跟随手机 (${theme === "dark" ? "深色" : "浅色"})`
                        : preference === "schedule"
                          ? `定时 (${theme === "dark" ? "夜间深色" : "日间浅色"})`
                          : preference === "dark"
                            ? "深色"
                            : "浅色"}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="外观主题"
                    className="grid grid-cols-4 gap-0.5 rounded-lg bg-secondary/75 p-0.5"
                  >
                    {(
                      [
                        { value: "light", label: "浅色", icon: Sun },
                        { value: "dark", label: "深色", icon: Moon },
                        { value: "schedule", label: "定时", icon: Clock },
                        { value: "system", label: "系统", icon: Monitor },
                      ] as const
                    ).map(({ value, label, icon: Icon }) => {
                      const active = preference === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPreference(value)}
                          className={`inline-flex h-7 items-center justify-center gap-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                            active
                              ? "bg-card text-primary shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Icon className="size-3 shrink-0" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {preference === "schedule" && (
                    <div className="mt-2 rounded-lg border border-border/70 bg-secondary/50 px-2.5 py-2 text-[11px] text-muted-foreground">
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0 font-medium">深色时段</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="选择深色开始时间"
                            onClick={() =>
                              setEditingScheduleField((curr) => (curr === "start" ? null : "start"))
                            }
                            className={`inline-flex h-6.5 items-center rounded-md border px-2 text-xs font-semibold tabular-nums transition-colors ${
                              editingScheduleField === "start"
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border bg-card text-foreground hover:bg-secondary"
                            }`}
                          >
                            {formatHour(schedule.startHour)}
                          </button>
                          <span className="text-[11px] text-muted-foreground">至</span>
                          <button
                            type="button"
                            aria-label="选择深色结束时间"
                            onClick={() =>
                              setEditingScheduleField((curr) => (curr === "end" ? null : "end"))
                            }
                            className={`inline-flex h-6.5 items-center rounded-md border px-2 text-xs font-semibold tabular-nums transition-colors ${
                              editingScheduleField === "end"
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border bg-card text-foreground hover:bg-secondary"
                            }`}
                          >
                            {formatHour(schedule.endHour)}
                          </button>
                        </div>
                      </div>
                      {editingScheduleField && (
                        <div className="mt-2 border-t border-border/60 pt-2">
                          <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                            <span>
                              选择{editingScheduleField === "start" ? "开始" : "结束"}整点
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingScheduleField(null)}
                              className="text-primary hover:underline"
                            >
                              完成
                            </button>
                          </div>
                          <div className="grid grid-cols-6 gap-1">
                            {Array.from({ length: 24 }, (_, h) => {
                              const currentVal =
                                editingScheduleField === "start"
                                  ? schedule.startHour
                                  : schedule.endHour;
                              const otherVal =
                                editingScheduleField === "start"
                                  ? schedule.endHour
                                  : schedule.startHour;
                              const isSelected = h === currentVal;
                              const isDisabled = h === otherVal;
                              return (
                                <button
                                  key={h}
                                  type="button"
                                  disabled={isDisabled}
                                  onClick={() => {
                                    if (editingScheduleField === "start") {
                                      setSchedule({ ...schedule, startHour: h });
                                    } else {
                                      setSchedule({ ...schedule, endHour: h });
                                    }
                                    setEditingScheduleField(null);
                                  }}
                                  className={`h-6 rounded text-[11px] font-medium tabular-nums transition-colors ${
                                    isSelected
                                      ? "bg-primary text-primary-foreground"
                                      : isDisabled
                                        ? "opacity-30 cursor-not-allowed"
                                        : "bg-card text-foreground/85 hover:bg-primary/10 hover:text-primary"
                                  }`}
                                >
                                  {String(h).padStart(2, "0")}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <DropdownMenuSeparator />
                {!isStandalone && (
                  <DropdownMenuItem
                    onClick={() => void triggerInstall()}
                    className="rounded-lg flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2">
                      <Smartphone className="size-4 text-primary" />
                      <span>添加到桌面</span>
                    </span>
                    <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      像 App
                    </span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/orders" className="flex items-center gap-2">
                    <IconMembership className="size-4 text-tone-coral" />
                    <span>会员与订单</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/favorites" className="flex items-center gap-2">
                    <IconRecords className="size-4 text-primary" />
                    <span>个人话术库</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/reply-chat-history" className="flex items-center gap-2">
                    <IconContinueChat className="size-4 text-muted-foreground" />
                    <span>历史归档记录</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/roleplay" className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Swords className="size-4 text-tone-purple" />
                      <span>重要场景模拟对练</span>
                    </span>
                    <span className="rounded-full border border-tone-purple-border bg-tone-purple-soft px-1.5 py-0.2 text-[10px] font-semibold text-tone-purple">
                      PRO
                    </span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/talktype" className="flex items-center gap-2">
                    <Compass className="size-4 text-muted-foreground" />
                    <span>TalkType 沟通人格</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setContactOpen(true)}
                  className="rounded-lg flex items-center gap-2"
                >
                  <Headset className="size-4 text-tone-sage dark:text-[#6EE7B7]" />
                  <span>联系客服</span>
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem asChild className="rounded-lg">
                    <Link href="/admin" className="flex items-center gap-2">
                      <ShieldCheck className="size-4 text-primary" />
                      <span>管理后台</span>
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={logout}
                  className="rounded-lg text-destructive focus:text-destructive"
                >
                  <LogOut className="size-4" />
                  <span>退出登录</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* 联系客服弹窗（置于下拉菜单外部，避免菜单关闭卸载弹窗） */}
      <ContactSupportDialog open={contactOpen} onOpenChange={setContactOpen} />

      {/* 移动端底部固定 TabBar（拇指热区单手切换，纯实色避免 iOS 毛玻璃每帧重绘掉帧） */}
      <nav
        aria-label="移动端主导航"
        className="fixed inset-x-0 bottom-0 z-30 h-[var(--tab-height)] select-none border-t border-border/90 bg-card md:hidden pb-[env(safe-area-inset-bottom)] [transform:translate3d(0,0,0)] [backface-visibility:hidden]"
      >
        <div className="grid h-[51px] grid-cols-5 items-center gap-0.5 px-1.5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !!activePage && item.matchPages.includes(activePage);
            return (
              <Link
                key={item.href}
                href={item.href}
                onPointerDown={() => prefetchRoute(item.href)}
                onTouchStart={() => prefetchRoute(item.href)}
                aria-current={isActive ? "page" : undefined}
                className={`flex h-10 flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] leading-tight transition-transform active:scale-95 ${
                  isActive
                    ? "bg-accent/80 font-semibold text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-[18px]" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
