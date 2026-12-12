import { useEffect, useState } from "react";
import { toast } from "sonner";
import { assistantAPI, type Memory } from "@/lib/api";
import { useQuota } from "@/hooks/useQuota";
import { readLocal, storeLocal, situations, styleOptions, type Style } from "@/lib/workspace";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";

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
  const [style, setStyle] = useState<Style>(() => readLocal(user + ":style", {}));
  const [samples, setSamples] = useState("");
  const [text, setText] = useState("");
  const [goal, setGoal] = useState("保留态度");
  const [report, setReport] = useState("");
  const [busy, setBusy] = useState(false);
  const { refresh } = useQuota();
  const change = (key: string, value: string) => setStyle((s) => ({ ...s, [key]: value }));
  const run = async (isStyle: boolean) => {
    setBusy(true);
    try {
      const result = await assistantAPI.analyze(
        isStyle ? "style" : "risk",
        isStyle ? samples : goal + "\n" + text,
      );
      if (isStyle) change("表达习惯", result);
      else setReport(result);
      await refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="flex flex-wrap gap-1">
        {["场景工具箱", "我的风格", "发送前检查"].map((t) => (
          <Button
            key={t}
            type="button"
            variant="ghost"
            className="px-2 text-xs text-primary"
            onClick={() => {
              setTool(t);
              setReport("");
              setText(draft);
              setStyle(readLocal(user + ":style", {}));
            }}
          >
            {t}
          </Button>
        ))}
      </div>
      <Dialog
        open={!!tool}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setTool("");
            setSamples("");
          }
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tool}</DialogTitle>
            <DialogDescription>
              {tool === "我的风格"
                ? "偏好保存在本机，生成时使用。提取时样例将交给 AI，原文不保存在偏好里。"
                : tool === "场景工具箱"
                  ? "选择后自动填写关系和沟通目标，仍可编辑。"
                  : "先看看这句话可能引起什么误解。"}
            </DialogDescription>
          </DialogHeader>
          {tool === "场景工具箱" ? (
            ["职场", "亲密关系", "社交"].map((group) => (
              <section key={group}>
                <h3 className="text-sm font-semibold mb-2">{group}</h3>
                <div className="flex flex-wrap gap-2">
                  {situations
                    .filter((row) => row[0] === group)
                    .map(([, name, role, intent]) => (
                      <Button
                        variant="outline"
                        key={name}
                        onClick={() => {
                          onScenario(role, intent);
                          setTool("");
                        }}
                      >
                        {name}
                      </Button>
                    ))}
                </div>
              </section>
            ))
          ) : tool === "我的风格" ? (
            <>
              {Object.entries(styleOptions).map(([key, values]) => (
                <label className="flex items-center justify-between text-sm" key={key}>
                  {key}
                  <select
                    className="rounded-lg bg-secondary px-3 py-2"
                    value={style[key] || ""}
                    onChange={(e) => change(key, e.target.value)}
                  >
                    <option value="">随场景</option>
                    {values.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
              <Input
                placeholder="避免用词，如：亲亲、收到哈"
                maxLength={120}
                value={style["避免用词"] || ""}
                onChange={(e) => change("避免用词", e.target.value)}
              />
              <Textarea
                placeholder="粘贴几句自己的话，可提取表达习惯"
                maxLength={2000}
                value={samples}
                onChange={(e) => setSamples(e.target.value)}
              />
              <Button variant="outline" disabled={!samples.trim() || busy} onClick={() => run(true)}>
                {busy ? "提取中…" : "从样例提取 · 1 点"}
              </Button>
              <Textarea
                placeholder="表达习惯，可直接修改"
                value={style["表达习惯"] || ""}
                maxLength={500}
                onChange={(e) => change("表达习惯", e.target.value)}
              />
              <div className="flex justify-between">
                <Button
                  disabled={busy}
                  variant="ghost"
                  onClick={() => {
                    storeLocal(user + ":style", null);
                    setStyle({});
                    onStyle({});
                    setSamples("");
                  }}
                >
                  删除偏好
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => {
                    if (!storeLocal(user + ":style", style)) return toast.error("浏览器未允许保存");
                    onStyle(style);
                    setSamples("");
                    setTool("");
                  }}
                >
                  保存并应用
                </Button>
              </div>
            </>
          ) : (
            <>
              <Textarea
                maxLength={4500}
                placeholder="粘贴你准备发出去的话…"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setReport("");
                }}
              />
              <div className="flex gap-1 flex-wrap">
                {["保留态度", "降低冲突", "表达真实感受"].map((g) => (
                  <Button
                    key={g}
                    variant={goal === g ? "default" : "outline"}
                    onClick={() => {
                      setGoal(g);
                      setReport("");
                    }}
                  >
                    {g}
                  </Button>
                ))}
              </div>
              <Button disabled={busy || !text.trim()} onClick={() => run(false)}>
                {busy ? "正在检查…" : "检查表达风险 · 1 点"}
              </Button>
              {report && (
                <>
                  <p className="rounded-xl bg-secondary p-4 text-sm leading-7 whitespace-pre-wrap">
                    {report}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      onUse(text);
                      setTool("");
                    }}
                  >
                    带原句去润色
                  </Button>
                </>
              )}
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
    <details className="rounded-xl border bg-card p-3 text-sm">
      <summary className="cursor-pointer font-medium">关系记忆 · {items.length} 条</summary>
      <p className="text-xs text-muted-foreground my-2">
        仅确认保存后用于该人物的后续生成，优先使用最新 10 条。删除不会改写已有对话。
      </p>
      {items.map((m) => (
        <div key={m.id} className="flex items-center gap-3 border-b py-2">
          <p className="flex-1 break-all">{m.content}</p>
          <Button disabled={pending} variant="ghost" onClick={() => submit("remove", m.id)}>
            删除
          </Button>
        </div>
      ))}
      <Textarea
        className="mt-3"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={500}
        placeholder="记下偏好、未解决的问题或约定…"
      />
      <div className="flex flex-wrap gap-2 mt-2">
        {source && (
          <Button variant="outline" disabled={pending} onClick={() => submit("extract")}>
            {pending ? "处理中…" : "提取建议 · 1 点"}
          </Button>
        )}
        <Button disabled={!draft.trim() || pending} onClick={() => submit("save")}>
          确认保存
        </Button>
      </div>
    </details>
  );
}
