import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, MessageSquareText } from "lucide-react";
import SEO from "@/components/SEO";
import ContactSidebar from "@/components/ContactSidebar";
import { Button } from "@/components/ui/button";
import { BrandMark, IconCompose } from "@/components/icons/BrandIcons";
import { SCENARIO_GUIDES } from "@/data/scenarios";

const CATEGORIES = [
  "全部",
  ...Array.from(new Set(SCENARIO_GUIDES.map((item) => item.category))),
];

export default function ScenariosIndex() {
  const [, navigate] = useLocation();
  const [activeCategory, setActiveCategory] = useState("全部");

  const canonicalUrl = "https://www.higheq.top/scenarios";
  const visibleScenarios =
    activeCategory === "全部"
      ? SCENARIO_GUIDES
      : SCENARIO_GUIDES.filter((item) => item.category === activeCategory);

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "高情商回复场景话术库",
      url: canonicalUrl,
      description:
        "覆盖职场拒绝、领导夸奖、客户催进度、暧昧冷场、相亲破冰、吵架道歉、安慰朋友和亲戚催婚等 8 大高频聊天场景的高情商回复示范与避坑指南。",
      hasPart: SCENARIO_GUIDES.map((item) => ({
        "@type": "Article",
        headline: item.title,
        url: `https://www.higheq.top/scenarios/${item.slug}`,
      })),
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
          item: canonicalUrl,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen warm-canvas text-foreground">
      <SEO
        title="高情商回复场景话术库 - 职场、恋爱、相亲、亲戚聊天示范 | HighEQ"
        description="精选 8 大高频难回聊天场景：拒绝同事甩锅、领导夸奖回复、客户压价催进度、暧昧冷场接话、相亲破冰、吵架道歉、安慰朋友和应对亲戚催婚，提供可直接复制的高情商示范。"
        keywords="高情商回复话术,高情商聊天场景,职场高情商回复,恋爱聊天回复,相亲回复话术,亲戚催婚回复,怎么高情商回消息,HighEQ"
        canonicalUrl={canonicalUrl}
        structuredData={structuredData}
      />
      <ContactSidebar />

      <header className="sticky top-0 z-40 border-b border-border/90 bg-card/88 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="container mx-auto flex h-14 sm:h-16 items-center justify-between gap-3">
          <a href="/" className="flex shrink-0 items-center gap-2.5" aria-label="HighEQ 首页">
            <BrandMark className="size-9" />
            <span className="text-lg font-bold tracking-tight text-foreground">HighEQ</span>
          </a>
          <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="主导航">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground sm:inline-flex"
            >
              <a href="/high-eq-reply">回复生成器</a>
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
              className="h-9 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
              onClick={() => navigate("/app")}
            >
              免费生成回复
            </Button>
          </nav>
        </div>
      </header>

      <main>
        <section className="py-12 md:py-16">
          <div className="container mx-auto max-w-5xl">
            <nav aria-label="面包屑导航" className="mb-4 flex items-center gap-1.5 text-xs text-muted-foreground">
              <a href="/" className="hover:text-foreground">
                首页
              </a>
              <span>/</span>
              <span className="text-foreground">高情商回复场景库</span>
            </nav>

            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
              <MessageSquareText className="size-3.5 text-primary" />
              8 大高频难回场景 · 避坑对比 + 可直接复制话术
            </div>

            <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl md:text-5xl">
              高情商回复场景话术库
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">
              整理职场、客户、恋爱、相亲、朋友和亲戚中最容易卡壳的真实聊天对话。每个场景都提供常见踩坑回复、4 条不同风格示范和沟通底层原则，也可以直接用 HighEQ 针对你的原话定制生成。
            </p>

            {/* 分类筛选 */}
            <div className="mt-6 flex flex-nowrap gap-2 overflow-x-auto no-scrollbar pb-1 sm:mt-7 sm:flex-wrap sm:pb-0">
              {CATEGORIES.map((category) => {
                const active = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategory(category)}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.98] sm:text-sm ${
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-xs"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* 场景卡片网格 */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
              {visibleScenarios.map((scenario) => (
                <a
                  key={scenario.slug}
                  href={`/scenarios/${scenario.slug}`}
                  className="warm-card warm-card-hover group flex flex-col justify-between p-5 sm:p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2.5 py-0.5 text-xs font-medium text-tone-indigo">
                        {scenario.category}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {scenario.recommendedReplies.length} 条风格示范
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-bold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-xl">
                      {scenario.title}
                    </h2>

                    <div className="mt-3 rounded-xl border border-border/80 bg-secondary/45 px-3.5 py-2.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {scenario.senderRole}发来：
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-foreground/90 sm:text-sm">
                        “{scenario.incomingMessage}”
                      </p>
                    </div>

                    <p className="mt-3 text-xs leading-6 text-muted-foreground sm:text-sm">
                      {scenario.intro}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3.5 text-xs font-medium text-primary sm:text-sm">
                    <span>查看避坑对比与 4 条回复话术</span>
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </a>
              ))}
            </div>

            {/* 底部 CTA */}
            <div className="mt-12 rounded-3xl bg-[#252F73] p-7 text-center text-white sm:p-10">
              <h2 className="text-xl font-bold sm:text-2xl md:text-3xl">
                你的具体对话更复杂？交给 HighEQ 按上下文定制生成
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-xs leading-6 text-white/80 sm:text-sm sm:leading-7">
                支持直接粘贴聊天文字或上传微信截图，AI 会结合你们的关系和你的真实想法，几秒给出 5 条不套路的高情商候选回复。
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  size="lg"
                  className="h-11 w-full rounded-xl bg-white px-7 text-sm font-semibold text-[#252F73] hover:bg-[#FAF8F5] sm:w-auto sm:text-base"
                  onClick={() => navigate("/app")}
                >
                  <IconCompose className="mr-2 size-4.5" />
                  免费生成我的专属回复
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-11 w-full rounded-xl border-white/25 bg-white/10 px-6 text-sm font-medium text-white hover:bg-white/15 hover:text-white sm:w-auto"
                >
                  <a href="/talktype">顺便测测沟通人格</a>
                </Button>
              </div>
            </div>
          </div>
        </section>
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
