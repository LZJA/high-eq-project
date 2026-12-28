/**
 * 常用主导航路由代码分包加载器与空闲预取。
 * - 按需点击/触摸 Tab（onPointerDown / onTouchStart）时提前触发动态 import，消除切页白屏等待；
 * - 登录后在浏览器空闲时静默预热其余常用 Tab（仅触发一次）。
 */

export const loadCopilotWorkspace = () => import("@/pages/CopilotWorkspace");
export const loadFavorites = () => import("@/pages/Favorites");
export const loadPersonProfiles = () => import("@/pages/PersonProfiles");
export const loadRoleplayPractice = () => import("@/pages/RoleplayPractice");
export const loadTalkType = () => import("@/pages/TalkType");
export const loadOrders = () => import("@/pages/Orders");
export const loadReplyChatHistory = () => import("@/pages/ReplyChatHistory");
export const loadHistory = () => import("@/pages/History");

const ROUTE_LOADERS: Record<string, () => Promise<unknown>> = {
  "/app": loadCopilotWorkspace,
  "/favorites": loadFavorites,
  "/profiles": loadPersonProfiles,
  "/roleplay": loadRoleplayPractice,
  "/talktype": loadTalkType,
  "/orders": loadOrders,
  "/reply-chat-history": loadReplyChatHistory,
  "/history": loadHistory,
};

const prefetched = new Set<string>();

export function prefetchRoute(href: string) {
  if (prefetched.has(href)) return;
  const loader = ROUTE_LOADERS[href];
  if (!loader) return;
  prefetched.add(href);
  void loader().catch(() => {
    prefetched.delete(href);
  });
}

let idleScheduled = false;

/**
 * 登录后在浏览器空闲窗口静默预加载其余 4 个主 Tab，做到切换零等待。
 * 尊重用户省流量设置（navigator.connection.saveData）。
 */
export function schedulePrimaryTabPrefetch(currentPath: string) {
  if (idleScheduled || typeof window === "undefined") return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g") {
    return;
  }
  idleScheduled = true;

  const primaryPaths = ["/app", "/favorites", "/profiles", "/roleplay", "/talktype"].filter(
    (p) => p !== currentPath,
  );

  const run = () => {
    primaryPaths.forEach((path, idx) => {
      globalThis.setTimeout(() => prefetchRoute(path), idx * 550);
    });
  };

  // 等待首屏数据与渲染完全稳定后再静默预热其余 Tab，避免与首屏或即刻点击抢带宽
  globalThis.setTimeout(() => {
    const ric = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (typeof ric === "function") {
      ric(run, { timeout: 3000 });
    } else {
      run();
    }
  }, 3000);
}
