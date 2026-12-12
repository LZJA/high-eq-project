import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { profileAPI, replyAPI } from "@/lib/api";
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
import { ChevronDown, ChevronUp, Clock, Heart, Search, Trash2 } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { RecordsTabs } from "@/components/RecordsTabs";
import { ImagePreview } from "@/components/ImagePreview";
import {
  IllustrationEmptyRecords,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";
import { ReplySuggestionCard } from "@/components/ReplySuggestionCard";

interface FavoriteSuggestion {
  id: string;
  content: string;
  reason: string;
  styleLabel?: string;
}

interface FavoriteItem {
  id: string;
  personProfileId?: string | null;
  chatContent: string;
  chatImage?: string;
  roleBackground: string;
  userIntent: string;
  createTime: string;
  suggestions: FavoriteSuggestion[];
}

interface ProfileSummary {
  id: string;
  name?: string;
  relationship?: string;
}

export default function Favorites() {
  const [isLoading, setIsLoading] = useState(true);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [profileSummaryMap, setProfileSummaryMap] = useState<Record<string, ProfileSummary>>({});
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    loadFavorites();
  }, []);

  const loadFavorites = async () => {
    setIsLoading(true);
    try {
      const favoritesResponse = await replyAPI.getFavoriteHistory();
      const list: FavoriteItem[] = favoritesResponse.data || [];
      setFavorites(list);
      if (list.length > 0) {
        setExpandedId(list[0].id);
      }

      try {
        const profilesResponse = await profileAPI.getProfiles();
        const profiles = (profilesResponse.data || []) as ProfileSummary[];
        const summaryMap = profiles.reduce((acc, profile) => {
          if (profile.id) acc[profile.id] = profile;
          return acc;
        }, {} as Record<string, ProfileSummary>);
        setProfileSummaryMap(summaryMap);
      } catch {
        setProfileSummaryMap({});
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "加载收藏失败");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (item: FavoriteItem) => {
    try {
      if (item.personProfileId) {
        await profileAPI.deleteProfileHistory(item.personProfileId, item.id);
      } else {
        await replyAPI.deleteHistory(item.id);
      }
      toast.success("已从收藏中删除");
      setFavorites((prev) => prev.filter((fav) => fav.id !== item.id));
      if (expandedId === item.id) setExpandedId(null);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "操作失败");
    }
  };

  const handleToggleFavorite = async (item: FavoriteItem) => {
    try {
      if (item.personProfileId) {
        await profileAPI.toggleProfileHistoryFavorite(item.personProfileId, item.id);
      } else {
        await replyAPI.toggleFavorite(item.id);
      }
      setFavorites((prev) => prev.filter((fav) => fav.id !== item.id));
      if (expandedId === item.id) setExpandedId(null);
      toast.success("已取消收藏");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "操作失败");
    }
  };

  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("已复制到剪贴板");
  };

  const filteredFavorites = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return favorites;
    return favorites.filter(
      (item) =>
        (item.chatContent || "").toLowerCase().includes(kw) ||
        (item.roleBackground || "").toLowerCase().includes(kw) ||
        (item.userIntent || "").toLowerCase().includes(kw)
    );
  }, [favorites, keyword]);

  return (
    <PageShell activePage="favorites" maxWidthClass="max-w-5xl">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">我的收藏</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            共珍藏 {favorites.length} 组好用的高情商表达，随时复用
          </p>
        </div>

        {favorites.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索收藏的聊天或意图…"
              className="h-9 rounded-xl border-border bg-card pl-9 text-sm shadow-none"
            />
          </div>
        )}
      </div>

      <RecordsTabs active="favorites" />

      {isLoading ? (
        <div className="warm-card flex justify-center py-14">
          <Spinner />
        </div>
      ) : favorites.length === 0 ? (
        <div className="warm-card flex flex-col items-center px-6 py-14 text-center">
          <IllustrationEmptyRecords className="mb-4 size-18" />
          <p className="text-base font-medium text-foreground">暂无收藏记录</p>
          <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted-foreground">
            生成回复后点击心形图标，或在人物档案历史中收藏，好用的话术会保存在这里。
          </p>
          <Link href="/app">
            <Button className="mt-5 rounded-xl bg-primary px-5 text-primary-foreground">
              去生成回复
            </Button>
          </Link>
        </div>
      ) : filteredFavorites.length === 0 ? (
        <div className="warm-card py-12 text-center text-sm text-muted-foreground">
          没有匹配的收藏记录。
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredFavorites.map((item) => {
            const profile = item.personProfileId
              ? profileSummaryMap[item.personProfileId]
              : undefined;
            const palette = getRelationshipPalette(profile?.relationship || item.roleBackground);
            const isExpanded = expandedId === item.id;

            return (
              <article key={item.id} className="warm-card overflow-hidden">
                <div
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                  className="flex cursor-pointer items-start justify-between gap-4 p-4 sm:p-5 transition-colors hover:bg-secondary/35"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      {item.personProfileId ? (
                        <>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${palette.badgeClass}`}
                          >
                            {profile?.name || "档案人物"}
                          </span>
                          {profile?.relationship && (
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                              {profile.relationship}
                            </span>
                          )}
                        </>
                      ) : (
                        item.roleBackground && (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${palette.badgeClass}`}
                          >
                            {item.roleBackground}
                          </span>
                        )
                      )}
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="size-3" />
                        {item.createTime}
                      </span>
                    </div>

                    {item.chatImage && (
                      <img
                        src={item.chatImage}
                        alt="聊天截图"
                        className="mb-2 h-16 w-16 rounded-lg border border-border object-cover"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewImage(item.chatImage!);
                        }}
                      />
                    )}
                    <p className="line-clamp-2 text-sm font-medium text-foreground">
                      {item.chatContent || "（聊天截图）"}
                    </p>
                  </div>

                  <div
                    className="flex shrink-0 items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1 rounded-lg border-border bg-card px-2.5 text-xs shadow-none"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    >
                      {isExpanded ? (
                        <>
                          收起 <ChevronUp className="size-3.5" />
                        </>
                      ) : (
                        <>
                          展开 <ChevronDown className="size-3.5" />
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleToggleFavorite(item)}
                      title="取消收藏"
                      className="size-8 rounded-lg bg-[#FDF2EE]/70 text-[#C4553A]"
                    >
                      <Heart className="size-4 fill-[#D96B4F] text-[#D96B4F]" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="删除记录"
                          className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="rounded-2xl border-border">
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认删除</AlertDialogTitle>
                          <AlertDialogDescription>
                            删除后无法恢复，确定删除这条收藏记录吗？
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDelete(item)}
                            className="rounded-xl bg-destructive text-destructive-foreground"
                          >
                            删除
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-border/80 bg-background/40 p-4 sm:p-5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-border/70 bg-card p-3.5">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">对方说的话</p>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                          {item.chatContent || "（图片内容）"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-card p-3.5">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">你的真实意图</p>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                          {item.userIntent}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2.5 text-xs font-semibold text-muted-foreground">
                        推荐回复 ({item.suggestions?.length || 0})
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {(item.suggestions || []).map((suggestion) => (
                          <ReplySuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            onCopy={handleCopy}
                            compact
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ImagePreview
        src={previewImage}
        open={!!previewImage}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      />
    </PageShell>
  );
}
