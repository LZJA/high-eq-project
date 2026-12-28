import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconContinueChat } from "@/components/icons/BrandIcons";

export default function ContactSidebar() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        aria-label="联系作者"
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 h-11 w-11 rounded-full bg-primary p-0 text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 sm:right-5 sm:bottom-5 sm:h-12 sm:w-auto sm:px-4"
      >
        <IconContinueChat className="size-5" />
        <span className="hidden text-xs font-medium sm:inline">反馈与交流</span>
      </Button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-foreground/25 backdrop-blur-[2px]"
            onClick={() => setIsOpen(false)}
          />
          <Card className="fixed right-0 top-0 z-50 flex h-dvh w-80 max-w-[85vw] flex-col rounded-none border-l border-border bg-card p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:p-6">
            <div className="mb-6 flex items-center justify-between border-b border-border pb-4">
              <div>
                <h3 className="text-base font-semibold text-foreground">联系作者</h3>
                <p className="text-xs text-muted-foreground">产品反馈与使用交流</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsOpen(false)}
                aria-label="关闭"
              >
                <X className="size-5" />
              </Button>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center">
              <p className="mb-4 text-center text-sm text-muted-foreground">
                扫描二维码添加作者微信
              </p>
              <div className="w-60 rounded-xl border border-border bg-secondary/40 p-2.5">
                <img
                  src="/images/wechat-qr.jpg"
                  alt="微信二维码"
                  className="h-auto w-full rounded-lg"
                  onError={(e) => {
                    e.currentTarget.src =
                      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect fill='%23f4f0e9' width='200' height='200'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23746d64' font-size='14'%3E请放置二维码%3C/text%3E%3C/svg%3E";
                  }}
                />
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                遇到问题或有更好的建议，欢迎随时沟通
              </p>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
