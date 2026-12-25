import { useQuota } from '@/hooks/useQuota';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Zap, Crown } from 'lucide-react';
import { analytics } from '@/lib/analytics';
import { PaymentDialog } from '@/components/PaymentDialog';
import { QuickAuthDialog } from '@/components/QuickAuthDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useState } from 'react';

type UpgradeTier = 'lite' | 'pro';

/**
 * 配额指示器组件（温润克制风格）
 */
export function QuotaIndicator({
  overrideRemainingQuota,
  showSubscriptionRemaining = true,
}: {
  overrideRemainingQuota?: number;
  showSubscriptionRemaining?: boolean;
} = {}) {
  const { quota, isLoading, tier, remainingQuota: hookRemainingQuota, isUnlimited } = useQuota();
  const { isAuthenticated } = useAuth();
  const [paymentTier, setPaymentTier] = useState<UpgradeTier | null>(null);
  const [pendingTier, setPendingTier] = useState<UpgradeTier | null>(null);
  const remainingQuota = overrideRemainingQuota ?? hookRemainingQuota;
  const subscriptionRemainingText = showSubscriptionRemaining
    ? formatSubscriptionRemaining(quota?.subscriptionRemainingSeconds)
    : null;

  const handleUpgradeClick = async () => {
    const targetTier: UpgradeTier = tier === 'free' ? 'lite' : 'pro';
    await analytics.trackUpgradeClick(targetTier);
    if (!isAuthenticated) {
      setPendingTier(targetTier);
      return;
    }
    setPaymentTier(targetTier);
  };

  if (isLoading) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
        <Zap className="size-3.5 animate-pulse" />
        <span>点数加载中...</span>
      </div>
    );
  }

  if (!quota) {
    return null;
  }

  if (isUnlimited) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F4DFB4] bg-[#FEF6E7] px-2.5 py-1 text-xs font-semibold text-[#A56312]">
          <Crown className="size-3.5" />
          PRO 会员
        </span>
        {subscriptionRemainingText && (
          <span className="text-xs text-muted-foreground">剩余 {subscriptionRemainingText}</span>
        )}
      </div>
    );
  }

  const dailyQuotaUsed = quota.dailyQuota - remainingQuota;
  const percentage = quota.dailyQuota > 0
    ? Math.min(100, Math.max(0, (dailyQuotaUsed / quota.dailyQuota) * 100))
    : 100;
  const isLow = remainingQuota <= 8;
  const isExhausted = remainingQuota <= 0;

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-2.5">
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
            isExhausted
              ? 'border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A]'
              : isLow
                ? 'border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312]'
                : 'border-border bg-card text-foreground'
          }`}
        >
          <Zap className="size-3.5 shrink-0" />
          <span>
            今日剩余 <strong className="font-semibold">{remainingQuota}</strong>/{quota.dailyQuota} 点
          </span>
          <Progress
            value={percentage}
            className={`h-1.5 w-14 bg-secondary ${
              isExhausted
                ? '[&_[data-slot=progress-indicator]]:bg-[#C84B31]'
                : isLow
                  ? '[&_[data-slot=progress-indicator]]:bg-[#C98A2B]'
                  : '[&_[data-slot=progress-indicator]]:bg-primary'
            }`}
          />
        </div>
        {isLow && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 rounded-full border-[#F4DFB4] bg-[#FEF6E7] px-2.5 text-xs font-medium text-[#A56312] shadow-none hover:bg-[#FDECC8]"
            onClick={handleUpgradeClick}
          >
            升级 {tier === 'free' ? 'Lite' : 'PRO'}
          </Button>
        )}
        {subscriptionRemainingText && (
          <span className="text-xs text-muted-foreground">剩余 {subscriptionRemainingText}</span>
        )}
      </div>
      {paymentTier && (
        <PaymentDialog
          tier={paymentTier}
          open={true}
          onOpenChange={(open) => !open && setPaymentTier(null)}
        />
      )}
      <QuickAuthDialog
        open={!!pendingTier}
        onOpenChange={(open) => !open && setPendingTier(null)}
        defaultMode="register"
        title={`注册或登录后升级 ${pendingTier === 'lite' ? 'Lite' : 'PRO'} 会员`}
        onSuccess={() => {
          const next = pendingTier;
          setPendingTier(null);
          if (next) setPaymentTier(next);
        }}
      />
    </>
  );
}

/**
 * 紧凑版配额指示器（常驻导航栏）
 */
export function QuotaIndicatorCompact() {
  const { quota, isLoading, isUnlimited, remainingQuota } = useQuota();

  if (isLoading || !quota) {
    return null;
  }

  if (isUnlimited) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#F4DFB4] bg-[#FEF6E7] px-2.5 py-1 text-xs font-semibold text-[#A56312]">
        <Crown className="size-3.5" />
        PRO
      </span>
    );
  }

  const isLow = remainingQuota <= 8;
  const isExhausted = remainingQuota <= 0;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
        isExhausted
          ? 'border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A] dark:border-rose-500/35 dark:bg-rose-950/45 dark:text-rose-300'
          : isLow
            ? 'border-[#F4DFB4] bg-[#FEF6E7] text-[#A56312] dark:border-amber-500/35 dark:bg-amber-950/45 dark:text-amber-300'
            : 'border-[#F4DFB4] bg-[#FEF6E7]/85 text-[#9A5E14] dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
      }`}
    >
      <Zap className="size-3 shrink-0" />
      <span>
        {remainingQuota}/{quota.dailyQuota} 点
      </span>
    </span>
  );
}

function formatSubscriptionRemaining(seconds?: number | null): string | null {
  if (!seconds || seconds <= 0) {
    return null;
  }

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) {
    return `${days}天${hours}小时`;
  }
  if (hours > 0) {
    return `${hours}小时${minutes}分钟`;
  }
  return `${Math.max(1, minutes)}分钟`;
}
