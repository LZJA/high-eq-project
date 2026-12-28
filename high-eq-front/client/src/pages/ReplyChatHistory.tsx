import { useAuth } from "@/contexts/AuthContext";
import { storeLocal, draftKey } from "@/lib/workspace";
import { useEffect, useState, useRef } from "react";
import { useLocation } from "wouter";
import { PageShell } from "@/components/PageShell";
import { RecordsTabs } from "@/components/RecordsTabs";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Spinner } from "@/components/ui/spinner";
import { replyChatAPI } from "@/lib/api";
import { ArrowRight, Clock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  IconCompose,
  IllustrationEmptyReplies,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";

interface ReplyChatHistoryItem {
  title?: string;
  id: string;
  roleBackground?: string;
  initialChatContent?: string;
  latestMessage?: string;
  turnCount?: number;
  maxTurnCount?: number;
  status?: string;
  createTime?: string;
  updateTime?: string;
}

export default function ReplyChatHistory() {
  const [, navigate] = useLocation();
  const [items, setItems] = useState<ReplyChatHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const uid = useAuth().user!.id;
  const [keyword, setKeyword] = useState("");
  const seq = useRef(0);
  const pageSize = 10;

  useEffect(() => {
    const id = setTimeout(loadSessions, 220);
    return () => clearTimeout(id);
  }, [currentPage, keyword]);

  const loadSessions = async () => {
    const token = ++seq.current;
    setIsLoading(true);
    try {
      const response = await replyChatAPI.listSessions(currentPage, pageSize, keyword);
      if (token !== seq.current) return;
      setItems(response.data.items || []);
      setTotalPages(response.data.totalPages || 1);
      setTotal(response.data.total || 0);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "加载继续聊记录失败");
    } finally {
      if (token === seq.current) setIsLoading(false);
    }
  };

  const handleDelete = async (sessionId: string) => {
    try {
      const res = await replyChatAPI.deleteSession(sessionId);
      if (res.code !== 200) throw new Error(res.message);
      storeLocal(draftKey(uid, sessionId), null, true);
      toast.success("删除成功");
      setItems((prev) => prev.filter((item) => item.id !== sessionId));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (error: any) {
      toast.error(error.response?.data?.message || "删除失败");
    }
  };

  const formatDate = (value?: string) => {
    if (!value) return "";
    return new Date(value).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <PageShell activePage="replyChatHistory" maxWidthClass="max-w-5xl">
      <div className="mb-4 sm:mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end sm:gap-3">
        <div>
          <div className="flex items-center justify-between gap-3 sm:block">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">历史记录</h1>
            <Button
              size="sm"
              onClick={() => {
                storeLocal(uid + ":current", null, true);
                navigate("/app");
              }}
              className="h-8.5 shrink-0 rounded-xl bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/92 active:scale-[0.98] sm:hidden"
            >
              <IconCompose className="mr-1 size-3.5" />
              新对话
            </Button>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
            共 {total} 段长上下文对话，点击任意会话即可接着上一轮继续聊
          </p>
        </div>
        <Button
          onClick={() => {
            storeLocal(uid + ":current", null, true);
            navigate("/app");
          }}
          className="hidden h-9 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92 sm:inline-flex"
        >
          <IconCompose className="mr-1.5 size-3.5" />
          开启新对话
        </Button>
      </div>

      <RecordsTabs active="replyChatHistory" />
      <input
        className="w-full mb-4 rounded-xl border bg-card px-4 py-3 text-sm"
        placeholder="搜索标题、对象或消息内容"
        maxLength={100}
        value={keyword}
        onChange={(e) => {
          setCurrentPage(1);
          setKeyword(e.target.value);
        }}
      />

      {isLoading ? (
        <div className="warm-card flex justify-center py-14">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <div className="warm-card flex flex-col items-center px-6 py-14 text-center">
          <IllustrationEmptyReplies className="mb-4 size-18" />
          <p className="text-base font-medium text-foreground">
            {keyword ? "没有匹配的对话" : "还没有对话记录"}
          </p>
          <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted-foreground">
            {keyword ? "可以换个关键词试试" : "生成回复后，对话将自动保存在这里。"}
          </p>
          <Button
            onClick={() => navigate("/app")}
            className="mt-5 rounded-xl bg-primary px-5 text-primary-foreground"
          >
            去生成第一条回复
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const palette = getRelationshipPalette(item.roleBackground);
            const isActive = item.status === "active";
            return (
              <article
                key={item.id}
                onClick={() => navigate(`/reply-chat/${item.id}`)}
                className="warm-card warm-card-hover cursor-pointer p-4 sm:p-5"
              >
                <div className="mb-2.5 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${palette.badgeClass}`}
                    >
                      {item.roleBackground?.split("，")[0] || "未设置关系"}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        isActive
                          ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage"
                          : "border-border bg-secondary text-muted-foreground"
                      }`}
                    >
                      {isActive ? "进行中" : "已结束"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      第 {item.turnCount || 0}/{item.maxTurnCount || 100} 轮
                    </span>
                  </div>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={(event) => event.stopPropagation()}
                        className="size-8 rounded-lg text-muted-foreground hover:bg-tone-coral-soft hover:text-destructive"
                        aria-label="删除会话"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent
                      className="rounded-2xl border-border"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <AlertDialogHeader>
                        <AlertDialogTitle>确认删除会话</AlertDialogTitle>
                        <AlertDialogDescription>
                          删除后这段继续聊会被彻底移除，无法恢复。
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
                        <AlertDialogAction
                          className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => handleDelete(item.id)}
                        >
                          删除
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>

                <strong>{item.title}</strong>
                <p className="line-clamp-2 text-sm leading-6 text-foreground">
                  {item.latestMessage || item.initialChatContent || "这段会话还没有更多内容"}
                </p>

                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    {formatDate(item.updateTime || item.createTime)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-primary">
                    继续对话
                    <ArrowRight className="size-3.5" />
                  </span>
                </div>
              </article>
            );
          })}

          <Pagination
            className="mt-5"
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </PageShell>
  );
}
