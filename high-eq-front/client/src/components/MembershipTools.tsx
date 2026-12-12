import { useState, useEffect } from "react";
import { assistantAPI, type Usage } from "@/lib/api";
import { AI_MODELS } from "@/types";
import { useQuota } from "@/hooks/useQuota";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { toast } from "sonner";

export function MembershipTools() {
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Usage[]>([]);
  const [msg, setMsg] = useState("这个方案今天下班前能给我吗？");
  const [busy, setBusy] = useState("");
  const [samples, setSamples] = useState<Record<string, string>>({});
  const { tier, refresh, remainingQuota } = useQuota();
  useEffect(() => {
    let live = true;
    assistantAPI
      .usage(page)
      .then((list) => {
        if (live) setRows(list);
      })
      .catch(() => toast.error("无法读取点数记录"));
    return () => {
      live = false;
    };
  }, [page, remainingQuota, busy]);
  async function sample(id: string) {
    setBusy(id);
    try {
      const answer = await assistantAPI.analyze("sample", msg, id);
      setSamples((prev) => ({ ...prev, [id]: answer }));
      await refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <details className="warm-card p-5">
        <summary className="font-semibold cursor-pointer">点数使用明细</summary>
        <p className="text-xs text-muted-foreground my-3">从本次更新起记录，按实际扣点显示。</p>
        {rows.map((row, i) => (
          <div key={i} className="flex justify-between items-center py-3 border-t text-sm">
            <div>
              {row.operation} · {AI_MODELS.find((m) => m.value === row.model)?.label}
              <p className="text-muted-foreground text-xs">{new Date(row.createdAt).toLocaleString()}</p>
            </div>
            <strong>−{row.points} 点</strong>
          </div>
        ))}
        {!rows.length && <p>暂无更多记录</p>}
        <div className="flex justify-between mt-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            上一页
          </Button>
          <Button variant="outline" disabled={rows.length < 20} onClick={() => setPage(page + 1)}>
            下一页
          </Button>
        </div>
      </details>
      <details className="warm-card p-5">
        <summary className="font-semibold cursor-pointer">用同一句话对比模型</summary>
        <p className="text-sm text-muted-foreground my-3">
          按当前权益分别试用各模型的文字回复。点击后调用对应模型，结果仅在此页展示。
        </p>
        <Textarea
          disabled={!!busy}
          maxLength={500}
          value={msg}
          onChange={(e) => {
            setMsg(e.target.value);
            setSamples({});
          }}
        />
        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          {AI_MODELS.map((m) => (
            <section className="bg-secondary rounded-xl p-4 space-y-2 text-sm" key={m.value}>
              <strong>{m.label}</strong>
              <p>
                {m.description} · {m.costPoints} 点/次
              </p>
              {m.supportsImage && <p>还可在工作台识别 1–5 张截图</p>}
              <>
                <Button
                  variant="outline"
                  disabled={!!busy || !msg.trim() || !m.tier.includes(tier)}
                  onClick={() => sample(m.value)}
                >
                  {!m.tier.includes(tier)
                    ? m.tier.join(" / ").toUpperCase() + " 可用"
                    : busy === m.value
                      ? "生成中…"
                      : "试用 · " + m.costPoints + " 点"}
                </Button>
                <p>{samples[m.value]}</p>
              </>
            </section>
          ))}
        </div>
      </details>
    </>
  );
}
