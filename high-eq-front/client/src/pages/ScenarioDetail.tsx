import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Check, Copy, Lightbulb, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import ContactSidebar from "@/components/ContactSidebar";
import NotFound from "@/pages/NotFound";
import { Button } from "@/components/ui/button";
import { BrandMark, IconCompose, getStyleTone } from "@/components/icons/BrandIcons";
import { getRelatedScenarios, getScenarioBySlug } from "@/data/scenarios";

export default function ScenarioDetail({ slug }: { slug: string }) {
  const [, navigate] = useLocation();
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const scenario = getScenarioBySlug(slug);
  if (!scenario) {
    return <NotFound />;
  }

  const relatedScenarios = getRelatedScenarios(scenario);
  const canonicalUrl = `https://www.higheq.top/scenarios/${scenario.slug}`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: scenario.title,
      description: scenario.seoDescription,
      mainEntityOfPage: canonicalUrl,
      inLanguage: "zh-CN",
      author: {
        "@type": "Organization",
        name: "HighEQ",
        url: "https://www.higheq.top/",
      },
      publisher: {
        "@type": "Organization",
        name: "HighEQ",
        url: "https://www.higheq.top/",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "首页",
          item: "https://www.higheq.top/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "高情商回复场景库",
          item: "https://www.higheq.top/scenarios",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: scenario.shortTitle,
          item: canonicalUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: scenario.faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    },
  ];

  const handleCopy = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      toast.success("话术已复制，可直接粘贴微调后发送");
      window.setTimeout(() => {
        setCopiedIndex((current) => (current === index ? null : current));
      }, 1800);
    } catch {
      toast.error("复制失败，请手动长按选中复制");
    }
  };

  return (
    <div className="min-h-screen warm-canvas text-foreground">
      <SEO
        title={scenario.seoTitle}
        description={scenario.seoDescription}
        keywords={scenario.keywords}
        canonicalUrl={canonicalUrl}
        ogType="article"
        structuredData={structuredData}
      />
      <ContactSidebar />

      <header className="sticky top-0 z-40 border-b border-border/90 bg-card/88 backdrop-blur-md">
        <div className="container mx-auto flex h-16 items-center justify-between gap-3">
          <a href="/" className="flex shrink-0 items-center gap-2.5" aria-label="HighEQ 首页">
            <BrandMark className="size-9" />
            <span className="text-lg font-bold tracking-tight text-foreground">HighEQ</span>
          </a>
          <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="主导航">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="rounded-lg text-xs text-muted-foreground hover:bg-secondary hover:text-foreground sm:text-sm"
            >
              <a href="/scenarios">全部场景</a>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground sm:inline-flex"
            >
              <a href="/talktype">沟通人格测试</a>
            </Button>
            <Button
              className="h-9 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92 sm:px-4 sm:text-sm"
              onClick={() => navigate("/app")}
            >
              免费定制回复
            </Button>
          </nav>
        </div>
      </header>

      <main className="py-10 md:py-14">
        <article className="container mx-auto max-w-4xl space-y-10">
          {/* 面包屑 + 标题区 */}
          <section>
            <nav
              aria-label="面包屑导航"
              className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
            >
              <a href="/" className="hover:text-foreground">
                首页
              </a>
              <span>/</span>
              <a href="/scenarios" className="hover:text-foreground">
                高情商回复场景库
              </a>
              <span>/</span>
              <span className="text-foreground">{scenario.shortTitle}</span>
            </nav>

            <span className="inline-flex rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-3 py-1 text-xs font-medium text-tone-indigo">
              {scenario.category} · 实用话术指南
            </span>

            <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
              {scenario.title}
            </h1>
            <p className="mt-4 text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">
              {scenario.intro}
            </p>

            {/* 典型来信原话 */}
            <div className="warm-card mt-6 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">典型聊天场景</span>
                <span>对方身份：{scenario.senderRole}</span>
              </div>
              <blockquote className="mt-3 rounded-xl border border-border bg-secondary/45 px-4 py-3.5 text-sm leading-7 text-foreground sm:text-base">
                “{scenario.incomingMessage}”
              </blockquote>
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  你的具体聊天内容不一样？直接粘贴原话或截图让 AI 生成专属回复
                </p>
                <Button
                  size="sm"
                  className="h-9 shrink-0 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/92"
                  onClick={() => navigate("/app")}
                >
                  <IconCompose className="mr-1.5 size-3.5" />
                  针对我的原话生成 5 条
                </Button>
              </div>
            </div>
          </section>

          {/* 常见踩坑对比 */}
          <section aria-labelledby="avoid-heading">
            <div className="flex items-center gap-2">
              <TriangleAlert className="size-4.5 text-tone-coral" />
              <h2 id="avoid-heading" className="text-lg font-bold text-foreground sm:text-xl">
                先避坑：这 2 种回法容易越回越僵
              </h2>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {scenario.avoidExamples.map((item) => (
                <div
                  key={item.text}
                  className="rounded-2xl border border-tone-coral-border bg-tone-coral-soft/75 p-4 dark:border-[#C4553A]/35 dark:bg-[#C4553A]/10 sm:p-5"
                >
                  <span className="inline-flex rounded-full bg-[#C4553A]/12 px-2.5 py-0.5 text-[11px] font-semibold text-tone-coral">
                    不建议这样回
                  </span>
                  <p className="mt-2.5 text-sm font-medium leading-6 text-foreground">
                    “{item.text}”
                  </p>
                  <p className="mt-2 text-xs leading-6 text-muted-foreground">
                    踩坑原因：{item.why}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 4 条高情商示范话术 */}
          <section aria-labelledby="replies-heading">
            <h2 id="replies-heading" className="text-lg font-bold text-foreground sm:text-xl">
              4 条不同风格的高情商示范（可直接复制微调）
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
              按你和对方的关系亲疏与当下目的，挑选最贴近自己平时说话口吻的一条：
            </p>

            <div className="mt-4 space-y-3.5">
              {scenario.recommendedReplies.map((reply, index) => {
                const tone = getStyleTone(reply.style);
                const StyleIcon = tone.icon;
                const isCopied = copiedIndex === index;
                return (
                  <div key={reply.style} className="warm-card p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badgeClass}`}
                        >
                          <StyleIcon className="size-3" />
                          示范 {index + 1} · {reply.style}
                        </span>
                        <span className="text-xs text-muted-foreground">{reply.whenToUse}</span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopy(reply.text, index)}
                        className={`h-8 shrink-0 gap-1 rounded-lg px-2.5 text-xs shadow-none ${
                          isCopied
                            ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                            : "border-border bg-card"
                        }`}
                      >
                        {isCopied ? (
                          <Check className="size-3.5" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {isCopied ? "已复制" : "复制"}
                      </Button>
                    </div>
                    <p className="mt-3 rounded-xl bg-secondary/45 px-3.5 py-3 text-sm leading-7 text-foreground">
                      {reply.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3 个底层沟通原则 */}
          <section aria-labelledby="principles-heading">
            <div className="flex items-center gap-2">
              <Lightbulb className="size-4.5 text-tone-amber" />
              <h2
                id="principles-heading"
                className="text-lg font-bold text-foreground sm:text-xl"
              >
                这类对话的 3 个高情商原则
              </h2>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {scenario.principles.map((principle, idx) => (
                <div key={principle.title} className="warm-card p-4 sm:p-5">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                    {idx + 1}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold leading-6 text-foreground sm:text-base">
                    {principle.title}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-muted-foreground sm:text-sm">
                    {principle.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* FAQ */}
          <section aria-labelledby="faq-heading">
            <h2 id="faq-heading" className="text-lg font-bold text-foreground sm:text-xl">
              常见问题解答
            </h2>
            <div className="mt-4 space-y-3">
              {scenario.faq.map((item) => (
                <div key={item.question} className="warm-card p-4 sm:p-5">
                  <h3 className="text-sm font-semibold text-foreground sm:text-base">
                    {item.question}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-muted-foreground sm:text-sm sm:leading-7">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 核心转化 CTA */}
          <section className="rounded-3xl bg-[#252F73] p-7 text-center text-white sm:p-9">
            <h2 className="text-xl font-bold sm:text-2xl">
              把对方发来的真实消息交给 HighEQ，立刻拿到 5 条贴合语境的回复
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-xs leading-6 text-white/80 sm:text-sm">
              支持文字输入与聊天截图识别，选中合适的一条后还能进入「继续聊」持续推进对话。
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                className="h-11 w-full rounded-xl bg-white px-7 text-sm font-semibold text-[#252F73] hover:bg-[#FAF8F5] sm:w-auto sm:text-base"
                onClick={() => navigate("/app")}
              >
                免费开始生成 <ArrowRight className="ml-1.5 size-4" />
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-11 w-full rounded-xl border-white/25 bg-white/10 px-6 text-sm font-medium text-white hover:bg-white/15 hover:text-white sm:w-auto"
              >
                <a href="/scenarios">
                  <ArrowLeft className="mr-1.5 size-4" />
                  浏览更多聊天场景
                </a>
              </Button>
            </div>
          </section>

          {/* 相关场景内链 */}
          {relatedScenarios.length > 0 && (
            <section aria-labelledby="related-heading">
              <h2 id="related-heading" className="text-base font-bold text-foreground sm:text-lg">
                你可能还会遇到这些聊天场景
              </h2>
              <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
                {relatedScenarios.map((item) => (
                  <a
                    key={item.slug}
                    href={`/scenarios/${item.slug}`}
                    className="warm-card warm-card-hover group flex flex-col justify-between p-4"
                  >
                    <div>
                      <span className="text-[11px] font-medium text-primary">
                        {item.category}
                      </span>
                      <h3 className="mt-1.5 text-sm font-semibold leading-snug text-foreground group-hover:text-primary">
                        {item.title}
                      </h3>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary">
                      查看话术 <ArrowRight className="size-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}
        </article>
      </main>

      <footer className="border-t border-border bg-card py-8 text-center text-xs text-muted-foreground">
        <div className="container mx-auto space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a href="/" className="hover:text-foreground">
              首页
            </a>
            <a href="/high-eq-reply" className="hover:text-foreground">
              高情商回复生成器
            </a>
            <a href="/scenarios" className="hover:text-foreground">
              场景话术库
            </a>
            <a href="/talktype" className="hover:text-foreground">
              TalkType 沟通人格测试
            </a>
          </div>
          <p className="text-muted-foreground/80">© 2026 HighEQ · 高情商回复生成助手</p>
        </div>
      </footer>
    </div>
  );
}
