import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Bookmark,
  ChevronDown,
  Sparkles,
  Plus,
  Check,
  Pencil,
  Trash2,
  Loader2,
  X,
  Circle,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  Heart,
  FileText,
} from "lucide-react";
import {
  assistantAPI,
  type Memory,
  type MemoryCandidate,
  type MemoryCategory,
} from "@/lib/api";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { VoiceTextareaShell, appendVoiceText } from "./VoiceInputButton";

export const MEMORY_CATEGORIES: Array<{
  key: MemoryCategory;
  label: string;
  short: string;
  placeholder: string;
  badgeClass: string;
  activeBtnClass: string;
}> = [
  {
    key: "taboo",
    label: "雷区忌讳",
    short: "雷区",
    placeholder: "如：工作时间不喜欢被连发语音、讨厌被催促…",
    badgeClass:
      "border-rose-200/80 bg-rose-50/90 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300",
    activeBtnClass:
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-300",
  },
  {
    key: "promise",
    label: "约定待办",
    short: "约定",
    placeholder: "如：周五前把修改后的方案发给 TA、周末一起看展…",
    badgeClass:
      "border-amber-200/80 bg-amber-50/90 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300",
    activeBtnClass:
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300",
  },
  {
    key: "preference",
    label: "喜好偏好",
    short: "偏好",
    placeholder: "如：喜欢直入主题再解释细节、爱喝无糖美式…",
    badgeClass:
      "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo dark:border-primary/35 dark:bg-primary/15 dark:text-primary",
    activeBtnClass:
      "border-primary/40 bg-primary/10 text-primary dark:border-primary/45 dark:bg-primary/20",
  },
  {
    key: "fact",
    label: "重要事实",
    short: "事实",
    placeholder: "如：最近在备考很忙、下个月要出差两周…",
    badgeClass:
      "border-border bg-secondary/80 text-muted-foreground dark:bg-secondary/60",
    activeBtnClass:
      "border-foreground/25 bg-secondary text-foreground",
  },
];

export function getMemoryMeta(category?: string) {
  return (
    MEMORY_CATEGORIES.find((c) => c.key === category) ||
    MEMORY_CATEGORIES[3]
  );
}

function CategoryIcon({ category, className = "size-3" }: { category?: string; className?: string }) {
  switch (category) {
    case "taboo":
      return <AlertTriangle className={className} />;
    case "promise":
      return <CalendarClock className={className} />;
    case "preference":
      return <Heart className={className} />;
    default:
      return <FileText className={className} />;
  }
}

/**
 * 将生效中的关系记忆按高优先级（雷区 > 约定 > 偏好 > 事实）格式化为 Prompt 注入行，自动跳过已完成条目
 */
export function formatMemoriesForPrompt(memories: Memory[]): string[] {
  const active = memories.filter((m) => m.status !== "done" && m.content?.trim());
  const order: Record<string, number> = { taboo: 0, promise: 1, preference: 2, fact: 3 };
  const sorted = [...active].sort(
    (a, b) => (order[a.category || "fact"] ?? 3) - (order[b.category || "fact"] ?? 3),
  );
  return sorted.slice(0, 12).map((m) => {
    const label = getMemoryMeta(m.category).label;
    const prefix = m.category === "taboo" ? "【务必避开】" : "";
    return `已确认的关系记忆（${label}）：${prefix}${m.content.trim()}`;
  });
}

type SelectableCandidate = MemoryCandidate & { checked: boolean };

export function MemoryPanel({
  profile,
  source = "",
  variant = "compact",
  chatCount = 0,
  externalMemories,
  onChange,
}: {
  profile: string;
  source?: string;
  /** card：人物档案页默认展开卡片；compact：工作台紧凑可折叠条 */
  variant?: "card" | "compact";
  /** 该人物已有的聊天段数（用于档案页空态与整理按钮引导） */
  chatCount?: number;
  /** 工作台外部添加记忆后同步刷新显示 */
  externalMemories?: Memory[];
  onChange?: (rows: Memory[]) => void;
}) {
  const [open, setOpen] = useState(variant === "card");
  const [items, setItems] = useState<Memory[]>(externalMemories || []);
  const [filter, setFilter] = useState<"all" | MemoryCategory>("all");
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("preference");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editCategory, setEditCategory] = useState<MemoryCategory>("fact");
  const [candidates, setCandidates] = useState<SelectableCandidate[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [pending, setPending] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const { refresh } = useQuota();

  function sync(rows: Memory[]) {
    setItems(rows);
    onChange?.(rows);
  }

  useEffect(() => {
    if (externalMemories) setItems(externalMemories);
  }, [externalMemories]);

  useEffect(() => {
    let live = true;
    assistantAPI
      .memories(profile)
      .then((r) => {
        if (live) sync(r);
      })
      .catch(() => toast.error("关系记忆读取失败"));
    return () => {
      live = false;
    };
  }, [profile]);

  const activeItems = useMemo(() => items.filter((m) => m.status !== "done"), [items]);
  const doneItems = useMemo(() => items.filter((m) => m.status === "done"), [items]);
  const tabooCount = useMemo(
    () => activeItems.filter((m) => m.category === "taboo").length,
    [activeItems],
  );

  const visibleActive = useMemo(
    () =>
      filter === "all"
        ? activeItems
        : activeItems.filter((m) => (m.category || "fact") === filter),
    [activeItems, filter],
  );

  const canExtract = Boolean(source.trim()) || chatCount > 0 || variant === "card";
  const selectedCandidates = candidates.filter((c) => c.checked && c.content.trim());

  async function handleAdd() {
    if (!draft.trim()) return;
    setPending(true);
    try {
      const rows = await assistantAPI.save(profile, draft.trim(), category, "manual");
      sync(rows);
      setDraft("");
      setComposerOpen(false);
      toast.success("已记入关系记忆");
    } catch (e: any) {
      toast.error(e.message || "保存失败");
    } finally {
      setPending(false);
    }
  }

  async function handleExtract() {
    setExtracting(true);
    try {
      const list = await assistantAPI.extractMemories(profile, source.trim() || undefined);
      await refresh();
      if (!list.length) {
        toast.info("暂时没有从聊天里发现新的可记录信息");
        return;
      }
      setCandidates(list.map((c) => ({ ...c, checked: true })));
      setOpen(true);
      toast.success(`已整理出 ${list.length} 条候选记忆，勾选后一键保存`);
    } catch (e: any) {
      toast.error(e.message || "整理失败，请稍后重试");
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveBatch() {
    if (!selectedCandidates.length) return;
    setPending(true);
    try {
      const rows = await assistantAPI.saveBatch(
        profile,
        selectedCandidates.map((c) => ({
          category: c.category,
          content: c.content.trim(),
          source: "extract",
        })),
      );
      sync(rows);
      setCandidates([]);
      toast.success(`已保存 ${selectedCandidates.length} 条关系记忆`);
    } catch (e: any) {
      toast.error(e.message || "批量保存失败");
    } finally {
      setPending(false);
    }
  }

  async function handleToggleDone(item: Memory) {
    setPending(true);
    try {
      const nextStatus = item.status === "done" ? "active" : "done";
      const rows = await assistantAPI.updateMemory(profile, item.id, { status: nextStatus });
      sync(rows);
      toast.success(nextStatus === "done" ? "已标记完成，不再干扰后续回复" : "已恢复为生效中");
    } catch (e: any) {
      toast.error(e.message || "更新失败");
    } finally {
      setPending(false);
    }
  }

  async function handleSaveEdit(id: string) {
    if (!editDraft.trim()) return;
    setPending(true);
    try {
      const rows = await assistantAPI.updateMemory(profile, id, {
        content: editDraft.trim(),
        category: editCategory,
      });
      sync(rows);
      setEditingId(null);
      toast.success("已更新记忆");
    } catch (e: any) {
      toast.error(e.message || "更新失败");
    } finally {
      setPending(false);
    }
  }

  async function handleDelete(id: string) {
    setPending(true);
    try {
      const rows = await assistantAPI.remove(profile, id);
      sync(rows);
    } catch (e: any) {
      toast.error(e.message || "删除失败");
    } finally {
      setPending(false);
    }
  }

  const actionButtons = (
    <div className="flex shrink-0 items-center gap-1.5">
      {canExtract && (
        <button
          type="button"
          disabled={extracting || pending}
          onClick={handleExtract}
          className="inline-flex h-7.5 items-center gap-1 rounded-lg border border-primary/25 bg-primary/[0.07] px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/12 active:scale-[0.97] disabled:opacity-50"
        >
          {extracting ? (
            <>
              <Loader2 className="size-3 animate-spin" />
              <span>整理中…</span>
            </>
          ) : (
            <>
              <Sparkles className="size-3" />
              <span className="sm:hidden">AI整理 · 1点</span>
              <span className="hidden sm:inline">
                {chatCount > 0 ? `从 ${chatCount} 段聊天整理 · 1 点` : "从聊天整理 · 1 点"}
              </span>
            </>
          )}
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => setComposerOpen((v) => !v)}
        className={`inline-flex h-7.5 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors active:scale-[0.97] ${
          composerOpen
            ? "border-border bg-secondary text-foreground"
            : "border-border bg-card text-foreground/85 hover:bg-secondary/70"
        }`}
      >
        {composerOpen ? <X className="size-3" /> : <Plus className="size-3 text-primary" />}
        <span>{composerOpen ? "取消" : "记一条"}</span>
      </button>
    </div>
  );

  const body = (
    <div className="space-y-3">
      {/* 顶部说明与动作栏（card 模式已将动作按钮整合到卡片标题同行，仅保留精简提示） */}
      {variant === "card" ? (
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          发消息时自动优先避开「雷区」并跟进「约定」。
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-relaxed text-muted-foreground">
            发消息自动优先避开「雷区」并跟进「约定」。
          </p>
          {actionButtons}
        </div>
      )}

      {/* AI 整理出的候选记忆勾选确认区 */}
      {candidates.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-primary/25 bg-primary/[0.04] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" />
              <span>AI 整理出 {candidates.length} 条新记忆，勾选确认保存</span>
            </span>
            <button
              type="button"
              onClick={() => setCandidates([])}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              放弃
            </button>
          </div>
          <div className="space-y-1.5">
            {candidates.map((cand, idx) => {
              const meta = getMemoryMeta(cand.category);
              return (
                <div
                  key={idx}
                  className={`flex items-start gap-2 rounded-xl border p-2.5 transition-colors ${
                    cand.checked
                      ? "border-primary/25 bg-card"
                      : "border-border/60 bg-card/50 opacity-60"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={cand.checked ? "取消勾选" : "勾选"}
                    onClick={() =>
                      setCandidates((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, checked: !c.checked } : c)),
                      )
                    }
                    className={`mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      cand.checked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card"
                    }`}
                  >
                    {cand.checked && <Check className="size-3" />}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1">
                      {MEMORY_CATEGORIES.map((cat) => (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() =>
                            setCandidates((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, category: cat.key } : c,
                              ),
                            )
                          }
                          className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                            cand.category === cat.key
                              ? cat.badgeClass
                              : "border-transparent text-muted-foreground/70 hover:text-foreground"
                          }`}
                        >
                          {cat.short}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={cand.content}
                      maxLength={200}
                      onChange={(e) =>
                        setCandidates((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, content: e.target.value } : c,
                          ),
                        )
                      }
                      className="w-full resize-none bg-transparent !text-[13px] leading-relaxed text-foreground outline-none focus:rounded-md focus:bg-secondary/40 focus:px-1.5"
                      aria-label={`${meta.label}候选内容`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!selectedCandidates.length || pending}
              onClick={handleSaveBatch}
              className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
            >
              <Check className="mr-1 size-3.5" />
              保存选中 ({selectedCandidates.length})
            </Button>
          </div>
        </div>
      )}

      {/* 手动快记折叠表单 */}
      {composerOpen && (
        <div className="space-y-2.5 rounded-2xl border border-border/90 bg-secondary/30 p-3">
          <div className="grid grid-cols-4 gap-1">
            {MEMORY_CATEGORIES.map((cat) => {
              const active = category === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? cat.activeBtnClass
                      : "border-border/70 bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <CategoryIcon category={cat.key} className="size-3 shrink-0" />
                  <span>{cat.short}</span>
                </button>
              );
            })}
          </div>
          <VoiceTextareaShell
            label="语音记录关系记忆"
            disabled={pending}
            onTranscript={(t) => setDraft((prev) => appendVoiceText(prev, t, 500))}
          >
            <Textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder={getMemoryMeta(category).placeholder}
              className="resize-none rounded-xl border-border bg-card pb-11 text-sm leading-relaxed shadow-none"
            />
          </VoiceTextareaShell>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {draft.length} / 500
            </span>
            <Button
              type="button"
              size="sm"
              disabled={!draft.trim() || pending}
              onClick={handleAdd}
              className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
            >
              <Check className="mr-1 size-3.5" />
              保存记忆
            </Button>
          </div>
        </div>
      )}

      {/* 分类轻筛选条（超过 3 条活跃记忆时展示） */}
      {activeItems.length > 3 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
              filter === "all"
                ? "border-primary/35 bg-primary/10 text-primary"
                : "border-border/80 bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            全部 {activeItems.length}
          </button>
          {MEMORY_CATEGORIES.map((cat) => {
            const cnt = activeItems.filter((m) => (m.category || "fact") === cat.key).length;
            if (!cnt) return null;
            const active = filter === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setFilter(cat.key)}
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? cat.activeBtnClass
                    : "border-border/80 bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat.short} {cnt}
              </button>
            );
          })}
        </div>
      )}

      {/* 活跃记忆列表 / 空状态 */}
      {visibleActive.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/90 bg-secondary/25 px-4 py-4 text-center">
          <p className="text-xs font-medium text-foreground/80">
            {activeItems.length === 0 ? "还没有关于 TA 的关系记忆" : "该分类下暂无记忆"}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {activeItems.length === 0 && chatCount > 0
              ? `点右上角「从 ${chatCount} 段聊天整理」，让 AI 自动挑出喜好、雷区与约定`
              : "和 TA 聊完后，AI 也会自动提醒记住关键事"}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {visibleActive.map((item) => {
            const meta = getMemoryMeta(item.category);
            const isEditing = editingId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-border/80 bg-card px-3 py-2.5 transition-colors hover:border-border"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-1">
                      {MEMORY_CATEGORIES.map((cat) => (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setEditCategory(cat.key)}
                          className={`h-7 rounded-lg border text-[11px] font-medium ${
                            editCategory === cat.key
                              ? cat.activeBtnClass
                              : "border-border/70 bg-secondary/30 text-muted-foreground"
                          }`}
                        >
                          {cat.short}
                        </button>
                      ))}
                    </div>
                    <VoiceTextareaShell
                      label="语音编辑关系记忆"
                      disabled={pending}
                      onTranscript={(t) => setEditDraft((prev) => appendVoiceText(prev, t, 500))}
                    >
                      <Textarea
                        rows={3}
                        value={editDraft}
                        maxLength={500}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="resize-none rounded-lg border-border bg-secondary/30 pb-11 text-xs leading-relaxed shadow-none"
                      />
                    </VoiceTextareaShell>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        className="h-7 px-2 text-xs"
                      >
                        取消
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!editDraft.trim() || pending}
                        onClick={() => handleSaveEdit(item.id)}
                        className="h-7 rounded-lg bg-primary px-2.5 text-xs text-primary-foreground"
                      >
                        保存
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    {item.category === "promise" && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleToggleDone(item)}
                        aria-label="标记约定已完成"
                        title="标记已完成"
                        className="-ml-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-amber-600 transition-colors hover:bg-secondary hover:text-emerald-600 active:scale-95"
                      >
                        <Circle className="size-4" />
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${meta.badgeClass}`}
                        >
                          <CategoryIcon category={item.category} className="size-2.5" />
                          <span>{meta.short}</span>
                        </span>
                        {item.source === "auto" && (
                          <span className="text-[10px] text-muted-foreground">对话识别</span>
                        )}
                        {item.source === "extract" && (
                          <span className="text-[10px] text-muted-foreground">历史整理</span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] leading-relaxed break-words text-foreground/90">
                        {item.content}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={pending}
                        aria-label="编辑记忆"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditDraft(item.content);
                          setEditCategory(item.category || "fact");
                        }}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground/80 transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        aria-label="删除记忆"
                        onClick={() => handleDelete(item.id)}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground/80 transition-colors hover:bg-destructive/10 hover:text-destructive active:scale-95"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 已完成约定折叠区 */}
      {doneItems.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            <CheckCircle2 className="size-3.5 text-emerald-600" />
            <span>已完成的约定 ({doneItems.length})</span>
            <ChevronDown
              className={`size-3 transition-transform ${showDone ? "rotate-180" : ""}`}
            />
          </button>
          {showDone && (
            <div className="mt-1.5 space-y-1">
              {doneItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-xl border border-border/60 bg-secondary/25 px-3 py-2 text-xs text-muted-foreground"
                >
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => handleToggleDone(item)}
                    aria-label="恢复为未完成"
                    className="shrink-0 text-emerald-600"
                  >
                    <CheckCircle2 className="size-4" />
                  </button>
                  <span className="flex-1 line-through break-words">{item.content}</span>
                  <button
                    type="button"
                    disabled={pending}
                    aria-label="删除记忆"
                    onClick={() => handleDelete(item.id)}
                    className="inline-flex size-6 items-center justify-center rounded-md hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  // 人物档案页：直接呈现为重点清晰卡片（标题与操作按钮同行，省空间更精致）
  if (variant === "card") {
    return (
      <section className="warm-card p-4 sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Bookmark className="size-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">关系记忆</h2>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                activeItems.length > 0
                  ? "bg-primary/10 text-primary"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {activeItems.length} 条
            </span>
          </div>
          {actionButtons}
        </div>
        {body}
      </section>
    );
  }

  // 工作台：紧凑折叠条，展开即管理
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
              activeItems.length > 0
                ? "bg-primary/10 font-semibold text-primary"
                : "bg-secondary text-muted-foreground"
            }`}
          >
            {activeItems.length} 条
          </span>
          {tabooCount > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              含 {tabooCount} 条雷区
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
          <span>{open ? "收起" : activeItems.length > 0 ? "管理" : "添加 / 整理"}</span>
          <ChevronDown
            className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {open && (
        <div className="border-t border-border/70 bg-card/75 px-3 pt-3 pb-3">{body}</div>
      )}
    </div>
  );
}

/**
 * 工作台回复下方：AI 顺带识别出新关系记忆时的零感待确认条
 */
export function MemoryCandidateBanner({
  profileId,
  profileName,
  category: initialCategory,
  content: initialContent,
  onSaved,
  onDismiss,
}: {
  profileId: string;
  profileName: string;
  category?: MemoryCategory;
  content: string;
  onSaved: (rows: Memory[]) => void;
  onDismiss: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState<MemoryCategory>(initialCategory || "fact");
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCategory(initialCategory || "fact");
    setContent(initialContent);
    setEditing(false);
  }, [initialCategory, initialContent]);

  const meta = getMemoryMeta(category);

  async function handleSave() {
    if (!content.trim()) return;
    setSaving(true);
    try {
      const rows = await assistantAPI.save(profileId, content.trim(), category, "auto");
      onSaved(rows);
      toast.success(`已记入「${profileName}」的关系记忆`);
    } catch (e: any) {
      toast.error(e.message || "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary/[0.045] px-3.5 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5 shrink-0" />
              <span>顺手记住关于「{profileName}」的信息？</span>
            </span>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${meta.badgeClass}`}
            >
              <CategoryIcon category={category} className="size-2.5" />
              <span>{meta.short}</span>
            </span>
          </div>

          {editing ? (
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-4 gap-1">
                {MEMORY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategory(cat.key)}
                    className={`h-7 rounded-lg border text-[11px] font-medium ${
                      category === cat.key
                        ? cat.activeBtnClass
                        : "border-border/70 bg-card text-muted-foreground"
                    }`}
                  >
                    {cat.short}
                  </button>
                ))}
              </div>
              <VoiceTextareaShell
                label="语音修改记忆内容"
                onTranscript={(t) => setContent((prev) => appendVoiceText(prev, t, 500))}
              >
                <Textarea
                  rows={3}
                  value={content}
                  maxLength={500}
                  onChange={(e) => setContent(e.target.value)}
                  className="resize-none rounded-xl border-border bg-card pb-11 text-xs leading-relaxed shadow-none"
                />
              </VoiceTextareaShell>
            </div>
          ) : (
            <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/90">{content}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="忽略此条记忆建议"
          className="-mr-1 -mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-2.5 flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onDismiss}
          className="h-8 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
        >
          忽略
        </button>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary/70"
          >
            <Pencil className="size-3" />
            <span>改一下</span>
          </button>
        )}
        <Button
          type="button"
          size="sm"
          disabled={saving || !content.trim()}
          onClick={handleSave}
          className="h-8 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          {saving ? (
            <>
              <Loader2 className="mr-1 size-3.5 animate-spin" />
              保存中…
            </>
          ) : (
            <>
              <Check className="mr-1 size-3.5" />
              记住
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
