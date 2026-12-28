import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { authAPI } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Link } from "wouter";
import { BrandMark } from "@/components/icons/BrandIcons";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail } from "lucide-react";

type LoginMode = "password" | "emailCode" | "resetPassword";

export default function Login() {
  const { login, loginWithEmailCode } = useAuth();
  const [mode, setMode] = useState<LoginMode>("password");
  const [isLoading, setIsLoading] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const handleSendCode = async (purpose: "email_login" | "password_reset") => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      toast.error("请输入有效的绑定邮箱地址");
      return;
    }
    setIsSendingCode(true);
    try {
      const res = await authAPI.sendAuthEmailCode({ email: trimmed, purpose });
      if (res?.code !== 200) {
        toast.error(res?.message || "发送验证码失败");
        return;
      }
      toast.success(res.message || "验证码已发送至邮箱，请查收");
      setCountdown(60);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "发送验证码失败，请稍后重试");
    } finally {
      setIsSendingCode(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.username.trim() || !formData.password) {
      toast.error("请填写所有必填字段");
      return;
    }

    setIsLoading(true);
    try {
      await login(formData.username.trim(), formData.password);
      toast.success("登录成功！");
      window.location.href = "/app";
    } catch (error: any) {
      toast.error(error.response?.data?.message || "登录失败，请检查账号和密码");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      toast.error("请输入已绑定邮箱和 6 位数字验证码");
      return;
    }
    setIsLoading(true);
    try {
      await loginWithEmailCode(email.trim(), code.trim());
      toast.success("登录成功！");
      window.location.href = "/app";
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "邮箱验证码登录失败");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      toast.error("请输入已绑定邮箱和 6 位数字验证码");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("新密码至少 6 位");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("两次输入的新密码不一致");
      return;
    }
    setIsLoading(true);
    try {
      const res = await authAPI.resetPasswordByEmailCode({
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });
      if (res?.code !== 200) {
        toast.error(res?.message || "重置密码失败");
        return;
      }
      toast.success("密码已重置，请使用新密码登录");
      setFormData({ username: email.trim(), password: "" });
      setCode("");
      setNewPassword("");
      setConfirmNewPassword("");
      setMode("password");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "重置密码失败，请检查验证码");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen warm-canvas flex flex-col items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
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
          {mode === "resetPassword" ? (
            <>
              <div className="mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setCode("");
                    setMode("password");
                  }}
                  className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  返回登录
                </button>
                <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
                  <KeyRound className="size-5 text-primary" />
                  重置密码
                </h1>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  通过账号绑定的邮箱收取 6 位验证码，快速重置登录密码
                </p>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-email">已绑定邮箱</Label>
                  <div className="flex gap-2">
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isLoading || isSendingCode}
                      className="h-10 flex-1 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSendingCode || countdown > 0 || !email.trim()}
                      onClick={() => void handleSendCode("password_reset")}
                      className="h-10 shrink-0 rounded-xl px-3 text-xs"
                    >
                      {isSendingCode ? (
                        <Spinner className="size-3.5" />
                      ) : countdown > 0 ? (
                        `${countdown}s`
                      ) : (
                        "获取验证码"
                      )}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-code">6 位邮箱验证码</Label>
                  <Input
                    id="reset-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="请输入邮件中的 6 位数字"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    disabled={isLoading}
                    className="h-10 rounded-xl border-input bg-card text-base tracking-[0.25em] shadow-none sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-new-password">新密码</Label>
                  <Input
                    id="reset-new-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="至少 6 位新密码"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isLoading}
                    className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-confirm-password">确认新密码</Label>
                  <Input
                    id="reset-confirm-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="再次输入新密码"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    disabled={isLoading}
                    className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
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
                      重置中...
                    </>
                  ) : (
                    "确认重置密码"
                  )}
                </Button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-5">
                <h1 className="text-xl font-semibold text-foreground">欢迎回来</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  登录您的账户，继续查看人物档案与继续聊会话
                </p>
              </div>

              {/* 登录方式切换 */}
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-border bg-secondary/60 p-1">
                <button
                  type="button"
                  onClick={() => setMode("password")}
                  className={`h-9 rounded-lg text-xs font-medium transition-colors ${
                    mode === "password"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  账号密码登录
                </button>
                <button
                  type="button"
                  onClick={() => setMode("emailCode")}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                    mode === "emailCode"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mail className="size-3.5" />
                  邮箱验证码登录
                </button>
              </div>

              {mode === "password" ? (
                <form onSubmit={handlePasswordLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="username">用户名或已验证邮箱</Label>
                    <Input
                      id="username"
                      type="text"
                      placeholder="请输入用户名或已绑定邮箱"
                      value={formData.username}
                      onChange={(e) =>
                        setFormData({ ...formData, username: e.target.value })
                      }
                      disabled={isLoading}
                      autoComplete="username"
                      required
                      className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">密码</Label>
                      <button
                        type="button"
                        onClick={() => {
                          if (formData.username.includes("@")) {
                            setEmail(formData.username.trim());
                          }
                          setCode("");
                          setMode("resetPassword");
                        }}
                        className="py-1.5 -my-1.5 text-xs font-medium text-primary hover:underline underline-offset-4"
                      >
                        忘记密码？
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="请输入密码"
                        value={formData.password}
                        onChange={(e) =>
                          setFormData({ ...formData, password: e.target.value })
                        }
                        disabled={isLoading}
                        autoComplete="current-password"
                        required
                        className="h-10 rounded-xl border-input bg-card pr-11 text-base shadow-none sm:text-sm"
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
              ) : (
                <form onSubmit={handleEmailCodeLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">已绑定邮箱</Label>
                    <div className="flex gap-2">
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="请输入已验证的邮箱"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={isLoading || isSendingCode}
                        className="h-10 flex-1 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSendingCode || countdown > 0 || !email.trim()}
                        onClick={() => void handleSendCode("email_login")}
                        className="h-10 shrink-0 rounded-xl px-3 text-xs"
                      >
                        {isSendingCode ? (
                          <Spinner className="size-3.5" />
                        ) : countdown > 0 ? (
                          `${countdown}s`
                        ) : (
                          "获取验证码"
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="login-email-code">6 位邮箱验证码</Label>
                    <Input
                      id="login-email-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="请输入 6 位数字验证码"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      disabled={isLoading}
                      className="h-10 rounded-xl border-input bg-card text-base tracking-[0.25em] shadow-none sm:text-sm"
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
                        验证登录中...
                      </>
                    ) : (
                      "验证码快捷登录"
                    )}
                  </Button>
                </form>
              )}

              <div className="mt-5 flex items-center justify-between border-t border-border/80 pt-4 text-xs text-muted-foreground">
                <Link href="/app" className="py-1.5 -my-1.5 hover:text-foreground transition-colors">
                  先以游客身份体验
                </Link>
                <span>
                  还没有账户？{" "}
                  <Link
                    href="/register"
                    className="inline-block py-1.5 -my-1.5 font-semibold text-primary hover:underline underline-offset-4"
                  >
                    立即注册
                  </Link>
                </span>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
