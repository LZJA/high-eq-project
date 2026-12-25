import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Link } from "wouter";
import { BrandMark } from "@/components/icons/BrandIcons";
import { Spinner } from "@/components/ui/spinner";

export default function Login() {
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.username || !formData.password) {
      toast.error("请填写所有必填字段");
      return;
    }

    setIsLoading(true);
    try {
      await login(formData.username.trim(), formData.password);
      toast.success("登录成功！");
      window.location.href = "/app";
    } catch (error: any) {
      toast.error(
        error.response?.data?.message || "登录失败，请检查用户名和密码"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen warm-canvas flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" className="mb-3 inline-flex items-center gap-2.5">
            <BrandMark className="size-10" />
            <span className="text-2xl font-bold tracking-tight text-foreground">
              HighEQ
            </span>
          </Link>
          <p className="text-sm text-muted-foreground">
            高情商沟通助手 · 让每次回复都恰到好处
          </p>
        </div>

        <section className="warm-card p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-foreground">欢迎回来</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              登录您的账户，继续查看人物档案与继续聊会话
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">用户名</Label>
              <Input
                id="username"
                type="text"
                placeholder="请输入用户名"
                value={formData.username}
                onChange={(e) =>
                  setFormData({ ...formData, username: e.target.value })
                }
                disabled={isLoading}
                autoComplete="username"
                required
                className="h-10 rounded-xl border-input bg-card shadow-none"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">密码</Label>
              <Input
                id="password"
                type="password"
                placeholder="请输入密码"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                disabled={isLoading}
                autoComplete="current-password"
                required
                className="h-10 rounded-xl border-input bg-card shadow-none"
              />
            </div>

            <Button
              type="submit"
              className="mt-2 h-11 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Spinner className="mr-2" />
                  登录中...
                </>
              ) : (
                "登录"
              )}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-border/80 pt-4 text-xs text-muted-foreground">
            <Link href="/app" className="hover:text-foreground transition-colors">
              先以游客身份体验
            </Link>
            <span>
              还没有账户？{" "}
              <Link
                href="/register"
                className="font-semibold text-primary hover:underline underline-offset-4"
              >
                立即注册
              </Link>
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
