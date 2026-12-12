import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { assistantAPI } from "@/lib/api";
import { uploadChatImageToOss } from "@/lib/oss";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { Textarea } from "./ui/textarea";
type Rect = [number, number, number, number];
type Shot = { src: string; masks: Rect[] };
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
  for (const [x, y, w, h] of shot.masks)
    ctx.fillRect(x * canvas.width, y * canvas.height, w * canvas.width, h * canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("图片处理失败"))), "image/jpeg", 0.92),
  );
  return new File([blob], "chat.jpg", { type: "image/jpeg" });
}
export function ScreenReaderDialog({
  model,
  onRead,
  initial,
  close,
}: {
  model: string;
  onRead: (str: string) => void;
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
  const current = shots[selected];
  const { refresh } = useQuota();
  const point = (event: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(n, 1));
    return [
      clamp((event.clientX - box.left) / box.width),
      clamp((event.clientY - box.top) / box.height),
    ];
  };
  function move(from: number, to: number) {
    if (to < 0 || to >= shots.length) return;
    const next = [...shots];
    next.splice(to, 0, ...next.splice(from, 1));
    setShots(next);
    select(to);
  }
  function masks(next: Rect[]) {
    setShots(shots.map((s, i) => (i === selected ? { ...s, masks: next } : s)));
  }
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );
  function finish() {
    close();
  }
  async function read() {
    try {
      setBusy("正在处理并上传…");
      const images = [];
      for (const s of shots) images.push(await uploadChatImageToOss(await renderFile(s)));
      setBusy("正在识别并合并重叠消息…");
      setResult(await assistantAPI.analyze("read", "", model, images));
      await refresh();
    } catch (e: any) {
      toast.error(e.message || "识别失败，请重试");
    } finally {
      setBusy("");
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) finish();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle>{result ? "校对识别结果" : "按时间排列截图"}</DialogTitle>
        {result !== null ? (
          <>
            <DialogDescription>
              检查发言人和重复消息，确认后填入输入框。生成回复另计点数。
            </DialogDescription>
            <Textarea className="min-h-60" value={result} onChange={(e) => setResult(e.target.value)} />
            <Button
              disabled={!result.trim() || result.length > 5000}
              onClick={() => {
                onRead(result);
                finish();
              }}
            >
              确认使用 · {result.length}/5000
            </Button>
          </>
        ) : (
          <>
            <DialogDescription>
              拖动缩略图或用箭头调整顺序。在大图上划框遮挡头像、姓名等信息。点击识别后才会上传处理后的图片至云存储并交给
              AI。
            </DialogDescription>
            <div className="flex gap-2">
              {shots.map((s, i) => (
                <button
                  key={s.src}
                  draggable
                  onDragStart={() => (order.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(order.current, i)}
                  onClick={() => select(i)}
                  className={"rounded-md p-1 " + (i === selected ? "ring-2 ring-primary" : "")}
                >
                  <img className="w-10 h-12 object-cover" alt={"第" + (i + 1) + "张"} src={s.src} />
                  {i + 1}
                </button>
              ))}
            </div>
            <div
              className="relative mx-auto w-fit max-w-full touch-none select-none cursor-crosshair"
              onPointerDown={(e) => {
                start.current = point(e);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!start.current) return;
                const [x, y] = start.current,
                  [a, b] = point(e);
                setDrag([Math.min(x, a), Math.min(y, b), Math.abs(x - a), Math.abs(y - b)]);
              }}
              onPointerCancel={() => {
                start.current = null;
                setDrag(null);
              }}
              onPointerUp={() => {
                if (drag && drag[2] && drag[3]) masks([...current.masks, drag]);
                start.current = null;
                setDrag(null);
              }}
            >
              <img
                className="max-h-[38dvh] max-w-full pointer-events-none"
                src={current.src}
                alt="在此拖动遮挡隐私"
              />
              {[...current.masks, ...(drag ? [drag] : [])].map(([x, y, w, h], i) => (
                <span
                  key={i}
                  className="absolute bg-black"
                  style={{
                    left: x * 100 + "%",
                    top: y * 100 + "%",
                    width: w * 100 + "%",
                    height: h * 100 + "%",
                  }}
                />
              ))}
            </div>
            <fieldset disabled={!!busy} className="flex flex-wrap gap-1">
              <Button variant="outline" onClick={() => move(selected, selected - 1)}>
                ←
              </Button>
              <Button variant="outline" onClick={() => move(selected, selected + 1)}>
                →
              </Button>
              <Button variant="ghost" onClick={() => masks(current.masks.slice(0, -1))}>
                撤销遮挡
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  if (shots.length === 1) return finish();
                  setShots(shots.filter((_, i) => i !== selected));
                  select(0);
                }}
              >
                移除
              </Button>
              {shots.length < 5 && (
                <label className="py-2 px-2 text-sm font-medium cursor-pointer text-primary">
                  ＋添加
                  <input
                    hidden
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (
                        files.length + shots.length > 5 ||
                        files.some((f) => !f.type.startsWith("image/") || f.size > 10485760)
                      )
                        return toast.error("最多 5 张，每张不超过 10MB");
                      setShots([
                        ...shots,
                        ...files.map((f) => {
                          const src = URL.createObjectURL(f);
                          urls.current.push(src);
                          return { src, masks: [] };
                        }),
                      ]);
                    }}
                  />
                </label>
              )}
            </fieldset>
            <Button disabled={!!busy} onClick={read}>
              {busy ||
                "识别 " + shots.length + " 张 · 共 " + (model === "qwen3-vl-plus" ? 3 : 8) + " 点"}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
