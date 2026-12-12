import { Link } from "wouter";
import { IconContinueChat, IconRecords } from "@/components/icons/BrandIcons";
import { Heart } from "lucide-react";

interface RecordsTabsProps {
  active: "history" | "favorites" | "replyChatHistory";
}

const TABS = [
  { key: "history" as const, href: "/history", label: "单次生成记录", icon: IconRecords },
  { key: "favorites" as const, href: "/favorites", label: "我的收藏", icon: Heart },
  { key: "replyChatHistory" as const, href: "/reply-chat-history", label: "继续聊会话", icon: IconContinueChat },
];

export function RecordsTabs({ active }: RecordsTabsProps) {
  return (
    <div className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.key;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
              isActive
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className={`size-3.5 ${isActive && tab.key === "favorites" ? "text-[#D96B4F]" : ""}`} />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
