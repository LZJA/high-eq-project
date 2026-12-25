import { Link } from "wouter";
import { IconContinueChat, IconRecords } from "@/components/icons/BrandIcons";
import { Bookmark } from "lucide-react";

interface RecordsTabsProps {
  active: "history" | "favorites" | "replyChatHistory";
}

const TABS = [
  { key: "favorites" as const, href: "/favorites", label: "我的话术", icon: Bookmark },
  { key: "history" as const, href: "/history", label: "早期记录", icon: IconRecords },
  {
    key: "replyChatHistory" as const,
    href: "/reply-chat-history",
    label: "全部对话",
    icon: IconContinueChat,
  },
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
            <Icon
              className={`size-3.5 ${isActive && tab.key === "favorites" ? "text-tone-coral" : ""}`}
            />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
