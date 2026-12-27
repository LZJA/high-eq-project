import { useEffect, useState } from "react";
import { toast } from "sonner";
import { profileAPI, type ProfileGuideResponse } from "@/lib/api";
import { useQuota } from "@/contexts/QuotaContext";
import { Button } from "./ui/button";
import { Spinner } from "./ui/spinner";
import { UpgradePromptDialog } from "./UpgradePromptDialog";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Crown,
  Flame,
  Lightbulb,
  Lock,
  RefreshCw,
  Sparkles,
  ThumbsUp,
} from "lucide-react";

interface ProfilePlaybookCardProps {
  profileId: string;
  profileName: string;
}

export function ProfilePlaybookCard({ profileId, profileName }: ProfilePlaybookCardProps) {
  const { refresh } = useQuota();
  const [data, setData] = useState<ProfileGuideResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    profileAPI
      .getProfileGuide(profileId)
      .then((res) => {
        if (alive) setData(res?.data || null);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [profileId]);

  const handleGenerate = async () => {
    if (data && !data.canGenerate) {
      setUpgradeOpen(true);
      return;
    }
    setGenerating(true);
    try {
      const res = await profileAPI.generateProfileGuide(profileId);
      setData(res?.data || null);
      await refresh();
      toast.success(`《和${profileName}相处说明书》已生成`);
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setUpgradeOpen(true);
      } else {
        toast.error(err?.response?.data?.message || "生成沟通攻略卡失败，请稍后重试");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyPlaybook = async () => {
    const g = data?.guide;
    if (!g) return;
    const text = [
      `《和${profileName}相处说明书》`,
      `关系温度：${g.temperature}（${g.temperatureReason}）`,
      `核心洞察：${g.summary}`,
      g.whatWorks?.length ? `\nTA 最吃哪一套：\n${g.whatWorks.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
      g.taboos?.length ? `\n沟通死穴避坑：\n${g.taboos.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
      g.openingTips?.length ? `\n破冰与推进建议：\n${g.openingTips.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
      g.nextStepAdvice ? `\n现阶段最佳策略：${g.nextStepAdvice}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("已复制整份相处说明书");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("复制失败");
    }
  };

  if (loading) {
    return (
      <section className="warm-card p-5">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner className="size-3.5" />
          <span>加载《和{profileName}相处说明书》…</span>
        </div>
      </section>
    );
  }

  const guide = data?.guide;
  const canGenerate = data?.canGenerate ?? false;
  const pointCost = data?.pointCost ?? 3;

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-tone-indigo-border bg-gradient-to-br from-card via-tone-indigo-soft/25 to-tone-purple-soft/25 p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-lg border border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo">
                <BookOpen className="size-3.5" />
              </span>
              <h2 className="text-base font-semibold text-foreground">
                《和{profileName}相处说明书》
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-tone-purple-border bg-tone-purple-soft px-2 py-0.5 text-[10.5px] font-semibold text-tone-purple">
                <Crown className="size-3" />
                Lite / PRO 专属
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              自动汇总 TA 的档案、关系记忆与全部历史聊天，提炼可长期复用的专属沟通攻略
              {data?.updatedAt ? ` · 更新于 ${data.updatedAt}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {guide && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyPlaybook()}
                className="h-8 rounded-xl border-border bg-card/85 px-2.5 text-xs"
              >
                {copied ? <Check className="mr-1 size-3.5 text-tone-sage" /> : <Copy className="mr-1 size-3.5" />}
                {copied ? "已复制" : "复制说明书"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={generating}
              onClick={() => void handleGenerate()}
              className="h-8 rounded-xl bg-primary px-3 text-xs text-primary-foreground shadow-xs hover:bg-primary/92"
            >
              {generating ? (
                <>
                  <Spinner className="mr-1.5 size-3.5" />
                  生成中…
                </>
              ) : !canGenerate ? (
                <>
                  <Lock className="mr-1 size-3.5" />
                  升级解锁攻略卡
                </>
              ) : guide ? (
                <>
                  <RefreshCw className="mr-1 size-3.5" />
                  刷新攻略{pointCost > 0 ? ` · ${pointCost}点` : " · PRO免费"}
                </>
              ) : (
                <>
                  <Sparkles className="mr-1 size-3.5" />
                  一键生成{pointCost > 0 ? ` · ${pointCost}点` : " · PRO免费"}
                </>
              )}
            </Button>
          </div>
        </div>

        {guide ? (
          <div className="mt-4 space-y-3.5">
            {/* 一句话洞察 + 关系温度 */}
            <div className="rounded-xl border border-border/80 bg-card/90 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">核心沟通画像</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-tone-coral-border bg-tone-coral-soft px-2.5 py-0.5 text-[11px] font-semibold text-tone-coral">
                  <Flame className="size-3" />
                  关系温度：{guide.temperature}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-foreground">{guide.summary}</p>
              {guide.temperatureReason && (
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  温度依据：{guide.temperatureReason}
                </p>
              )}
            </div>

            {/* TA 最吃哪一套 & 沟通死穴 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {guide.whatWorks?.length > 0 && (
                <div className="rounded-xl border border-tone-sage-border bg-tone-sage-soft/45 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-tone-sage">
                    <ThumbsUp className="size-3.5" />
                    TA 最吃哪一套
                  </div>
                  <ul className="space-y-1.5 text-xs leading-5 text-foreground/90">
                    {guide.whatWorks.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {guide.taboos?.length > 0 && (
                <div className="rounded-xl border border-tone-coral-border bg-tone-coral-soft/45 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-tone-coral">
                    <AlertTriangle className="size-3.5" />
                    沟通死穴与避坑清单
                  </div>
                  <ul className="space-y-1.5 text-xs leading-5 text-foreground/90">
                    {guide.taboos.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-rose-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* 破冰建议 + 现阶段最佳策略 */}
            {guide.openingTips?.length > 0 && (
              <div className="rounded-xl border border-border/80 bg-card/85 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-tone-indigo">
                  <Lightbulb className="size-3.5" />
                  日常破冰 / 推进建议
                </div>
                <ul className="space-y-1.5 text-xs leading-5 text-foreground/85">
                  {guide.openingTips.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-semibold text-tone-indigo">{idx + 1}.</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {guide.nextStepAdvice && (
              <div className="rounded-xl border border-tone-purple-border bg-tone-purple-soft/45 px-3.5 py-2.5 text-xs leading-5 text-foreground/90">
                <span className="mr-1.5 font-semibold text-tone-purple">现阶段最稳策略：</span>
                {guide.nextStepAdvice}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-tone-indigo-border/80 bg-card/70 px-4 py-5 text-center">
            <p className="text-xs leading-6 text-muted-foreground">
              {canGenerate
                ? `点击右上角「一键生成」，AI 将综合 ${profileName} 的全部历史聊天与关系记忆，为你沉淀「TA 最吃哪一套」「沟通死穴」「关系温度」与「现阶段策略」。`
                : `升级 Lite 或 PRO 会员，即可一键汇总与 ${profileName} 的所有历史互动与关系记忆，生成专属《相处说明书》。`}
            </p>
          </div>
        )}
      </section>

      <UpgradePromptDialog
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="model_lite"
        customSubtitle="人物「沟通攻略卡」（《和 TA 相处说明书》）为 Lite / PRO 会员专属权益，升级后可一键提炼对方最吃哪一套与沟通死穴。"
      />
    </>
  );
}
