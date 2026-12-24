import React, { useMemo, useState } from "react";
import { Sparkles, X } from "lucide-react";

interface ThemePhonePreviewProps {
  theme: Record<string, any> | null;
  categoryLabel?: string;
  scrollHeight?: number;
}

const SAMPLE_AMOUNTS = ["628.40", "412.00", "540.20", "286.00", "195.50", "320.00"];

function hexToRgba(hex: string | undefined, alpha: number): string {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return "";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isDarkHex(hex: string | undefined): boolean {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 145;
}

function isGifUrl(url: unknown): boolean {
  if (typeof url !== "string") return false;
  return /\.gif(\?.*)?$/i.test(url.trim());
}

function periodLabel(p: unknown): string {
  if (p === "day") return "今日";
  if (p === "week") return "本周";
  if (p === "year") return "今年";
  return "本月";
}

function spanGridClass(span: string | undefined): string {
  switch (span) {
    case "span-3":
      return "col-span-3 row-span-1";
    case "span-4":
      return "col-span-4 row-span-1";
    case "span-6":
      return "col-span-6 row-span-1";
    case "span-6x2":
      return "col-span-6 row-span-2";
    case "span-12":
      return "col-span-12 row-span-1";
    case "span-12x2":
      return "col-span-12 row-span-2";
    default:
      return "col-span-6 row-span-1";
  }
}

export const ThemePhonePreview: React.FC<ThemePhonePreviewProps> = ({
  theme,
  categoryLabel,
  scrollHeight = 368,
}) => {
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const computed = useMemo(() => {
    if (!theme || typeof theme !== "object") return null;

    const bgColor =
      typeof theme.bgColor === "string" && /^#[0-9a-fA-F]{6}$/.test(theme.bgColor)
        ? theme.bgColor
        : theme.isDark
          ? "#141D26"
          : "#FFF5F8";
    const accent =
      typeof theme.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(theme.accentColor)
        ? theme.accentColor
        : "#FF5C93";
    const isDark = Boolean(theme.isDark) || isDarkHex(bgColor);
    const bgMode = theme.bgMode === "solid" ? "solid" : "soft-gradient";
    const bgStyle =
      bgMode === "solid"
        ? bgColor
        : isDark
          ? `linear-gradient(180deg, ${bgColor} 0%, ${hexToRgba(accent, 0.16) || bgColor} 45%, ${bgColor} 100%)`
          : `linear-gradient(180deg, ${bgColor} 0%, #FFFFFF 60%, ${bgColor} 100%)`;

    const textMain = isDark ? "#F8FAFC" : "#1E293B";
    const textMuted = isDark ? "rgba(248, 250, 252, 0.72)" : "rgba(30, 41, 59, 0.62)";

    const fabAnim = typeof theme.fabAnimUrl === "string" ? theme.fabAnimUrl.trim() : "";
    const fabStatic = typeof theme.fabUrl === "string" ? theme.fabUrl.trim() : "";
    const fabSrc = fabAnim || fabStatic;
    const fabFit = theme.fabImageFit || "sticker";

    const quickIcons = (theme.quickMenuIcons && typeof theme.quickMenuIcons === "object"
      ? theme.quickMenuIcons
      : {}) as Record<string, string>;

    const rawCards = Array.isArray(theme.cards) ? theme.cards : [];
    const cards = rawCards.map((card: any, idx: number) => {
      const bgImg = typeof card?.bgImage === "string" ? card.bgImage.trim() : "";
      const cardBg =
        typeof card?.bgColor === "string" && /^#[0-9a-fA-F]{6}$/.test(card.bgColor)
          ? card.bgColor
          : isDark
            ? "#1A2532"
            : "#FFFFFF";
      const cardText =
        typeof card?.textColor === "string" && /^#[0-9a-fA-F]{6}$/.test(card.textColor)
          ? card.textColor
          : textMain;
      const isDarkCard = isDarkHex(cardBg) || isDark;
      const maskVal = Math.max(0, Math.min(75, Number(card?.bgMask || 0)));
      const maskRgba =
        maskVal > 0
          ? hexToRgba(cardBg, maskVal / 100) ||
            (isDark ? `rgba(15,23,42,${maskVal / 100})` : `rgba(255,255,255,${maskVal / 100})`)
          : "";

      const fit = card?.bgFit === "sticker" ? "sticker" : "cover";
      const posX = Number.isFinite(Number(card?.bgPosX)) ? Number(card.bgPosX) : 50;
      const posY = Number.isFinite(Number(card?.bgPosY)) ? Number(card.bgPosY) : 50;
      const scale = Number.isFinite(Number(card?.bgScale)) ? Number(card.bgScale) / 100 : 1;
      const imgOpacity = Number.isFinite(Number(card?.bgImageOpacity))
        ? Math.max(0, Math.min(100, Number(card.bgImageOpacity))) / 100
        : 1;

      let cardTitle = "饮食";
      let cardSubShort = "月";
      if (card?.type === "category") {
        cardTitle = card?.cfg?.categoryName || "饮食";
        cardSubShort =
          card?.cfg?.period === "year" ? "年" : card?.cfg?.period === "all" ? "累" : "月";
      } else if (card?.type === "period") {
        cardTitle = periodLabel(card?.cfg?.period);
        cardSubShort = "收支";
      }

      const slogan =
        card?.cfg?.slogan ||
        (Array.isArray(card?.cfg?.slides) && card.cfg.slides[0]?.slogan) ||
        "";

      return {
        uid: card?.uid || `c_${idx}`,
        type: card?.type || "category",
        span: card?.span || "span-6",
        isCompact:
          card?.span === "span-3" || card?.span === "span-4" || card?.span === "span-6",
        bgImg,
        isGif: isGifUrl(bgImg),
        fit,
        posX,
        posY,
        scale,
        imgOpacity,
        cardBg,
        cardText,
        isDarkCard,
        maskRgba,
        textAlign: card?.textAlign || "left",
        textVAlign: card?.textVAlign || "",
        textBgMode: card?.textBgMode || "none",
        cardTitle,
        cardSubShort,
        slogan,
        wishMaskStyle: card?.cfg?.maskStyle === "frost" ? "frost" : "gray",
        countdownTitle: card?.cfg?.label || card?.cfg?.title || "坚持记账",
        sampleAmount: SAMPLE_AMOUNTS[idx % SAMPLE_AMOUNTS.length],
      };
    });

    const hasGif = isGifUrl(fabSrc) || cards.some((c) => c.isGif);

    return {
      bgColor,
      bgStyle,
      accent,
      isDark,
      textMain,
      textMuted,
      fabSrc,
      fabFit,
      quickIcons,
      cards,
      hasGif,
      badge: typeof theme.badge === "string" ? theme.badge : "",
      name: typeof theme.name === "string" ? theme.name : "主题预览",
    };
  }, [theme]);

  if (!computed) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/20 p-6 text-center text-xs text-muted-foreground">
        <Sparkles className="mb-2 size-5 text-primary/60" />
        <p>填入有效 JSON 后，将在此实时模拟小程序首页装扮效果</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {/* 模拟真实手机边框（276px 宽，等比还原小程序首页 12 列 Bento 布局） */}
      <div
        className="relative w-full max-w-[284px] overflow-hidden rounded-[28px] border-2 shadow-xl transition-colors"
        style={{
          background: computed.bgStyle,
          color: computed.textMain,
          borderColor: computed.isDark
            ? "rgba(255, 255, 255, 0.18)"
            : "rgba(15, 23, 42, 0.12)",
        }}
      >
        {/* 顶部迷你状态栏 + 灵动岛 */}
        <div className="flex items-center justify-between px-3.5 pb-1 pt-2">
          <span className="text-[10px] font-extrabold tracking-wide">9:41</span>
          <div className="h-3.5 w-16 rounded-full bg-slate-900/85" />
          <div className="flex items-center gap-1">
            {computed.hasGif && (
              <span className="rounded-full bg-pink-500/90 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
                动图
              </span>
            )}
            {(categoryLabel || computed.badge) && (
              <span className="max-w-[56px] truncate rounded-full bg-slate-900/45 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
                {computed.badge || categoryLabel}
              </span>
            )}
          </div>
        </div>

        {/* 迷你首页顶栏 */}
        <div className="flex items-center justify-between gap-2 px-3 pb-1.5 pt-1">
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow-xs"
            style={{
              background: computed.isDark
                ? "rgba(255, 255, 255, 0.14)"
                : "rgba(255, 255, 255, 0.85)",
              color: computed.textMain,
            }}
          >
            2026年12月 ▾
          </span>
          <span
            className="truncate text-[10px] font-bold opacity-80"
            title={computed.name}
          >
            {computed.name}
          </span>
        </div>

        {/* 可滚动的 12 列首页装扮网格 */}
        <div
          className="overflow-y-auto overscroll-contain px-2.5 pb-14 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ height: `${scrollHeight}px` }}
        >
          <div className="grid auto-rows-[68px] grid-flow-dense grid-cols-12 gap-1.5">
            {computed.cards.map((card) => {
              const chipBg = card.isDarkCard
                ? "rgba(255,255,255,0.18)"
                : "rgba(255,255,255,0.75)";
              const softBg = card.isDarkCard
                ? "rgba(255,255,255,0.10)"
                : "rgba(15,23,42,0.04)";

              const alignCls =
                card.type === "poster"
                  ? card.textAlign === "center"
                    ? "items-center text-center"
                    : card.textAlign === "right"
                      ? "items-end text-right"
                      : "items-start text-left"
                  : "";
              const vAlignCls =
                card.type === "poster"
                  ? card.textVAlign === "top"
                    ? "justify-start"
                    : card.textVAlign === "bottom"
                      ? "justify-end"
                      : "justify-center"
                  : "justify-between";

              return (
                <div
                  key={card.uid}
                  className={`relative overflow-hidden rounded-[12px] border shadow-xs ${spanGridClass(card.span)}`}
                  style={{
                    backgroundColor: card.cardBg,
                    color: card.cardText,
                    borderColor: card.isDarkCard
                      ? "rgba(255,255,255,0.14)"
                      : "rgba(15,23,42,0.06)",
                  }}
                >
                  {/* 背景图（支持动态 GIF 与焦点缩放） */}
                  {card.bgImg && (
                    <img
                      src={card.bgImg}
                      alt={card.type}
                      className={`pointer-events-none absolute inset-0 h-full w-full ${
                        card.fit === "sticker" ? "object-contain p-1.5" : "object-cover"
                      }`}
                      style={{
                        objectPosition: `${card.posX}% ${card.posY}%`,
                        transform: card.scale !== 1 ? `scale(${card.scale})` : undefined,
                        opacity: card.imgOpacity,
                      }}
                    />
                  )}
                  {card.bgImg && card.maskRgba && card.type !== "wish" && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{ background: card.maskRgba }}
                    />
                  )}
                  {card.type === "wish" && (
                    <>
                      <div
                        className="pointer-events-none absolute inset-y-0 right-0"
                        style={{
                          left: "62%",
                          background:
                            card.wishMaskStyle === "frost"
                              ? "rgba(255,255,255,0.22)"
                              : "rgba(24,28,36,0.48)",
                          backdropFilter:
                            card.wishMaskStyle === "frost" ? "blur(6px)" : undefined,
                        }}
                      />
                      <div
                        className="pointer-events-none absolute inset-y-0 w-[1px]"
                        style={{ left: "62%", background: "rgba(255,255,255,0.85)" }}
                      />
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            "linear-gradient(180deg, rgba(15,23,42,0.08) 0%, rgba(15,23,42,0) 35%, rgba(15,23,42,0.46) 100%)",
                        }}
                      />
                    </>
                  )}

                  {/* 卡片内文 */}
                  <div
                    className={`relative z-10 flex h-full w-full flex-col p-2 ${alignCls} ${vAlignCls}`}
                  >
                    {card.type === "summary" ? (
                      <>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[9px] font-bold opacity-90">
                            12月 · 支出
                          </span>
                          <span
                            className="shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold leading-none"
                            style={{ background: chipBg }}
                          >
                            全部账本
                          </span>
                        </div>
                        <div className="text-[16px] font-black leading-none tabular-nums">
                          2680.50
                        </div>
                        <div className="flex items-center gap-2 text-[8px] font-semibold opacity-85 tabular-nums">
                          <span>收入 8500.00</span>
                          <span>结余 5819.50</span>
                        </div>
                      </>
                    ) : card.type === "budget" ? (
                      <>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[9px] font-bold opacity-90">
                            本月预算
                          </span>
                          <span
                            className="shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold leading-none"
                            style={{ background: chipBg }}
                          >
                            ¥5,000
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex size-10 shrink-0 items-center justify-center rounded-full border-[4px] text-[9px] font-extrabold tabular-nums"
                            style={{ borderColor: computed.accent }}
                          >
                            54%
                          </div>
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] font-black leading-tight tabular-nums">
                                2680.50
                              </div>
                              <div className="text-[8px] opacity-70">已消费</div>
                            </div>
                            <div className="h-5 w-px bg-current opacity-15" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-black leading-tight tabular-nums">
                                2319.50
                              </div>
                              <div className="text-[8px] opacity-70">剩余额度</div>
                            </div>
                          </div>
                        </div>
                        {card.span === "span-12x2" && (
                          <div
                            className="w-[68%] space-y-0.5 rounded-md px-2 py-1 text-[8px]"
                            style={{ background: softBg }}
                          >
                            <div className="flex items-center justify-between">
                              <span className="opacity-75">本月日均消费</span>
                              <span className="font-extrabold tabular-nums">121.84</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="opacity-75">剩余每日可消费</span>
                              <span className="font-extrabold tabular-nums">257.72</span>
                            </div>
                          </div>
                        )}
                      </>
                    ) : card.type === "recent" ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] font-bold opacity-90">近期账单</span>
                          <span className="text-[8px] opacity-70">全部 ›</span>
                        </div>
                        <div className="space-y-1">
                          {[
                            ["拿铁咖啡", "-28.00"],
                            ["晚餐面馆", "-56.00"],
                            ["超市采购", "-89.50"],
                          ].map(([title, amt]) => (
                            <div
                              key={title}
                              className="flex items-center justify-between rounded-md px-2 py-1 text-[9px] font-bold"
                              style={{ background: softBg }}
                            >
                              <span className="truncate">{title}</span>
                              <span className="shrink-0 tabular-nums">{amt}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : card.type === "poster" ? (
                      card.slogan ? (
                        <span
                          className={`text-[11px] font-extrabold leading-snug drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] ${
                            card.textBgMode && card.textBgMode !== "none"
                              ? "rounded-full bg-black/35 px-2.5 py-0.5 backdrop-blur-xs"
                              : ""
                          }`}
                        >
                          {card.slogan}
                        </span>
                      ) : null
                    ) : card.type === "wish" ? (
                      <div className="flex h-full flex-col justify-between text-white">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[10px] font-extrabold drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]">
                            云南旅行心愿
                          </span>
                          <span className="shrink-0 rounded-full border border-white/30 bg-slate-900/45 px-1.5 py-0.5 text-[8px] font-extrabold leading-none">
                            62%
                          </span>
                        </div>
                        <div className="flex items-end justify-between gap-1">
                          <span className="truncate text-[10px] font-extrabold tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]">
                            ¥3,100 <span className="text-[8px] font-semibold opacity-85">/ ¥5,000</span>
                          </span>
                          {!card.isCompact && (
                            <span className="shrink-0 rounded-full border border-white/35 bg-white/20 px-1.5 py-0.5 text-[8px] font-bold leading-none">
                              + 攒一笔
                            </span>
                          )}
                        </div>
                      </div>
                    ) : card.type === "wallet" ? (
                      <>
                        <span className="text-[9px] font-bold opacity-90">荷包</span>
                        <div className="text-[12px] font-black tabular-nums">¥3,200</div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-400/25">
                          <div
                            className="h-full w-[64%] rounded-full"
                            style={{ background: computed.accent }}
                          />
                        </div>
                      </>
                    ) : card.type === "countdown" ? (
                      <>
                        <span className="truncate text-[9px] font-bold opacity-90">
                          {card.countdownTitle}
                        </span>
                        <div className="text-[12px] font-black tabular-nums">128 天</div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-0.5">
                          <span className="truncate text-[9px] font-bold opacity-95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                            {card.cardTitle}
                          </span>
                          <span className="shrink-0 text-[8px] opacity-75">
                            ({card.cardSubShort})
                          </span>
                        </div>
                        <div className="text-[12px] font-black leading-none tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                          {card.sampleAmount}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 点击悬浮记账钮弹出的快捷菜单预览（展示 quickMenuIcons 4 图标） */}
        {quickMenuOpen && (
          <div
            className="absolute inset-0 z-20 flex flex-col justify-end bg-black/45 p-3 backdrop-blur-[1px]"
            onClick={() => setQuickMenuOpen(false)}
          >
            <div
              className="mb-10 space-y-2.5 rounded-2xl border border-white/15 p-3 shadow-2xl"
              style={{
                background: computed.isDark
                  ? "rgba(15, 23, 42, 0.94)"
                  : "rgba(255, 255, 255, 0.96)",
                color: computed.textMain,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold opacity-80">快捷记账弹窗预览</span>
                <button
                  type="button"
                  onClick={() => setQuickMenuOpen(false)}
                  className="rounded-full p-0.5 opacity-70 hover:opacity-100"
                >
                  <X className="size-3" />
                </button>
              </div>
              <div
                className="flex items-center gap-2 rounded-xl px-2.5 py-2"
                style={{
                  background: computed.isDark
                    ? "rgba(255,255,255,0.08)"
                    : "rgba(15,23,42,0.04)",
                }}
              >
                {computed.quickIcons.voice || computed.fabSrc ? (
                  <img
                    src={computed.quickIcons.voice || computed.fabSrc}
                    alt="语音快记"
                    className="size-8 shrink-0 rounded-lg object-contain"
                  />
                ) : (
                  <div
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                    style={{ background: computed.accent }}
                  >
                    🎤
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold">按住说一句 · 语音快记</div>
                  <div className="text-[9px] opacity-70">AI 自动拆解金额与分类</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { key: "text", label: "AI 一句话" },
                  { key: "manual", label: "手动明细" },
                  { key: "template", label: "快捷模板" },
                ].map((item) => {
                  const iconUrl = computed.quickIcons[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex flex-col items-center gap-1 rounded-xl p-1.5 text-center"
                      style={{
                        background: computed.isDark
                          ? "rgba(255,255,255,0.07)"
                          : "rgba(15,23,42,0.035)",
                      }}
                    >
                      <div className="size-9 overflow-hidden rounded-lg bg-secondary/40">
                        {iconUrl ? (
                          <img
                            src={iconUrl}
                            alt={item.label}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] opacity-50">
                            •
                          </div>
                        )}
                      </div>
                      <span className="text-[9px] font-bold">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 悬浮灵动记账按钮（支持点击弹出快捷记账 4 图标预览） */}
        <button
          type="button"
          onClick={() => setQuickMenuOpen((v) => !v)}
          title="点击预览悬浮记账弹窗图标"
          className="absolute bottom-11 right-2.5 z-10 flex size-12 items-center justify-center transition-transform hover:scale-105 active:scale-95"
        >
          {computed.fabSrc ? (
            <img
              src={computed.fabSrc}
              alt="记账悬浮钮"
              className={`h-full w-full drop-shadow-md ${
                computed.fabFit === "cover" || computed.fabFit === "circle"
                  ? "rounded-full object-cover"
                  : "object-contain"
              }`}
            />
          ) : (
            <span
              className="flex size-10 items-center justify-center rounded-full text-lg font-bold text-white shadow-md"
              style={{ background: computed.accent }}
            >
              +
            </span>
          )}
        </button>

        {/* 底部迷你 TabBar */}
        <div
          className="grid grid-cols-4 border-t px-2 py-1.5 text-center text-[9px] font-bold backdrop-blur-xs"
          style={{
            background: computed.isDark
              ? "rgba(15, 23, 42, 0.88)"
              : "rgba(255, 255, 255, 0.92)",
            color: computed.textMuted,
            borderTopColor: computed.isDark
              ? "rgba(255, 255, 255, 0.1)"
              : "rgba(15, 23, 42, 0.07)",
          }}
        >
          {[
            { label: "首页", active: true },
            { label: "记账簿", active: false },
            { label: "统计", active: false },
            { label: "我的", active: false },
          ].map((tab) => (
            <div
              key={tab.label}
              className="flex flex-col items-center gap-0.5"
              style={tab.active ? { color: computed.accent } : undefined}
            >
              <span
                className="size-1.5 rounded-full"
                style={{
                  background: tab.active ? computed.accent : "currentColor",
                  opacity: tab.active ? 1 : 0.35,
                }}
              />
              <span>{tab.label}</span>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-muted-foreground">
        手机内可上下滑动浏览 · 点击右下角记账钮可预览弹窗图标
      </p>
    </div>
  );
};
