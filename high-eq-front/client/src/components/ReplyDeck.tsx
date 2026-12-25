import type { ReactNode } from "react";
import type { SuggestionCardData } from "./ReplySuggestionCard";

/**
 * 统一垂直排列的候选回复列表（全局无 Tab 切换，移动端上下顺滑浏览对比）
 */
export function ReplyDeck({
  items,
  children,
}: {
  items: SuggestionCardData[];
  children: (s: SuggestionCardData, i: number) => ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2.5 sm:space-y-3">
      {items.map((item, i) => children(item, i))}
    </div>
  );
}
