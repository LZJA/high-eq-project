import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  X,
  Check,
  RotateCcw,
  Sparkles,
  Loader2,
  ChevronDown,
  ShieldCheck,
  SlidersHorizontal,
  LayoutGrid,
  ShieldAlert,
  ArrowRight,
  Plus,
  Copy,
  AlertCircle,
  AlertTriangle,
  MessageSquareQuote,
  Bookmark,
  Trash2,
  Briefcase,
  Heart,
  Users,
  ChevronRight,
} from "lucide-react";
import { assistantAPI, type Memory } from "@/lib/api";
import { useQuota } from "@/hooks/useQuota";
import { readLocal, storeLocal, situations, styleOptions, type Style } from "@/lib/workspace";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";

const QUICK_AVOID_WORDS = ["亲亲", "收到哈", "好的呢", "宝子", "哈哈"];

function countActiveStyle(style: Style) {
  return Object.values(style).filter((v) => v && v.trim()).length;
}

function parseWordList(raw: string) {
  return raw
    .split(/[、,，;；\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface ParsedRiskReport {
  misunderstanding?: string;
  risk?: string;
  suggestion?: string;
}

function parseRiskReport(raw: string): ParsedRiskReport | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  const out: ParsedRiskReport = {};
  let activeKey: keyof ParsedRiskReport | null = null;
  const matcher: Array<[keyof ParsedRiskReport, RegExp]> = [
    ["misunderstanding", /^(?:[-*•\d.)、\s]*)(?:可能的误解|潜在误解|容易引发的误解)\s*[:：]\s*(.*)$/],
    ["risk", /^(?:[-*•\d.)、\s]*)(?:表达风险|语气风险|沟通风险)\s*[:：]\s*(.*)$/],
    ["suggestion", /^(?:[-*•\d.)、\s]*)(?:建议回复|建议表达|修改建议|推荐表达)\s*[:：]\s*(.*)$/],
  ];

  for (const line of lines) {
    let matched = false;
    for (const [key, re] of matcher) {
      const m = line.match(re);
      if (m) {
        activeKey = key;
        const body = m[1].trim();
        out[key] = out[key] ? `${out[key]}\n${body}` : body;
        matched = true;
        break;
      }
    }
    if (!matched && activeKey) {
      out[activeKey] = out[activeKey] ? `${out[activeKey]}\n${line}` : line;
    }
  }

  if (!out.misunderstanding && !out.risk && !out.suggestion) return null;
  return out;
}

export function AssistantTools({
  user,
  onScenario,
  onStyle,
  draft,
  onUse,
}: {
  user: string;
  onScenario: (role: string, intent: string) => void;
  onStyle: (s: Style) => void;
  draft: string;
  onUse: (text: string) => void;
}) {
  const [tool, setTool] = useState("");
  const [scenarioTab, setScenarioTab] = useState<"全部" | "职场" | "亲密关系" | "社交">("全部");
  const [savedStyle, setSavedStyle] = useState<Style>(() => readLocal(user + ":style", {}));
  const [style, setStyle] = useState<Style>(() => readLocal(user + ":style", {}));
  const [samples, setSamples] = useState("");
  const [extractOpen, setExtractOpen] = useState(false);
  const [text, setText] = useState("");
  const [goal, setGoal] = useState("保留态度");
  const [report, setReport] = useState("");
  const [copiedSuggestion, setCopiedSuggestion] = useState(false);
  const [busy, setBusy] = useState(false);
  const { refresh } = useQuota();

  const parsedRisk = report ? parseRiskReport(report) : null;

  const handleCopySuggestion = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSuggestion(true);
      toast.success("已复制建议回复");
      setTimeout(() => setCopiedSuggestion(false), 1800);
    } catch {
      toast.error("复制失败，请长按手动复制");
    }
  };

  useEffect(() => {
    const next = readLocal<Style>(user + ":style", {});
    setSavedStyle(next);
    setStyle(next);
  }, [user]);

  const change = (key: string, value: string) => setStyle((s) => ({ ...s, [key]: value }));

  const activeSavedCount = countActiveStyle(savedStyle);
  const activeDraftCount = countActiveStyle(style);
  const avoidWords = parseWordList(style["避免用词"] || "");

  const toggleAvoidWord = (word: string) => {
    const exists = avoidWords.includes(word);
    const next = exists ? avoidWords.filter((w) => w !== word) : [...avoidWords, word];
    const joined = next.join("、").slice(0, 120);
    change("避免用词", joined);
  };

  const run = async (isStyle: boolean) => {
    setBusy(true);
    try {
      const result = await assistantAPI.analyze(
        isStyle ? "style" : "risk",
        isStyle ? samples : goal + "\n" + text,
      );
      if (isStyle) {
        change("表达习惯", result);
        setSamples("");
        setExtractOpen(false);
        toast.success("已提取表达习惯，可在下方核对或微调");
      } else {
        setReport(result);
      }
      await refresh();
    } catch (e: any) {
      toast.error(e.message || "处理失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  const closeDialog = () => {
    if (busy) return;
    setTool("");
    setSamples("");
    setExtractOpen(false);
  };

  const handleSaveStyle = () => {
    const cleaned: Style = {};
    for (const [k, v] of Object.entries(style)) {
      if (v && v.trim()) cleaned[k] = v.trim();
    }
    const ok = storeLocal(user + ":style", Object.keys(cleaned).length ? cleaned : null);
    if (!ok) return toast.error("浏览器未允许保存");
    setSavedStyle(cleaned);
    setStyle(cleaned);
    onStyle(cleaned);
    setSamples("");
    setExtractOpen(false);
    setTool("");
    toast.success(
      Object.keys(cleaned).length ? "已保存并应用我的风格" : "已恢复为默认随场景风格",
    );
  };

  const handleResetStyle = () => {
    storeLocal(user + ":style", null);
    setSavedStyle({});
    setStyle({});
    onStyle({});
    setSamples("");
    toast.success("已恢复默认风格");
  };

  const toolEntries = [
    { name: "场景工具箱", icon: LayoutGrid },
    { name: "我的风格", icon: SlidersHorizontal, badge: activeSavedCount },
    { name: "发送前检查", icon: ShieldAlert },
  ];

  return (
    <>
      <div className="grid grid-cols-3 gap-1.5">
        {toolEntries.map(({ name, icon: Icon, badge }) => {
          const isStyled = name === "我的风格" && !!badge;
          return (
            <button
              key={name}
              type="button"
              onClick={() => {
                setTool(name);
                setReport("");
                setText(draft);
                setExtractOpen(false);
                const latest = readLocal<Style>(user + ":style", {});
                setSavedStyle(latest);
                setStyle(latest);
              }}
              className={`inline-flex h-9 min-w-0 items-center justify-center gap-1 rounded-xl border px-1.5 text-[12px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                isStyled
                  ? "border-primary/25 bg-primary/[0.08] text-primary hover:bg-primary/12"
                  : "border-border/80 bg-secondary/40 text-foreground/80 hover:border-primary/25 hover:bg-secondary/80 hover:text-primary"
              }`}
            >
              <Icon className="size-3.5 shrink-0 text-primary" />
              <span>{name}</span>
              {isStyled && (
                <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none tabular-nums text-primary-foreground">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <Dialog
        open={!!tool}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent
          showCloseButton={false}
          data-scroll-layout="internal"
          className="flex max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-[520px] flex-col gap-0 overflow-hidden rounded-2xl border-border/90 bg-card p-0 shadow-2xl"
        >
          {/* 固定顶栏 */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-[16px] font-semibold tracking-tight text-foreground">
                  {tool}
                </DialogTitle>
                {tool === "我的风格" && (
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                      activeDraftCount > 0
                        ? "bg-primary/10 text-primary"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {activeDraftCount > 0 ? `已定制 ${activeDraftCount} 项` : "默认随场景"}
                  </span>
                )}
              </div>
              <DialogDescription className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {tool === "我的风格"
                  ? "偏好保存在本机，生成回复时自动生效"
                  : tool === "场景工具箱"
                    ? "选择后自动填写关系与沟通目标，仍可自由修改"
                    : "发送前先预判语气风险与可能引起的误解"}
              </DialogDescription>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={closeDialog}
              aria-label="关闭弹窗"
              className="-mr-1 -mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:pointer-events-none disabled:opacity-40"
            >
              <X className="size-4.5" />
            </button>
          </div>

          {/* 中间滚动区 */}
          {tool === "场景工具箱" ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* 顶部分类分段条 */}
              <div className="shrink-0 border-b border-border/60 bg-card px-4 py-2.5 sm:px-5">
                <div
                  role="tablist"
                  aria-label="场景分类"
                  className="grid grid-cols-4 gap-1 rounded-xl bg-secondary/65 p-1"
                >
                  {(["全部", "职场", "亲密关系", "社交"] as const).map((tab) => {
                    const active = scenarioTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setScenarioTab(tab)}
                        className={`h-8 rounded-lg px-1 text-xs leading-none whitespace-nowrap transition-all ${
                          active
                            ? "bg-card font-semibold text-primary shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 场景卡片列表 */}
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3.5 sm:px-5">
                {(scenarioTab === "全部"
                  ? (["职场", "亲密关系", "社交"] as const)
                  : ([scenarioTab] as const)
                ).map((group) => {
                  const GroupIcon =
                    group === "职场" ? Briefcase : group === "亲密关系" ? Heart : Users;
                  const rows = situations.filter((row) => row[0] === group);
                  return (
                    <section key={group} className="space-y-2">
                      {scenarioTab === "全部" && (
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                          <GroupIcon className="size-3.5 text-primary/80" />
                          <span>{group}</span>
                          <span className="text-[11px] font-normal opacity-75">
                            ({rows.length})
                          </span>
                        </h3>
                      )}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {rows.map(([, name, role, intent]) => (
                          <button
                            type="button"
                            key={name}
                            onClick={() => {
                              onScenario(role, intent);
                              setTool("");
                              toast.success(`已套用「${name}」沟通策略`);
                            }}
                            className="group flex items-center gap-2.5 rounded-xl border border-border/80 bg-secondary/30 px-3 py-2.5 text-left transition-all hover:border-primary/35 hover:bg-primary/[0.04] active:scale-[0.99]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[13px] font-semibold text-foreground group-hover:text-primary">
                                  {name}
                                </span>
                                <span className="shrink-0 rounded-full bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground ring-1 ring-border/70">
                                  {role}
                                </span>
                              </div>
                              <p className="mt-1 line-clamp-1 text-xs leading-snug text-muted-foreground">
                                {intent}
                              </p>
                            </div>
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          ) : tool === "我的风格" ? (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
                {/* 区块一：5 维度分段直选 */}
                <section className="space-y-3">
                  {Object.entries(styleOptions).map(([key, values]) => {
                    const currentVal = style[key] || "";
                    const options = [
                      { label: "随场景", value: "" },
                      ...values.map((v) => ({ label: v, value: v })),
                    ];
                    return (
                      <div key={key} className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-foreground/85">{key}</span>
                          {currentVal && (
                            <span className="text-[11px] font-medium text-primary">
                              {currentVal}
                            </span>
                          )}
                        </div>
                        <div
                          role="radiogroup"
                          aria-label={key}
                          className="grid grid-cols-4 gap-1 rounded-xl bg-secondary/65 p-1"
                        >
                          {options.map((opt) => {
                            const selected = currentVal === opt.value;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                disabled={busy}
                                onClick={() => change(key, opt.value)}
                                className={`h-8 rounded-lg px-1 text-[12px] leading-none whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                                  selected
                                    ? "bg-card font-semibold text-primary shadow-xs"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </section>

                {/* 分隔线 */}
                <div className="border-t border-border/70" />

                {/* 区块二：避免用词 + 高频避坑词快捷点选 */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="style-avoid-words"
                      className="text-xs font-medium text-foreground/85"
                    >
                      避免用词
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      不想 AI 说出口的词
                    </span>
                  </div>
                  <Input
                    id="style-avoid-words"
                    placeholder="如：亲亲、收到哈（多个用顿号隔开）"
                    maxLength={120}
                    value={style["避免用词"] || ""}
                    onChange={(e) => change("避免用词", e.target.value)}
                    className="h-10 rounded-xl border-border bg-secondary/35 text-sm shadow-none focus-visible:bg-card"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_AVOID_WORDS.map((word) => {
                      const active = avoidWords.includes(word);
                      return (
                        <button
                          key={word}
                          type="button"
                          onClick={() => toggleAvoidWord(word)}
                          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-primary/40 bg-primary/10 text-primary"
                              : "border-border/90 bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                          }`}
                        >
                          {active ? (
                            <Check className="size-3" />
                          ) : (
                            <Plus className="size-3 opacity-70" />
                          )}
                          <span>{word}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 区块三：我的表达习惯 + 可展开 AI 样例提炼 */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="style-habits"
                      className="text-xs font-medium text-foreground/85"
                    >
                      我的表达习惯
                    </label>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {(style["表达习惯"] || "").length} / 500
                    </span>
                  </div>
                  <Textarea
                    id="style-habits"
                    rows={3}
                    placeholder="例如：习惯直入主题、少用感叹号、回复结尾喜欢留余地…"
                    value={style["表达习惯"] || ""}
                    maxLength={500}
                    onChange={(e) => change("表达习惯", e.target.value)}
                    className="resize-none rounded-xl border-border bg-secondary/35 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                  />

                  {/* 可折叠 AI 提炼卡片 */}
                  <div className="overflow-hidden rounded-xl border border-primary/20 bg-primary/[0.035]">
                    <button
                      type="button"
                      aria-expanded={extractOpen}
                      onClick={() => setExtractOpen((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-primary/[0.05]"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-primary">
                        <Sparkles className="size-3.5 shrink-0" />
                        <span className="truncate">从我发过的聊天样例自动提炼</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <span>1 点</span>
                        <ChevronDown
                          className={`size-3.5 transition-transform duration-200 ${
                            extractOpen ? "rotate-180" : ""
                          }`}
                        />
                      </span>
                    </button>

                    {extractOpen && (
                      <div className="space-y-2.5 border-t border-primary/15 px-3 pt-2.5 pb-3">
                        <Textarea
                          rows={3}
                          placeholder="粘贴 2～5 句你平时发给别人的真实消息…"
                          maxLength={2000}
                          value={samples}
                          onChange={(e) => setSamples(e.target.value)}
                          className="resize-none rounded-xl border-border bg-card text-sm leading-relaxed shadow-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span>样例仅本次提炼，原文不保存</span>
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!samples.trim() || busy}
                            onClick={() => run(true)}
                            className="h-8 shrink-0 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                          >
                            {busy ? (
                              <>
                                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                                提取中…
                              </>
                            ) : (
                              "开始提取 · 1 点"
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {/* 固定底栏：重置 + 保存并应用 永远可见 */}
              <div className="flex shrink-0 items-center gap-2.5 border-t border-border/80 bg-card/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || (activeDraftCount === 0 && activeSavedCount === 0)}
                  onClick={handleResetStyle}
                  className="h-11 shrink-0 rounded-xl px-3.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="mr-1.5 size-4" />
                  重置
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveStyle}
                  className="h-11 flex-1 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                >
                  <Check className="mr-1.5 size-4" />
                  保存并应用
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="risk-check-input"
                    className="text-xs font-medium text-foreground/85"
                  >
                    准备发出的话
                  </label>
                  <Textarea
                    id="risk-check-input"
                    rows={4}
                    maxLength={4500}
                    placeholder="粘贴你准备发出去的话…"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setReport("");
                    }}
                    className="resize-none rounded-xl border-border bg-secondary/35 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground/85">希望达成的效果</span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary/65 p-1">
                    {["保留态度", "降低冲突", "表达真实感受"].map((g) => {
                      const active = goal === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => {
                            setGoal(g);
                            setReport("");
                          }}
                          className={`h-8 rounded-lg px-1 text-xs leading-none whitespace-nowrap transition-all ${
                            active
                              ? "bg-card font-semibold text-primary shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {report && (
                  <div className="space-y-2.5 pt-0.5">
                    {parsedRisk ? (
                      <>
                        {parsedRisk.misunderstanding && (
                          <div className="rounded-xl border border-amber-200/80 bg-amber-50/75 p-3 dark:border-amber-500/25 dark:bg-amber-950/30">
                            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                              <AlertCircle className="size-3.5 shrink-0" />
                              <span>可能的误解</span>
                            </div>
                            <p className="text-[13px] leading-relaxed text-foreground/90 whitespace-pre-wrap">
                              {parsedRisk.misunderstanding}
                            </p>
                          </div>
                        )}
                        {parsedRisk.risk && (
                          <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 dark:border-rose-500/25 dark:bg-rose-950/30">
                            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                              <AlertTriangle className="size-3.5 shrink-0" />
                              <span>表达风险</span>
                            </div>
                            <p className="text-[13px] leading-relaxed text-foreground/90 whitespace-pre-wrap">
                              {parsedRisk.risk}
                            </p>
                          </div>
                        )}
                        {parsedRisk.suggestion && (
                          <div className="rounded-xl border border-primary/25 bg-primary/[0.04] p-3">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                                <MessageSquareQuote className="size-3.5 shrink-0" />
                                <span>建议回复</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopySuggestion(parsedRisk.suggestion!)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-primary/20 bg-card px-2 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                              >
                                {copiedSuggestion ? (
                                  <>
                                    <Check className="size-3" />
                                    <span>已复制</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="size-3" />
                                    <span>复制</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                              {parsedRisk.suggestion}
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">
                        {report}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2.5 border-t border-border/80 bg-card/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5">
                {report ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || !text.trim()}
                      onClick={() => run(false)}
                      className="h-11 shrink-0 rounded-xl px-3.5 text-sm"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="mr-1.5 size-4 animate-spin" />
                          检查中…
                        </>
                      ) : (
                        <>
                          <RotateCcw className="mr-1.5 size-4" />
                          重检 · 1 点
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        onUse(text);
                        setTool("");
                      }}
                      className="h-11 flex-1 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                    >
                      <span>带原句去润色</span>
                      <ArrowRight className="ml-1.5 size-4" />
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    disabled={busy || !text.trim()}
                    onClick={() => run(false)}
                    className="h-11 w-full rounded-xl bg-primary text-[15px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="mr-2 size-4 animate-spin" />
                        正在检查…
                      </>
                    ) : (
                      <>
                        <Sparkles className="mr-1.5 size-4" />
                        检查表达风险 · 1 点
                      </>
                    )}
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function MemoryPanel({
  profile,
  source,
  onChange,
}: {
  profile: string;
  source: string;
  onChange?: (rows: Memory[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Memory[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const { refresh } = useQuota();
  function update(rows: Memory[]) {
    setItems(rows);
    onChange?.(rows);
  }
  useEffect(() => {
    let live = true;
    assistantAPI
      .memories(profile)
      .then((r) => {
        if (live) update(r);
      })
      .catch(() => toast.error("关系记忆读取失败"));
    return () => {
      live = false;
    };
  }, [profile]);
  async function submit(action: string, id?: string) {
    setPending(true);
    try {
      if (action === "extract") {
        setDraft((await assistantAPI.analyze("memory", source)).slice(0, 500));
        await refresh();
      } else if (id) update(await assistantAPI.remove(profile, id));
      else {
        update(await assistantAPI.save(profile, draft));
        setDraft("");
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-secondary/30 text-sm">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full min-h-10 items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-secondary/60"
      >
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground/90">
          <Bookmark className="size-3.5 shrink-0 text-primary" />
          <span>关系记忆</span>
          <span
            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
              items.length > 0
                ? "bg-primary/10 font-semibold text-primary"
                : "bg-secondary text-muted-foreground"
            }`}
          >
            {items.length} 条
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
          <span>{open ? "收起" : items.length > 0 ? "查看" : "添加"}</span>
          <ChevronDown
            className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-border/70 bg-card/70 px-3 pt-2.5 pb-3">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            保存后自动用于与该对象的后续生成（优先使用最新 10 条），删除不影响历史对话。
          </p>
          {items.length > 0 && (
            <div className="space-y-1.5">
              {items.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-2 rounded-lg border border-border/70 bg-card px-2.5 py-2"
                >
                  <p className="flex-1 text-xs leading-relaxed break-all text-foreground/90">
                    {m.content}
                  </p>
                  <button
                    type="button"
                    disabled={pending}
                    aria-label="删除记忆"
                    onClick={() => submit("remove", m.id)}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <Textarea
            rows={2}
            className="resize-none rounded-xl border-border bg-card text-xs leading-relaxed shadow-none"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={500}
            placeholder="记下对方的偏好、未解决的问题或约定…"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            {source && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => submit("extract")}
                className="h-8 rounded-lg px-2.5 text-xs"
              >
                {pending ? "处理中…" : "从对话提取 · 1 点"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!draft.trim() || pending}
              onClick={() => submit("save")}
              className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
            >
              确认保存
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
