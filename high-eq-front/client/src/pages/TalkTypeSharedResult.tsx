import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  TALKTYPE_DIMENSIONS,
  TALKTYPE_PERSONALITIES,
  buildTalkTypeSharePayload,
  buildTalkTypeSnapshotReport,
  buildTalkTypeWechatSharePayload,
  getTalkTypeSharedResultShareAction,
  getTalkTypeDimensionScoreInsight,
  isWeChatBrowser,
  type TalkTypeDeepReport,
  type TalkTypeShareReport,
} from "@/data/talktype";
import { guestApi } from "@/lib/api";
import { ArrowRight, Share2 } from "lucide-react";
import { BrandMark } from "@/components/icons/BrandIcons";
import { Spinner } from "@/components/ui/spinner";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";

declare global {
  interface Window {
    wx?: {
      config: (config: {
        debug: boolean;
        appId: string;
        timestamp: number;
        nonceStr: string;
        signature: string;
        jsApiList: string[];
      }) => void;
      ready: (callback: () => void) => void;
      error: (callback: (error: unknown) => void) => void;
      updateAppMessageShareData: (payload: { title: string; desc: string; link: string; imgUrl: string }) => void;
      updateTimelineShareData: (payload: { title: string; link: string; imgUrl: string }) => void;
      onMenuShareAppMessage?: (payload: { title: string; desc: string; link: string; imgUrl: string }) => void;
      onMenuShareTimeline?: (payload: { title: string; link: string; imgUrl: string }) => void;
    };
  }
}

const WECHAT_JS_SDK_URL = "https://res.wx.qq.com/open/js/jweixin-1.6.0.js";
let wechatJsSdkPromise: Promise<void> | null = null;

export default function TalkTypeSharedResult({ shareId }: { shareId: string }) {
  const [, navigate] = useLocation();
  const [report, setReport] = useState<TalkTypeShareReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [sharedDeepReport, setSharedDeepReport] = useState<TalkTypeDeepReport | null>(null);
  const [shareGuideOpen, setShareGuideOpen] = useState(false);
  const [wechatShareReady, setWechatShareReady] = useState(false);

  const isWechatClient = typeof navigator !== "undefined" && isWeChatBrowser(navigator.userAgent);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setFailed(false);

    guestApi
      .getTalkTypeShareReport(shareId)
      .then((response) => {
        if (!ignore) {
          setReport(response.data);
        }
      })
      .catch(() => {
        if (!ignore) {
          setFailed(true);
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [shareId]);

  const title = report ? `TA 的 TalkType 是「${report.personalityName}」` : "TalkType 沟通人格结果";
  const localPersonality = report ? TALKTYPE_PERSONALITIES.find((item) => item.id === report.personalityId) : undefined;
  const fallbackSnapshot = localPersonality
    ? buildTalkTypeSnapshotReport({
      personality: localPersonality,
      secondaryPersonality: null,
      dimensionScores: report?.dimensionScores || localPersonality.center,
      maturityScore: report?.maturityScore || 0,
      communicationCode: report?.communicationCode || "",
      matchDistance: 0,
    })
    : null;
  const snapshotReport = report?.snapshotReport?.identityInsight ? report.snapshotReport : fallbackSnapshot;
  const dimensionScores = report?.dimensionScores && Object.keys(report.dimensionScores).length ? report.dimensionScores : localPersonality?.center;
  const strengths = report?.strengths?.length ? report.strengths : localPersonality?.strengths || report?.tags || [];
  const blindSpots = report?.blindSpots?.length ? report.blindSpots : localPersonality?.blindSpots || [];
  const trainingFocus = report?.trainingFocus?.length ? report.trainingFocus : localPersonality?.trainingFocus || [];
  const relationshipBehavior = report?.relationshipBehavior || localPersonality?.relationshipBehavior;
  const workplaceBehavior = report?.workplaceBehavior || localPersonality?.workplaceBehavior;
  const friendshipBehavior = report?.friendshipBehavior || localPersonality?.friendshipBehavior;
  const shareUrl = `https://www.higheq.top/talktype/result/${shareId}`;
  const sharePayload = report
    ? buildTalkTypeSharePayload({
      personalityName: report.personalityName,
      communicationCode: report.communicationCode,
      url: shareUrl,
      personalityShareText: report.shareText,
    })
    : null;
  const shareImageUrl = report?.imagePath ? new URL(report.imagePath, "https://www.higheq.top").toString() : undefined;

  useEffect(() => {
    if (!report) {
      setSharedDeepReport(null);
      return;
    }

    if (report.deepReport?.hiddenPattern) {
      setSharedDeepReport(report.deepReport);
      return;
    }

    setSharedDeepReport(null);
  }, [report]);

  useEffect(() => {
    if (!report) return;

    const expectedPath = `/talktype/result/${shareId}`;
    if (window.sessionStorage.getItem("talktype-open-share-guide") === expectedPath) {
      window.sessionStorage.removeItem("talktype-open-share-guide");
      setShareGuideOpen(true);
    }
  }, [report, shareId]);

  useEffect(() => {
    if (!report || !shareImageUrl || !isWeChatBrowser(window.navigator.userAgent)) {
      setWechatShareReady(false);
      return;
    }

    let ignore = false;
    setWechatShareReady(false);
    const wechatSharePayload = buildTalkTypeWechatSharePayload({
      personalityName: report.personalityName,
      communicationCode: report.communicationCode,
      url: shareUrl,
      imagePath: shareImageUrl,
      identityInsight: report.identityInsight || report.snapshotReport?.identityInsight?.body,
    });
    const signatureUrl = window.location.href.split("#")[0];

    loadWechatJsSdk()
      .then(() => guestApi.getWechatJsSdkSignature(signatureUrl))
      .then((response) => {
        if (ignore || !window.wx) return;

        window.wx.config({
          debug: false,
          appId: response.data.appId,
          timestamp: response.data.timestamp,
          nonceStr: response.data.nonceStr,
          signature: response.data.signature,
          jsApiList: response.data.jsApiList,
        });
        window.wx.ready(() => {
          if (!window.wx) return;
          window.wx.updateAppMessageShareData(wechatSharePayload);
          window.wx.onMenuShareAppMessage?.(wechatSharePayload);
          window.wx.updateTimelineShareData({
            title: wechatSharePayload.title,
            link: wechatSharePayload.link,
            imgUrl: wechatSharePayload.imgUrl,
          });
          window.wx.onMenuShareTimeline?.({
            title: wechatSharePayload.title,
            link: wechatSharePayload.link,
            imgUrl: wechatSharePayload.imgUrl,
          });
          setWechatShareReady(true);
        });
        window.wx.error((error) => {
          setWechatShareReady(false);
          console.warn("WeChat JS-SDK config failed", error);
        });
      })
      .catch((error) => {
        setWechatShareReady(false);
        console.warn("WeChat JS-SDK share setup failed", error);
      });

    return () => {
      ignore = true;
    };
  }, [report, shareId, shareImageUrl, shareUrl]);

  const handleShareResult = async () => {
    if (!sharePayload) return;

    const action = getTalkTypeSharedResultShareAction({
      canNativeShare: typeof navigator.share === "function",
      userAgent: navigator.userAgent,
    });

    if (action === "native-share") {
      try {
        await navigator.share(sharePayload);
        setShareGuideOpen(false);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }

    setShareGuideOpen(true);
  };

  const copyShareLink = async () => {
    if (!sharePayload) return;

    await navigator.clipboard.writeText(`${sharePayload.text}\n${sharePayload.url}`);
    setShareGuideOpen(false);
  };

  return (
    <div className="min-h-screen warm-canvas text-foreground">
      <SEO
        title={`${title} - TalkType 沟通人格测试`}
        description={report?.identityInsight || "查看朋友分享的 TalkType 沟通人格结果，并测测你自己的沟通人格。"}
        canonicalUrl={shareUrl}
        imageUrl={shareImageUrl}
      />

      <header className="sticky top-0 z-30 border-b border-border/90 bg-card/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <button type="button" onClick={() => navigate("/talktype")} className="flex items-center gap-2.5 text-left">
            <BrandMark className="size-9 shrink-0" />
            <span>
              <span className="block text-sm font-semibold leading-none text-foreground">TalkType</span>
              <span className="mt-1 block text-xs text-muted-foreground">沟通人格测试</span>
            </span>
          </button>
          <Button className="h-9 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92" onClick={() => navigate("/talktype")}>
            我也测测
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10">
        {loading && (
          <section className="warm-card p-10 text-center">
            <Spinner className="mx-auto size-8 text-primary" />
            <p className="mt-4 text-sm text-muted-foreground">正在打开这份 TalkType 结果...</p>
          </section>
        )}

        {!loading && failed && (
          <section className="warm-card p-10 text-center">
            <h1 className="text-2xl font-semibold text-foreground">这份分享结果暂时无法查看</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">可能是链接已失效，或者网络暂时不可用。你可以先测测自己的 TalkType。</p>
            <Button className="mt-6 rounded-xl bg-primary px-6 text-primary-foreground hover:bg-primary/92" onClick={() => navigate("/talktype")}>
              开始测试
            </Button>
          </section>
        )}

        {!loading && report && (
          <section className="grid gap-6 lg:grid-cols-[410px_1fr] lg:items-start">
            <div className="warm-card overflow-hidden">
              <div
                className="p-5 sm:p-6"
                style={{
                  background: `linear-gradient(135deg, ${report.primaryColor}, ${report.secondaryColor})`,
                }}
              >
                <div className="rounded-2xl bg-card/88 p-5 backdrop-blur">
                  <p className="text-xs font-medium text-muted-foreground">TA 的 TalkType 是</p>
                  <h1 className="mt-1.5 text-3xl font-bold text-foreground sm:text-4xl">{report.personalityName}</h1>
                  <p className="mt-2.5 text-sm leading-6 text-foreground/80">{report.tagline}</p>
                  {report.imagePath && (
                    <div className="mt-6 overflow-hidden rounded-2xl bg-card/60">
                      <img src={report.imagePath} alt={`${report.personalityName}人格插画`} className="aspect-square w-full object-cover object-top" />
                    </div>
                  )}
                  <p className="mt-4 rounded-xl bg-card/85 px-4 py-3 text-sm leading-6 text-foreground/85">{report.shareText}</p>
                </div>
              </div>
            </div>

            <div className="warm-card p-5 md:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 md:flex-row md:items-start">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">沟通代码</p>
                  <h2 className="mt-1.5 text-3xl font-bold tracking-tight text-foreground">{report.communicationCode}</h2>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{report.summary}</p>
                </div>
                {typeof report.maturityScore === "number" && (
                  <div className="min-w-22 shrink-0 rounded-xl bg-primary px-5 py-3.5 text-center text-primary-foreground shadow-sm shadow-primary/20">
                    <p className="whitespace-nowrap text-xs text-primary-foreground/75">成熟度</p>
                    <p className="mt-1 text-3xl font-bold">{report.maturityScore}</p>
                  </div>
                )}
              </div>

              {snapshotReport && <SharedSnapshotReportCards report={snapshotReport} />}

              {dimensionScores && (
                <div className="mt-6 grid gap-4">
                  {TALKTYPE_DIMENSIONS.map((dimension) => {
                    const score = dimensionScores[dimension.key];

                    return (
                      <div key={dimension.key}>
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-sm font-semibold text-foreground">
                            {dimension.key} {dimension.name}
                          </span>
                          <span className="text-sm font-medium text-muted-foreground">{score}</span>
                        </div>
                        <Progress
                          value={score}
                          className="h-2 bg-secondary [&_[data-slot=progress-indicator]]:bg-primary"
                        />
                        <p className="mt-1.5 text-xs leading-6 text-muted-foreground sm:text-sm">
                          {getTalkTypeDimensionScoreInsight(dimension.key, score)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {sharedDeepReport && <SharedDeepReportSection report={sharedDeepReport} />}

              {(relationshipBehavior || workplaceBehavior || friendshipBehavior) && (
                <div className="mt-8 grid gap-4 md:grid-cols-3">
                  {relationshipBehavior && <SharedBehaviorCard title="亲密关系里的 TA" body={relationshipBehavior} />}
                  {workplaceBehavior && <SharedBehaviorCard title="职场沟通里的 TA" body={workplaceBehavior} />}
                  {friendshipBehavior && <SharedBehaviorCard title="朋友眼中的 TA" body={friendshipBehavior} />}
                </div>
              )}

              <div className="mt-8 grid gap-4 md:grid-cols-3">
                <SharedResultList title="优势" items={strengths} />
                <SharedResultList title="盲区" items={blindSpots} />
                <SharedResultList title="训练方向" items={trainingFocus} />
              </div>

              <div className="mt-8 rounded-2xl border border-border bg-secondary/45 p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-semibold text-foreground">你会是哪种沟通人格？</p>
                  <Button variant="outline" className="w-fit rounded-xl border-border bg-card text-foreground shadow-none hover:bg-secondary" onClick={handleShareResult}>
                    <Share2 className="mr-1.5 h-4 w-4" />
                    分享这份结果
                  </Button>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  用 24 道真实聊天场景测出你的 TalkType，看看你在关系里最自然的表达方式。
                </p>
                <Button className="mt-5 rounded-xl bg-primary px-6 text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92" onClick={() => navigate("/talktype")}>
                  我也测测 TalkType <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            </div>
          </section>
        )}

      </main>

      <Dialog open={shareGuideOpen} onOpenChange={setShareGuideOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl border-border p-5">
          <DialogHeader>
            <DialogTitle>分享这份结果</DialogTitle>
            <DialogDescription>
              {isWechatClient ? "请点微信右上角菜单，选择“发送给朋友”或“分享到朋友圈”。" : "当前浏览器不支持直接分享时，可以先复制链接发给朋友。"}
            </DialogDescription>
          </DialogHeader>
          {sharePayload && (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-secondary/45 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo">
                    <Share2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {isWechatClient ? (wechatShareReady ? "微信卡片已准备好" : "正在准备微信卡片") : "复制链接备用"}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {isWechatClient
                        ? (wechatShareReady ? "现在从右上角分享，会以卡片形式发出去。" : "如果稍等后仍没有变好，可以先复制链接备用。")
                        : "系统分享不可用时，复制链接也能打开完整结果页。"}
                    </p>
                  </div>
                </div>
              </div>
              <Button variant="outline" className="w-full rounded-xl border-border bg-card shadow-none" onClick={copyShareLink}>
                复制链接备用
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function loadWechatJsSdk(): Promise<void> {
  if (window.wx) {
    return Promise.resolve();
  }
  if (wechatJsSdkPromise) {
    return wechatJsSdkPromise;
  }

  wechatJsSdkPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${WECHAT_JS_SDK_URL}"]`);
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener("error", () => reject(new Error("WeChat JS-SDK load failed")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = WECHAT_JS_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("WeChat JS-SDK load failed"));
    document.head.appendChild(script);
  });

  return wechatJsSdkPromise;
}

function SharedSnapshotReportCards({ report }: { report: NonNullable<TalkTypeShareReport["snapshotReport"]> }) {
  return (
    <section className="mt-6 grid gap-4 md:grid-cols-3">
      {[report.identityInsight, report.externalImpression, report.blindSpotInsight].map((item) => (
        <article key={item.title} className="rounded-2xl border border-border bg-secondary/35 p-4">
          <h4 className="text-sm font-semibold text-foreground sm:text-base">{item.title}</h4>
          {"tags" in item && Array.isArray(item.tags) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {item.tags.map((tag: string) => (
                <span key={tag} className="rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-2.5 py-0.5 text-xs font-medium text-tone-indigo">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <p className="mt-2.5 text-sm leading-7 text-muted-foreground">{item.body}</p>
        </article>
      ))}
    </section>
  );
}

function SharedDeepReportSection({ report }: { report: TalkTypeDeepReport }) {
  const relationshipLabels = {
    relationship: "亲密关系里的 TA",
    workplace: "职场沟通里的 TA",
    friendship: "朋友眼中的 TA",
  };

  return (
    <section className="mt-8 rounded-2xl border border-tone-amber-border bg-tone-amber-soft/45 p-5 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-tone-amber-border bg-card px-3 py-1 text-xs font-medium text-tone-amber">
            <span className="size-1.5 rounded-full bg-[#D96B4F]" />
            AI 深度报告
          </div>
          <h3 className="mt-3 text-xl font-semibold text-foreground sm:text-2xl">为什么 TA 会这样沟通？</h3>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
            把 TA 的四维分数和人格画像翻译成更生活化的解读，看看哪些沟通习惯正在影响 TA 的关系体验。
          </p>
        </div>
        <span className="w-fit whitespace-nowrap rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
          解读完成
        </span>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <article className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-tone-amber">AI 读到的隐藏模式</p>
          <p className="mt-3 text-sm leading-7 text-foreground/85">{report.hiddenPattern}</p>
          <div className="mt-5 rounded-xl bg-tone-amber-soft/70 p-4">
            <p className="text-sm font-semibold text-foreground">TA 真正需要的</p>
            <p className="mt-1.5 text-sm leading-7 text-foreground/85">{report.innerNeed}</p>
          </div>
        </article>

        <article className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-primary">最容易戳中 TA 的三句话</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {report.triggerPhrases.slice(0, 3).map((phrase) => (
              <span key={phrase} className="rounded-full border border-tone-indigo-border bg-tone-indigo-soft px-3 py-1.5 text-xs font-medium text-tone-indigo">
                {phrase}
              </span>
            ))}
          </div>
          <div className="mt-5 rounded-xl bg-secondary/60 p-4">
            <p className="text-sm font-semibold text-foreground">别人可能误解 TA 的地方</p>
            <p className="mt-1.5 text-sm leading-7 text-foreground/85">{report.misreadByOthers}</p>
          </div>
        </article>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {Object.entries(report.relationshipNotes).map(([key, value]) => (
          <article key={key} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm font-semibold text-foreground">{relationshipLabels[key as keyof typeof relationshipLabels]}</p>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">{value}</p>
          </article>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <article className="rounded-2xl border border-tone-coral-border bg-card p-5">
          <p className="text-sm font-semibold text-tone-coral">一句专属提醒</p>
          <p className="mt-3 text-sm leading-7 text-foreground/85">{report.growthSuggestion}</p>
        </article>
        <article className="rounded-2xl border border-tone-sage-border bg-card p-5">
          <p className="text-sm font-semibold text-tone-sage">接下来可以练什么</p>
          <ul className="mt-3 space-y-2 text-sm leading-6 text-foreground/85">
            {report.practicePrompts.slice(0, 3).map((prompt) => (
              <li key={prompt}>· {prompt}</li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}

function SharedBehaviorCard({ title, body }: { title: string; body: string }) {
  return (
    <article className="rounded-2xl border border-border bg-secondary/35 p-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">{body}</p>
    </article>
  );
}

function SharedResultList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-border/80 bg-secondary/40 p-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
        {items.map((item) => (
          <li key={item}>· {item}</li>
        ))}
      </ul>
    </div>
  );
}
