import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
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
import { Eye, EyeOff, Sparkles } from "lucide-react";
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

/**
 * 原地极简注册/登录弹窗：
 * 注册仅需「用户名 + 密码 + 确认密码」，无需填邮箱或手机号，不跳转离场、不丢失当前回复上下文。
 */
export function QuickAuthDialog({
  open,
  onOpenChange,
  defaultMode = "register",
  title,
  description,
  perkHighlight = "注册即送 2 次 PRO 专家军师 + 2 次截图识别 + 每日 5 点额度",
  onSuccess,
}: QuickAuthDialogProps) {
  const { register, login } = useAuth();
  const [mode, setMode] = useState<"register" | "login">(defaultMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setConfirmPassword("");
      setIsSubmitting(false);
    }
  }, [open, defaultMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      toast.error("请输入用户名和密码");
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
      } else {
        await login(trimmedUser, password);
        toast.success("欢迎回来！");
      }
      onOpenChange(false);
      onSuccess?.(mode);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          (mode === "register" ? "注册失败，换个用户名试试" : "用户名或密码错误"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolvedTitle =
    title || (mode === "register" ? "10 秒极简注册，立即解锁" : "欢迎回来");
  const resolvedDesc =
    description ||
    (mode === "register"
      ? "无需填邮箱或手机号，设个用户名和密码就能马上继续"
      : "登录后自动同步你的人物档案、话术库与聊天记录");

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border-border p-5 sm:p-6">
        <DialogHeader className="text-left">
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
          <div className="space-y-1.5">
            <Label htmlFor="quick-auth-username" className="text-xs font-medium">
              用户名
            </Label>
            <Input
              id="quick-auth-username"
              type="text"
              autoComplete="username"
              placeholder={mode === "register" ? "取个好记的用户名（至少 3 位）" : "请输入用户名"}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isSubmitting}
              className="h-10 rounded-xl border-input bg-card text-base shadow-none sm:text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quick-auth-password" className="text-xs font-medium">
              密码
            </Label>
            <div className="relative">
              <Input
                id="quick-auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                placeholder={mode === "register" ? "设置密码（至少 6 位）" : "请输入密码"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                className="h-10 rounded-xl border-input bg-card pr-10 text-base shadow-none sm:text-sm"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "隐藏密码" : "显示密码"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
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

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
          >
            {isSubmitting ? (
              <>
                <Spinner className="mr-2" />
                {mode === "register" ? "注册中..." : "登录中..."}
              </>
            ) : mode === "register" ? (
              "立即免费注册并继续"
            ) : (
              "登录"
            )}
          </Button>
        </form>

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
