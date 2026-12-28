import { useAuth } from "@/contexts/AuthContext";
import { readLocal, remember, storeLocal, type Recent } from "@/lib/workspace";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { profileAPI, replyAPI, replyChatAPI, savedPhraseAPI, type SavedPhrase } from "@/lib/api";
import { saveHomeReplyDraft } from "@/lib/homeDraft";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { VoiceTextareaShell, appendVoiceText } from "@/components/VoiceInputButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Heart,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { RecordsTabs } from "@/components/RecordsTabs";
import {
  IllustrationEmptyRecords,
  getRelationshipPalette,
  getStyleTone,
} from "@/components/icons/BrandIcons";
import { ReplySuggestionCard, type SuggestionCardData } from "@/components/ReplySuggestionCard";

const SCENE_TAGS = ["全部", "安抚", "婉拒", "催办", "升温", "通用"] as const;
const EDIT_SCENE_TAGS = ["安抚", "婉拒", "催办", "升温", "通用"] as const;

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
  const [, navigate] = useLocation();
  const uid = useAuth().user!.id;
  const [recent, setRecent] = useState<Recent[]>(() => readLocal(uid + ":recent", []));
  const [folder, setFolder] = useState("");
  const [tags, setTags] = useState("");
  const [folderFilter, setFolderFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [deletePhraseTarget, setDeletePhraseTarget] = useState<SavedPhrase | null>(null);
  const [batchMoveOpen, setBatchMoveOpen] = useState(false);
  const [batchTargetFolder, setBatchTargetFolder] = useState("");

  const executeBatchChange = async (remove: boolean, targetFolder = "") => {
    if (!selected.length || moving) return;
    if (!remove && targetFolder.length > 64) {
      toast.error("文件夹名称不能超过 64 个字");
      return;
    }
    setMoving(true);
    try {
      let failed = 0;
      for (const id of selected) {
        try {
          const result = remove
            ? await savedPhraseAPI.remove(id)
            : await savedPhraseAPI.update(id, { folder: targetFolder.trim() });
          if (result.code !== 200) failed++;
        } catch {
          failed++;
        }
      }
      if (failed) toast.error(failed + " 条操作失败");
      else toast.success(remove ? "已批量删除选中话术" : "已批量移动至指定文件夹");
      setSelected([]);
      setBatchDeleteOpen(false);
      setBatchMoveOpen(false);
      await loadPhrases();
    } finally {
      setMoving(false);
    }
  };
  const [activeTab, setActiveTab] = useState<"phrases" | "recent" | "legacy">("phrases");
  const subTabsRef = useRef<HTMLDivElement | null>(null);
  const subTabItemRefs = useRef<Record<string, HTMLElement | null>>({});
  const sceneTabsRef = useRef<HTMLDivElement | null>(null);
  const sceneItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const centerHorizontalItem = (
    container: HTMLElement | null,
    item: HTMLElement | null,
  ) => {
    if (!container || !item) return;
    const targetLeft =
      item.offsetLeft - container.clientWidth / 2 + item.clientWidth / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: "smooth",
    });
  };

  useEffect(() => {
    centerHorizontalItem(subTabsRef.current, subTabItemRefs.current[activeTab]);
  }, [activeTab]);

  // Single-phrase library state
  const [isLoadingPhrases, setIsLoadingPhrases] = useState(true);
  const [phrases, setPhrases] = useState<SavedPhrase[]>([]);
  const [activeScene, setActiveScene] = useState<string>("全部");

  useEffect(() => {
    centerHorizontalItem(sceneTabsRef.current, sceneItemRefs.current[activeScene]);
  }, [activeScene]);
  const [keyword, setKeyword] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit phrase modal
  const [phraseDialogOpen, setPhraseDialogOpen] = useState(false);
  const [editingPhrase, setEditingPhrase] = useState<SavedPhrase | null>(null);
  const [phraseContent, setPhraseContent] = useState("");
  const [phraseReason, setPhraseReason] = useState("");
  const [phraseSceneTag, setPhraseSceneTag] = useState<string>("通用");
  const [phraseRole, setPhraseRole] = useState("");
  const [phraseStyle, setPhraseStyle] = useState("自然得体");
  const [isSavingPhrase, setIsSavingPhrase] = useState(false);

  // Legacy history favorites state
  const [isLoadingLegacy, setIsLoadingLegacy] = useState(true);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [profileSummaryMap, setProfileSummaryMap] = useState<Record<string, ProfileSummary>>({});

  useEffect(() => {
    loadPhrases();
    loadLegacyFavorites();
  }, []);

  const loadPhrases = async () => {
    setIsLoadingPhrases(true);
    try {
      const res = await savedPhraseAPI.list();
      setPhrases(res?.data || []);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "加载个人话术库失败");
    } finally {
      setIsLoadingPhrases(false);
    }
  };

  const loadLegacyFavorites = async () => {
    setIsLoadingLegacy(true);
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
        const summaryMap = profiles.reduce(
          (acc, profile) => {
            if (profile.id) acc[profile.id] = profile;
            return acc;
          },
          {} as Record<string, ProfileSummary>,
        );
        setProfileSummaryMap(summaryMap);
      } catch {
        setProfileSummaryMap({});
      }
    } catch {
      setFavorites([]);
    } finally {
      setIsLoadingLegacy(false);
    }
  };

  const openCreatePhrase = () => {
    setFolder(folderFilter);
    setTags("");
    setEditingPhrase(null);
    setPhraseContent("");
    setPhraseReason("");
    setPhraseSceneTag("通用");
    setPhraseRole("");
    setPhraseStyle("自然得体");
    setPhraseDialogOpen(true);
  };

  const openEditPhrase = (phrase: SavedPhrase) => {
    setFolder(phrase.folder || "");
    setTags(phrase.tags || "");
    setEditingPhrase(phrase);
    setPhraseContent(phrase.content || "");
    setPhraseReason(phrase.reason || "");
    setPhraseSceneTag(phrase.sceneTag || "通用");
    setPhraseRole(phrase.roleBackground || "");
    setPhraseStyle(phrase.styleLabel || "自然得体");
    setPhraseDialogOpen(true);
  };

  const handleSavePhraseForm = async () => {
    if (!phraseContent.trim()) {
      toast.error("请输入话术内容");
      return;
    }
    setIsSavingPhrase(true);
    try {
      if (editingPhrase) {
        const res = await savedPhraseAPI.update(editingPhrase.id, {
          folder,
          tags,
          content: phraseContent.trim(),
          reason: phraseReason.trim(),
          sceneTag: phraseSceneTag,
          roleBackground: phraseRole.trim(),
          styleLabel: phraseStyle.trim() || undefined,
        });
        if (res.code !== 200) throw new Error(res.message);
        if (res?.code === 200 && res.data) {
          setPhrases((prev) => prev.map((item) => (item.id === editingPhrase.id ? res.data : item)));
          toast.success("话术已更新");
        }
      } else {
        const res = await savedPhraseAPI.create({
          folder,
          tags,
          content: phraseContent.trim(),
          reason: phraseReason.trim() || undefined,
          sceneTag: phraseSceneTag,
          roleBackground: phraseRole.trim() || undefined,
          styleLabel: phraseStyle.trim() || "自然得体",
        });
        if (res?.code === 200 && res.data) {
          setPhrases((prev) => [res.data, ...prev.filter((p) => p.id !== res.data.id)]);
          toast.success("已添加到个人话术库");
        }
      }
      setPhraseDialogOpen(false);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "保存话术失败");
    } finally {
      setIsSavingPhrase(false);
    }
  };

  const handleTogglePin = async (phrase: SavedPhrase) => {
    try {
      const res = await savedPhraseAPI.update(phrase.id, {
        isPinned: !phrase.isPinned,
      });
      if (res?.code === 200 && res.data) {
        setPhrases((prev) => {
          const updated = prev.map((item) => (item.id === phrase.id ? res.data : item));
          return [...updated].sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
        });
        toast.success(phrase.isPinned ? "已取消置顶" : "已置顶该话术");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "操作失败");
    }
  };

  const handleDeletePhrase = async (phraseId: string) => {
    try {
      const result = await savedPhraseAPI.remove(phraseId);
      if (result.code !== 200) throw new Error(result.message);
      setSelected((prev) => prev.filter((id) => id !== phraseId));
      setPhrases((prev) => prev.filter((item) => item.id !== phraseId));
      toast.success("已删除该条话术");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "删除失败");
    }
  };

  const handleCopyPhrase = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      toast.error("复制失败，请手动选择文字");
      return;
    }
    remember(uid, content, "复制");
    setRecent(readLocal(uid + ":recent", []));
    setCopiedId(id);
    toast.success("已复制到剪贴板");
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  const handleSendToWorkspace = (draftText: string, role?: string | null) => {
    saveHomeReplyDraft({
      mode: "rewrite",
      draftReply: draftText,
      roleBackground: role || undefined,
    });
    toast.success("已带回回复页（润色模式）");
    navigate("/app");
  };

  const handleContinueFromLegacy = async (historyItem: FavoriteItem, suggestion: SuggestionCardData) => {
    try {
      const res = await replyChatAPI.createSession({
        historyId: historyItem.id,
        suggestionId: suggestion.id,
        sentReply: suggestion.content,
      });
      if (res?.code === 200 && res?.data?.id) {
        toast.success("已开启继续聊会话");
        navigate(`/reply-chat/${res.data.id}`);
      } else {
        throw new Error(res?.message || "创建会话失败");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "创建会话失败");
    }
  };

  const handleDeleteLegacy = async (item: FavoriteItem) => {
    try {
      if (item.personProfileId) {
        await profileAPI.deleteProfileHistory(item.personProfileId, item.id);
      } else {
        await replyAPI.deleteHistory(item.id);
      }
      toast.success("已删除收藏记录");
      setFavorites((prev) => prev.filter((fav) => fav.id !== item.id));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "操作失败");
    }
  };

  const handleToggleLegacyFavorite = async (item: FavoriteItem) => {
    try {
      if (item.personProfileId) {
        await profileAPI.toggleProfileHistoryFavorite(item.personProfileId, item.id);
      } else {
        await replyAPI.toggleFavorite(item.id);
      }
      setFavorites((prev) => prev.filter((fav) => fav.id !== item.id));
      toast.success("已取消收藏");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "操作失败");
    }
  };

  const filteredPhrases = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return phrases.filter((item) => {
      if (folderFilter && item.folder !== folderFilter) return false;
      if (activeScene !== "全部" && (item.sceneTag || "通用") !== activeScene) {
        return false;
      }
      if (!kw) return true;
      return `${item.folder || ""} ${item.tags || ""} ${item.content} ${item.reason || ""} ${item.styleLabel || ""} ${
        item.roleBackground || ""
      } ${item.sceneTag || ""}`
        .toLowerCase()
        .includes(kw);
    });
  }, [phrases, activeScene, keyword, folderFilter]);

  const filteredLegacy = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return favorites;
    return favorites.filter(
      (item) =>
        (item.chatContent || "").toLowerCase().includes(kw) ||
        (item.roleBackground || "").toLowerCase().includes(kw) ||
        (item.userIntent || "").toLowerCase().includes(kw),
    );
  }, [favorites, keyword]);

  return (
    <PageShell activePage="favorites" maxWidthClass="max-w-5xl">
      <div className="mb-4 sm:mb-5 flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-3">
        <div>
          <div className="flex items-center justify-between gap-3 sm:block">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">个人话术素材库</h1>
            <Button
              type="button"
              size="sm"
              onClick={openCreatePhrase}
              className="h-8.5 shrink-0 gap-1 rounded-xl bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs active:scale-[0.98] sm:hidden"
            >
              <Plus className="size-3.5" />
              <span>新建话术</span>
            </Button>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
            沉淀真正好用的单条高情商表达，按场景随时检索复用
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索话术、对象或标签…"
              className="h-9 rounded-xl border-border bg-card pl-9 text-sm shadow-none"
            />
          </div>
          <Button
            type="button"
            onClick={openCreatePhrase}
            className="hidden h-9 shrink-0 gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-none sm:inline-flex"
          >
            <Plus className="size-4" />
            <span>新建话术</span>
          </Button>
        </div>
      </div>

      {/* Sub-tabs: 横向滑动切换，点击自动居中 */}
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          ref={subTabsRef}
          className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-border bg-card p-1 scroll-smooth"
        >
          <button
            ref={(el) => {
              subTabItemRefs.current.phrases = el;
            }}
            type="button"
            onClick={() => setActiveTab("phrases")}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
              activeTab === "phrases"
                ? "bg-tone-indigo-soft text-tone-indigo"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
            }`}
          >
            <Bookmark className="size-3.5" />
            <span>我的话术</span>
          </button>
          <button
            ref={(el) => {
              subTabItemRefs.current.recent = el;
            }}
            type="button"
            onClick={() => setActiveTab("recent")}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
              activeTab === "recent"
                ? "bg-tone-indigo-soft text-tone-indigo"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
            }`}
          >
            <Clock className="size-3.5" />
            <span>最近使用</span>
          </button>
          <Link
            href="/reply-chat-history"
            className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            历史记录
          </Link>
          <button
            ref={(el) => {
              subTabItemRefs.current.legacy = el;
            }}
            type="button"
            onClick={() => setActiveTab("legacy")}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
              activeTab === "legacy"
                ? "bg-tone-indigo-soft text-tone-indigo"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
            }`}
          >
            <Heart className="size-3.5" />
            <span>旧收藏 ({favorites.length})</span>
          </button>
        </div>

        {activeTab === "phrases" && (
          <div
            ref={sceneTabsRef}
            className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 scroll-smooth"
          >
            {SCENE_TAGS.map((tag) => (
              <button
                key={tag}
                ref={(el) => {
                  sceneItemRefs.current[tag] = el;
                }}
                type="button"
                onClick={() => setActiveScene(tag)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs transition-colors active:scale-[0.97] ${
                  activeScene === tag
                    ? "border-tone-coral-border bg-tone-coral-soft font-medium text-tone-coral"
                    : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === "phrases" && (phrases.some((p) => Boolean(p.folder)) || selected.length > 0) && (
        <div className="mb-4 flex items-center gap-2 flex-wrap">
          {phrases.some((p) => Boolean(p.folder)) && (
            <Select
              value={folderFilter || "__ALL__"}
              onValueChange={(val) => setFolderFilter(val === "__ALL__" ? "" : val)}
            >
              <SelectTrigger
                aria-label="筛选文件夹"
                className="h-9 w-auto min-w-[132px] max-w-[200px] rounded-xl border-border bg-card px-3 text-xs font-medium shadow-none"
              >
                <SelectValue placeholder="全部文件夹" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="__ALL__">全部文件夹</SelectItem>
                {Array.from(new Set(phrases.map((p) => p.folder).filter(Boolean))).map((name) => (
                  <SelectItem key={name} value={name!}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {selected.length > 0 && (
            <>
              <Button
                disabled={moving}
                variant="outline"
                onClick={() => {
                  setBatchTargetFolder(folderFilter);
                  setBatchMoveOpen(true);
                }}
              >
                移动 {selected.length} 条
              </Button>
              <Button
                disabled={moving}
                variant="destructive"
                onClick={() => setBatchDeleteOpen(true)}
              >
                删除
              </Button>
              <Button variant="ghost" onClick={() => setSelected([])}>
                取消选择
              </Button>
            </>
          )}
        </div>
      )}
      {activeTab === "recent" ? (
        <section className="space-y-3">
          <div className="flex justify-between items-center text-xs text-muted-foreground">
            本机最近 50 条复制或已发送的表达
            <Button
              variant="ghost"
              onClick={() => {
                storeLocal(uid + ":recent", null);
                setRecent([]);
              }}
            >
              清空
            </Button>
          </div>
          {!recent.length && (
            <p className="py-8 text-center text-muted-foreground">
              复制或记为已发送后，就能在这里找回。
            </p>
          )}
          {recent
            .filter((r) => r.content.toLowerCase().includes(keyword.trim().toLowerCase()))
            .map((r) => (
              <div className="warm-card space-y-2.5 p-4" key={r.time}>
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="rounded-full bg-secondary px-2 py-0.5 font-medium text-foreground/80">
                    {r.action}
                  </span>
                  <span className="tabular-nums">{new Date(r.time).toLocaleString()}</span>
                </div>
                <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-foreground">
                  {r.content}
                </p>
                <div className="flex items-center gap-2 border-t border-border/80 pt-2.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8.5 rounded-lg text-xs"
                    onClick={() => handleCopyPhrase(String(r.time), r.content)}
                  >
                    <Copy className="mr-1 size-3.5" />
                    复制
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8.5 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => handleSendToWorkspace(r.content)}
                  >
                    去润色
                  </Button>
                </div>
              </div>
            ))}
        </section>
      ) : activeTab === "phrases" ? (
        isLoadingPhrases ? (
          <div className="warm-card flex justify-center py-14">
            <Spinner />
          </div>
        ) : phrases.length === 0 ? (
          <div className="warm-card flex flex-col items-center px-6 py-14 text-center">
            <IllustrationEmptyRecords className="mb-4 size-18" />
            <p className="text-base font-medium text-foreground">你的个人话术库还是空的</p>
            <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted-foreground">
              看到顺眼的单条回复时，点击右上角「存话术」，或手动新建你常用的委婉拒绝/安抚金句。
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <Button
                type="button"
                onClick={openCreatePhrase}
                variant="outline"
                className="rounded-xl border-border bg-card"
              >
                手动新建一条
              </Button>
              <Link href="/app">
                <Button className="rounded-xl bg-primary px-5 text-primary-foreground">
                  去生成回复
                </Button>
              </Link>
            </div>
          </div>
        ) : filteredPhrases.length === 0 ? (
          <div className="warm-card py-12 text-center text-sm text-muted-foreground">
            当前筛选条件下没有匹配的话术。
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            {filteredPhrases.map((phrase) => {
              const tone = getStyleTone(phrase.styleLabel || undefined);
              const StyleIcon = tone.icon;
              const isCopied = copiedId === phrase.id;

              return (
                <article
                  key={phrase.id}
                  className={`warm-card warm-card-hover flex flex-col justify-between gap-3 p-4 sm:p-5 ${
                    phrase.isPinned ? "border-tone-coral-border bg-tone-coral-soft/35" : ""
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="checkbox"
                          aria-label="选择话术"
                          className="size-4 shrink-0 rounded accent-primary"
                          checked={selected.includes(phrase.id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, phrase.id]
                                : selected.filter((id) => id !== phrase.id),
                            )
                          }
                        />
                        {phrase.folder && <span className="text-xs break-all">{phrase.folder}</span>}
                        {phrase.tags && (
                          <span className="text-xs text-primary break-all">{phrase.tags}</span>
                        )}
                        {phrase.isPinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-tone-coral-soft px-2 py-0.5 text-[10px] font-semibold text-tone-coral">
                            <Pin className="size-2.5 fill-current" />
                            置顶
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tone.badgeClass}`}
                        >
                          <StyleIcon className="size-3 shrink-0" />
                          <span>{phrase.styleLabel || "自然得体"}</span>
                        </span>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                          {phrase.sceneTag || "通用"}
                        </span>
                        {phrase.roleBackground && (
                          <span className="rounded-full border border-border/80 px-2 py-0.5 text-[11px] text-muted-foreground">
                            {phrase.roleBackground}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(phrase)}
                          title={phrase.isPinned ? "取消置顶" : "置顶"}
                          aria-label={phrase.isPinned ? "取消置顶" : "置顶"}
                          className={`inline-flex size-8 items-center justify-center rounded-lg transition-colors active:scale-95 ${
                            phrase.isPinned
                              ? "text-tone-coral bg-tone-coral-soft"
                              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <Pin className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPhrase(phrase)}
                          title="编辑话术"
                          aria-label="编辑话术"
                          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletePhraseTarget(phrase)}
                          title="删除话术"
                          aria-label="删除话术"
                          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive active:scale-95"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="whitespace-pre-wrap text-[15px] leading-7 text-foreground">
                      {phrase.content}
                    </p>

                    {phrase.reason && (
                      <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-5 text-muted-foreground">
                        {phrase.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border/80 pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyPhrase(phrase.id, phrase.content)}
                      className={`h-8 gap-1.5 rounded-lg border-border bg-card text-xs shadow-none ${
                        isCopied ? "border-tone-sage-border bg-tone-sage-soft text-tone-sage" : "hover:bg-secondary"
                      }`}
                    >
                      {isCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      {isCopied ? "已复制" : "复制"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSendToWorkspace(phrase.content, phrase.roleBackground)}
                      className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      带回润色
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : isLoadingLegacy ? (
        <div className="warm-card flex justify-center py-14">
          <Spinner />
        </div>
      ) : filteredLegacy.length === 0 ? (
        <div className="warm-card py-12 text-center text-sm text-muted-foreground">
          暂无历史整组收藏记录。
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredLegacy.map((item) => {
            const profile = item.personProfileId ? profileSummaryMap[item.personProfileId] : undefined;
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
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${palette.badgeClass}`}
                        >
                          {profile?.name || "档案人物"}
                        </span>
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
                    <p className="line-clamp-2 text-sm font-medium text-foreground">
                      {item.chatContent || "（历史截图识别记录，原图已销毁）"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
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
                      onClick={() => handleToggleLegacyFavorite(item)}
                      title="取消收藏"
                      className="size-8 rounded-lg bg-tone-coral-soft/70 text-tone-coral"
                    >
                      <Heart className="size-4 fill-[#D96B4F] text-tone-coral" />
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
                            onClick={() => handleDeleteLegacy(item)}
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
                      {item.suggestions?.map((suggestion) => (
                        <ReplySuggestionCard
                          key={suggestion.id}
                          suggestion={suggestion}
                          onCopy={async (text) => {
                            await navigator.clipboard.writeText(text);
                            toast.success("已复制到剪贴板");
                          }}
                          onContinue={(s) => handleContinueFromLegacy(item, s)}
                          secondaryAction={{
                            label: "带回回复页",
                            onClick: (s) => handleSendToWorkspace(s.content, item.roleBackground),
                          }}
                          compact
                        />
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Phrase Dialog */}
      <Dialog open={phraseDialogOpen} onOpenChange={setPhraseDialogOpen}>
        <DialogContent className="rounded-2xl border-border sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editingPhrase ? "编辑个人话术" : "新建个人话术"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              保存你常用的高情商回复模板，方便下次在关键场景里一键复制或继续润色。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <Input
              placeholder="文件夹名称"
              maxLength={64}
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            />
            <Input
              placeholder="自定义标签，空格分隔"
              maxLength={255}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">话术内容</label>
              <VoiceTextareaShell
                label="语音输入话术内容"
                onTranscript={(t) => setPhraseContent((prev) => appendVoiceText(prev, t))}
              >
                <Textarea
                  value={phraseContent}
                  onChange={(e) => setPhraseContent(e.target.value)}
                  rows={4}
                  placeholder="输入你想收藏的高情商回复内容…"
                  className="rounded-xl border-border bg-secondary/35 pb-11 text-sm leading-relaxed"
                />
              </VoiceTextareaShell>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">场景分类</label>
              <div className="flex flex-wrap gap-1.5">
                {EDIT_SCENE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setPhraseSceneTag(tag)}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      phraseSceneTag === tag
                        ? "border-tone-coral-border bg-tone-coral-soft font-medium text-tone-coral"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">适用对象</label>
                <Input
                  value={phraseRole}
                  onChange={(e) => setPhraseRole(e.target.value)}
                  placeholder="如：同事、伴侣、客户"
                  className="h-9 rounded-xl border-border text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">风格标签</label>
                <Input
                  value={phraseStyle}
                  onChange={(e) => setPhraseStyle(e.target.value)}
                  placeholder="如：温和边界、轻松幽默"
                  className="h-9 rounded-xl border-border text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">备注 / 适用时机（选填）</label>
              <Input
                value={phraseReason}
                onChange={(e) => setPhraseReason(e.target.value)}
                placeholder="记录什么时候用这句话最有效…"
                className="h-9 rounded-xl border-border text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPhraseDialogOpen(false)}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={isSavingPhrase || !phraseContent.trim()}
              onClick={handleSavePhraseForm}
              className="rounded-xl bg-primary text-primary-foreground"
            >
              {isSavingPhrase ? "保存中..." : "保存话术"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 单条删除确认弹窗（替代原生 confirm） */}
      <AlertDialog
        open={!!deletePhraseTarget}
        onOpenChange={(v) => !v && setDeletePhraseTarget(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除这条话术？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后无法恢复，但不会影响历史对话记录。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletePhraseTarget) {
                  void handleDeletePhrase(deletePhraseTarget.id);
                  setDeletePhraseTarget(null);
                }
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 批量删除确认弹窗（替代原生 confirm） */}
      <AlertDialog open={batchDeleteOpen} onOpenChange={(v) => !moving && setBatchDeleteOpen(v)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除选中的 {selected.length} 条话术？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后无法恢复，但不会影响历史对话记录。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={moving} className="rounded-xl">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={moving}
              onClick={(e) => {
                e.preventDefault();
                void executeBatchChange(true);
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {moving ? "删除中..." : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 批量移动到文件夹弹窗（替代原生 prompt） */}
      <Dialog open={batchMoveOpen} onOpenChange={(v) => !moving && setBatchMoveOpen(v)}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>移动 {selected.length} 条话术到文件夹</DialogTitle>
            <DialogDescription>
              输入新文件夹名称或点击已有文件夹；留空则取消文件夹分类
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              value={batchTargetFolder}
              onChange={(e) => setBatchTargetFolder(e.target.value)}
              maxLength={64}
              placeholder="如：职场催办、伴侣哄人（留空取消分类）"
              className="h-10 rounded-xl text-base sm:text-sm"
            />
            {Array.from(new Set(phrases.map((p) => p.folder).filter(Boolean))).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setBatchTargetFolder("")}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    batchTargetFolder === ""
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  未分类
                </button>
                {Array.from(new Set(phrases.map((p) => p.folder).filter(Boolean))).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setBatchTargetFolder(name!)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                      batchTargetFolder === name
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={moving}
              onClick={() => setBatchMoveOpen(false)}
              className="rounded-xl"
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={moving}
              onClick={() => void executeBatchChange(false, batchTargetFolder)}
              className="rounded-xl bg-primary text-primary-foreground"
            >
              {moving ? "移动中..." : "确认移动"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
