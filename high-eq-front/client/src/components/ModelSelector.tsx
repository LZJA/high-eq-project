import { useQuota } from '@/hooks/useQuota';
import { AI_MODELS } from '@/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Lock } from 'lucide-react';
import { IconScreenshot } from '@/components/icons/BrandIcons';

interface ModelSelectorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  onLockedSelect?: (requiredTier: 'lite' | 'pro') => void;
}

/**
 * 模型选择器组件（温润克制风格，带权限与识图能力提示；点击锁定模型直接触发原地升级弹窗）
 */
export function ModelSelector({ value, onChange, disabled, onLockedSelect }: ModelSelectorProps) {
  const { tier } = useQuota();
  const selectedModel = AI_MODELS.find((model) => model.value === value);

  const handleValueChange = (nextValue: string) => {
    const target = AI_MODELS.find((m) => m.value === nextValue);
    if (!target) return;
    const isAllowed = target.tier.includes(tier as 'free' | 'lite' | 'pro');
    if (!isAllowed) {
      const requiredTier: 'lite' | 'pro' = target.tier.includes('lite') ? 'lite' : 'pro';
      onLockedSelect?.(requiredTier);
      return;
    }
    onChange(nextValue);
  };

  return (
    <Select value={value} onValueChange={handleValueChange} disabled={disabled}>
      <SelectTrigger className="h-auto min-h-10 w-full rounded-xl border-border bg-secondary/45 px-3 py-2 shadow-none transition-colors hover:bg-secondary/75">
        {selectedModel ? (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium text-foreground">
                {selectedModel.label}
              </span>
              {selectedModel.supportsImage && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2 py-0.5 text-[10px] font-medium text-tone-indigo">
                  <IconScreenshot className="size-3" />
                  支持截图
                </span>
              )}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {selectedModel.costPoints} 点/次
            </span>
          </div>
        ) : (
          <SelectValue placeholder="选择 AI 模型" />
        )}
      </SelectTrigger>
      <SelectContent className="rounded-xl border-border">
        {AI_MODELS.map((model) => {
          const isAllowed = model.tier.includes(tier as 'free' | 'lite' | 'pro');

          return (
            <SelectItem
              key={model.value}
              value={model.value}
              disabled={!isAllowed && !onLockedSelect}
              className="rounded-lg py-2"
            >
              <div className="flex w-full items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-medium">
                    <span className={!isAllowed ? 'text-foreground/80' : ''}>{model.label}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {model.costPoints} 点/次 · {model.description || (model.supportsImage ? '支持聊天截图识别' : '纯文字对话')}
                  </div>
                </div>
                {!isAllowed && (
                  <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-tone-amber-border bg-tone-amber-soft px-2 py-0.5 text-[11px] font-medium text-tone-amber">
                    <Lock className="size-3" />
                    {model.tier.includes('lite') ? 'Lite 解锁' : 'PRO 解锁'}
                  </span>
                )}
              </div>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
