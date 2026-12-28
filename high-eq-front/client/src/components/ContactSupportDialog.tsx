import { useState } from "react";
import { Download, Headset } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SUPPORT_QR_URL = "/images/wechat-qr.jpg";
const SUPPORT_QR_FILENAME = "higheq-support-wechat-qr.jpg";

export function ContactSupportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [savingQr, setSavingQr] = useState(false);

  const saveQrImage = async () => {
    setSavingQr(true);
    try {
      const response = await fetch(SUPPORT_QR_URL);
      if (!response.ok) throw new Error("Failed to fetch support QR image");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = SUPPORT_QR_FILENAME;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      toast.success("已开始保存；若相册未出现，请长按上方二维码保存或截图");
    } catch {
      toast.info("请长按上方二维码图片保存，或截图后在微信中扫码添加");
    } finally {
      setSavingQr(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-scroll-layout="internal"
        className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xs flex-col gap-0 overflow-hidden rounded-2xl border-border p-0 sm:max-h-[90vh] sm:max-w-sm"
      >
        <div className="shrink-0 border-b border-border/60 px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
          <DialogHeader className="pr-7 text-left">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-tone-sage-border bg-tone-sage-soft text-tone-sage dark:border-[#2C6E4F]/40 dark:bg-[#2C6E4F]/20 dark:text-[#6EE7B7] sm:size-9">
                <Headset className="size-4 sm:size-4.5" />
              </span>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold sm:text-base">
                  联系客服
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[11px] sm:text-xs">
                  付款核账、会员问题或使用建议，欢迎随时联系
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <div className="rounded-2xl border border-border bg-secondary/35 p-3">
            <div className="mx-auto w-fit rounded-xl bg-white p-2 shadow-xs">
              <img
                src={SUPPORT_QR_URL}
                alt="客服微信二维码"
                className="mx-auto aspect-[1083/1464] w-44 max-w-full rounded-lg object-contain sm:w-48"
                style={{ WebkitTouchCallout: "default" }}
                onError={(e) => {
                  e.currentTarget.src =
                    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect fill='%23f4f0e9' width='200' height='200'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23746d64' font-size='14'%3E请放置二维码%3C/text%3E%3C/svg%3E";
                }}
              />
            </div>

            <p className="mt-2.5 hidden text-center text-xs text-muted-foreground md:block">
              使用微信扫一扫添加客服微信
            </p>

            <div className="mt-3 space-y-2 md:hidden">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={saveQrImage}
                disabled={savingQr}
                className="h-9 w-full gap-1.5 rounded-xl border-border bg-card text-xs shadow-none"
              >
                <Download className="size-3.5" />
                {savingQr ? "保存中..." : "保存客服二维码"}
              </Button>
              <p className="text-center text-[11px] leading-4 text-muted-foreground">
                长按识别或保存上方二维码，在微信「扫一扫」中添加客服
              </p>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-border/60 bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <Button
            type="button"
            variant="outline"
            className="h-9 w-full rounded-xl text-sm"
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
