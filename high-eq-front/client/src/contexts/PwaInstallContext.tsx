import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type PwaPlatform = "in_app" | "ios_safari" | "ios_other" | "android" | "desktop";

interface PwaInstallContextValue {
  /** 是否已经作为桌面独立 App 运行 */
  isStandalone: boolean;
  /** 是否支持系统原生一键安装弹框 */
  canNativePrompt: boolean;
  /** 是否是移动设备 */
  isMobile: boolean;
  /** 是否是 iOS 设备（含 iPadOS） */
  isIos: boolean;
  /** 当前运行环境分类 */
  platform: PwaPlatform;
  /** 引导弹窗开关 */
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
  /** 是否展示工作台顶部轻量安装提示条 */
  showBanner: boolean;
  dismissBanner: () => void;
  /** 触发安装：支持原生弹框则直接拉起，否则打开对应设备的图文引导弹窗 */
  triggerInstall: () => Promise<void>;
}

const BANNER_DISMISS_KEY = "higheq_pwa_banner_dismissed_at";
const BANNER_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

const PwaInstallContext = createContext<PwaInstallContextValue | undefined>(undefined);

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function detectEnvironment(): { platform: PwaPlatform; isMobile: boolean; isIos: boolean } {
  if (typeof navigator === "undefined") {
    return { platform: "desktop", isMobile: false, isIos: false };
  }
  const ua = navigator.userAgent || "";
  const isWechatOrInApp =
    /MicroMessenger|QQ\/|Weibo|DingTalk|BytedanceWebview|Douyin|AlipayClient|XiaoHongShu|Feishu|Lark/i.test(
      ua,
    );
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIos || isAndroid || /Mobile/i.test(ua);

  if (isWechatOrInApp) return { platform: "in_app", isMobile: true, isIos };
  if (isIos) {
    const isIosThirdPartyBrowser =
      /CriOS|EdgiOS|FxiOS|OPiOS|OPT\/|Quark|UCBrowser|UCWEB|baiduboxapp|baidubrowser|MQQBrowser|SogouMobileBrowser|YaBrowser|DuckDuckGo|GSA\//i.test(
        ua,
      );
    const isIosSafari = /Version\/[\d.]+.*Safari\//i.test(ua) && !isIosThirdPartyBrowser;
    return {
      platform: isIosSafari ? "ios_safari" : "ios_other",
      isMobile: true,
      isIos: true,
    };
  }
  if (isAndroid) return { platform: "android", isMobile: true, isIos: false };
  return { platform: "desktop", isMobile, isIos: false };
}

function isBannerDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(BANNER_DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < BANNER_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [isStandalone, setIsStandalone] = useState<boolean>(detectStandalone);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(isBannerDismissedRecently);

  const env = useMemo(detectEnvironment, []);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
      toast.success("已添加到桌面，之后可直接从桌面图标打开 HighEQ");
    };
    const media = window.matchMedia?.("(display-mode: standalone)");
    const onDisplayModeChange = () => setIsStandalone(detectStandalone());

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    media?.addEventListener?.("change", onDisplayModeChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      media?.removeEventListener?.("change", onDisplayModeChange);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(BANNER_DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) {
      toast.info("你已经是从桌面独立应用模式打开的啦");
      return;
    }
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
          setGuideOpen(false);
          dismissBanner();
        }
        return;
      } catch {
        // 如果原生 prompt 被浏览器拦截，回退到图文引导
      }
    }
    setGuideOpen(true);
  }, [deferredPrompt, dismissBanner, isStandalone]);

  const showBanner = !isStandalone && !dismissed && env.isMobile;

  return (
    <PwaInstallContext.Provider
      value={{
        isStandalone,
        canNativePrompt: Boolean(deferredPrompt),
        isMobile: env.isMobile,
        isIos: env.isIos,
        platform: env.platform,
        guideOpen,
        setGuideOpen,
        showBanner,
        dismissBanner,
        triggerInstall,
      }}
    >
      {children}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) {
    throw new Error("usePwaInstall must be used within PwaInstallProvider");
  }
  return ctx;
}
