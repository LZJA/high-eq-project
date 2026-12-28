import { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { profileAPI } from "@/lib/api";
import { PersonProfile } from "@/types";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { Plus, Heart, Trash2, Pencil, Eye, MoreHorizontal, Search } from "lucide-react";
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
  IconCompose,
  IllustrationEmptyProfiles,
  getRelationshipPalette,
} from "@/components/icons/BrandIcons";

export default function PersonProfiles() {
  const [profiles, setProfiles] = useState<PersonProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [relFilter, setRelFilter] = useState<string>("全部");
  const [, setLocation] = useLocation();

  useEffect(() => {
    loadProfiles();
  }, []);

  const loadProfiles = async () => {
    try {
      const response = await profileAPI.getProfiles();
      setProfiles(response.data || []);
    } catch {
      toast.error("加载人物档案失败");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await profileAPI.deleteProfile(deleteId);
      setProfiles((prev) => prev.filter((p) => p.id !== deleteId));
      toast.success("删除成功");
    } catch {
      toast.error("删除失败");
    } finally {
      setDeleteId(null);
    }
  };

  const relationships = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => {
      if (p.relationship) set.add(p.relationship);
    });
    return ["全部", ...Array.from(set)];
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return profiles.filter((p) => {
      if (relFilter !== "全部" && p.relationship !== relFilter) return false;
      if (!kw) return true;
      return (
        p.name.toLowerCase().includes(kw) ||
        (p.relationship || "").toLowerCase().includes(kw) ||
        (p.occupation || "").toLowerCase().includes(kw) ||
        (p.personality || "").toLowerCase().includes(kw)
      );
    });
  }, [profiles, keyword, relFilter]);

  return (
    <PageShell activePage="profiles">
      <div className="mb-4 sm:mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center justify-between gap-3 sm:block">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">人物档案</h1>
          <Link href="/profiles/new" className="sm:hidden">
            <Button
              size="sm"
              className="h-8.5 rounded-xl bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/92 active:scale-[0.98]"
            >
              <Plus className="mr-1 size-3.5" />
              新建档案
            </Button>
          </Link>
        </div>
        <p className="text-xs leading-5 text-muted-foreground sm:hidden">
          保存常联系人的性格与关系背景，让每次回复更贴近真实分寸
        </p>
        <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
          为常联系的人保存性格与关系背景，生成更贴近你们真实分寸的回复
        </p>
        <Link href="/profiles/new" className="hidden sm:inline-block">
          <Button className="h-9.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92">
            <Plus className="mr-1.5 size-4" />
            新建人物档案
          </Button>
        </Link>
      </div>

      {/* 搜索与关系筛选 */}
      {profiles.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索姓名、职业或性格特点…"
              className="h-9 rounded-xl border-border bg-card pl-9 text-sm shadow-none"
            />
          </div>
          {relationships.length > 2 && (
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:pb-0">
              {relationships.map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => setRelFilter(rel)}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors active:scale-[0.97] ${
                    relFilter === rel
                      ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  {rel}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : profiles.length === 0 ? (
        <div className="warm-card flex flex-col items-center px-6 py-14 text-center">
          <IllustrationEmptyProfiles className="mb-4 size-20" />
          <p className="text-base font-medium text-foreground">还没有人物档案</p>
          <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
            为伴侣、领导、重要客户或好朋友建一张关系名片，每次回消息 AI 都能拿捏得更准。
          </p>
          <Link href="/profiles/new">
            <Button className="mt-5 rounded-xl bg-primary px-5 text-primary-foreground">
              <Plus className="mr-1.5 size-4" />
              创建第一个档案
            </Button>
          </Link>
        </div>
      ) : filteredProfiles.length === 0 ? (
        <div className="warm-card py-12 text-center text-sm text-muted-foreground">
          没有匹配的人物档案，试试切换筛选条件。
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProfiles.map((profile) => {
            const palette = getRelationshipPalette(profile.relationship);
            return (
              <article
                key={profile.id}
                onClick={() => setLocation(`/profiles/${profile.id}`)}
                className="warm-card warm-card-hover flex cursor-pointer flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex size-12 shrink-0 items-center justify-center rounded-full border text-base font-semibold ${palette.avatarBg} ${palette.avatarText}`}
                      >
                        {profile.avatarUrl ? (
                          <img
                            src={profile.avatarUrl}
                            alt={profile.name}
                            className="size-12 rounded-full object-cover"
                          />
                        ) : (
                          profile.name.slice(0, 1)
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="truncate text-base font-semibold text-foreground">
                            {profile.name}
                          </h2>
                          {profile.isFavorite && (
                            <Heart className="size-3.5 shrink-0 fill-[#D96B4F] text-tone-coral" />
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {profile.relationship && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${palette.badgeClass}`}
                            >
                              {profile.relationship}
                            </span>
                          )}
                          {profile.occupation && (
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                              {profile.occupation}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={(e) => e.stopPropagation()}
                          className="size-8 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                          aria-label="更多操作"
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-36 rounded-xl border-border p-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenuItem
                          onClick={() => setLocation(`/profiles/${profile.id}`)}
                          className="rounded-lg text-xs"
                        >
                          <Eye className="size-3.5" />
                          <span>查看详情</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setLocation(`/profiles/${profile.id}/edit`)}
                          className="rounded-lg text-xs"
                        >
                          <Pencil className="size-3.5" />
                          <span>编辑档案</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => setDeleteId(profile.id)}
                          className="rounded-lg text-xs text-destructive focus:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          <span>删除档案</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {profile.personality ? (
                    <p className="mt-3.5 line-clamp-2 text-xs leading-5 text-muted-foreground">
                      {profile.personality}
                    </p>
                  ) : (
                    <p className="mt-3.5 text-xs text-muted-foreground/70">
                      暂未填写性格描述，可点击编辑补充细节
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-border/80 pt-3.5">
                  <Link
                    href={`/profiles/${profile.id}/chat`}
                    className="flex-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      size="sm"
                      className="h-9 w-full rounded-lg bg-tone-indigo-soft text-xs font-semibold text-tone-indigo shadow-none hover:bg-tone-indigo-soft-hover"
                    >
                      <IconCompose className="mr-1.5 size-3.5" />
                      给 TA 回消息
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLocation(`/profiles/${profile.id}`);
                    }}
                    className="h-9 rounded-lg border-border bg-card px-3 text-xs shadow-none hover:bg-secondary"
                  >
                    详情
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="rounded-2xl border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除人物档案</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除这个人物档案吗？删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
