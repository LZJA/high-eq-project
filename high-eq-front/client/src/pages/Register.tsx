import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Link } from "wouter";
import { BrandMark } from "@/components/icons/BrandIcons";
import { Spinner } from "@/components/ui/spinner";
import { ChevronDown, Eye, EyeOff, Sparkles } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    confirmPassword: "",
    email: "",
    phone: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.username.trim() || !formData.password) {
      toast.error("请填写用户名和密码");
      return;
    }

    if (formData.username.trim().length < 3) {
      toast.error("用户名至少需要 3 个字符");
      return;
    }

    if (formData.password.length < 6) {
      toast.error("密码至少需要 6 个字符");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error("两次输入的密码不一致，请核对后再提交");
      return;
    }

    setIsLoading(true);
    try {
      await register(
        formData.username.trim(),
        formData.password,
        formData.email.trim() || undefined,
        formData.phone.trim() || undefined,
      );
      toast.success("注册成功！已送你 2 次聊天截图识别体验");
      window.location.href = "/app";
    } catch (error: any) {
      toast.error(error.response?.data?.message || "注册失败，请稍后重试");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen warm-canvas flex flex-col items-center justify-center p-4 py-8 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" className="mb-3 inline-flex items-center gap-2.5">
            <BrandMark className="size-10" />
            <span className="text-2xl font-bold tracking-tight text-foreground">
              HighEQ
            </span>
          </Link>
          <p className="text-sm text-muted-foreground">
            10 秒极简注册，保存对话与话术库
          </p>
        </div>

        <section className="warm-card p-6 sm:p-8">
          <div className="mb-4">
            <h1 className="text-xl font-semibold text-foreground">创建账户</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              只需用户名和密码，立刻开启高情商回复
            </p>
          </div>

          <div className="mb-5 flex items-start gap-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/75 px-3 py-2.5 text-xs leading-5 text-tone-indigo">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            <span>注册即赠 2 次 PRO 专家军师体验 + 2 次聊天截图识别 + 每日 5 点免费额度</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username">
                用户名 <span className="text-tone-coral">*</span>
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

            <div className="space-y-1.5">
              <Label htmlFor="password">
                密码 <span className="text-tone-coral">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="至少 6 个字符"
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  disabled={isLoading}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  className="h-10 rounded-xl border-input bg-card pr-11 shadow-none"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">
                确认密码 <span className="text-tone-coral">*</span>
              </Label>
              <Input
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                placeholder="再次输入密码以防误输"
                value={formData.confirmPassword}
                onChange={(e) =>
                  setFormData({ ...formData, confirmPassword: e.target.value })
                }
                disabled={isLoading}
                autoComplete="new-password"
                required
                className="h-10 rounded-xl border-input bg-card shadow-none"
              />
              {formData.confirmPassword && formData.confirmPassword !== formData.password && (
                <p className="text-[11px] text-tone-coral">两次输入的密码不一致</p>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowOptional((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>补充邮箱/手机号（选填）</span>
                <ChevronDown
                  className={`size-3.5 transition-transform ${showOptional ? "rotate-180" : ""}`}
                />
              </button>

              {showOptional && (
                <div className="mt-3 space-y-3 rounded-xl border border-border/80 bg-secondary/30 p-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs">
                      邮箱（可选，用于接收会员开通通知）
                    </Label>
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
                      className="h-9 rounded-xl border-input bg-card text-sm shadow-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone" className="text-xs">
                      手机号（可选）
                    </Label>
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
                      className="h-9 rounded-xl border-input bg-card text-sm shadow-none"
                    />
                  </div>
                </div>
              )}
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
                "立即免费注册"
              )}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-border/80 pt-4 text-xs text-muted-foreground">
            <Link href="/app" className="py-1.5 -my-1.5 transition-colors hover:text-foreground">
              先以游客体验
            </Link>
            <span>
              已有账户？{" "}
              <Link
                href="/login"
                className="inline-block py-1.5 -my-1.5 font-semibold text-primary underline-offset-4 hover:underline"
              >
                直接登录
              </Link>
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
