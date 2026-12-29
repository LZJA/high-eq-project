import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Crown, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { authAPI } from "@/lib/api";
import { getDeviceId } from "@/lib/deviceId";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type EmailVerifyTriggerSource =
  | "pro_compare"
  | "screenshot"
  | "model_selector"
  | "workspace_banner"
  | "roleplay";

interface EmailVerifyTrialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: EmailVerifyTriggerSource;
  onVerified?: () => void;
  onOpenUpgrade?: () => void;
}

const SOURCE_TITLES: Record<EmailVerifyTriggerSource, { title: string; subtitle: string }> = {
  pro_compare: {
    title: "验证邮箱，免费领 2 次 PRO 专家军师",
    subtitle: "防刷验证仅需 15 秒，验证后立刻为你同题重拆并赠送 2 次聊天截图识别（0 点消耗）",
  },
  screenshot: {
    title: "验证邮箱，免费领 2 次聊天截图识别",
    subtitle: "防刷验证仅需 15 秒，验证后立刻上传截图并同步赠送 2 次 PRO 专家军师体验",
  },
  model_selector: {
    title: "验证邮箱，免费解锁 PRO 专家军师体验",
    subtitle: "验证常用邮箱即可 0 点免费体验 2 次 PRO 军师拆局 + 2 次聊天截图识别",
  },
  workspace_banner: {
    title: "验证邮箱，免费领新手高阶体验包",
    subtitle: "包含每周 2 局模拟对练 + 2 次 PRO 专家军师 + 2 次聊天截图识别，同时支持会员开通邮件提醒",
  },
  roleplay: {
    title: "验证邮箱，每周免费练 2 局模拟对练",
    subtitle: "防刷验证仅需 15 秒，验证后立刻开启 5 轮实战对练与完整情商复盘，并同步解锁 2 次 PRO 军师与 2 次截图识别",
  },
};

export function EmailVerifyTrialDialog({
  open,
  onOpenChange,
  source,
  onVerified,
  onOpenUpgrade,
}: EmailVerifyTrialDialogProps) {
  const { boundEmail, tier, refresh } = useQuota();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [codeSentOnce, setCodeSentOnce] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (open) {
      if (boundEmail && !email) {
        setEmail(boundEmail);
      }
      setErrorMsg("");
      setCode("");
    }
  }, [open, boundEmail]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const copy = SOURCE_TITLES[source] || SOURCE_TITLES.pro_compare;
  const perkLine =
    tier === "lite"
      ? "免费赠送 2 次 PRO 专家军师（局势博弈 + 3 步推演 + 冷/暖反应预演）"
      : "免费解锁每周 2 局模拟对练 + 2 次 PRO 专家军师 + 2 次聊天截图识别（均 0 点消耗）";

  const handleSendCode = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setErrorMsg("请输入有效的常用邮箱（如 QQ、163、Gmail 等）");
      return;
    }
    setSending(true);
    setErrorMsg("");
    try {
      const res = await authAPI.sendEmailVerificationCode({
        email: trimmed,
        source,
        deviceId: getDeviceId(),
      });
      if (res?.code !== 200) {
        setErrorMsg(res?.message || "发送验证码失败，请稍后重试");
        return;
      }
      setCodeSentOnce(true);
      setCountdown(60);
      toast.success("6 位验证码已发到你的邮箱，请查收（如未收到请看垃圾箱）");
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || "发送验证码失败，请稍后重试");
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedCode = code.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMsg("请输入有效的邮箱地址");
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setErrorMsg("请输入邮件里的 6 位数字验证码");
      return;
    }
    setVerifying(true);
    setErrorMsg("");
    try {
      const res = await authAPI.verifyEmailCode({
        email: trimmedEmail,
        code: trimmedCode,
        source,
        deviceId: getDeviceId(),
      });
      if (res?.code !== 200) {
        setErrorMsg(res?.message || "验证码核验失败");
        return;
      }
      await refresh();
      toast.success("邮箱验证成功！免费体验礼包已解锁");
      onOpenChange(false);
      onVerified?.();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || "验证码核验失败，请重试");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !verifying && onOpenChange(next)}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-md rounded-2xl border-border p-5 sm:p-6">
        <DialogHeader className="text-left">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-tone-purple-border bg-tone-purple-soft text-tone-purple">
              <Crown className="size-4" />
            </span>
            <DialogTitle className="text-base font-semibold text-foreground">
              {copy.title}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs leading-5 text-muted-foreground">
            {copy.subtitle}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2 rounded-xl border border-tone-purple-border bg-tone-purple-soft/55 px-3 py-2.5 text-xs leading-5 text-tone-purple">
          <Sparkles className="mt-0.5 size-3.5 shrink-0" />
          <span>{perkLine}</span>
        </div>

        <form onSubmit={handleVerify} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="trial-verify-email" className="text-xs font-medium text-foreground">
              常用邮箱
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="trial-verify-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={sending || verifying}
                  placeholder="例如：name@qq.com / 163.com"
                  autoComplete="email"
                  className="h-10 rounded-xl border-input bg-card pl-8.5 text-base shadow-none sm:text-sm"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={sending || verifying || countdown > 0 || !email.trim()}
                onClick={() => void handleSendCode()}
                className="h-10 shrink-0 rounded-xl border-border bg-card px-3 text-xs font-medium shadow-none hover:bg-secondary"
              >
                {sending ? (
                  <Spinner className="size-3.5" />
                ) : countdown > 0 ? (
                  `${countdown}s 后重发`
                ) : codeSentOnce ? (
                  "重新发送"
                ) : (
                  "获取验证码"
                )}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trial-verify-code" className="text-xs font-medium text-foreground">
              6 位邮箱验证码
            </label>
            <Input
              id="trial-verify-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={verifying}
              placeholder="输入邮件中的 6 位数字验证码"
              className="h-10 rounded-xl border-input bg-card font-mono tracking-widest text-base shadow-none sm:text-sm"
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-tone-coral-border bg-tone-coral-soft px-3 py-2 text-xs leading-5 text-tone-coral">
              {errorMsg}
            </div>
          )}

          <Button
            type="submit"
            disabled={verifying || !email.trim() || code.trim().length !== 6}
            className="h-10 w-full gap-1.5 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-none hover:bg-primary/90"
          >
            {verifying ? (
              <>
                <Spinner className="size-4" />
                <span>验证中...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="size-4" />
                <span>立即验证并免费解锁</span>
              </>
            )}
          </Button>
        </form>

        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="size-3.5 text-tone-sage" />
            <span>仅用于防刷与会员开通提醒，绝不发营销邮件</span>
          </span>
          {onOpenUpgrade && (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onOpenUpgrade();
              }}
              className="shrink-0 font-medium text-primary hover:underline"
            >
              直接升级 →
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
