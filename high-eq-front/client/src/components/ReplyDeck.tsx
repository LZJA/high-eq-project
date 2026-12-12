import { useState, useRef, type ReactNode } from "react";
import type { SuggestionCardData } from "./ReplySuggestionCard";
export function ReplyDeck({
  items,
  children,
}: {
  items: SuggestionCardData[];
  children: (s: SuggestionCardData, i: number) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const [selected, setSelected] = useState(0);
  const start = useRef<[number, number] | null>(null);
  const active = Math.min(selected, items.length - 1);
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex justify-between items-center text-sm">
        <strong>
          {all ? "全部表达" : active === 0 ? "首选回复" : "其他表达"} ·{" "}
          {all ? items.length : active + 1 + " / " + items.length}
        </strong>
        <button className="text-primary font-medium px-2 py-2" onClick={() => setAll(!all)}>
          {all ? "逐条查看" : "查看全部"}
        </button>
      </div>
      {!all && (
        <div className="flex flex-wrap gap-1">
          {items.map((item, i) => (
            <button
              key={item.id}
              className="px-2.5 py-2 rounded-xl text-[13px] aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:font-semibold text-muted-foreground"
              aria-pressed={active === i}
              onClick={() => setSelected(i)}
            >
              {item.styleLabel || "方案 " + (i + 1)}
            </button>
          ))}
        </div>
      )}
      <div
        className="space-y-3"
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = [t.clientX, t.clientY];
        }}
        onTouchEnd={(e) => {
          if (!start.current || all) return;
          const [x, y] = start.current;
          start.current = null;
          const t = e.changedTouches[0],
            dx = t.clientX - x;
          if (Math.abs(dx) > 55 && Math.abs(dx) > 2 * Math.abs(t.clientY - y))
            setSelected(Math.max(0, Math.min(items.length - 1, active - Math.sign(dx))));
        }}
      >
        {items.map((item, i) => (all || i === active ? children(item, i) : null))}
      </div>
    </div>
  );
}
