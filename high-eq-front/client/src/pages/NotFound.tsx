import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";
import { IllustrationEmptyReplies } from "@/components/icons/BrandIcons";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen warm-canvas flex w-full items-center justify-center px-4">
      <div className="warm-card w-full max-w-md p-8 text-center">
        <IllustrationEmptyReplies className="mx-auto mb-5 size-20" />
        <p className="text-xs font-semibold tracking-widest text-primary">404</p>
        <h1 className="mt-1 text-2xl font-bold text-foreground">页面走丢了</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          你访问的页面可能已被移动或不存在，可以先回到首页继续使用。
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button
            onClick={() => setLocation("/")}
            className="rounded-xl bg-primary px-5 text-primary-foreground hover:bg-primary/92"
          >
            <ArrowLeft className="mr-1.5 size-4" />
            返回首页
          </Button>
          <Button
            variant="outline"
            onClick={() => setLocation("/app")}
            className="rounded-xl border-border bg-card shadow-none"
          >
            去回复助手
          </Button>
        </div>
      </div>
    </div>
  );
}
