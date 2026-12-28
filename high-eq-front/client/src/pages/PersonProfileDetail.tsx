import { replyChatAPI, type ReplyChatSessionListItem } from "@/lib/api";
import { MemoryPanel } from "@/components/AssistantTools";
import { ProfilePlaybookCard } from "@/components/ProfilePlaybookCard";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { profileAPI } from "@/lib/api";
import { PersonProfile } from "@/types";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pagination } from "@/components/ui/pagination";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight, Copy, Edit, Heart, MessageSquare, MoreHorizontal, Swords, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  IconCompose,
  IllustrationEmptyRecords,
  getRelationshipPalette,
  getStyleTone,
} from "@/components/icons/BrandIcons";

interface PersonProfileDetailProps {
  profileId: string;
}

interface HistorySuggestion {
  id: string;
  content: string;
  reason: string;
  styleLabel?: string;
}

interface HistoryItem {
  id: string;
  chatContent: string;
  roleBackground?: string;
  userIntent: string;
  createTime: string;
  isFavorite: boolean;
}

interface HistoryDetail extends HistoryItem {
  suggestions: HistorySuggestion[];
}

export default function PersonProfileDetail({ profileId }: PersonProfileDetailProps) {
  const [, setLocation] = useLocation();
  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [sessions, setSessions] = useState<ReplyChatSessionListItem[]>([]);
  const [sessionPage, setSessionPage] = useState(1);
  const [sessionCount, setSessionCount] = useState(0);
  useEffect(() => {
    let live = true;
    replyChatAPI
      .listSessions(sessionPage, 5, undefined, profileId)
      .then((r) => {
        if (live) {
          setSessions(r.data.items);
          setSessionCount(r.data.total);
        }
      })
      .catch(() => toast.error("读取人物对话失败"));
    return () => {
      live = false;
    };
  }, [profileId, sessionPage]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalHistory, setTotalHistory] = useState(0);
  const [pageSize] = useState(5);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<HistoryDetail | null>(null);
  const [isHistoryDetailOpen, setIsHistoryDetailOpen] = useState(false);
  const [isHistoryDetailLoading, setIsHistoryDetailLoading] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
    loadProfile();
  }, [profileId]);

  useEffect(() => {
    loadHistory();
  }, [profileId, currentPage]);

  const loadHistory = async () => {
    try {
      const response = await profileAPI.getProfileHistory(profileId, currentPage, pageSize);
      setHistory(response.data?.items || []);
      setTotalPages(response.data?.totalPages || 1);
      setTotalHistory(response.data?.total || 0);
    } catch (error) {
      console.error("Failed to load profile history", error);
    }
  };

  const loadProfile = async () => {
    try {
      const response = await profileAPI.getProfile(profileId);
      setProfile(response.data);
    } catch {
      toast.error("加载人物档案失败");
      setLocation("/profiles");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!deleteId) return;
    try {
      await profileAPI.deleteProfile(deleteId);
      toast.success("删除成功");
      setLocation("/profiles");
    } catch {
      toast.error("删除失败");
    } finally {
      setDeleteId(null);
    }
  };

  const handleOpenHistoryDetail = async (historyId: string) => {
    setIsHistoryDetailLoading(true);
    setIsHistoryDetailOpen(true);

    try {
      const response = await profileAPI.getProfileHistoryDetail(profileId, historyId);
      setSelectedHistory(response.data);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "加载聊天详情失败");
      setIsHistoryDetailOpen(false);
    } finally {
      setIsHistoryDetailLoading(false);
    }
  };

  const handleToggleHistoryFavorite = async (historyId: string) => {
    try {
      await profileAPI.toggleProfileHistoryFavorite(profileId, historyId);
      setHistory((prev) =>
        prev.map((item) => (item.id === historyId ? { ...item, isFavorite: !item.isFavorite } : item)),
      );
      setSelectedHistory((prev) =>
        prev && prev.id === historyId ? { ...prev, isFavorite: !prev.isFavorite } : prev,
      );
      toast.success("收藏状态已更新");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "操作失败");
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  if (isLoading) {
    return (
      <PageShell activePage="profiles" maxWidthClass="max-w-4xl">
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </PageShell>
    );
  }

  if (!profile) return null;

  const palette = getRelationshipPalette(profile.relationship);
  const detailRows = [
    { label: "星座", value: profile.zodiacSign },
    { label: "属相", value: profile.chineseZodiac },
    { label: "兴趣爱好", value: profile.hobbies },
    { label: "备注", value: profile.notes },
  ].filter((item) => !!item.value);

  return (
    <PageShell activePage="profiles" maxWidthClass="max-w-4xl">
      {/* 顶部返回 + 低频管理操作（编辑/删除收口到右上角，避免主操作区堆满大按钮） */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 h-8.5 rounded-xl px-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
          onClick={() => setLocation("/profiles")}
        >
          <ArrowLeft className="mr-1 size-4" />
          返回档案
        </Button>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation(`/profiles/${profileId}/edit`)}
            className="h-8 rounded-xl border-border bg-card px-2.5 text-xs font-medium text-foreground/85 shadow-none hover:bg-secondary active:scale-[0.97]"
          >
            <Edit className="mr-1 size-3.5 text-muted-foreground" />
            编辑
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="更多档案操作"
                className="size-8 rounded-xl border-border bg-card text-muted-foreground shadow-none hover:bg-secondary hover:text-foreground active:scale-95"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36 rounded-xl border-border p-1">
              <DropdownMenuItem
                onClick={() => setLocation(`/profiles/${profileId}/edit`)}
                className="rounded-lg text-xs"
              >
                <Edit className="size-3.5" />
                <span>编辑档案资料</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setDeleteId(profileId)}
                className="rounded-lg text-xs text-destructive focus:text-destructive"
              >
                <Trash2 className="size-3.5" />
                <span>删除该档案</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 顶部紧凑人物名片卡 */}
      <section className="warm-card mb-4 p-4 sm:mb-5 sm:p-5">
        <div className="flex items-start gap-3.5 sm:gap-4">
          <div
            className={`flex size-12 shrink-0 items-center justify-center rounded-full border text-base font-semibold sm:size-14 sm:text-lg ${palette.avatarBg} ${palette.avatarText}`}
          >
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="size-12 rounded-full object-cover sm:size-14"
              />
            ) : (
              profile.name.slice(0, 1)
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
                {profile.name}
              </h1>
              {profile.isFavorite && <Heart className="size-3.5 shrink-0 fill-[#D96B4F] text-tone-coral" />}
              {profile.relationship && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${palette.badgeClass}`}
                >
                  {profile.relationship}
                </span>
              )}
            </div>

            {(profile.gender || profile.age || profile.occupation) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {profile.gender && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    {profile.gender}
                  </span>
                )}
                {profile.age && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    {profile.age} 岁
                  </span>
                )}
                {profile.occupation && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    {profile.occupation}
                  </span>
                )}
              </div>
            )}

            {profile.personality && (
              <p className="mt-2 text-xs leading-5 text-muted-foreground sm:text-[13px] sm:leading-6">
                {profile.personality}
              </p>
            )}
          </div>
        </div>

        {/* 核心双操作栏：紧凑精致、移动端等宽不折行 */}
        <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-border/75 pt-3.5 sm:flex sm:items-center">
          <Button
            size="sm"
            onClick={() => setLocation(`/profiles/${profileId}/chat`)}
            className="h-9 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/92 active:scale-[0.98]"
          >
            <IconCompose className="mr-1.5 size-3.5" />
            给 TA 回消息
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setLocation(`/roleplay?profileId=${profileId}`)}
            className="h-9 rounded-xl border-tone-purple-border bg-tone-purple-soft/55 px-4 text-xs font-medium text-tone-purple shadow-none hover:bg-tone-purple-soft active:scale-[0.98]"
          >
            <Swords className="mr-1.5 size-3.5" />
            模拟对练
          </Button>
        </div>
      </section>

      <Tabs defaultValue="info" className="w-full">
        <TabsList className="mb-3.5 grid h-auto w-full grid-cols-2 items-stretch rounded-xl border border-border bg-secondary/60 p-1 sm:mb-4 sm:max-w-xs">
          <TabsTrigger value="info" className="h-8.5 rounded-lg py-0 text-xs font-medium">
            详细资料
          </TabsTrigger>
          <TabsTrigger value="history" className="h-8.5 rounded-lg py-0 text-xs font-medium">
            聊天历史 ({totalHistory + sessionCount})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="space-y-3.5 sm:space-y-4">
          <ProfilePlaybookCard profileId={profileId} profileName={profile.name} />
          <MemoryPanel
            key={profileId}
            profile={profileId}
            variant="card"
            chatCount={totalHistory + sessionCount}
          />
          <div className="warm-card p-4 sm:p-5">
            {detailRows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-4 text-center">
                <p className="text-xs text-muted-foreground">
                  暂无更多补充信息，可完善星座、兴趣爱好与沟通习惯
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLocation(`/profiles/${profileId}/edit`)}
                  className="h-8 rounded-lg px-3 text-xs"
                >
                  去补充资料
                </Button>
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3.5">
                {detailRows.map((row) => (
                  <div key={row.label} className="rounded-xl bg-secondary/45 px-3.5 py-2.5">
                    <p className="text-[11px] text-muted-foreground">{row.label}</p>
                    <p className="mt-1 text-xs font-medium leading-5 text-foreground sm:text-sm sm:leading-6">
                      {row.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          {sessions.length > 0 && (
            <div className="space-y-2.5">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="warm-card warm-card-hover flex w-full items-center justify-between gap-3 p-3.5 text-left transition-all active:scale-[0.99] sm:p-4"
                  onClick={() => setLocation("/reply-chat/" + s.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate text-sm font-semibold text-foreground">
                        {s.title || "新对话"}
                      </span>
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground tabular-nums">
                        {s.turnCount} 轮
                      </span>
                    </div>
                    {s.latestMessage && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {s.latestMessage}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" />
                </button>
              ))}
              {sessionCount > 5 && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-lg px-3 text-xs shadow-none"
                    disabled={sessionPage === 1}
                    onClick={() => setSessionPage(sessionPage - 1)}
                  >
                    上一页
                  </Button>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    第 {sessionPage} / {Math.max(1, Math.ceil(sessionCount / 5))} 页
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-lg px-3 text-xs shadow-none"
                    disabled={sessionPage * 5 >= sessionCount}
                    onClick={() => setSessionPage(sessionPage + 1)}
                  >
                    下一页
                  </Button>
                </div>
              )}
            </div>
          )}
          {totalHistory > 0 && <h3 className="mb-3 text-sm font-semibold">早期记录</h3>}
          {history.length === 0 && !sessionCount ? (
            <div className="warm-card flex flex-col items-center px-6 py-12 text-center">
              <IllustrationEmptyRecords className="mb-3 size-16" />
              <p className="text-sm font-medium text-foreground">暂无聊天记录</p>
              <p className="mt-1 text-xs text-muted-foreground">
                开始给 {profile.name} 生成回复后，历史记录会沉淀在这里。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <article
                  key={item.id}
                  onClick={() => handleOpenHistoryDetail(item.id)}
                  className="warm-card warm-card-hover cursor-pointer p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-foreground">
                        {item.chatContent || "（历史截图识别记录，原图已销毁）"}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground">意图：{item.userIntent}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleHistoryFavorite(item.id);
                      }}
                    >
                      <Heart
                        className={`size-4 ${
                          item.isFavorite ? "fill-[#D96B4F] text-tone-coral" : "text-muted-foreground"
                        }`}
                      />
                    </Button>
                  </div>
                  <p className="mt-2.5 text-xs text-muted-foreground">{item.createTime}</p>
                </article>
              ))}

              <Pagination
                className="mt-4"
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* 历史详情弹窗 */}
      <Dialog open={isHistoryDetailOpen} onOpenChange={setIsHistoryDetailOpen}>
        <DialogContent className="max-h-[88dvh] max-w-2xl overflow-y-auto rounded-2xl border-border p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>与 {profile.name} 的记录详情</DialogTitle>
            <DialogDescription>{selectedHistory?.createTime || ""}</DialogDescription>
          </DialogHeader>

          {isHistoryDetailLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : selectedHistory ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-secondary/50 p-3.5 text-sm">
                <p className="mb-1 text-xs font-medium text-muted-foreground">对方说的话</p>
                <p className="whitespace-pre-wrap text-foreground">
                  {selectedHistory.chatContent || "（历史截图识别记录，原图已销毁）"}
                </p>
              </div>
              <div className="rounded-xl bg-secondary/50 p-3.5 text-sm">
                <p className="mb-1 text-xs font-medium text-muted-foreground">你的真实意图</p>
                <p className="whitespace-pre-wrap text-foreground">{selectedHistory.userIntent}</p>
              </div>
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  回复建议 ({selectedHistory.suggestions?.length || 0})
                </p>
                {(selectedHistory.suggestions || []).map((s) => {
                  const tone = getStyleTone(s.styleLabel);
                  const StyleIcon = tone.icon;
                  return (
                    <div key={s.id} className="rounded-xl border border-border bg-card p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${tone.badgeClass}`}
                        >
                          <StyleIcon className="size-3" />
                          {s.styleLabel || "自然得体"}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => handleCopy(s.content)}
                        >
                          <Copy className="mr-1 size-3.5" />
                          复制
                        </Button>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                        {s.content}
                      </p>
                      {s.reason && (
                        <p className="mt-2 rounded-lg bg-secondary/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                          {s.reason}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="rounded-2xl border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除「{profile.name}
              」的人物档案吗？关系记忆和旧版记录将删除，新版独立会话保留，可在历史记录中删除。此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteProfile}
              className="rounded-xl bg-destructive text-destructive-foreground"
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
