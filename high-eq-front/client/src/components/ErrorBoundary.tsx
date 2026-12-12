import { RotateCcw, Home } from "lucide-react";
import { Component, ReactNode } from "react";
import { IllustrationEmptyReplies } from "@/components/icons/BrandIcons";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen warm-canvas flex items-center justify-center p-6">
          <div className="warm-card w-full max-w-lg p-7 text-center sm:p-9">
            <IllustrationEmptyReplies className="mx-auto mb-4 size-18" />
            <h1 className="text-xl font-bold text-foreground">
              页面刚刚开了一点小差
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              别担心，您已保存的数据不会丢失。请刷新页面重试，或先返回首页继续使用。
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary/92"
              >
                <RotateCcw className="size-4" />
                重新加载页面
              </button>
              <a
                href="/"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <Home className="size-4" />
                返回首页
              </a>
            </div>

            {this.state.error?.stack && (
              <details className="mt-6 rounded-xl border border-border/80 bg-secondary/45 p-3 text-left">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                  查看技术错误详情
                </summary>
                <pre className="mt-2 max-h-44 overflow-auto whitespace-break-spaces text-[11px] leading-5 text-muted-foreground">
                  {this.state.error.stack}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
