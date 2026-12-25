import { useEffect, useState } from "react";
import {
  X,
  Download,
  PlusSquare,
  MoreHorizontal,
  Compass,
  CheckCircle2,
  Smartphone,
  Copy,
  Check,
  ShieldCheck,
  Monitor,
} from "lucide-react";
import { toast } from "sonner";
import { usePwaInstall } from "@/contexts/PwaInstallContext";
import { BrandMark } from "@/components/icons/BrandIcons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** iOS Safari 底部「分享」图标（方框向上箭头） */
function IosShareIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.5V15M12 3.5L8 7.5M12 3.5L16 7.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 10.5H5C4.17 10.5 3.5 11.17 3.5 12V19C3.5 19.83 4.17 20.5 5 20.5H19C19.83 20.5 20.5 19.83 20.5 19V12C20.5 11.17 19.83 10.5 19 10.5H18"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PwaInstallDialog() {
  const { guideOpen, setGuideOpen, canNativePrompt, platform, isIos, triggerInstall } =
    usePwaInstall();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!guideOpen) setCopied(false);
  }, [guideOpen]);

  const handleCopyUrl = async () => {
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      toast.success(
        isIos
          ? "链接已复制，请粘贴到 Safari 浏览器打开"
          : "链接已复制，请粘贴到 Edge 或 Chrome 浏览器打开",
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("复制失败，请手动复制浏览器地址栏链接");
    }
  };

  const showCopyAction =
    !canNativePrompt &&
    (platform === "in_app" || platform === "ios_other" || platform === "android");

  return (
    <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
      <DialogContent
        showCloseButton={false}
        data-scroll-layout="internal"
        className="flex max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-[440px] flex-col gap-0 overflow-hidden rounded-2xl border-border/90 bg-card p-0 shadow-2xl"
      >
        {/* 固定顶栏 */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="size-11 shrink-0 shadow-sm" />
            <div className="min-w-0">
              <DialogTitle className="text-[16px] font-semibold tracking-tight text-foreground">
                {platform === "desktop" ? "添加到桌面" : "添加到手机桌面"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                全屏无地址栏 · 免安装 · 自动同步更新
              </DialogDescription>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGuideOpen(false)}
            aria-label="关闭弹窗"
            className="-mr-1 -mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4.5" />
          </button>
        </div>

        {/* 内容区 */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3.5 sm:space-y-3.5 sm:px-5 sm:py-4">
          {canNativePrompt ? (
            <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 text-center space-y-2.5">
              <div className="mx-auto inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Download className="size-5" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                你的浏览器支持一键安装到桌面
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                点击下方按钮即可在桌面创建 HighEQ 图标，点开就像原生 App 一样直接进入高情商回复。
              </p>
            </div>
          ) : platform === "in_app" ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200">
                {isIos
                  ? "当前在微信/应用内置浏览器中，需要先切到系统自带「Safari 浏览器」才能添加到主屏幕（只需操作一次）。"
                  : "当前在微信/应用内置浏览器中，需先在外部浏览器打开（推荐 Edge 或 Chrome）才能安装为全屏桌面应用。"}
              </div>
              <StepRow
                index={1}
                title="点击右上角菜单或复制链接"
                desc="点击当前页面右上角的「···」更多按钮，或直接点下方按钮复制链接"
                icon={<MoreHorizontal className="size-4 text-primary" />}
              />
              <StepRow
                index={2}
                title={isIos ? "用「Safari 浏览器」打开" : "用「Edge / Chrome」打开"}
                desc={
                  isIos
                    ? "选择「在默认浏览器中打开」（或粘贴到 Safari），再点底部「分享」→「添加到主屏幕」"
                    : "选择「在浏览器中打开」或粘贴到 Edge（应用商店可直接下载）/ Chrome，按提示点击「安装应用」即可"
                }
                icon={<Compass className="size-4 text-primary" />}
              />
            </div>
          ) : platform === "ios_safari" ? (
            <div className="space-y-2.5">
              <StepRow
                index={1}
                title="点击底部「分享」按钮"
                desc="在 Safari 底部工具栏中间找到带向上箭头的方框图标"
                icon={<IosShareIcon className="size-4 text-primary" />}
              />
              <StepRow
                index={2}
                title="选择「添加到主屏幕」"
                desc="在弹出的菜单中稍微向上滑动，点击「添加到主屏幕」（保持开启「作为网页 App 打开」）"
                icon={<PlusSquare className="size-4 text-primary" />}
              />
              <StepRow
                index={3}
                title="点右上角「添加」完成"
                desc="桌面将出现 HighEQ 图标，之后直接点击图标即可全屏秒开"
                icon={<CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />}
              />
            </div>
          ) : platform === "ios_other" ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200">
                当前非系统自带 Safari 浏览器，iPhone 需使用 <strong>Safari 浏览器</strong> 才能添加到主屏幕并全屏运行。
              </div>
              <StepRow
                index={1}
                title="复制当前页面链接"
                desc="点击下方按钮一键复制当前网址"
                icon={<Copy className="size-4 text-primary" />}
              />
              <StepRow
                index={2}
                title="打开系统自带「Safari 浏览器」"
                desc="在 Safari 地址栏粘贴并打开本页面"
                icon={<Compass className="size-4 text-primary" />}
              />
              <StepRow
                index={3}
                title="底部「分享」→「添加到主屏幕」"
                desc="点击底部中间分享图标，选择「添加到主屏幕」并点右上角「添加」即可"
                icon={<IosShareIcon className="size-4 text-primary" />}
              />
            </div>
          ) : platform === "android" ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200">
                当前浏览器（如夸克、UC 或部分手机自带浏览器）可能没有「安装应用」入口，或打开后仍有地址栏。推荐改用 <strong>Edge</strong> 或 <strong>Chrome</strong> 安装。
              </div>
              <StepRow
                index={1}
                title="复制链接并用 Edge / Chrome 打开"
                desc="点击下方按钮复制当前网址，粘贴到 Microsoft Edge（手机应用商店可直接下载）或 Chrome 中打开"
                icon={<Copy className="size-4 text-primary" />}
              />
              <StepRow
                index={2}
                title="点击「安装应用」或「添加到手机」"
                desc="进入页面后点底部一键安装，或在浏览器菜单中选择「添加到手机 / 安装应用」即可全屏使用"
                icon={<Smartphone className="size-4 text-primary" />}
              />
              <StepRow
                index={3}
                title="桌面未显示图标时检查权限"
                desc="如点击添加后桌面无图标，请在手机「设置」中搜索「创建桌面快捷方式」，开启对应浏览器的权限后重试"
                icon={<ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />}
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <StepRow
                index={1}
                title="Chrome / Edge 浏览器"
                desc="点击地址栏右侧「安装」图标，或在右上角菜单选择「投射、保存和分享」→「将网页作为应用安装」"
                icon={<Monitor className="size-4 text-primary" />}
              />
              <StepRow
                index={2}
                title="Mac Safari 浏览器"
                desc="点击屏幕顶部菜单栏「文件」→「添加到程序坞」，即可作为独立窗口打开"
                icon={<Compass className="size-4 text-primary" />}
              />
            </div>
          )}

          {/* 价值亮点条 */}
          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            {[
              { title: "秒开回复", desc: "桌面图标直达" },
              { title: "全屏沉浸", desc: "隐藏地址栏" },
              { title: "不占空间", desc: "免更新安装包" },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-border/75 bg-secondary/35 px-2 py-2"
              >
                <p className="text-xs font-semibold text-foreground">{item.title}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 固定底栏 */}
        <div className="shrink-0 border-t border-border/80 bg-card/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5">
          {canNativePrompt ? (
            <Button
              type="button"
              onClick={() => void triggerInstall()}
              className="h-11 w-full gap-1.5 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              <Download className="size-4" />
              立即添加到桌面
            </Button>
          ) : showCopyAction ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGuideOpen(false)}
                className="h-11 shrink-0 rounded-xl px-3.5 text-sm font-medium sm:px-4"
              >
                我知道了
              </Button>
              <Button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="h-11 min-w-0 flex-1 gap-1.5 rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 sm:text-[15px]"
              >
                {copied ? (
                  <>
                    <Check className="size-4 shrink-0" />
                    <span className="truncate">已复制链接</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-4 shrink-0" />
                    <span className="truncate">
                      {platform === "ios_other" ? "复制链接去 Safari" : "复制当前链接"}
                    </span>
                  </>
                )}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="h-11 w-full rounded-xl bg-primary text-[15px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              我知道了，马上去添加
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StepRow({
  index,
  title,
  desc,
  icon,
}: {
  index: number;
  title: string;
  desc: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-secondary/30 p-3">
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-card shadow-xs ring-1 ring-border/70">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <span className="mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold tabular-nums text-primary">
            {index}
          </span>
          <span className="break-words text-[13px] font-semibold leading-snug text-foreground">
            {title}
          </span>
        </div>
        <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{desc}</p>
      </div>
    </div>
  );
}
