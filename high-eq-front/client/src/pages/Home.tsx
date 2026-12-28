import { Button } from "@/components/ui/button";
import SEO from "@/components/SEO";
import { ArrowRight, Check, ChevronRight, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { PRICING_PLANS } from "@/data/pricingPlans";
import { analytics } from "@/lib/analytics";
import { toast } from "sonner";
import ContactSidebar from "@/components/ContactSidebar";
import { PaymentDialog } from "@/components/PaymentDialog";
import { QuickAuthDialog } from "@/components/QuickAuthDialog";
import {
  getLiteToProConversionPreview,
  getRecoverablePaymentTier,
} from "@/components/paymentDialogState";
import { useAuth } from "@/contexts/AuthContext";
import { useQuota } from "@/contexts/QuotaContext";
import { saveHomeReplyDraft } from "@/lib/homeDraft";
import {
  BrandMark,
  IconCompose,
  IconContinueChat,
  IconProfileCard,
  IconRecords,
  IconScreenshot,
  IconStyleBoundary,
  IconStyleLight,
  IconStylePlayful,
  IconStyleSoft,
  getStyleTone,
} from "@/components/icons/BrandIcons";

const HERO_SCENARIOS = [
  {
    id: "colleague",
    role: "同事",
    shortLabel: "同事临时加活",
    input: "这个方案今天下班前能不能先给我？老板明天一早要看。",
    intent: "今天确实赶不完完整版，但不想显得推脱，愿意先给核心框架",
    candidates: [
      {
        label: "认真负责",
        output:
          "我可以先把核心框架和结论今晚发你，细节部分时间紧怕赶出来不够稳，明早 9 点前把完整版补齐，你看赶得上老板看吗？",
        reason: "先给确定性交付，不甩锅也不硬扛，把节奏对齐到汇报前。",
      },
      {
        label: "边界清晰",
        output:
          "完整版今天确实赶不完，为了不耽误明天汇报，我今晚先整理一页摘要发你对齐方向，细节明早 10 点前同步给你。",
        reason: "清晰说清边界，同时给出可落地的替代方案。",
      },
      {
        label: "柔软协作",
        output:
          "收到，辛苦提前同步！我手头还有个紧急收尾，今晚先给你出一版核心要点，剩下的明早第一时间补上，别耽误你汇报。",
        reason: "先肯定对方同步及时，语气温和又有担当。",
      },
    ],
  },
  {
    id: "partner",
    role: "伴侣",
    shortLabel: "伴侣说「没事」",
    input: "没事，你先忙你的吧，不用管我。",
    intent: "察觉到对方有点委屈，想先接住情绪并给足安全感",
    candidates: [
      {
        label: "柔软安抚",
        output:
          "听你这么说我反而更在意了。工作再忙我也不想让你觉得被晾在一边，我手头这块 20 分钟收个尾，马上认真陪你聊聊。",
        reason: "直接拆解“没事”背后的委屈，并给出明确陪伴时间。",
      },
      {
        label: "俏皮亲近",
        output:
          "警报拉响，这句话翻译一下就是“你现在需要哄我”对不对？给我 15 分钟把眼前这点收完，马上来向你报到。",
        reason: "用轻微幽默化解紧绷氛围，同时不敷衍对方感受。",
      },
      {
        label: "认真负责",
        output:
          "刚刚回复慢了确实是我没照顾到你情绪。我现在把手头最急的一步停一下，先听你说，工作等会再补。",
        reason: "正面承认疏忽，用行动体现对方的优先级。",
      },
    ],
  },
  {
    id: "friend",
    role: "朋友",
    shortLabel: "朋友情绪低落",
    input: "最近有点烦，不太想说话。",
    intent: "想关心，但不想追问太多给对方压力",
    candidates: [
      {
        label: "柔软安抚",
        output:
          "那你先缓缓，我不追问。你想安静待会儿我就在旁边，什么时候想吐槽了我也在。",
        reason: "不强行开导，把主动权和安全感都留给对方。",
      },
      {
        label: "轻松转场",
        output:
          "懂的，人总有电量告急的时候。这条不用回，等你缓过劲儿来喊我喝杯东西。",
        reason: "主动免除回复压力，松弛又体贴。",
      },
      {
        label: "边界清晰",
        output:
          "明白，那我先不打扰你。这几天需要帮忙或者单纯想找人听你说的时候，直接发我就行。",
        reason: "克制留白，不越界但保持可靠在线。",
      },
    ],
  },
];

const COMPARE_CASES = [
  {
    scene: "职场 · 临时加活",
    opponent: "这个方案今天下班前能不能先给我？老板明天一早要看。",
    plainLabel: "容易踩坑的常见回法",
    plainTag: "生硬拒接 / 委屈硬扛",
    plainReply: "今天来不及了，我手里还有别的事，明天再说吧。",
    plainIssue: "容易显得不配合，或者硬答应后通宵加班质量还不好。",
    highEqStyle: "认真负责",
    highEqReply:
      "我可以先把核心框架和结论今晚发你，细节时间紧怕赶出来不够稳，明早 9 点前补齐完整版，你看赶得上老板看吗？",
    highEqPoint: "先给确定性方案，稳住合作感，也守住自己的节奏。",
  },
  {
    scene: "亲密 · 察觉情绪",
    opponent: "没事，你先忙你的吧，不用管我。",
    plainLabel: "容易踩坑的常见回法",
    plainTag: "听表面字义 / 敷衍回应",
    plainReply: "好，那我先忙完再找你哈。",
    plainIssue: "把客套当真，会让对方觉得情绪被忽视，隔阂变深。",
    highEqStyle: "柔软安抚",
    highEqReply:
      "听你这么说我反而更在意了。我不想让你觉得被晾在一边，手头这块 20 分钟收个尾，马上认真陪你聊聊。",
    highEqPoint: "接住潜台词 + 给出具体时间承诺，瞬间安抚情绪。",
  },
  {
    scene: "社交 · 婉拒借钱",
    opponent: "最近手头有点紧，能不能先周转两万块，下个月发工资就还你。",
    plainLabel: "容易踩坑的常见回法",
    plainTag: "直接拒绝太冰冷 / 编理由易穿帮",
    plainReply: "不好意思啊，我最近也没钱，真借不了。",
    plainIssue: "过于生硬容易尴尬，关系从此变冷淡。",
    highEqStyle: "边界清晰",
    highEqReply:
      "知道你最近不容易，我这边大额资金都定了定期/家用规划，两万确实周转不开。如果眼下特别急，我先凑两千帮你顶一下日常开销？",
    highEqPoint: "温和立住大额边界，同时保留力所能及的情分。",
  },
];

const STYLE_PILLS = [
  {
    value: "柔软安抚",
    desc: "先接情绪再回应",
    icon: IconStyleSoft,
    badgeClass: "bg-tone-coral-soft text-tone-coral border-tone-coral-border",
  },
  {
    value: "轻松转场",
    desc: "缓和紧绷氛围",
    icon: IconStyleLight,
    badgeClass: "bg-tone-sage-soft text-tone-sage border-tone-sage-border",
  },
  {
    value: "边界清晰",
    desc: "温和立住立场",
    icon: IconStyleBoundary,
    badgeClass: "bg-tone-indigo-soft text-tone-indigo border-tone-indigo-border",
  },
  {
    value: "认真负责",
    desc: "推进解释有担当",
    icon: IconCompose,
    badgeClass: "bg-tone-indigo-soft text-tone-indigo border-tone-indigo-border",
  },
  {
    value: "俏皮亲近",
    desc: "自然拉近关系",
    icon: IconStylePlayful,
    badgeClass: "bg-tone-amber-soft text-tone-amber border-tone-amber-border",
  },
];

const PERSONA_DECK = [
  {
    id: "emotion-translator",
    name: "情绪翻译官",
    code: "S90 W75",
    tagline: "别人没说出口的话，你常常已经听懂。",
    image: "/images/talktype/personas/emotion-translator.png",
    tags: ["潜台词雷达", "关系修复"],
  },
  {
    id: "boundary-guardian",
    name: "边界守门员",
    code: "B88 C78",
    tagline: "我可以温柔，但不会被拿捏。",
    image: "/images/talktype/personas/boundary-guardian.png",
    tags: ["温和立界", "清醒克制"],
  },
  {
    id: "calm-negotiator",
    name: "冷静协商者",
    code: "C86 B80",
    tagline: "越是僵局，你越能把话聊回正轨。",
    image: "/images/talktype/personas/calm-negotiator.png",
    tags: ["局势掌控", "结构表达"],
  },
];

export default function Home() {
  const [, navigate] = useLocation();
  const [quickInput, setQuickInput] = useState("");
  const [activeScenarioIdx, setActiveScenarioIdx] = useState(0);
  const [activeCandidateIdx, setActiveCandidateIdx] = useState(0);
  const [copiedHero, setCopiedHero] = useState(false);
  const [activePersonaIdx, setActivePersonaIdx] = useState(1);
  const [paymentTier, setPaymentTier] = useState<"lite" | "pro" | null>(null);
  const [pendingUpgradeTier, setPendingUpgradeTier] = useState<"lite" | "pro" | null>(null);
  const trackedRecoveredRef = useRef(false);
  const { isAuthenticated } = useAuth();
  const { quota } = useQuota();

  useEffect(() => {
    if (!isAuthenticated) return;
    const recoveredTier = getRecoverablePaymentTier(sessionStorage);
    if (!recoveredTier) return;
    if (!trackedRecoveredRef.current) {
      trackedRecoveredRef.current = true;
      void analytics.trackUpgradeClick(recoveredTier);
    }
    setPaymentTier((currentTier) => currentTier || recoveredTier);
  }, [isAuthenticated]);

  const homeStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "高情商回复生成助手",
    alternateName: "HighEQ",
    url: "https://www.higheq.top/",
    description:
      "HighEQ 是 AI 高情商回复生成助手，支持聊天截图识别、5 条智能候选、动态风格标签、人物档案和继续聊上下文记录，帮你把一段聊天自然接下去。",
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "CNY",
    },
  };

  const handleStart = () => {
    navigate("/app");
  };

  const handleQuickTrySubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = quickInput.trim();
    if (trimmed) {
      saveHomeReplyDraft({ chatContent: trimmed, autoGenerate:true, roleBackground:"日常聊天对象" });
    }
    navigate("/app");
  };

  const handleTryScenarioInApp = (scenario: (typeof HERO_SCENARIOS)[number]) => {
    saveHomeReplyDraft({
      chatContent: scenario.input,
      roleBackground: scenario.role,
      userIntent: scenario.intent,
    });
    navigate("/app");
  };

  const handleCopyHeroCandidate = async (text: string) => {
    try { await navigator.clipboard.writeText(text) } catch { toast.error("复制失败，请手动选择文字");return }
    setCopiedHero(true);
    toast.success("已复制示例回复");
    window.setTimeout(() => setCopiedHero(false), 1500);
  };

  const handleUpgradeClick = async (planId: string) => {
    const targetTier = planId === "lite" ? "lite" : "pro";
    if (isAuthenticated && quota?.tier === "pro" && targetTier === "lite") {
      toast.info("您当前已是有效期内的 PRO 会员，已包含全部 Lite 权益，无需重复购买");
      return;
    }
    await analytics.trackUpgradeClick(targetTier);
    if (!isAuthenticated) {
      setPendingUpgradeTier(targetTier);
      return;
    }
    setPaymentTier(targetTier);
  };

  const currentScenario = HERO_SCENARIOS[activeScenarioIdx];
  const currentCandidate =
    currentScenario.candidates[activeCandidateIdx] || currentScenario.candidates[0];
  const currentTone = getStyleTone(currentCandidate.label);
  const CurrentToneIcon = currentTone.icon;

  return (
    <div className="min-h-screen warm-canvas text-foreground">
      <SEO
        title="HighEQ 高情商回复生成助手 - 5条候选、截图识别和继续聊"
        description="HighEQ 根据聊天内容、关系和真实想法生成 5 条高情商回复，支持动态风格标签、人物档案、聊天截图识别和继续聊上下文记录。"
        keywords="HighEQ,高情商回复,AI回复生成,聊天截图识别,继续聊,风格标签,人物档案,恋爱聊天回复,职场沟通"
        structuredData={homeStructuredData}
      />
      <ContactSidebar />
      {paymentTier && (
        <PaymentDialog
          tier={paymentTier}
          open={true}
          onOpenChange={(open) => !open && setPaymentTier(null)}
        />
      )}
      <QuickAuthDialog
        open={!!pendingUpgradeTier}
        onOpenChange={(open) => !open && setPendingUpgradeTier(null)}
        defaultMode="register"
        title={`注册或登录后开通 ${pendingUpgradeTier === "lite" ? "Lite" : "PRO"} 会员`}
        description="只需 10 秒完成账号创建，马上直达扫码开通，无需填邮箱"
        perkHighlight="扫码付款核账后直接自动开通到您的账号"
        onSuccess={() => {
          const tierToOpen = pendingUpgradeTier;
          setPendingUpgradeTier(null);
          if (tierToOpen) setPaymentTier(tierToOpen);
        }}
      />

      {/* 顶部导航（含官网锚点） */}
      <nav className="sticky top-0 z-40 border-b border-border/90 bg-card/88 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="container mx-auto flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-4">
          <a href="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5" aria-label="HighEQ 首页">
            <BrandMark className="size-8 sm:size-9" />
            <div>
              <span className="block text-[17px] sm:text-lg font-bold tracking-tight text-foreground leading-none">
                HighEQ
              </span>
              <span className="mt-0.5 hidden text-[10px] text-muted-foreground sm:block">
                高情商沟通助手
              </span>
            </div>
          </a>

          <div className="hidden items-center gap-1 lg:flex">
            {[
              { href: "#compare", label: "效果对比" },
              { href: "#features", label: "核心能力" },
              { href: "#talktype", label: "沟通人格" },
              { href: "#pricing", label: "方案价格" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden rounded-lg text-sm text-muted-foreground hover:bg-secondary hover:text-foreground md:inline-flex"
            >
              <a href="/scenarios">场景话术库</a>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden rounded-lg text-sm text-muted-foreground hover:bg-secondary hover:text-foreground sm:inline-flex"
            >
              <a href="/talktype">沟通人格测试</a>
            </Button>
            {!isAuthenticated && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/login")}
                className="h-9 rounded-lg px-2.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground sm:px-3"
              >
                登录
              </Button>
            )}
            <Button
              onClick={handleStart}
              className="h-9 rounded-xl bg-primary px-3.5 sm:px-4 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92 active:scale-[0.98]"
            >
              开始使用 <ChevronRight className="ml-0.5 size-4" />
            </Button>
          </div>
        </div>
      </nav>

      {/* 1. 非对称双栏首屏：左文 + 即刻试聊框 | 右交互式真实产品预览 */}
      <section className="relative pb-12 pt-7 sm:pb-20 sm:pt-16">
        <div className="container mx-auto">
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-12">
            {/* 左侧价值主张 + 零摩擦输入框 */}
            <div>
              <div className="mb-4 sm:mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
                <span className="size-2 rounded-full bg-[#D96B4F]" />
                <span>AI 高情商回复 · 支持截图识别与继续聊</span>
              </div>

              <h1 className="text-[28px] leading-[1.22] font-bold tracking-tight text-foreground sm:text-5xl lg:text-[52px] lg:leading-[1.14]">
                不知道怎么回？
                <br />
                <span className="text-primary">让 HighEQ 接住这段聊天</span>
              </h1>

              <p className="mt-4 sm:mt-5 max-w-xl text-[15px] leading-7 text-muted-foreground sm:text-[17px] sm:leading-8">
                粘贴对方说的话，或直接上传聊天截图。结合关系、语境和你的真实想法，为你准备
                <strong className="font-semibold text-foreground"> 5 条不同分寸的回复</strong>
                ，选中后还能延续上下文继续聊。
              </p>

              {/* 首屏即刻试聊框：输入后直接带入 /app 预填 */}
              <form
                onSubmit={handleQuickTrySubmit}
                className="mt-5 sm:mt-7 flex flex-col gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  maxLength={500}
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder="贴一句你现在不好回的话，直接生成回复…"
                  aria-label="输入对方说的话快速试用"
                  className="min-h-11 h-11 sm:h-10 min-w-0 flex-1 bg-transparent px-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <Button
                  type="submit"
                  className="h-11 sm:h-10 shrink-0 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92 active:scale-[0.98]"
                >
                  <IconCompose className="mr-1.5 size-4" />
                  {quickInput.trim() ? "直接生成 · 1 点" : "立即去试试"}
                </Button>
              </form>

              {/* 快捷场景一键切换 / 带入 */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">常见难题：</span>
                {HERO_SCENARIOS.map((scenario, idx) => (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => {
                      setActiveScenarioIdx(idx);
                      setActiveCandidateIdx(0);
                    }}
                    className={`min-h-8 rounded-full border px-3 py-1.5 font-medium transition-colors active:scale-[0.98] ${
                      activeScenarioIdx === idx
                        ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {scenario.shortLabel}
                  </button>
                ))}
              </div>

              <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <span>无需注册，每日 3 点免费体验</span>
                <span className="hidden h-3 w-px bg-border sm:inline-block" />
                <a
                  href="/talktype"
                  className="inline-flex items-center gap-1 py-1.5 -my-1.5 font-medium text-primary hover:underline underline-offset-4"
                >
                  或 3 分钟测出你的 TalkType 沟通人格
                  <ArrowRight className="size-3.5" />
                </a>
              </div>
            </div>

            {/* 右侧：首屏实时可交互产品卡片 */}
            <div className="warm-card overflow-hidden shadow-lg shadow-[#2A2218]/6">
              {/* 顶部卡片头：角色场景 Tab */}
              <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/45 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-1.5">
                  {HERO_SCENARIOS.map((scenario, idx) => (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => {
                        setActiveScenarioIdx(idx);
                        setActiveCandidateIdx(0);
                      }}
                      className={`min-h-8 rounded-full px-3.5 py-1 text-xs font-medium transition-colors active:scale-[0.98] ${
                        activeScenarioIdx === idx
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-card text-muted-foreground border border-border hover:text-foreground"
                      }`}
                    >
                      {scenario.role}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-medium text-muted-foreground">
                  实时效果预览
                </span>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                {/* 对方消息 + 你的想法 */}
                <div className="space-y-2.5">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-border bg-secondary/45 px-4 py-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>对方（{currentScenario.role}）发来</span>
                    </div>
                    <p className="text-sm leading-6 text-foreground">
                      “{currentScenario.input}”
                    </p>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl border border-tone-indigo-border/80 bg-tone-indigo-soft/55 px-3.5 py-2.5 text-xs leading-5 text-tone-indigo">
                    <span className="shrink-0 font-semibold">真实意图：</span>
                    <span>{currentScenario.intent}</span>
                  </div>
                </div>

                {/* 风格切换器 */}
                <div className="border-t border-border/80 pt-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      切换风格角度
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentScenario.candidates.map((cand, idx) => {
                        const tone = getStyleTone(cand.label);
                        const isActive = activeCandidateIdx === idx;
                        return (
                          <button
                            key={cand.label}
                            type="button"
                            onClick={() => setActiveCandidateIdx(idx)}
                            className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium transition-all active:scale-[0.98] ${
                              isActive
                                ? tone.badgeClass
                                : "border-border bg-card text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {cand.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 当前选中的回复卡片 */}
                  <div className="rounded-xl border border-border bg-background/65 p-4">
                    <span
                      className={`mb-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${currentTone.badgeClass}`}
                    >
                      <CurrentToneIcon className="size-3.5" />
                      {currentCandidate.label}
                    </span>
                    <p className="text-[15px] leading-7 text-foreground">
                      {currentCandidate.output}
                    </p>
                    <p className="mt-2.5 rounded-lg bg-secondary/75 px-3 py-1.5 text-xs leading-5 text-muted-foreground">
                      <strong className="font-medium text-foreground/80">为什么这样回：</strong>
                      {currentCandidate.reason}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyHeroCandidate(currentCandidate.output)}
                        className={`h-8 gap-1.5 rounded-lg border-border bg-card text-xs shadow-none ${
                          copiedHero
                            ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                            : ""
                        }`}
                      >
                        {copiedHero ? (
                          <Check className="size-3.5" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {copiedHero ? "已复制" : "复制试试"}
                      </Button>

                      <button
                        type="button"
                        onClick={() => handleTryScenarioInApp(currentScenario)}
                        className="inline-flex items-center gap-1 py-1.5 -my-1.5 text-xs font-semibold text-primary hover:underline underline-offset-4"
                      >
                        一键带入生成完整 5 条
                        <ArrowRight className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 普通回复 vs HighEQ 润色对比区 */}
      <section id="compare" className="border-y border-border/80 bg-card/70 py-16 sm:py-20">
        <div className="container mx-auto">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-tone-coral">
              真实沟通对照
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              同样一个意思，换一种说法结果完全不同
            </h2>
            <p className="mt-2.5 text-sm text-muted-foreground sm:text-base">
              高情商不是讨好委屈自己，而是既把真实立场说清楚，也让对方愿意接着聊下去
            </p>
          </div>

          <div className="mx-auto max-w-5xl space-y-4">
            {COMPARE_CASES.map((item) => {
              const tone = getStyleTone(item.highEqStyle);
              const StyleIcon = tone.icon;
              return (
                <article key={item.scene} className="warm-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-secondary/40 px-5 py-3">
                    <span className="text-xs font-semibold text-foreground">{item.scene}</span>
                    <span className="text-xs text-muted-foreground">
                      对方说：“{item.opponent}”
                    </span>
                  </div>

                  <div className="grid divide-y divide-border/80 md:grid-cols-2 md:divide-x md:divide-y-0">
                    {/* Left: Plain reply */}
                    <div className="bg-secondary/25 p-5">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {item.plainLabel}
                        </span>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                          {item.plainTag}
                        </span>
                      </div>
                      <p className="text-sm leading-6 text-muted-foreground line-through decoration-muted-foreground/40">
                        {item.plainReply}
                      </p>
                      <p className="mt-3 text-xs leading-5 text-muted-foreground/85">
                        痛点：{item.plainIssue}
                      </p>
                    </div>

                    {/* Right: HighEQ reply */}
                    <div className="bg-card p-5">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-primary">
                          HighEQ 高情商表达
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tone.badgeClass}`}
                        >
                          <StyleIcon className="size-3" />
                          {item.highEqStyle}
                        </span>
                      </div>
                      <p className="text-sm font-medium leading-6 text-foreground">
                        {item.highEqReply}
                      </p>
                      <p className="mt-3 rounded-lg bg-secondary/60 px-3 py-1.5 text-xs leading-5 text-foreground/80">
                        <strong className="font-semibold text-primary">亮点：</strong>
                        {item.highEqPoint}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Bento 便当盒核心能力区（微缩真实界面切片，拒绝排排坐） */}
      <section id="features" className="py-16 sm:py-20">
        <div className="container mx-auto">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-primary">核心能力</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              从回一句到聊下去，一整套顺手的高情商回复助手
            </h2>
          </div>

          <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-12">
            {/* Bento 1 (7 cols): 继续聊长上下文 */}
            <div className="warm-card flex flex-col justify-between p-6 lg:col-span-7">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                    <span className="flex size-8 items-center justify-center rounded-lg border border-tone-sage-border bg-tone-sage-soft text-tone-sage">
                      <IconContinueChat className="size-4" />
                    </span>
                    <span>继续聊 · 长上下文衔接</span>
                  </div>
                  <span className="rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2.5 py-0.5 text-[11px] font-medium text-tone-indigo">
                    第 3/100 轮
                  </span>
                </div>
                <p className="text-xs leading-6 text-muted-foreground sm:text-sm">
                  记住对方说了什么、你实际改完发了什么。长线聊天不再每次从零解释背景，越聊越像你本人。
                </p>
              </div>

              <div className="mt-5 space-y-2.5 rounded-xl bg-background/75 p-4 border border-border/70">
                <div className="max-w-[76%] rounded-xl rounded-tl-sm border border-border bg-card px-3.5 py-2 text-xs leading-5">
                  <span className="text-[10px] text-muted-foreground block">对方</span>
                  今晚临时被留下开会，火锅可能去不了了。
                </div>
                <div className="ml-auto max-w-[84%] rounded-xl rounded-tr-sm border border-tone-coral-border bg-tone-coral-soft px-3.5 py-2 text-xs leading-5 text-foreground">
                  <span className="text-[10px] font-medium text-tone-coral block">
                    HighEQ 建议 · 柔软安抚
                  </span>
                  没关系，工作先忙完。火锅可以改天，但我期待见你这件事没变。
                </div>
              </div>
            </div>

            {/* Bento 2 (5 cols): 聊天截图一键识别 */}
            <div className="warm-card flex flex-col justify-between p-6 lg:col-span-5">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="flex size-8 items-center justify-center rounded-lg border border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo">
                    <IconScreenshot className="size-4" />
                  </span>
                  <span>聊天截图一键识别</span>
                </div>
                <p className="text-xs leading-6 text-muted-foreground sm:text-sm">
                  懒得打字？直接上传或 Ctrl+V 粘贴微信聊天截图，自动读懂上下文情绪与潜台词。
                </p>
              </div>

              <div className="mt-5 rounded-xl border border-dashed border-tone-indigo-border bg-tone-indigo-soft/40 p-4">
                <div className="rounded-lg border border-border bg-card p-3 shadow-xs">
                  <div className="mb-2 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>微信聊天截图 · 已识别 4 句对话</span>
                    <span className="rounded bg-tone-sage-soft px-1.5 py-0.5 font-medium text-tone-sage">
                      Lite / PRO
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-2.5 w-3/4 rounded-full bg-secondary" />
                    <div className="ml-auto h-2.5 w-2/3 rounded-full bg-primary/25" />
                    <div className="h-2.5 w-4/5 rounded-full bg-secondary" />
                  </div>
                </div>
              </div>
            </div>

            {/* Bento 3 (5 cols): 人物档案 */}
            <div className="warm-card flex flex-col justify-between p-6 lg:col-span-5">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="flex size-8 items-center justify-center rounded-lg border border-tone-amber-border bg-tone-amber-soft text-tone-amber">
                    <IconProfileCard className="size-4" />
                  </span>
                  <span>人物档案 · 按人定分寸</span>
                </div>
                <p className="text-xs leading-6 text-muted-foreground sm:text-sm">
                  保存常联系对象的性格、职业与忌讳，每次回消息自动套用你们的相处尺度。
                </p>
              </div>

              <div className="mt-5 space-y-2.5">
                {[
                  {
                    initial: "林",
                    name: "林总监",
                    rel: "领导",
                    note: "重结果、喜欢先说结论再给方案",
                    avatar: "bg-tone-indigo-soft text-tone-indigo border-tone-indigo-border",
                  },
                  {
                    initial: "晚",
                    name: "阿晚",
                    rel: "伴侣",
                    note: "细腻慢热、吃软不吃硬、看重情绪回应",
                    avatar: "bg-tone-coral-soft text-tone-coral border-tone-coral-border",
                  },
                ].map((person) => (
                  <div
                    key={person.name}
                    className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5"
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${person.avatar}`}
                    >
                      {person.initial}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-foreground">
                          {person.name}
                        </span>
                        <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {person.rel}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">{person.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bento 4 (7 cols): 五条候选 · 动态风格标签 */}
            <div className="warm-card flex flex-col justify-between p-6 lg:col-span-7">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="flex size-8 items-center justify-center rounded-lg border border-tone-coral-border bg-tone-coral-soft text-tone-coral">
                    <IconRecords className="size-4" />
                  </span>
                  <span>5 条智能候选 · 动态风格标签</span>
                </div>
                <p className="text-xs leading-6 text-muted-foreground sm:text-sm">
                  不再让你对着僵硬的下拉选项猜语气。每次生成 5 条不同角度的回复，附带语义风格标签与推荐理由，扫一眼就能选中最像自己的那条。
                </p>
              </div>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {STYLE_PILLS.map((pill) => {
                  const Icon = pill.icon;
                  return (
                    <div
                      key={pill.value}
                      className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background/70 px-3 py-2.5"
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${pill.badgeClass}`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-foreground">{pill.value}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {pill.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. TalkType 错落三卡人格 Deck 专题区 */}
      <section id="talktype" className="border-y border-border/80 bg-card/70 py-16 sm:py-20">
        <div className="container mx-auto">
          <div className="warm-card mx-auto grid max-w-5xl items-center gap-10 overflow-hidden p-6 sm:p-9 lg:grid-cols-[1fr_390px]">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-tone-coral-border bg-tone-coral-soft px-3 py-1 text-xs font-medium text-tone-coral">
                公开免费测试 · TalkType
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                不知道怎么回，也许和你的沟通人格有关
              </h2>
              <p className="mt-3 text-sm leading-7 text-muted-foreground sm:text-base">
                别人说“没事”，你会追问、安抚，还是给对方空间？完成 24 道真实聊天场景题，测出你的
                SWBC 四维沟通代码、表达优势与盲区，生成可分享人格卡。
              </p>

              {/* 点击切换当前聚焦的人格卡 */}
              <div className="mt-5 flex flex-wrap gap-2">
                {PERSONA_DECK.map((persona, idx) => (
                  <button
                    key={persona.id}
                    type="button"
                    onClick={() => setActivePersonaIdx(idx)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      activePersonaIdx === idx
                        ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {persona.name}
                  </button>
                ))}
              </div>

              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                <strong className="font-medium text-foreground">
                  {PERSONA_DECK[activePersonaIdx].name}
                </strong>
                （{PERSONA_DECK[activePersonaIdx].code}）：“
                {PERSONA_DECK[activePersonaIdx].tagline}”
              </p>

              <div className="mt-6">
                <Button
                  asChild
                  className="h-11 rounded-xl bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
                >
                  <a href="/talktype">
                    开始 3 分钟测试 <ArrowRight className="ml-1.5 size-4" />
                  </a>
                </Button>
              </div>
            </div>

            {/* 错落叠放的 3 张实体感人格插画卡 */}
            <div className="relative mx-auto flex h-[310px] w-full max-w-[360px] items-center justify-center sm:h-[330px]">
              {PERSONA_DECK.map((persona, idx) => {
                const isCenter = activePersonaIdx === idx;
                const offset = idx - activePersonaIdx;
                // Normalize circular offset (-1, 0, 1)
                const rel = offset === 2 ? -1 : offset === -2 ? 1 : offset;
                const transformClass =
                  rel === 0
                    ? "z-20 translate-x-0 translate-y-0 rotate-0 scale-100 opacity-100 shadow-xl"
                    : rel === -1
                      ? "z-10 -translate-x-16 translate-y-4 -rotate-6 scale-[0.88] opacity-85 hover:opacity-100 shadow-md"
                      : "z-10 translate-x-16 translate-y-4 rotate-6 scale-[0.88] opacity-85 hover:opacity-100 shadow-md";

                return (
                  <button
                    key={persona.id}
                    type="button"
                    onClick={() => setActivePersonaIdx(idx)}
                    className={`absolute w-[200px] overflow-hidden rounded-2xl border border-border bg-card p-2 text-left transition-all duration-300 sm:w-[215px] ${transformClass}`}
                  >
                    <div className="relative overflow-hidden rounded-xl bg-secondary/40">
                      <img
                        src={persona.image}
                        alt={`${persona.name}人格插画`}
                        className="aspect-[4/5] w-full object-cover object-top"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-card via-card/95 to-transparent px-3 pb-3 pt-10">
                        <p className="text-[10px] text-muted-foreground">{persona.code}</p>
                        <p className="text-sm font-bold text-foreground">{persona.name}</p>
                        {isCenter && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                            {persona.tagline}
                          </p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. 价格方案 */}
      <section id="pricing" className="py-16 sm:py-20">
        <div className="container mx-auto">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-primary">订阅方案</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              先免费用，再决定升不升级
            </h2>
            <p className="mt-2.5 text-sm text-muted-foreground sm:text-base">
              免费版体验日常文字回复；Lite 版和 Pro 版支持上传聊天截图识别与更强模型。
            </p>
          </div>

          <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-3">
            {PRICING_PLANS.map((plan) => {
              const targetTier = plan.id === "lite" ? "lite" : plan.id === "pro" ? "pro" : undefined;
              const isLowerThanCurrent =
                isAuthenticated && quota?.tier === "pro" && plan.id === "lite";
              const isCurrentPaidPlan =
                isAuthenticated && targetTier !== undefined && quota?.tier === targetTier;
              const conversionPreview =
                isAuthenticated && targetTier
                  ? getLiteToProConversionPreview(
                      quota?.tier,
                      quota?.subscriptionRemainingSeconds,
                      targetTier,
                    )
                  : null;
              const ctaText = isLowerThanCurrent
                ? "无法订阅（当前已是 Pro）"
                : isCurrentPaidPlan
                  ? "续费会员"
                  : plan.ctaLabel;
              return (
                <div
                  key={plan.id}
                  className={`warm-card flex flex-col justify-between p-6 ${
                    plan.emphasis ? "border-primary/45 ring-1 ring-primary/15" : ""
                  }`}
                >
                  <div>
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div>
                        <div className="text-lg font-semibold text-foreground">{plan.name}</div>
                        <div className="mt-1.5 text-2xl font-bold text-foreground">
                          {plan.priceLabel}
                        </div>
                      </div>
                      {plan.badge && (
                        <span className="rounded-full border border-tone-coral-border bg-tone-coral-soft px-2.5 py-0.5 text-xs font-medium text-tone-coral">
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <p className="mb-5 text-xs leading-5 text-muted-foreground sm:text-sm">
                      {plan.description}
                    </p>

                    <div className="mb-6 space-y-2.5">
                      {plan.features.map((feature) => (
                        <div key={feature} className="flex items-start gap-2 text-sm">
                          <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                          <span className="text-foreground/85">{feature}</span>
                        </div>
                      ))}
                    </div>

                    {conversionPreview && (
                      <p className="mb-4 rounded-lg border border-tone-indigo-border bg-tone-indigo-soft/70 px-2.5 py-1.5 text-[11px] leading-4 text-tone-indigo">
                        当前 Lite 剩约 {conversionPreview.remainingLiteLabel}，升级将按价值折算约{" "}
                        <strong>{conversionPreview.convertedProLabel}</strong> Pro 与新购 1 个月叠加
                      </p>
                    )}

                    {isLowerThanCurrent && (
                      <p className="mb-4 rounded-lg border border-border bg-secondary/45 px-2.5 py-1.5 text-[11px] leading-4 text-muted-foreground">
                        您当前已是 PRO 会员（已含全部 Lite 权益），到期后可按需选择
                      </p>
                    )}
                  </div>

                  <Button
                    disabled={isLowerThanCurrent}
                    className={`h-10 w-full rounded-xl ${
                      plan.emphasis
                        ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
                        : "border-border bg-card shadow-none hover:bg-secondary"
                    }`}
                    variant={plan.emphasis ? "default" : "outline"}
                    onClick={() =>
                      plan.id === "free" ? handleStart() : handleUpgradeClick(plan.id)
                    }
                  >
                    {ctaText}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. 温润深靛收口 CTA */}
      <section className="pb-16 pt-4 sm:pb-20">
        <div className="container mx-auto">
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl border border-[#3B4CCA]/20 bg-[#252F73] px-6 py-12 text-center text-white shadow-xl shadow-[#252F73]/15 sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[#D96B4F]/25 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-24 size-72 rounded-full bg-[#5C6CE0]/30 blur-3xl"
            />

            <div className="relative z-10">
              <span className="inline-flex rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium text-white/90">
                让沟通更有分寸，也更有温度
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
                把正在纠结的那句话，交给 HighEQ
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-white/80 sm:text-base">
                不必再对着输入框反复删改。几秒钟看到 5 种自然得体的表达，选最像你的那一条发出。
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  size="lg"
                  onClick={handleStart}
                  className="h-12 w-full rounded-xl bg-white px-7 text-base font-semibold text-[#252F73] hover:bg-[#FAF8F5] sm:w-auto"
                >
                  免费开始使用
                  <ArrowRight className="ml-1.5 size-4" />
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 w-full rounded-xl border-white/25 bg-white/10 px-6 text-base font-medium text-white hover:bg-white/15 hover:text-white sm:w-auto"
                >
                  <a href="/talktype">测测我的沟通人格</a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-9 text-muted-foreground">
        <div className="container mx-auto text-center">
          <div className="mb-3 flex items-center justify-center gap-2">
            <BrandMark className="size-7" />
            <span className="font-bold text-foreground">HighEQ</span>
          </div>
          <p className="text-xs sm:text-sm">高情商回复生成助手 · 让沟通更有温度</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs">
            <a href="/high-eq-reply" className="text-muted-foreground hover:text-foreground">
              高情商回复生成器
            </a>
            <a href="/scenarios" className="text-muted-foreground hover:text-foreground">
              场景话术库
            </a>
            <a href="/scenarios/refuse-colleague" className="text-muted-foreground hover:text-foreground">
              拒绝同事帮忙
            </a>
            <a href="/scenarios/boss-praise" className="text-muted-foreground hover:text-foreground">
              领导夸奖回复
            </a>
            <a href="/scenarios/crush-reply" className="text-muted-foreground hover:text-foreground">
              暧昧冷场接话
            </a>
            <a href="/scenarios/blind-date" className="text-muted-foreground hover:text-foreground">
              相亲破冰话术
            </a>
            <a href="/talktype" className="text-muted-foreground hover:text-foreground">
              TalkType 沟通人格测试
            </a>
          </div>
          <p className="mt-4 text-xs text-muted-foreground/80">
            © 2026 HighEQ. All rights reserved.
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1 text-xs">
            <a
              href="http://beian.miit.gov.cn"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground/80 hover:text-foreground"
            >
              浙ICP备2025210322号-2
            </a>
            <span className="mx-1 block h-2.5 w-px bg-border" />
            <a
              href="https://beian.mps.gov.cn/#/query/webSearch?code=33010202005538"
              rel="noreferrer"
              target="_blank"
              className="inline-flex items-center gap-1 text-muted-foreground/80 hover:text-foreground"
            >
              <img src="/images/beian_icon.png" alt="公安备案" className="h-3 w-3" />
              浙公网安备33010202005538号
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
