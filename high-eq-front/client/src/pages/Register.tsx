import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Link } from "wouter";
import { BrandMark } from "@/components/icons/BrandIcons";
import { Spinner } from "@/components/ui/spinner";

export default function Register() {
  const { register } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    confirmPassword: "",
    email: "",
    phone: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.username || !formData.password) {
      toast.error("请填写所有必填字段");
      return;
    }

    if (formData.username.length < 3) {
      toast.error("用户名至少需要 3 个字符");
      return;
    }

    if (formData.password.length < 6) {
      toast.error("密码至少需要 6 个字符");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error("两次输入的密码不一致");
      return;
    }

    setIsLoading(true);
    try {
      await register(
        formData.username,
        formData.password,
        formData.email || undefined,
        formData.phone || undefined
      );
      toast.success("注册成功！正在进入沟通副驾工作台");
      window.location.href = "/app";
    } catch (error: any) {
      toast.error(error.response?.data?.message || "注册失败，请稍后重试");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen warm-canvas flex flex-col items-center justify-center p-4 py-8">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" className="mb-3 inline-flex items-center gap-2.5">
            <BrandMark className="size-10" />
            <span className="text-2xl font-bold tracking-tight text-foreground">
              HighEQ
            </span>
          </Link>
          <p className="text-sm text-muted-foreground">
            注册后可保存继续聊会话、人物档案与收藏记录
          </p>
        </div>

        <section className="warm-card p-6 sm:p-8">
          <div className="mb-5">
            <h1 className="text-xl font-semibold text-foreground">创建账户</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              只需几步，开启专属高情商沟通工作台
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username">
                用户名 <span className="text-[#D96B4F]">*</span>
              </Label>
              <Input
                id="username"
                type="text"
                placeholder="至少 3 个字符"
                value={formData.username}
                onChange={(e) =>
                  setFormData({ ...formData, username: e.target.value })
                }
                disabled={isLoading}
                autoComplete="username"
                required
                minLength={3}
                className="h-10 rounded-xl border-input bg-card shadow-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="password">
                  密码 <span className="text-[#D96B4F]">*</span>
                </Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="至少 6 个字符"
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  disabled={isLoading}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  className="h-10 rounded-xl border-input bg-card shadow-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">
                  确认密码 <span className="text-[#D96B4F]">*</span>
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="再次输入密码"
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      confirmPassword: e.target.value,
                    })
                  }
                  disabled={isLoading}
                  autoComplete="new-password"
                  required
                  className="h-10 rounded-xl border-input bg-card shadow-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">邮箱（可选，用于接收兑换码）</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                disabled={isLoading}
                autoComplete="email"
                className="h-10 rounded-xl border-input bg-card shadow-none"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">手机号（可选）</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="请输入手机号"
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                disabled={isLoading}
                autoComplete="tel"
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
                  注册中...
                </>
              ) : (
                "立即注册"
              )}
            </Button>
          </form>

          <div className="mt-5 border-t border-border/80 pt-4 text-center text-xs text-muted-foreground">
            已有账户？{" "}
            <Link
              href="/login"
              className="font-semibold text-primary hover:underline underline-offset-4"
            >
              直接登录
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
