import { useEffect, useState } from "react";
import { toast } from "sonner";
import { replyChatAPI, type MemoryCategory, type SessionProfileDraft } from "@/lib/api";
import type { PersonProfile } from "@/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Spinner } from "./ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Check, Sparkles, UserPlus } from "lucide-react";

const RELATIONSHIP_PRESETS = ["领导", "同事", "客户", "伴侣", "暧昧对象", "朋友", "家人"];

const CATEGORY_META: Record<MemoryCategory, { label: string; className: string }> = {
  taboo: { label: "雷区禁忌", className: "border-tone-coral-border bg-tone-coral-soft text-tone-coral" },
  promise: { label: "承诺约定", className: "border-tone-amber-border bg-tone-amber-soft text-tone-amber" },
  preference: { label: "偏好习惯", className: "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo" },
  fact: { label: "重要事实", className: "border-tone-sage-border bg-tone-sage-soft text-tone-sage" },
};

interface ConvertSessionToProfileDialogProps {
  open: boolean;
  sessionId: string | null;
  onOpenChange: (open: boolean) => void;
  onConverted: (profile: PersonProfile) => void;
  onLimitExceeded?: (message: string) => void;
}

export function ConvertSessionToProfileDialog({
  open,
  sessionId,
  onOpenChange,
  onConverted,
  onLimitExceeded,
}: ConvertSessionToProfileDialogProps) {
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("朋友");
  const [personality, setPersonality] = useState("");
  const [notes, setNotes] = useState("");
  const [memories, setMemories] = useState<Array<{ category: MemoryCategory; content: string; selected: boolean }>>([]);

  useEffect(() => {
    if (!open || !sessionId) return;
    let alive = true;
    setExtracting(true);
    replyChatAPI
      .extractProfileDraft(sessionId)
      .then((res) => {
        if (!alive) return;
        const draft: SessionProfileDraft | undefined = res?.data;
        if (draft) {
          setName(draft.name || "");
          setRelationship(draft.relationship || "朋友");
          setPersonality(draft.personality || "");
          setNotes(draft.notes || "");
          setMemories(
            (draft.memories || []).map((m) => ({
              category: m.category || "fact",
              content: m.content,
              selected: true,
            })),
          );
        }
      })
      .catch((err: any) => {
        if (!alive) return;
        toast.error(err?.response?.data?.message || "提炼档案草稿失败，可手动填写保存");
      })
      .finally(() => {
        if (alive) setExtracting(false);
      });
    return () => {
      alive = false;
    };
  }, [open, sessionId]);

  const handleSave = async () => {
    if (!sessionId) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("请给 TA 起一个方便辨认的称呼");
      return;
    }
    setSaving(true);
    try {
      const res = await replyChatAPI.convertToProfile(sessionId, {
        name: trimmedName,
        relationship: relationship.trim() || "朋友",
        personality: personality.trim(),
        notes: notes.trim(),
        memories: memories
          .filter((m) => m.selected && m.content.trim())
          .map(({ category, content }) => ({ category, content: content.trim() })),
      });
      const created = res?.data?.profile as PersonProfile | undefined;
      toast.success(`已将「${trimmedName}」存为专属人物档案，后续对话将自动记住 TA`);
      onOpenChange(false);
      if (created) {
        onConverted(created);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message || "创建人物档案失败";
      if (status === 403 && onLimitExceeded) {
        onOpenChange(false);
        onLimitExceeded(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        data-scroll-layout="internal"
        className="flex max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl p-0"
      >
        <DialogHeader className="shrink-0 border-b border-border/80 px-5 py-4 text-left">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <UserPlus className="size-4.5 text-primary" />
            一键存为专属人物档案
          </DialogTitle>
          <DialogDescription className="text-xs leading-5 text-muted-foreground">
            AI 已结合这段对话提炼出 TA 的性格与沟通记忆，确认后将自动关联本会话，越聊越懂 TA（0 点免费）
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {extracting ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles className="size-5 animate-pulse" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">正在从对话脉络提炼 TA 的特点与雷区…</p>
                <p className="text-xs text-muted-foreground">通常只需 3～5 秒，完成后可自由微调</p>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="convert-profile-name" className="text-xs font-medium">
                    人物称呼 *
                  </Label>
                  <Input
                    id="convert-profile-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="如：王总、小林、对象"
                    className="h-10 rounded-xl text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="convert-profile-rel" className="text-xs font-medium">
                    关系标签
                  </Label>
                  <Input
                    id="convert-profile-rel"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="如：领导 / 伴侣 / 客户"
                    className="h-10 rounded-xl text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {RELATIONSHIP_PRESETS.map((rel) => (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => setRelationship(rel)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                      relationship === rel
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {rel}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="convert-profile-personality" className="text-xs font-medium">
                  性格与说话风格
                </Label>
                <Textarea
                  id="convert-profile-personality"
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  rows={2}
                  placeholder="TA 的沟通习惯、在意什么…"
                  className="resize-none rounded-xl text-base sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="convert-profile-notes" className="text-xs font-medium">
                  相处备注
                </Label>
                <Textarea
                  id="convert-profile-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="当前关系阶段或需要记住的背景…"
                  className="resize-none rounded-xl text-base sm:text-sm"
                />
              </div>

              {memories.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium">
                      同步沉淀关系记忆（已选 {memories.filter((m) => m.selected).length}/{memories.length}）
                    </Label>
                  </div>
                  <div className="space-y-1.5">
                    {memories.map((m, idx) => {
                      const meta = CATEGORY_META[m.category] || CATEGORY_META.fact;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setMemories((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, selected: !item.selected } : item,
                              ),
                            )
                          }
                          className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                            m.selected
                              ? "border-primary/40 bg-primary/[0.04]"
                              : "border-border bg-secondary/20 opacity-60"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                              m.selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card"
                            }`}
                          >
                            {m.selected && <Check className="size-3" />}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.2 text-[10px] font-medium ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                            <p className="text-xs leading-5 text-foreground/90">{m.content}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t border-border/80 px-5 py-3.5">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="rounded-xl"
          >
            取消
          </Button>
          <Button
            type="button"
            disabled={extracting || saving || !name.trim()}
            onClick={() => void handleSave()}
            className="rounded-xl bg-primary text-primary-foreground"
          >
            {saving ? (
              <>
                <Spinner className="mr-1.5 size-3.5" />
                正在建档并绑定…
              </>
            ) : (
              "确认建档并关联本会话"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
