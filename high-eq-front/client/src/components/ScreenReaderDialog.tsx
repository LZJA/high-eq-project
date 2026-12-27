import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Undo2,
  Trash2,
  Plus,
  X,
  EyeOff,
  Loader2,
  Sparkles,
  Check,
  ShieldCheck,
  RotateCcw,
} from "lucide-react";
import { assistantAPI } from "@/lib/api";
import { uploadChatImageToOss } from "@/lib/oss";
import { parseScreenshotTranscript } from "@/lib/screenshotTranscript";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Textarea } from "./ui/textarea";
import { VoiceTextareaShell, appendVoiceText } from "./VoiceInputButton";

type Rect = [number, number, number, number];
type Shot = { src: string; masks: Rect[] };

const MAX_SHOTS = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MIN_MASK_RATIO = 0.015;
const TOP_HEADER_MASK: Rect = [0, 0, 1, 0.115];

function isTopHeaderMask(rect: Rect): boolean {
  return (
    Math.abs(rect[0] - TOP_HEADER_MASK[0]) < 0.005 &&
    Math.abs(rect[1] - TOP_HEADER_MASK[1]) < 0.005 &&
    Math.abs(rect[2] - TOP_HEADER_MASK[2]) < 0.005 &&
    Math.abs(rect[3] - TOP_HEADER_MASK[3]) < 0.015
  );
}

async function renderFile(shot: Shot) {
  const img = new Image();
  img.src = shot.src;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 3600 / Math.max(img.width, img.height));
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#141414";
  for (const [x, y, w, h] of shot.masks) {
    ctx.fillRect(
      x * canvas.width,
      y * canvas.height,
      w * canvas.width,
      h * canvas.height,
    );
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("图片处理失败"))),
      "image/jpeg",
      0.92,
    ),
  );
  return new File([blob], "chat.jpg", { type: "image/jpeg" });
}

export function ScreenReaderDialog({
  model,
  onRead,
  onReadAndGenerate,
  isFreeTrial = false,
  freeTrialRemaining = 0,
  initial,
  close,
}: {
  model: string;
  onRead: (str: string) => void;
  onReadAndGenerate?: (str: string) => void;
  isFreeTrial?: boolean;
  freeTrialRemaining?: number;
  initial: File[];
  close: () => void;
}) {
  const [shots, setShots] = useState<Shot[]>(() =>
    initial.map((f) => ({ src: URL.createObjectURL(f), masks: [] })),
  );
  const urls = useRef(shots.map((s) => s.src));
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [selected, select] = useState(0);
  const [drag, setDrag] = useState<Rect | null>(null);
  const start = useRef<[number, number] | null>(null);
  const order = useRef(0);
  const current = shots[selected] ?? shots[0];
  const { refresh } = useQuota();

  const costPoints = model === "qwen3-vl-plus" ? 3 : 8;
  const totalMasks = shots.reduce((sum, s) => sum + s.masks.length, 0);

  const point = (event: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(n, 1));
    return [
      clamp((event.clientX - box.left) / box.width),
      clamp((event.clientY - box.top) / box.height),
    ];
  };

  function move(from: number, to: number) {
    if (to < 0 || to >= shots.length || from === to) return;
    const next = [...shots];
    next.splice(to, 0, ...next.splice(from, 1));
    setShots(next);
    select(to);
  }

  function setCurrentMasks(next: Rect[]) {
    setShots((prev) =>
      prev.map((s, i) => (i === selected ? { ...s, masks: next } : s)),
    );
  }

  function handleRemoveCurrent() {
    if (shots.length === 1) return finish();
    const next = shots.filter((_, i) => i !== selected);
    setShots(next);
    select(Math.min(selected, next.length - 1));
  }

  const hasTopMaskOnCurrent = current ? current.masks.some(isTopHeaderMask) : false;
  const hasTopMaskOnAll = shots.length > 0 && shots.every((s) => s.masks.some(isTopHeaderMask));

  function toggleCurrentTopHeaderMask() {
    if (!current) return;
    if (hasTopMaskOnCurrent) {
      setCurrentMasks(current.masks.filter((m) => !isTopHeaderMask(m)));
    } else {
      setCurrentMasks([...current.masks, TOP_HEADER_MASK]);
    }
  }

  function toggleAllTopHeaderMask() {
    if (hasTopMaskOnAll) {
      setShots((prev) => prev.map((s) => ({ ...s, masks: s.masks.filter((m) => !isTopHeaderMask(m)) })));
    } else {
      setShots((prev) =>
        prev.map((s) =>
          s.masks.some(isTopHeaderMask) ? s : { ...s, masks: [...s.masks, TOP_HEADER_MASK] },
        ),
      );
      toast.success(`已为全部 ${shots.length} 张截图遮挡顶部昵称区`);
    }
  }

  function appendImageFiles(files: File[]) {
    if (!files.length) return;
    if (
      files.length + shots.length > MAX_SHOTS ||
      files.some((f) => !f.type.startsWith("image/") || f.size > MAX_FILE_SIZE)
    ) {
      return toast.error(`最多 ${MAX_SHOTS} 张截图，每张不超过 10MB`);
    }
    const added = files.map((f) => {
      const src = URL.createObjectURL(f);
      urls.current.push(src);
      return { src, masks: [] };
    });
    const nextIndex = shots.length;
    setShots((prev) => [...prev, ...added]);
    select(nextIndex);
  }

  function handleAddFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    appendImageFiles(files);
  }

  // 支持弹窗内直接 Ctrl/Cmd + V 粘贴追加截图
  useEffect(() => {
    if (result !== null || busy) return;
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      const pastedImages: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) pastedImages.push(file);
        }
      }
      if (pastedImages.length > 0) {
        event.preventDefault();
        appendImageFiles(pastedImages);
        toast.success(`已粘贴追加 ${pastedImages.length} 张截图`);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [result, busy, shots.length]);

  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  function finish() {
    close();
  }

  async function read(autoGenerateAfter: boolean) {
    try {
      const images: string[] = [];
      for (let i = 0; i < shots.length; i++) {
        setBusy(
          shots.length > 1
            ? `正在处理并上传 (${i + 1}/${shots.length})…`
            : "正在处理并上传…",
        );
        images.push(await uploadChatImageToOss(await renderFile(shots[i])));
      }
      setBusy("正在识别聊天记录…");
      const recognized = await assistantAPI.analyze("read", "", model, images);
      await refresh();
      if (autoGenerateAfter && onReadAndGenerate && recognized?.trim()) {
        onReadAndGenerate(recognized);
        finish();
        return;
      }
      setResult(recognized);
    } catch (e: any) {
      toast.error(e.message || "识别失败，请重试");
    } finally {
      setBusy("");
    }
  }

  if (!current) return null;

  const isReview = result !== null;
  const isOverLimit = (result?.length ?? 0) > 5000;
  const parsedReview = isReview ? parseScreenshotTranscript(result) : null;

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) finish();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-scroll-layout="internal"
        className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[520px] flex-col gap-0 overflow-hidden rounded-2xl border-border/90 bg-card p-0 shadow-2xl"
      >
        {/* 固定顶栏 */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-[16px] font-semibold tracking-tight text-foreground">
                {isReview ? "校对识别结果" : "整理聊天截图"}
              </DialogTitle>
              {!isReview && (
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary">
                  {shots.length}/{MAX_SHOTS}
                </span>
              )}
            </div>
            <DialogDescription className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {isReview
                ? "核对发言人和重复内容，确认后将自动填入消息框"
                : "按聊天先后排序，可在大图上划框遮挡头像、昵称"}
            </DialogDescription>
          </div>
          <button
            type="button"
            disabled={!!busy}
            onClick={finish}
            aria-label="关闭弹窗"
            className="-mr-1 -mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:pointer-events-none disabled:opacity-40"
          >
            <X className="size-4.5" />
          </button>
        </div>

        {/* 中间内容区：可独立滚动，保证底部主按钮始终固定可见 */}
        {isReview ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-4 sm:px-5">
            {parsedReview?.hasStructuredTurns && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-tone-indigo-border bg-tone-indigo-soft/70 px-3 py-2 text-xs text-tone-indigo">
                <span>
                  已识别 <strong>{parsedReview.messages.length}</strong> 条对话（对方{" "}
                  {parsedReview.opponentCount} · 我 {parsedReview.userCount}），确认后自动写入「对话脉络」
                </span>
              </div>
            )}
            <VoiceTextareaShell
              className="flex flex-1 flex-col"
              label="语音补充识别内容"
              disabled={!!busy}
              onTranscript={(t) => setResult((prev) => appendVoiceText(prev ?? "", t, 5000, "\n"))}
            >
              <Textarea
                className="min-h-[240px] flex-1 resize-none rounded-xl border-border bg-secondary/35 pb-11 text-sm leading-relaxed shadow-none focus-visible:bg-card"
                value={result}
                onChange={(e) => setResult(e.target.value)}
                placeholder="识别出的聊天记录将显示在这里…"
              />
            </VoiceTextareaShell>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>填入后生成回复按所选模型另计点数</span>
              <span
                className={`tabular-nums ${
                  isOverLimit ? "font-medium text-destructive" : ""
                }`}
              >
                {result.length} / 5000
              </span>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3.5 sm:px-5">
            {/* 大图预览与打码画布 */}
            <div className="relative flex flex-col items-center justify-center rounded-2xl border border-border/80 bg-secondary/50 px-3 pt-9 pb-3">
              {/* 画布顶部轻量状态条 */}
              <div className="pointer-events-none absolute inset-x-3 top-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded-full bg-card/90 px-2 py-0.5 font-medium text-foreground/80 shadow-xs ring-1 ring-border/70">
                  第 {selected + 1} / {shots.length} 张
                </span>
                <span className="inline-flex items-center gap-1 truncate rounded-full bg-card/85 px-2 py-0.5 text-muted-foreground ring-1 ring-border/60">
                  <EyeOff className="size-3 shrink-0 text-primary" />
                  {current.masks.length > 0
                    ? `已打码 ${current.masks.length} 处`
                    : "在图上划框打码"}
                </span>
              </div>

              <div
                className="relative mx-auto w-fit max-w-full touch-none select-none cursor-crosshair overflow-hidden rounded-lg bg-card shadow-sm ring-1 ring-black/10 dark:ring-white/15"
                onPointerDown={(e) => {
                  if (busy) return;
                  start.current = point(e);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!start.current) return;
                  const [x, y] = start.current;
                  const [a, b] = point(e);
                  setDrag([
                    Math.min(x, a),
                    Math.min(y, b),
                    Math.abs(x - a),
                    Math.abs(y - b),
                  ]);
                }}
                onPointerCancel={() => {
                  start.current = null;
                  setDrag(null);
                }}
                onPointerUp={() => {
                  if (
                    drag &&
                    drag[2] >= MIN_MASK_RATIO &&
                    drag[3] >= MIN_MASK_RATIO
                  ) {
                    setCurrentMasks([...current.masks, drag]);
                  }
                  start.current = null;
                  setDrag(null);
                }}
              >
                <img
                  className="block max-h-[34dvh] max-w-full pointer-events-none sm:max-h-[40dvh]"
                  src={current.src}
                  alt={`第 ${selected + 1} 张聊天截图，在此拖动可遮挡隐私`}
                />
                {current.masks.map(([x, y, w, h], i) => (
                  <span
                    key={i}
                    className="pointer-events-none absolute rounded-[2px] bg-[#141414]"
                    style={{
                      left: `${x * 100}%`,
                      top: `${y * 100}%`,
                      width: `${w * 100}%`,
                      height: `${h * 100}%`,
                    }}
                  />
                ))}
                {drag && (
                  <span
                    className="pointer-events-none absolute rounded-[2px] bg-black/75 ring-1 ring-white/90"
                    style={{
                      left: `${drag[0] * 100}%`,
                      top: `${drag[1] * 100}%`,
                      width: `${drag[2] * 100}%`,
                      height: `${drag[3] * 100}%`,
                    }}
                  />
                )}
              </div>
            </div>

            {/* 紧凑单行操作栏：左侧调序，右侧撤销打码与移除 */}
            <fieldset
              disabled={!!busy}
              className="flex items-center justify-between gap-2"
            >
              <div className="inline-flex items-center overflow-hidden rounded-xl border border-border bg-secondary/35">
                <button
                  type="button"
                  disabled={selected === 0}
                  onClick={() => move(selected, selected - 1)}
                  aria-label="向前移动一张"
                  className="inline-flex h-9 items-center gap-0.5 px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-card disabled:pointer-events-none disabled:opacity-35"
                >
                  <ChevronLeft className="size-4" />
                  <span>前移</span>
                </button>
                <span className="h-4 w-px bg-border/90" aria-hidden="true" />
                <button
                  type="button"
                  disabled={selected >= shots.length - 1}
                  onClick={() => move(selected, selected + 1)}
                  aria-label="向后移动一张"
                  className="inline-flex h-9 items-center gap-0.5 px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-card disabled:pointer-events-none disabled:opacity-35"
                >
                  <span>后移</span>
                  <ChevronRight className="size-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={toggleCurrentTopHeaderMask}
                  className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                    hasTopMaskOnCurrent
                      ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                      : "border-border bg-card text-foreground/85 hover:bg-secondary/60"
                  }`}
                >
                  <EyeOff className="size-3.5" />
                  <span>{hasTopMaskOnCurrent ? "取消遮昵称" : "一键遮昵称"}</span>
                </button>
                {shots.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAllTopHeaderMask}
                    className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                      hasTopMaskOnAll
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border bg-card text-foreground/85 hover:bg-secondary/60"
                    }`}
                  >
                    <span>{hasTopMaskOnAll ? "已全遮" : "全遮顶部"}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={current.masks.length === 0}
                  onClick={() => setCurrentMasks(current.masks.slice(0, -1))}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary/60 disabled:pointer-events-none disabled:opacity-40"
                >
                  <Undo2 className="size-3.5" />
                  <span>
                    撤销
                    {current.masks.length > 0 ? ` (${current.masks.length})` : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRemoveCurrent}
                  aria-label="移除当前截图"
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-destructive transition-colors hover:border-destructive/30 hover:bg-destructive/5"
                >
                  <Trash2 className="size-3.5" />
                  <span>移除</span>
                </button>
              </div>
            </fieldset>

            {/* 底部缩略图胶片条 + 行内「添加」虚线卡片 */}
            <div className="flex items-center gap-2.5 overflow-x-auto px-1.5 py-1.5">
              {shots.map((s, i) => {
                const active = i === selected;
                return (
                  <button
                    key={s.src}
                    type="button"
                    draggable={!busy}
                    onDragStart={() => (order.current = i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => move(order.current, i)}
                    onClick={() => select(i)}
                    aria-label={`查看第 ${i + 1} 张截图`}
                    aria-pressed={active}
                    className={`relative h-16 w-13 shrink-0 overflow-hidden rounded-xl bg-secondary transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      active
                        ? "ring-2 ring-primary ring-offset-2 ring-offset-card"
                        : "opacity-75 ring-1 ring-border hover:opacity-100"
                    }`}
                  >
                    <img
                      className="h-full w-full object-cover"
                      alt={`第 ${i + 1} 张`}
                      src={s.src}
                    />
                    <span
                      className={`absolute top-1 left-1 inline-flex size-4.5 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums shadow-xs ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-black/65 text-white"
                      }`}
                    >
                      {i + 1}
                    </span>
                    {s.masks.length > 0 && (
                      <span
                        title={`已打码 ${s.masks.length} 处`}
                        className="absolute right-1 bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-black/75 text-white"
                      >
                        <EyeOff className="size-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}

              {shots.length < MAX_SHOTS && (
                <label
                  className={`flex h-16 w-13 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-primary/45 bg-primary/[0.04] text-primary transition-colors hover:border-primary hover:bg-primary/[0.08] ${
                    busy ? "pointer-events-none opacity-40" : ""
                  }`}
                >
                  <Plus className="size-4" />
                  <span className="text-[11px] font-medium leading-none">
                    添加
                  </span>
                  <input
                    hidden
                    type="file"
                    multiple
                    accept="image/*"
                    disabled={!!busy}
                    onChange={handleAddFiles}
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {/* 固定底栏：主 CTA 始终触手可及 */}
        <div className="shrink-0 border-t border-border/80 bg-card/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5">
          {isReview ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setResult(null)}
                className="h-10 shrink-0 rounded-xl px-3 text-xs sm:text-sm"
              >
                <RotateCcw className="mr-1 size-3.5" />
                返回截图
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!result.trim() || isOverLimit}
                onClick={() => {
                  onRead(result);
                  finish();
                }}
                className="h-10 shrink-0 rounded-xl px-3 text-xs sm:text-sm"
              >
                仅填入
              </Button>
              <Button
                type="button"
                disabled={!result.trim() || isOverLimit}
                onClick={() => {
                  if (onReadAndGenerate) {
                    onReadAndGenerate(result);
                  } else {
                    onRead(result);
                  }
                  finish();
                }}
                className="h-10 flex-1 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
              >
                <Check className="mr-1.5 size-4" />
                {onReadAndGenerate ? "确认并立即生成回复" : "确认填入消息框"}
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                {onReadAndGenerate ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!!busy}
                      onClick={() => void read(false)}
                      className="h-11 shrink-0 rounded-xl px-3.5 text-xs font-medium sm:text-sm"
                    >
                      仅识别校对
                    </Button>
                    <Button
                      type="button"
                      disabled={!!busy}
                      onClick={() => void read(true)}
                      className="h-11 flex-1 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 sm:text-[15px]"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="mr-2 size-4 animate-spin" />
                          <span>{busy}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-1.5 size-4" />
                          <span>
                            {isFreeTrial
                              ? `识别并直接回复 · 免费体验（剩 ${freeTrialRemaining} 次）`
                              : `识别并直接回复 · ${costPoints} 点`}
                          </span>
                        </>
                      )}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void read(false)}
                    className="h-11 w-full rounded-xl bg-primary text-[15px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="mr-2 size-4 animate-spin" />
                        <span>{busy}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="mr-1.5 size-4" />
                        <span>
                          {isFreeTrial
                            ? `免费体验识别 ${shots.length} 张（剩 ${freeTrialRemaining} 次）`
                            : `识别 ${shots.length} 张截图 · ${costPoints} 点`}
                        </span>
                      </>
                    )}
                  </Button>
                )}
              </div>
              <p className="flex items-center justify-center gap-1 text-[11px] leading-snug text-muted-foreground">
                <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {totalMasks > 0
                    ? `已在本地打码 ${totalMasks} 处；截图仅用于本次识别，识别完即自动销毁`
                    : "截图仅用于本次识别，识别完成即刻自动销毁，云端与历史记录均不留存原图"}
                </span>
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
