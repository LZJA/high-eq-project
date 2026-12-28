import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { authAPI } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { BrandMark } from "@/components/icons/BrandIcons";
import { ArrowLeft, Eye, EyeOff, Mail, Sparkles } from "lucide-react";
import { toast } from "sonner";

export interface QuickAuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMode?: "register" | "login";
  title?: string;
  description?: string;
  perkHighlight?: string;
  onSuccess?: (mode: "register" | "login") => void;
}

type DialogMode = "register" | "login" | "emailLogin" | "resetPassword";

/**
 * 原地极简注册/登录弹窗：
 * - 注册仅需「用户名 + 密码 + 确认密码」，不跳转离场、不丢失当前回复上下文
 * - 登录支持「用户名/邮箱 + 密码」、「邮箱验证码快捷登录」及「忘记密码重置」
 */
export function QuickAuthDialog({
  open,
  onOpenChange,
  defaultMode = "register",
  title,
  description,
  perkHighlight = "注册后验证邮箱即领 2 次 PRO 专家军师 + 2 次截图识别 + 每日 5 点额度",
  onSuccess,
}: QuickAuthDialogProps) {
  const { register, login, loginWithEmailCode } = useAuth();
  const [mode, setMode] = useState<DialogMode>(defaultMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setConfirmPassword("");
      setCode("");
      setIsSubmitting(false);
    }
  }, [open, defaultMode]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const handleSendCode = async (purpose: "email_login" | "password_reset") => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      toast.error("请输入已绑定的邮箱地址");
      return;
    }
    setIsSendingCode(true);
    try {
      const res = await authAPI.sendAuthEmailCode({ email: trimmed, purpose });
      if (res?.code !== 200) {
        toast.error(res?.message || "发送验证码失败");
        return;
      }
      toast.success(res.message || "验证码已发送至邮箱");
      setCountdown(60);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "发送验证码失败");
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === "emailLogin") {
      if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
        toast.error("请输入已绑定邮箱和 6 位验证码");
        return;
      }
      setIsSubmitting(true);
      try {
        await loginWithEmailCode(email.trim(), code.trim());
        toast.success("欢迎回来！");
        onOpenChange(false);
        onSuccess?.("login");
      } catch (error: any) {
        toast.error(error?.response?.data?.message || "邮箱验证码登录失败");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === "resetPassword") {
      if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
        toast.error("请输入已绑定邮箱和 6 位验证码");
        return;
      }
      if (password.length < 6) {
        toast.error("新密码至少 6 个字符");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("两次输入的密码不一致");
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await authAPI.resetPasswordByEmailCode({
          email: email.trim(),
          code: code.trim(),
          newPassword: password,
        });
        if (res?.code !== 200) {
          toast.error(res?.message || "重置密码失败");
          return;
        }
        toast.success("密码已重置，请使用新密码登录");
        setUsername(email.trim());
        setPassword("");
        setConfirmPassword("");
        setCode("");
        setMode("login");
      } catch (error: any) {
        toast.error(error?.response?.data?.message || "重置密码失败");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      toast.error("请输入账号和密码");
      return;
    }
    if (mode === "register") {
      if (trimmedUser.length < 3) {
        toast.error("用户名至少 3 个字符");
        return;
      }
      if (password.length < 6) {
        toast.error("密码至少 6 个字符");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("两次输入的密码不一致，请核对后再提交");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (mode === "register") {
        await register(trimmedUser, password);
        toast.success("注册成功！已为你保留当前内容并解锁全部功能");
        onOpenChange(false);
        onSuccess?.("register");
      } else {
        await login(trimmedUser, password);
        toast.success("欢迎回来！");
        onOpenChange(false);
        onSuccess?.("login");
      }
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          (mode === "register" ? "注册失败，换个用户名试试" : "账号或密码错误"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolvedTitle =
    mode === "resetPassword"
      ? "通过邮箱重置密码"
      : mode === "emailLogin"
        ? "邮箱验证码快捷登录"
        : title || (mode === "register" ? "10 秒极简注册，立即解锁" : "欢迎回来");

  const resolvedDesc =
    mode === "resetPassword"
      ? "输入已绑定邮箱并收取 6 位验证码即可重设密码"
      : mode === "emailLogin"
        ? "免记密码，用已验证邮箱快速回到你的档案与会话"
        : description ||
          (mode === "register"
            ? "无需填邮箱或手机号，设个用户名和密码就能马上继续"
            : "支持用户名或已验证邮箱登录，自动同步你的档案与话术库");

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border-border p-5 sm:p-6">
        <DialogHeader className="text-left">
          {(mode === "emailLogin" || mode === "resetPassword") && (
            <button
              type="button"
              onClick={() => {
                setCode("");
                setMode("login");
              }}
              className="mb-1 inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              返回密码登录
            </button>
          )}
          <div className="mb-1 flex items-center gap-2.5">
            <BrandMark className="size-8 shrink-0" />
            <DialogTitle className="text-base font-semibold text-foreground">
              {resolvedTitle}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs leading-5 text-muted-foreground">
            {resolvedDesc}
          </DialogDescription>
        </DialogHeader>

        {mode === "register" && perkHighlight && (
          <div className="flex items-start gap-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/75 px-3 py-2 text-xs leading-5 text-tone-indigo">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            <span>{perkHighlight}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {(mode === "register" || mode === "login") && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="quick-auth-username" className="text-xs font-medium">
                  {mode === "register" ? "用户名" : "用户名或已验证邮箱"}
                </Label>
                <Input
                  id="quick-auth-username"
                  type="text"
                  autoComplete="username"
                  placeholder={
                    mode === "register"
                      ? "取个好记的用户名（至少 3 位）"
                      : "请输入用户名或已绑定邮箱"
                  }
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isSubmitting}
                  className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="quick-auth-password" className="text-xs font-medium">
                    密码
                  </Label>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        if (username.includes("@")) setEmail(username.trim());
                        setPassword("");
                        setConfirmPassword("");
                        setCode("");
                        setMode("resetPassword");
                      }}
                      className="text-[11px] font-medium text-primary hover:underline underline-offset-4"
                    >
                      忘记密码？
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="quick-auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    placeholder={mode === "register" ? "设置密码（至少 6 位）" : "请输入密码"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSubmitting}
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

              {mode === "register" && (
                <div className="space-y-1.5">
                  <Label htmlFor="quick-auth-confirm-password" className="text-xs font-medium">
                    确认密码
                  </Label>
                  <Input
                    id="quick-auth-confirm-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="请再次输入密码以防误输"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={isSubmitting}
                    className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                  />
                  {confirmPassword && confirmPassword !== password && (
                    <p className="text-[11px] text-tone-coral">两次输入的密码不一致</p>
                  )}
                </div>
              )}
            </>
          )}

          {(mode === "emailLogin" || mode === "resetPassword") && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="quick-auth-email" className="text-xs font-medium">
                  已绑定邮箱
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="quick-auth-email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isSubmitting || isSendingCode}
                    className="h-10 flex-1 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSendingCode || countdown > 0 || !email.trim()}
                    onClick={() =>
                      void handleSendCode(
                        mode === "resetPassword" ? "password_reset" : "email_login",
                      )
                    }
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
                <Label htmlFor="quick-auth-code" className="text-xs font-medium">
                  6 位邮箱验证码
                </Label>
                <Input
                  id="quick-auth-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="请输入 6 位数字验证码"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  disabled={isSubmitting}
                  className="h-10 rounded-xl border-input bg-card text-base tracking-[0.22em] shadow-none sm:text-sm"
                />
              </div>

              {mode === "resetPassword" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-auth-new-pwd" className="text-xs font-medium">
                      新密码
                    </Label>
                    <Input
                      id="quick-auth-new-pwd"
                      type={showPassword ? "text" : "password"}
                      placeholder="设置 6 位以上新密码"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isSubmitting}
                      className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-auth-new-pwd2" className="text-xs font-medium">
                      确认新密码
                    </Label>
                    <Input
                      id="quick-auth-new-pwd2"
                      type={showPassword ? "text" : "password"}
                      placeholder="再次输入新密码"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={isSubmitting}
                      className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
                    />
                  </div>
                </>
              )}
            </>
          )}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
          >
            {isSubmitting ? (
              <>
                <Spinner className="mr-2" />
                {mode === "register"
                  ? "注册中..."
                  : mode === "resetPassword"
                    ? "重置中..."
                    : "登录中..."}
              </>
            ) : mode === "register" ? (
              "立即免费注册并继续"
            ) : mode === "emailLogin" ? (
              "验证码快捷登录"
            ) : mode === "resetPassword" ? (
              "确认重置密码"
            ) : (
              "登录"
            )}
          </Button>
        </form>

        {mode === "login" && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (username.includes("@")) setEmail(username.trim());
                setCode("");
                setMode("emailLogin");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-tone-indigo hover:underline underline-offset-4"
            >
              <Mail className="size-3.5" />
              使用已验证邮箱验证码快捷登录
            </button>
          </div>
        )}

        <div className="border-t border-border/70 pt-3 text-center text-xs text-muted-foreground">
          {mode === "register" ? (
            <>
              已有账号？{" "}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setMode("login")}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                直接登录
              </button>
            </>
          ) : (
            <>
              还没有账号？{" "}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setMode("register")}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                10 秒极简注册
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
