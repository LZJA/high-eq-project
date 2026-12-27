import { useQuota } from '@/hooks/useQuota';
import { AI_MODELS } from '@/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Crown, Lock, Sparkles } from 'lucide-react';
import { IconScreenshot } from '@/components/icons/BrandIcons';

interface ModelSelectorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  onLockedSelect?: (requiredTier: 'lite' | 'pro') => void;
  onRequireEmailVerify?: () => void;
}

const PRO_MODEL_ID = 'doubao-seed-2.0-pro';

/**
 * 模型选择器组件（温润克制风格，带权限、识图能力与 PRO 专家免费体验提示；点击锁定模型直接触发原地升级/绑邮箱弹窗）
 */
export function ModelSelector({
  value,
  onChange,
  disabled,
  onLockedSelect,
  onRequireEmailVerify,
}: ModelSelectorProps) {
  const { tier, freeProTrialRemaining, emailVerified } = useQuota();
  const selectedModel = AI_MODELS.find((model) => model.value === value);

  const isProTrialUnlocked = (modelValue: string) =>
    modelValue === PRO_MODEL_ID && tier !== 'pro' && freeProTrialRemaining > 0 && emailVerified;

  const isProTrialNeedsEmail = (modelValue: string) =>
    modelValue === PRO_MODEL_ID && tier !== 'pro' && freeProTrialRemaining > 0 && !emailVerified;

  const handleValueChange = (nextValue: string) => {
    const target = AI_MODELS.find((m) => m.value === nextValue);
    if (!target) return;
    if (isProTrialNeedsEmail(target.value)) {
      onRequireEmailVerify?.();
      return;
    }
    const isAllowed =
      target.tier.includes(tier as 'free' | 'lite' | 'pro') || isProTrialUnlocked(target.value);
    if (!isAllowed) {
      const requiredTier: 'lite' | 'pro' = target.tier.includes('lite') ? 'lite' : 'pro';
      onLockedSelect?.(requiredTier);
      return;
    }
    onChange(nextValue);
  };

  const selectedIsFreeProTrial = selectedModel ? isProTrialUnlocked(selectedModel.value) : false;

  return (
    <Select value={value} onValueChange={handleValueChange} disabled={disabled}>
      <SelectTrigger className="h-auto min-h-10 w-full rounded-xl border-border bg-secondary/45 px-3 py-2 shadow-none transition-colors hover:bg-secondary/75">
        {selectedModel ? (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
            <div className="flex min-w-0 items-center gap-1.5">
              {selectedModel.value === PRO_MODEL_ID && (
                <Crown className="size-3.5 shrink-0 text-tone-purple" />
              )}
              <span className="truncate text-sm font-medium text-foreground">
                {selectedModel.label}
              </span>
              {selectedModel.supportsImage && !selectedModel.label.includes('截图') && (
                <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-medium text-tone-indigo">
                  <IconScreenshot className="size-3" />
                  支持截图
                </span>
              )}
            </div>
            {selectedIsFreeProTrial ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-medium text-tone-purple">
                <Sparkles className="size-3" />
                剩 {freeProTrialRemaining} 次免费
              </span>
            ) : (
              <span className="shrink-0 text-xs text-muted-foreground">
                {selectedModel.costPoints} 点/次
              </span>
            )}
          </div>
        ) : (
          <SelectValue placeholder="选择 AI 模型" />
        )}
      </SelectTrigger>
      <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] rounded-xl border-border">
        {AI_MODELS.map((model) => {
          const isTierAllowed = model.tier.includes(tier as 'free' | 'lite' | 'pro');
          const trialUnlocked = !isTierAllowed && isProTrialUnlocked(model.value);
          const trialNeedsEmail = !isTierAllowed && isProTrialNeedsEmail(model.value);
          const isSelectable = isTierAllowed || trialUnlocked;

          return (
            <SelectItem
              key={model.value}
              value={model.value}
              disabled={!isSelectable && !trialNeedsEmail && !onLockedSelect}
              className="rounded-lg py-2 pr-7 pl-2.5 [&>span:last-child]:block [&>span:last-child]:w-full [&>span:last-child]:min-w-0"
            >
              <div className="w-full min-w-0 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5 font-medium">
                    {model.value === PRO_MODEL_ID && (
                      <Crown className="size-3.5 shrink-0 text-tone-purple" />
                    )}
                    <span
                      className={`truncate text-sm ${
                        !isSelectable && !trialNeedsEmail ? 'text-foreground/80' : ''
                      }`}
                    >
                      {model.label}
                    </span>
                  </div>
                  {trialUnlocked ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-medium text-tone-purple">
                      <Sparkles className="size-3" />
                      赠 {freeProTrialRemaining} 次
                    </span>
                  ) : trialNeedsEmail ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[11px] font-medium text-tone-purple">
                      <Sparkles className="size-3" />
                      绑邮箱领 {freeProTrialRemaining} 次
                    </span>
                  ) : !isSelectable ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-amber-border bg-tone-amber-soft px-2 py-0.5 text-[11px] font-medium text-tone-amber">
                      <Lock className="size-3" />
                      {model.tier.includes('lite') ? 'Lite 解锁' : 'PRO 解锁'}
                    </span>
                  ) : null}
                </div>
                <div className="whitespace-normal break-words text-xs leading-4.5 text-muted-foreground">
                  {trialUnlocked
                    ? `免费体验（0 点消耗）· ${model.description}`
                    : trialNeedsEmail
                      ? `绑邮箱即送 ${freeProTrialRemaining} 次免费体验 · ${model.description}`
                      : `${model.costPoints} 点/次 · ${model.description || (model.supportsImage ? '支持聊天截图识别' : '纯文字对话')}`}
                </div>
              </div>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
