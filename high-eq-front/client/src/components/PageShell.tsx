import type { ReactNode } from "react";
import { AppNav, type ActivePage } from "@/components/AppNav";

interface PageShellProps {
  activePage?: ActivePage;
  showLogout?: boolean;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * 统一的应用页面外壳：温润纸感背景 + 顶部导航 + 移动端底部栏安全留白
 */
export function PageShell({
  activePage,
  showLogout = true,
  maxWidthClass = "max-w-6xl",
  children,
}: PageShellProps) {
  return (
    <div className="min-h-screen warm-canvas flex flex-col">
      <AppNav activePage={activePage} showLogout={showLogout} />
      <main
        className={`container mx-auto flex-1 py-5 sm:py-7 pb-24 md:pb-10 ${maxWidthClass}`}
      >
        {children}
      </main>
    </div>
  );
}
