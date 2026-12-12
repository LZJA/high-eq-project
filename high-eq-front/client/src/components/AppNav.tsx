import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { ChevronDown, LogOut, ShieldCheck, Compass, Sun, Moon, Monitor } from "lucide-react";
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
import type { ReactElement, SVGProps } from "react";

export type ActivePage =
  | "app"
  | "history"
  | "replyChatHistory"
  | "favorites"
  | "profiles"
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
    label: "沟通工作台",
    mobileLabel: "工作台",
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
    href: "/talktype",
    label: "TalkType",
    mobileLabel: "人格",
    matchPages: ["talktype"],
    icon: ({ className = "size-5", ...props }) => <Compass className={className} {...props} />,
  },
];

export function AppNav({ activePage }: AppNavProps) {
  const { user, logout } = useAuth();
  const { preference, theme, setPreference } = useTheme();
  const isAdmin = user?.role?.toUpperCase() === "ADMIN";
  const initial = (user?.username || "U").slice(0, 1).toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/90 bg-card/90 backdrop-blur-md">
        <div className="container mx-auto flex h-15 items-center justify-between gap-3">
          {/* 品牌标识 */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 transition-opacity hover:opacity-90"
            aria-label="HighEQ 首页"
          >
            <BrandMark className="size-8 shrink-0" />
            <div className="flex flex-col">
              <span className="text-[17px] font-bold tracking-tight text-foreground leading-none">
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
              title="查看会员与兑换码"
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
              <DropdownMenuContent align="end" className="w-56 rounded-xl border-border p-1.5">
                <DropdownMenuLabel className="px-2.5 py-1.5">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {user?.username || "当前用户"}
                  </p>
                  <p className="text-xs font-normal text-muted-foreground">高情商沟通工作台</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>外观主题</span>
                    <span>
                      {preference === "system"
                        ? `跟随手机 (${theme === "dark" ? "深色" : "浅色"})`
                        : preference === "dark"
                          ? "深色"
                          : "浅色"}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="外观主题"
                    className="grid grid-cols-3 gap-1 rounded-lg bg-secondary/75 p-0.5"
                  >
                    {(
                      [
                        { value: "light", label: "浅色", icon: Sun },
                        { value: "dark", label: "深色", icon: Moon },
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
                          className={`inline-flex h-7 items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors ${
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
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/orders" className="flex items-center gap-2">
                    <IconMembership className="size-4 text-[#C4553A]" />
                    <span>会员与兑换码</span>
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
                  <Link href="/talktype" className="flex items-center gap-2">
                    <Compass className="size-4 text-muted-foreground" />
                    <span>TalkType 沟通人格</span>
                  </Link>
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

      {/* 移动端底部固定 TabBar（拇指热区单手切换） */}
      <nav
        aria-label="移动端主导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 px-2 py-1.5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !!activePage && item.matchPages.includes(activePage);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] transition-colors ${
                  isActive
                    ? "bg-accent/70 font-semibold text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-5" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
