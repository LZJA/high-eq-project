import { useState, useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { replyAPI, replyChatAPI, savedPhraseAPI } from "@/lib/api";
import { saveHomeReplyDraft } from "@/lib/homeDraft";
import { inferSceneTag } from "@/lib/talktypeCopilot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { Heart, Trash2, Search } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { RecordsTabs } from "@/components/RecordsTabs";
import { Pagination } from "@/components/ui/pagination";
import { ImagePreview } from "@/components/ImagePreview";
import {
  IllustrationEmptyRecords,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";
import { ReplySuggestionCard, type SuggestionCardData } from "@/components/ReplySuggestionCard";

interface HistoryItem {
  id: string;
  chatContent: string;
  chatImage?: string;
  roleBackground: string;
  userIntent: string;
  createTime: string;
  isFavorite: boolean;
}

interface HistoryDetail {
  id: string;
  chatContent: string;
  chatImage?: string;
  roleBackground: string;
  userIntent: string;
  suggestions: Array<{
    id: string;
    content: string;
    reason: string;
    styleLabel?: string;
  }>;
  createTime: string;
  isFavorite: boolean;
}

export default function History() {
  const [, navigate] = useLocation();
  const [isLoading, setIsLoading] = useState(true);
  const [savedSuggestionIds, setSavedSuggestionIds] = useState<Set<string>>(new Set());
  const [historyList, setHistoryList] = useState<HistoryItem[]>([]);
  const [selectedHistory, setSelectedHistory] = useState<HistoryDetail | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(8);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  useEffect(() => {
    loadHistory();
  }, [currentPage]);

  const loadHistory = async () => {
    setIsLoading(true);
    try {
      const response = await replyAPI.getHistory(currentPage, pageSize);
      const items: HistoryItem[] = response.data.items || [];
      setHistoryList(items);
      setTotalPages(response.data.totalPages || 1);
      setTotal(response.data.total || 0);
      if (items.length > 0 && !selectedHistory) {
        loadHistoryDetail(items[0].id);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "加载历史记录失败");
    } finally {
      setIsLoading(false);
    }
  };

  const loadHistoryDetail = async (historyId: string) => {
    setIsDetailLoading(true);
    try {
      const response = await replyAPI.getHistoryDetail(historyId);
      setSelectedHistory(response.data);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "加载详情失败");
    } finally {
      setIsDetailLoading(false);
    }
  };

  const handleDelete = async (historyId: string) => {
    try {
      await replyAPI.deleteHistory(historyId);
      toast.success("删除成功");
      setHistoryList((prev) => prev.filter((item) => item.id !== historyId));
      setTotal((prev) => Math.max(0, prev - 1));
      if (selectedHistory?.id === historyId) {
        setSelectedHistory(null);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "删除失败");
    }
  };

  const handleToggleFavorite = async (historyId: string) => {
    try {
      await replyAPI.toggleFavorite(historyId);
      setHistoryList((prev) =>
        prev.map((item) =>
          item.id === historyId ? { ...item, isFavorite: !item.isFavorite } : item
        )
      );
      if (selectedHistory?.id === historyId) {
        setSelectedHistory((prev) =>
          prev ? { ...prev, isFavorite: !prev.isFavorite } : null
        );
      }
      toast.success("收藏状态已更新");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "操作失败");
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const handleSavePhrase = async (suggestion: SuggestionCardData) => {
    if (!selectedHistory) return;
    if (savedSuggestionIds.has(suggestion.id)) {
      toast.message("已存入个人话术库");
      return;
    }
    try {
      const res = await savedPhraseAPI.create({
        sourceSuggestionId: suggestion.id,
        content: suggestion.content,
        reason: suggestion.reason,
        styleLabel: suggestion.styleLabel,
        sceneTag: inferSceneTag(suggestion.styleLabel, suggestion.content),
        roleBackground: selectedHistory.roleBackground,
      });
      if (res?.code === 200) {
        setSavedSuggestionIds((prev) => new Set(prev).add(suggestion.id));
        toast.success("已存入个人话术库");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "收藏话术失败");
    }
  };

  const handleContinueChat = async (suggestion: SuggestionCardData) => {
    if (!selectedHistory) return;
    try {
      const res = await replyChatAPI.createSession({
        historyId: selectedHistory.id,
        suggestionId: suggestion.id,
        sentReply: suggestion.content,
      });
      if (res?.code === 200 && res?.data?.id) {
        toast.success("已转入沟通副驾继续聊");
        navigate(`/reply-chat/${res.data.id}`);
      } else {
        throw new Error(res?.message || "创建会话失败");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "开启继续聊失败");
    }
  };

  const handleBringToWorkspace = () => {
    if (!selectedHistory) return;
    saveHomeReplyDraft({
      chatContent: selectedHistory.chatContent,
      roleBackground: selectedHistory.roleBackground,
      userIntent: selectedHistory.userIntent,
    });
    toast.success("已带回沟通工作台");
    navigate("/app");
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const filteredList = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return historyList;
    return historyList.filter(
      (item) =>
        (item.chatContent || "").toLowerCase().includes(kw) ||
        (item.roleBackground || "").toLowerCase().includes(kw) ||
        (item.userIntent || "").toLowerCase().includes(kw)
    );
  }, [historyList, keyword]);

  return (
    <PageShell activePage="history" maxWidthClass="max-w-6xl">
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">记录与收藏</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          回顾过往生成过的回复建议，随时翻找好用的表达
        </p>
      </div>

      <RecordsTabs active="history" />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        {/* 左侧列表 */}
        <section className="warm-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              历史记录 <span className="font-normal text-muted-foreground">({total})</span>
            </h2>
          </div>

          {historyList.length > 0 && (
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="筛选当前页记录…"
                className="h-8 rounded-lg border-border bg-secondary/45 pl-8 text-xs shadow-none"
              />
            </div>
          )}

          {isLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : filteredList.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <IllustrationEmptyRecords className="mb-3 size-14" />
              <p className="text-sm text-muted-foreground">暂无历史记录</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredList.map((item) => {
                const palette = getRelationshipPalette(item.roleBackground);
                const isSelected = selectedHistory?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => loadHistoryDetail(item.id)}
                    className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                      isSelected
                        ? "border-[#D5DDF7] bg-[#EEF1FB]/65"
                        : "border-border/80 bg-card hover:bg-secondary/50"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${palette.badgeClass}`}
                      >
                        {item.roleBackground || "日常对话"}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-7 rounded-lg"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleFavorite(item.id);
                          }}
                        >
                          <Heart
                            className={`size-3.5 ${
                              item.isFavorite
                                ? "fill-[#D96B4F] text-[#D96B4F]"
                                : "text-muted-foreground"
                            }`}
                          />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="size-7 rounded-lg text-muted-foreground hover:text-destructive"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent
                            className="rounded-2xl border-border"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <AlertDialogHeader>
                              <AlertDialogTitle>确认删除</AlertDialogTitle>
                              <AlertDialogDescription>
                                删除后无法恢复，确定要删除这条记录吗？
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDelete(item.id)}
                                className="rounded-xl bg-destructive text-destructive-foreground"
                              >
                                删除
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>

                    {item.chatImage && (
                      <img
                        src={item.chatImage}
                        alt="聊天截图"
                        className="mb-1.5 h-14 w-14 rounded-lg border border-border object-cover"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewImage(item.chatImage!);
                        }}
                      />
                    )}
                    <p className="line-clamp-2 text-xs leading-5 text-foreground">
                      {item.chatContent || "（聊天截图）"}
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {formatDate(item.createTime)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <Pagination
            className="mt-4"
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </section>

        {/* 右侧详情 */}
        <section>
          {isDetailLoading ? (
            <div className="warm-card flex justify-center py-16">
              <Spinner />
            </div>
          ) : !selectedHistory ? (
            <div className="warm-card flex flex-col items-center px-6 py-16 text-center">
              <IllustrationEmptyRecords className="mb-3 size-16" />
              <p className="text-sm font-medium text-foreground">选择左侧一条记录查看详情</p>
              <p className="mt-1 text-xs text-muted-foreground">
                点击任意记录可查看完整上下文与当时的 5 条回复建议
              </p>
            </div>
          ) : (
            <div className="warm-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-foreground">记录详情</h2>
                  <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-foreground">
                    {selectedHistory.roleBackground}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(selectedHistory.createTime)}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleFavorite(selectedHistory.id)}
                  className={`h-8 rounded-lg border-border text-xs shadow-none ${
                    selectedHistory.isFavorite
                      ? "border-[#F5D5C9] bg-[#FDF2EE] text-[#C4553A]"
                      : "bg-card"
                  }`}
                >
                  <Heart
                    className={`mr-1.5 size-3.5 ${
                      selectedHistory.isFavorite ? "fill-[#D96B4F] text-[#D96B4F]" : ""
                    }`}
                  />
                  {selectedHistory.isFavorite ? "已收藏" : "收藏"}
                </Button>
              </div>

              {selectedHistory.chatImage && (
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">聊天截图</p>
                  <img
                    src={selectedHistory.chatImage}
                    alt="聊天截图"
                    className="h-28 w-28 cursor-pointer rounded-xl border border-border object-cover"
                    onClick={() => setPreviewImage(selectedHistory.chatImage!)}
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-secondary/50 p-3.5">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">对方说的话</p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                    {selectedHistory.chatContent || "（图片内容）"}
                  </p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-3.5">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">你的真实意图</p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                    {selectedHistory.userIntent}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-foreground">
                  回复建议 ({selectedHistory.suggestions.length})
                </h3>
                <div className="space-y-3">
                  {selectedHistory.suggestions.map((suggestion) => (
                    <ReplySuggestionCard
                      key={suggestion.id}
                      suggestion={suggestion}
                      onCopy={handleCopy}
                      onSavePhrase={handleSavePhrase}
                      isPhraseSaved={savedSuggestionIds.has(suggestion.id)}
                      onContinue={handleContinueChat}
                      continueLabel="以此继续聊"
                      secondaryAction={{
                        label: "带回工作台",
                        onClick: () => handleBringToWorkspace(),
                      }}
                      compact
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <ImagePreview
        src={previewImage}
        open={!!previewImage}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      />
    </PageShell>
  );
}
