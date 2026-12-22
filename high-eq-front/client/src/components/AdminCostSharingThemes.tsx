import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FolderPlus,
  Gift,
  Image as ImageIcon,
  Info,
  Layers,
  Lock,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Ticket,
  Trash2,
  Unlock,
  Upload,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ThemePhonePreview } from "@/components/ThemePhonePreview";

interface ThemeCategory {
  key: string;
  label: string;
  sortOrder: number;
  enabled: boolean;
}

interface ThemePack {
  key: string;
  slug: string;
  name: string;
  categoryKey: string;
  category: string;
  badge: string;
  tagline: string;
  isDark: boolean;
  bgColor: string;
  bgMode: string;
  accentColor: string;
  swatches: string[];
  posterUrl: string;
  fabUrl: string;
  fabAnimUrl?: string | null;
  fabImageFit: string;
  backgrounds: Record<string, string>;
  stickers: Record<string, string>;
  quickMenuIcons: Record<string, string>;
  cards: Record<string, unknown>[];
  sortOrder: number;
  unlockMode?: "FREE" | "TICKET" | string;
  priceCents?: number;
  enabled: boolean;
}

interface AdminAccountEntitlement {
  accountId: number;
  displayName: string;
  themeUnlimited: boolean;
  tickets: number;
  extraSlots: number;
  maxSlots: number;
  invitedCount: number;
  savedThemeCount: number;
  unlockedPackCount: number;
}

interface ThemeCatalogResponse {
  version: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  categories: ThemeCategory[];
  packs: ThemePack[];
}

interface OssOrphanItem {
  key: string;
  publicUrl: string;
  thumbUrl: string;
  group: string;
  sizeBytes: number;
  lastModifiedEpochMs: number;
  inSeedFallback: boolean;
}

interface OssOrphanScanResponse {
  scope: string;
  minAgeHours: number;
  totalOssScanned: number;
  totalDbReferenced: number;
  skippedRecentCount: number;
  orphanCount: number;
  totalOrphanBytes: number;
  orphans: OssOrphanItem[];
}

interface OssOrphanDeleteResponse {
  requestedCount: number;
  deletedCount: number;
  skippedReferencedCount: number;
  failedCount: number;
  deletedBytes: number;
  deletedKeys: string[];
  skippedReferencedKeys: string[];
  failedKeys: string[];
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatEpochShort(ms: number): string {
  if (!ms) return "-";
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "-";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const OSS_THEME_BASE = "https://image.higheq.top/cost-sharing/official-themes";

interface ImageSizeSpec {
  slot: string;
  fileName: string;
  span: string;
  size2x: string;
  ratio: string;
  ratioNum: number;
  tip: string;
}

const IMAGE_SIZE_SPECS: ImageSizeSpec[] = [
  {
    slot: "主题主画报 / 画报大卡",
    fileName: "poster.jpg（动图 poster_anim.gif）",
    span: "posterUrl / span-12x2",
    size2x: "1080 × 810 px（动图 560×420）",
    ratio: "4:3 横图",
    ratioNum: 1080 / 810,
    tip: "主题商店封面 + 首页中央大画报；JPG 质量 86%～88%，动图 24 帧",
  },
  {
    slot: "灵动记账悬浮挂件",
    fileName: "fab.png（动图 fab_anim.gif）",
    span: "fabUrl / fabAnimUrl",
    size2x: "360 × 360 px（动图 200×200）",
    ratio: "1:1 正方透明",
    ratioNum: 1.0,
    tip: "务必透明底 PNG/GIF（贴纸或圆形描边挂件），主体居中四周留 10% 边距",
  },
  {
    slot: "顶部收支核心横卡",
    fileName: "bg_summary.jpg（动图 .gif）",
    span: "span-12（整行横卡）",
    size2x: "1080 × 440 px（动图 640×260）",
    ratio: "2.45:1 宽横幅",
    ratioNum: 1080 / 440,
    tip: "左侧 ~46% 无缝纯色羽化留白给金额大数字，右侧放插画主视觉",
  },
  {
    slot: "预算 / 近期账单大卡",
    fileName: "bg_budget.jpg",
    span: "span-12x2（整行大卡）",
    size2x: "1080 × 560 px",
    ratio: "1.93:1 大横卡",
    ratioNum: 1080 / 560,
    tip: "画面柔和留白，右下角可做低透明度点缀，避免干扰圆环和数字",
  },
  {
    slot: "1/3 中方卡（一行 3 张）",
    fileName: "card_1.jpg ~ card_4.jpg",
    span: "span-4",
    size2x: "480 × 440 px",
    ratio: "12:11 略横方卡",
    ratioNum: 480 / 440,
    tip: "等比精裁不拉伸，顶部适当加柔和渐变护底，保障分类名与金额清晰",
  },
  {
    slot: "1/4 小方卡（一行 4 张）",
    fileName: "card_1.jpg ~ card_4.jpg",
    span: "span-3",
    size2x: "480 × 480 px",
    ratio: "1:1 正方小卡",
    ratioNum: 1.0,
    tip: "适合贴纸/角色特写风格，保证小尺寸下仍清晰不杂乱",
  },
  {
    slot: "半宽横卡（一行 2 张）",
    fileName: "bg_half_1.jpg / bg_half_2.jpg",
    span: "span-6",
    size2x: "540 × 360 px",
    ratio: "3:2 半宽横卡",
    ratioNum: 540 / 360,
    tip: "可做左右连景双卡，中缝衔接更出片",
  },
  {
    slot: "半宽 2×2 大画报",
    fileName: "poster_tall.jpg",
    span: "span-6x2",
    size2x: "540 × 600 px",
    ratio: "9:10 略竖",
    ratioNum: 540 / 600,
    tip: "适合配右侧 4 张 span-3 小卡组成杂志拼图首页",
  },
];

function buildStandardThemeTemplate(slug = "my-new-theme", defaultCategoryKey = "sweet") {
  const safeSlug = slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-") || "my-new-theme";
  const base = `${OSS_THEME_BASE}/${safeSlug}`;
  const uidPrefix = safeSlug.replace(/[^a-z0-9]/g, "").slice(0, 6) || "tpl";
  return {
    _imageSizeGuide: {
      "说明": "保存时会自动忽略 _imageSizeGuide 字段；把图片按下方实产标准尺寸切好并上传到 OSS 目录 official-themes/<你的slug>/，再点「一键替换 OSS 目录」即可。",
      "poster.jpg": "1080×810 px (4:3，动图版 poster_anim.gif 为 560×420) — 主题封面主画报 / span-12x2 画报卡",
      "fab.png": "360×360 px (1:1 透明底 PNG，动图版 fab_anim.gif 为 200×200) — 首页右下角悬浮记账挂件",
      "bg_summary.jpg": "1080×440 px (2.45:1 宽横幅，动图版 640×260，左侧留白) — 顶部收支核心横卡 span-12",
      "bg_budget.jpg": "1080×560 px (1.93:1 大横卡) — 圆环预算大卡 span-12x2",
      "card_1.jpg ~ card_4.jpg": "480×440 px (12:11，span-4 一行3卡) 或 480×480 px (1:1，span-3 一行4卡)",
      "bg_half_1.jpg / bg_half_2.jpg": "540×360 px (3:2，可选 span-6 半宽横卡)",
      "poster_tall.jpg": "540×600 px (9:10，可选 span-6x2 半宽2×2大画报)",
    },
    key: `official-${safeSlug}`,
    slug: safeSlug,
    name: "我的新精品主题",
    categoryKey: defaultCategoryKey || "sweet",
    badge: "新品推荐",
    tagline: "一句话氛围描述 · 含专属首页卡片排布与灵动贴图",
    isDark: false,
    bgColor: "#FFF5F8",
    bgMode: "soft-gradient",
    accentColor: "#FF5C93",
    swatches: ["#FFF5F8", "#FFD6E5", "#FF5C93"],
    posterUrl: `${base}/poster.jpg`,
    fabUrl: `${base}/fab.png`,
    fabAnimUrl: "",
    fabImageFit: "sticker",
    backgrounds: {
      summary: `${base}/bg_summary.jpg`,
      budget: `${base}/bg_budget.jpg`,
      poster: `${base}/poster.jpg`,
      cat1: `${base}/card_1.jpg`,
      cat2: `${base}/card_2.jpg`,
      cat3: `${base}/card_3.jpg`,
    },
    stickers: {},
    quickMenuIcons: {
      voice: `${base}/fab.png`,
      text: `${base}/card_1.jpg`,
      manual: `${base}/card_2.jpg`,
      template: `${base}/card_3.jpg`,
    },
    cards: [
      {
        uid: `${uidPrefix}_sum`,
        type: "summary",
        span: "span-12",
        bgColor: "#FFF5F8",
        bgOpacity: 96,
        bgImage: `${base}/bg_summary.jpg`,
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 50,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 0,
        textColor: "#3D2330",
        fontScale: "md",
        textAlign: "left",
        textVAlign: "",
        textBgMode: "none",
        cfg: { fields: ["expense", "income", "balance"], summarySlides: [] },
      },
      {
        uid: `${uidPrefix}_food`,
        type: "category",
        span: "span-4",
        bgColor: "#FFFFFF",
        bgOpacity: 96,
        bgImage: `${base}/card_1.jpg`,
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 80,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 0,
        textColor: "#3D2330",
        fontScale: "md",
        textAlign: "left",
        textVAlign: "",
        textBgMode: "none",
        cfg: { categoryKey: "cat_food", categoryName: "饮食", entryType: "EXPENSE", period: "month" },
      },
      {
        uid: `${uidPrefix}_shop`,
        type: "category",
        span: "span-4",
        bgColor: "#FFFFFF",
        bgOpacity: 96,
        bgImage: `${base}/card_2.jpg`,
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 80,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 0,
        textColor: "#3D2330",
        fontScale: "md",
        textAlign: "left",
        textVAlign: "",
        textBgMode: "none",
        cfg: { categoryKey: "cat_shopping", categoryName: "购物", entryType: "EXPENSE", period: "month" },
      },
      {
        uid: `${uidPrefix}_week`,
        type: "period",
        span: "span-4",
        bgColor: "#FFFFFF",
        bgOpacity: 96,
        bgImage: `${base}/card_3.jpg`,
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 80,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 0,
        textColor: "#3D2330",
        fontScale: "md",
        textAlign: "left",
        textVAlign: "",
        textBgMode: "none",
        cfg: { period: "week", periods: ["week", "day", "month"] },
      },
      {
        uid: `${uidPrefix}_pos`,
        type: "poster",
        span: "span-12x2",
        bgColor: "#FFF5F8",
        bgOpacity: 100,
        bgImage: `${base}/poster.jpg`,
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 50,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 0,
        textColor: "#FFFFFF",
        fontScale: "lg",
        textAlign: "center",
        textVAlign: "top",
        textBgMode: "none",
        cfg: { overlayMode: "slogan", slogan: "今天也要开心记账 ✨" },
      },
      {
        uid: `${uidPrefix}_bud`,
        type: "budget",
        span: "span-12x2",
        bgColor: "#FFFFFF",
        bgOpacity: 96,
        bgImage: `${base}/bg_budget.jpg`,
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 50,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 8,
        textColor: "#3D2330",
        fontScale: "md",
        textAlign: "left",
        textVAlign: "",
        textBgMode: "none",
        cfg: { scope: "book", bookFilter: "all", budgetSlides: [], showDailyHint: true },
      },
      {
        uid: `${uidPrefix}_rec`,
        type: "recent",
        span: "span-12x2",
        bgColor: "#FFFFFF",
        bgOpacity: 96,
        bgImage: "",
        bgFit: "cover",
        bgPosX: 50,
        bgPosY: 50,
        bgScale: 100,
        bgImageOpacity: 100,
        bgRadius: 20,
        bgMask: 0,
        textColor: "#3D2330",
        fontScale: "md",
        textAlign: "left",
        textVAlign: "",
        textBgMode: "none",
        cfg: { limit: 3, filter: "all", filters: ["all", "expense"] },
      },
    ],
    sortOrder: 15,
    unlockMode: "TICKET",
    priceCents: 290,
    enabled: true,
  };
}

interface ExtractedImageItem {
  label: string;
  url: string;
  recommendedSize: string;
  targetRatio: number;
}

function recommendedSpecForSpan(span?: string, type?: string): { size: string; ratio: number } {
  if (type === "poster" && span === "span-12x2") {
    return { size: "1080×810 (4:3)", ratio: 1080 / 810 };
  }
  switch (span) {
    case "span-12":
      return { size: "1080×440 (2.45:1)", ratio: 1080 / 440 };
    case "span-12x2":
      return { size: "1080×560 (1.93:1)", ratio: 1080 / 560 };
    case "span-6":
      return { size: "540×360 (3:2)", ratio: 540 / 360 };
    case "span-6x2":
      return { size: "540×600 (9:10)", ratio: 540 / 600 };
    case "span-4":
      return { size: "480×440 (12:11)", ratio: 480 / 440 };
    case "span-3":
      return { size: "480×480 (1:1)", ratio: 1.0 };
    default:
      return { size: "1080×810 (4:3)", ratio: 1080 / 810 };
  }
}

function authHeaders() {
  const token = localStorage.getItem("access_token");
  return { Authorization: `Bearer ${token}` };
}

export function AdminCostSharingThemes() {
  const [catalog, setCatalog] = useState<ThemeCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [maintenanceMsgDraft, setMaintenanceMsgDraft] = useState("");
  const [evictingCache, setEvictingCache] = useState(false);

  const [busyCategoryKey, setBusyCategoryKey] = useState<string | null>(null);
  const [busyPackKey, setBusyPackKey] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatKey, setNewCatKey] = useState("");
  const [newCatLabel, setNewCatLabel] = useState("");
  const [newCatSort, setNewCatSort] = useState("50");
  const [creatingCat, setCreatingCat] = useState(false);

  // 拉新兑换券总开关 + 用户白名单与权益状态
  const [referralGateEnabled, setReferralGateEnabled] = useState<boolean>(true);
  const [savingGate, setSavingGate] = useState(false);
  const [accounts, setAccounts] = useState<AdminAccountEntitlement[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState("");
  const [accountKeyword, setAccountKeyword] = useState("");
  const [submittedKeyword, setSubmittedKeyword] = useState("");
  const [busyAccountId, setBusyAccountId] = useState<number | null>(null);
  const [editingAccount, setEditingAccount] = useState<AdminAccountEntitlement | null>(null);
  const [editTicketsDraft, setEditTicketsDraft] = useState("0");
  const [editExtraSlotsDraft, setEditExtraSlotsDraft] = useState("0");

  // JSON 导入 / 编辑主题弹窗状态
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonModalMode, setJsonModalMode] = useState<"create" | "edit">("create");
  const [jsonDraft, setJsonDraft] = useState("");
  const [jsonSlugHelper, setJsonSlugHelper] = useState("");
  const [savingJsonPack, setSavingJsonPack] = useState(false);
  const [showSizeGuide, setShowSizeGuide] = useState(true);
  const [jsonPreviewTab, setJsonPreviewTab] = useState<"phone" | "images">("phone");
  const [previewPack, setPreviewPack] = useState<ThemePack | null>(null);
  const [imageProbeMap, setImageProbeMap] = useState<
    Record<string, { status: "ok" | "error"; w?: number; h?: number }>
  >({});

  // OSS 废弃图片扫描与清理弹层状态
  const [ossModalOpen, setOssModalOpen] = useState(false);
  const [ossScope, setOssScope] = useState<"official-themes" | "user-uploads" | "all">("official-themes");
  const [ossMinAgeHours, setOssMinAgeHours] = useState<number>(24);
  const [ossScanning, setOssScanning] = useState(false);
  const [ossDeleting, setOssDeleting] = useState(false);
  const [ossError, setOssError] = useState("");
  const [ossScanResult, setOssScanResult] = useState<OssOrphanScanResponse | null>(null);
  const [selectedOrphanKeys, setSelectedOrphanKeys] = useState<Set<string>>(new Set());

  const runOssOrphanScan = useCallback(
    async (
      targetScope: "official-themes" | "user-uploads" | "all" = ossScope,
      targetHours: number = ossMinAgeHours
    ) => {
      setOssScanning(true);
      setOssError("");
      try {
        const res = await axios.get("/api/admin/cost-sharing/themes/oss/orphans", {
          headers: authHeaders(),
          params: { scope: targetScope, minAgeHours: targetHours },
        });
        const data: OssOrphanScanResponse | null = res.data?.data ?? null;
        setOssScanResult(data);
        // 默认只自动勾选「完全无引用（非种子兜底）」的图片，带种子兜底告警的不默认勾选
        const safeKeys = new Set(
          (data?.orphans || []).filter((item) => !item.inSeedFallback).map((item) => item.key)
        );
        setSelectedOrphanKeys(safeKeys);
      } catch (err: any) {
        setOssError(
          err?.response?.data?.message ||
            err?.message ||
            "扫描 OSS 废弃图片失败，请确认两端后端已部署最新接口"
        );
      } finally {
        setOssScanning(false);
      }
    },
    [ossScope, ossMinAgeHours]
  );

  const handleOpenOssModal = () => {
    setOssModalOpen(true);
    runOssOrphanScan(ossScope, ossMinAgeHours);
  };

  const ossGroupedOrphans = useMemo(() => {
    const groups = new Map<string, OssOrphanItem[]>();
    for (const item of ossScanResult?.orphans || []) {
      const list = groups.get(item.group) || [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries()).map(([group, items]) => ({
      group,
      items,
      totalBytes: items.reduce((sum, it) => sum + (it.sizeBytes || 0), 0),
    }));
  }, [ossScanResult]);

  const selectedOrphanBytes = useMemo(() => {
    let total = 0;
    for (const item of ossScanResult?.orphans || []) {
      if (selectedOrphanKeys.has(item.key)) total += item.sizeBytes || 0;
    }
    return total;
  }, [ossScanResult, selectedOrphanKeys]);

  const toggleSelectOrphanKey = (key: string) => {
    setSelectedOrphanKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectOrphanGroup = (items: OssOrphanItem[]) => {
    const allSelected = items.every((it) => selectedOrphanKeys.has(it.key));
    setSelectedOrphanKeys((prev) => {
      const next = new Set(prev);
      for (const it of items) {
        if (allSelected) next.delete(it.key);
        else next.add(it.key);
      }
      return next;
    });
  };

  const handleSelectAllSafeOrphans = () => {
    const safe = (ossScanResult?.orphans || [])
      .filter((it) => !it.inSeedFallback)
      .map((it) => it.key);
    setSelectedOrphanKeys(new Set(safe));
  };

  const handleDeleteSelectedOrphans = async () => {
    if (ossDeleting) return;
    const keys = Array.from(selectedOrphanKeys);
    if (!keys.length) {
      toast.error("请先勾选要删除的废弃图片");
      return;
    }
    const seedCount = (ossScanResult?.orphans || []).filter(
      (it) => selectedOrphanKeys.has(it.key) && it.inSeedFallback
    ).length;
    const extraWarn =
      seedCount > 0
        ? `\n\n⚠️ 注意：其中包含 ${seedCount} 张在种子兜底文件中仍有记录的图片，请确认不再需要后再删除。`
        : "";
    if (
      !window.confirm(
        `确定永久删除已选的 ${keys.length} 张 OSS 废弃图片（共 ${formatBytes(selectedOrphanBytes)}）吗？\n删除前后端会实时复检全库引用，若发现被引用将自动跳过。${extraWarn}`
      )
    ) {
      return;
    }

    setOssDeleting(true);
    try {
      const res = await axios.post(
        "/api/admin/cost-sharing/themes/oss/orphans/delete",
        { keys },
        { headers: authHeaders() }
      );
      const result: OssOrphanDeleteResponse | null = res.data?.data ?? null;
      const deleted = result?.deletedCount ?? 0;
      const skipped = result?.skippedReferencedCount ?? 0;
      const freed = formatBytes(result?.deletedBytes ?? 0);
      toast.success(
        skipped > 0
          ? `已清理 ${deleted} 张图片（释放 ${freed}），自动跳过 ${skipped} 张新产生引用的图片`
          : `已清理 ${deleted} 张废弃图片，共释放 ${freed}`
      );
      await runOssOrphanScan(ossScope, ossMinAgeHours);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "清理 OSS 废弃图片失败");
    } finally {
      setOssDeleting(false);
    }
  };

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/api/admin/cost-sharing/themes/catalog", {
        headers: authHeaders(),
      });
      const data: ThemeCatalogResponse | null = res.data?.data ?? null;
      setCatalog(data);
      if (data) {
        setMaintenanceMsgDraft(data.maintenanceMessage || "主题商店正在装修升级中，敬请期待 ✨");
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "加载主题配置失败，请确认小脑瓜后端已部署最新动态主题接口"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchGateAndAccounts = useCallback(async (keyword = "") => {
    setAccountsLoading(true);
    setAccountsError("");
    try {
      const [gateRes, accRes] = await Promise.all([
        axios.get("/api/admin/cost-sharing/themes/gate", { headers: authHeaders() }).catch(() => null),
        axios.get("/api/admin/cost-sharing/themes/accounts", {
          headers: authHeaders(),
          params: keyword.trim() ? { keyword: keyword.trim() } : undefined,
        }),
      ]);
      if (gateRes?.data?.data && typeof gateRes.data.data.referralGateEnabled === "boolean") {
        setReferralGateEnabled(gateRes.data.data.referralGateEnabled);
      }
      const list = Array.isArray(accRes.data?.data) ? accRes.data.data : [];
      setAccounts(list);
    } catch (err: any) {
      setAccountsError(
        err?.response?.data?.message ||
          err?.message ||
          "加载用户权益列表失败（请确认小脑瓜后端已部署最新拉新权益接口）"
      );
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
    fetchGateAndAccounts("");
  }, [fetchCatalog, fetchGateAndAccounts]);

  const handleToggleReferralGate = async (nextEnabled: boolean) => {
    if (savingGate) return;
    setSavingGate(true);
    try {
      const res = await axios.put(
        "/api/admin/cost-sharing/themes/gate",
        { referralGateEnabled: nextEnabled },
        { headers: authHeaders() }
      );
      const actual = res.data?.data?.referralGateEnabled;
      setReferralGateEnabled(typeof actual === "boolean" ? actual : nextEnabled);
      toast.success(
        nextEnabled
          ? "已开启拉新解锁与槽位限制（普通用户免费 3 槽位 + 4 套精品）"
          : "已开启全站限时免费体验（所有用户临时畅享全站主题与 30 槽位）"
      );
      fetchGateAndAccounts(accountKeyword);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "切换运营总开关失败");
    } finally {
      setSavingGate(false);
    }
  };

  const handleSearchAccounts = () => {
    const kw = accountKeyword.trim();
    setSubmittedKeyword(kw);
    fetchGateAndAccounts(kw);
  };

  const handleClearAccountSearch = () => {
    setAccountKeyword("");
    setSubmittedKeyword("");
    fetchGateAndAccounts("");
  };

  const handleUpdateAccountEntitlement = async (
    accountId: number,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    if (busyAccountId !== null) return;
    setBusyAccountId(accountId);
    try {
      const res = await axios.put(
        `/api/admin/cost-sharing/themes/accounts/${accountId}/entitlement`,
        payload,
        { headers: authHeaders() }
      );
      const updated: AdminAccountEntitlement | null = res.data?.data ?? null;
      if (updated) {
        setAccounts((prev) => prev.map((a) => (a.accountId === accountId ? updated : a)));
      }
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "更新用户权益失败");
    } finally {
      setBusyAccountId(null);
    }
  };

  const openEditAccountModal = (acc: AdminAccountEntitlement) => {
    setEditingAccount(acc);
    setEditTicketsDraft(String(acc.tickets ?? 0));
    setEditExtraSlotsDraft(String(acc.extraSlots ?? 0));
  };

  const handleSubmitEditAccount = async () => {
    if (!editingAccount) return;
    const tickets = Math.max(0, Math.min(999, Math.floor(Number(editTicketsDraft) || 0)));
    const extraSlots = Math.max(0, Math.min(27, Math.floor(Number(editExtraSlotsDraft) || 0)));
    await handleUpdateAccountEntitlement(
      editingAccount.accountId,
      { tickets, extraSlots },
      `已更新「${editingAccount.displayName}」权益（${tickets} 券，额外 +${extraSlots} 槽位）`
    );
    setEditingAccount(null);
  };

  const handleTogglePackUnlockMode = async (pack: ThemePack) => {
    if (busyPackKey) return;
    const nextMode = pack.unlockMode === "TICKET" ? "FREE" : "TICKET";
    setBusyPackKey(pack.key);
    try {
      await axios.post(
        "/api/admin/cost-sharing/themes/packs",
        {
          ...pack,
          unlockMode: nextMode,
        },
        { headers: authHeaders() }
      );
      toast.success(
        nextMode === "FREE"
          ? `「${pack.name}」已设为全站免费体验`
          : `「${pack.name}」已设为需 1 张装扮券解锁`
      );
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "切换解锁方式失败");
    } finally {
      setBusyPackKey(null);
    }
  };

  const handleToggleMaintenance = async (nextMode: boolean) => {
    if (savingMaintenance) return;
    setSavingMaintenance(true);
    try {
      const res = await axios.put(
        "/api/admin/cost-sharing/themes/maintenance",
        {
          maintenanceMode: nextMode,
          maintenanceMessage: maintenanceMsgDraft.trim() || "主题商店正在装修升级中，敬请期待 ✨",
        },
        { headers: authHeaders() }
      );
      const updated: ThemeCatalogResponse | null = res.data?.data ?? null;
      if (updated) {
        setCatalog(updated);
        setMaintenanceMsgDraft(updated.maintenanceMessage || "");
      }
      toast.success(
        nextMode
          ? "已开启「提审装修升级模式」：小程序主题库已隐藏全部官方素材"
          : "已恢复正常营业：小程序已重新展示全部已上架官方主题"
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "切换开关失败");
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleSaveMaintenanceMessage = async () => {
    if (savingMaintenance || !catalog) return;
    setSavingMaintenance(true);
    try {
      const res = await axios.put(
        "/api/admin/cost-sharing/themes/maintenance",
        {
          maintenanceMode: catalog.maintenanceMode,
          maintenanceMessage: maintenanceMsgDraft.trim() || "主题商店正在装修升级中，敬请期待 ✨",
        },
        { headers: authHeaders() }
      );
      const updated: ThemeCatalogResponse | null = res.data?.data ?? null;
      if (updated) {
        setCatalog(updated);
        setMaintenanceMsgDraft(updated.maintenanceMessage || "");
      }
      toast.success("提示文案已保存并立即生效");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "保存提示文案失败");
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleEvictCache = async () => {
    if (evictingCache) return;
    setEvictingCache(true);
    try {
      await axios.post("/api/admin/cost-sharing/themes/cache/evict", null, {
        headers: authHeaders(),
      });
      await fetchCatalog();
      toast.success("服务端主题缓存已刷新");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "刷新缓存失败");
    } finally {
      setEvictingCache(false);
    }
  };

  const handleToggleCategory = async (cat: ThemeCategory) => {
    if (busyCategoryKey) return;
    setBusyCategoryKey(cat.key);
    try {
      await axios.post(
        "/api/admin/cost-sharing/themes/categories",
        {
          key: cat.key,
          label: cat.label,
          sortOrder: cat.sortOrder,
          enabled: !cat.enabled,
        },
        { headers: authHeaders() }
      );
      toast.success(!cat.enabled ? `已启用类目「${cat.label}」` : `已停用类目「${cat.label}」（旗下主题同步隐藏）`);
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "更新类目状态失败");
    } finally {
      setBusyCategoryKey(null);
    }
  };

  const handleCreateCategory = async () => {
    const key = newCatKey.trim().toLowerCase();
    const label = newCatLabel.trim();
    const sortOrder = Number(newCatSort) || 50;
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(key)) {
      toast.error("类目 key 需为 2-40 位小写字母/数字/短横线，例如 retro");
      return;
    }
    if (!label) {
      toast.error("请填写类目展示名称");
      return;
    }
    setCreatingCat(true);
    try {
      await axios.post(
        "/api/admin/cost-sharing/themes/categories",
        { key, label, sortOrder, enabled: true },
        { headers: authHeaders() }
      );
      toast.success(`已新增类目「${label}」`);
      setNewCatKey("");
      setNewCatLabel("");
      setNewCatSort("50");
      setNewCatOpen(false);
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "新增类目失败");
    } finally {
      setCreatingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: ThemeCategory) => {
    if (busyCategoryKey) return;
    if (!window.confirm(`确认删除类目「${cat.label} (${cat.key})」吗？（仅无主题引用时可删除）`)) {
      return;
    }
    setBusyCategoryKey(cat.key);
    try {
      await axios.delete(`/api/admin/cost-sharing/themes/categories/${encodeURIComponent(cat.key)}`, {
        headers: authHeaders(),
      });
      toast.success(`已删除类目「${cat.label}」`);
      if (selectedCategory === cat.key) setSelectedCategory("all");
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "删除类目失败");
    } finally {
      setBusyCategoryKey(null);
    }
  };

  const handleTogglePack = async (pack: ThemePack) => {
    if (busyPackKey) return;
    setBusyPackKey(pack.key);
    try {
      await axios.post(
        "/api/admin/cost-sharing/themes/packs",
        {
          ...pack,
          enabled: !pack.enabled,
        },
        { headers: authHeaders() }
      );
      toast.success(!pack.enabled ? `已上架「${pack.name}」` : `已下架「${pack.name}」`);
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "更新主题上架状态失败");
    } finally {
      setBusyPackKey(null);
    }
  };

  const handleDeletePack = async (pack: ThemePack) => {
    if (busyPackKey) return;
    if (
      !window.confirm(
        `确认永久删除主题「${pack.name} (${pack.key})」吗？\n删除后将从官方主题库移除，若只是暂时隐藏建议点击「下架」。`
      )
    ) {
      return;
    }
    setBusyPackKey(pack.key);
    try {
      await axios.delete(`/api/admin/cost-sharing/themes/packs/${encodeURIComponent(pack.key)}`, {
        headers: authHeaders(),
      });
      toast.success(`已删除主题「${pack.name}」`);
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "删除主题失败");
    } finally {
      setBusyPackKey(null);
    }
  };

  const categoryCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of catalog?.packs || []) {
      map.set(p.categoryKey, (map.get(p.categoryKey) || 0) + 1);
    }
    return map;
  }, [catalog]);

  const filteredPacks = useMemo(() => {
    const list = catalog?.packs || [];
    if (selectedCategory === "all") return list;
    return list.filter((p) => p.categoryKey === selectedCategory);
  }, [catalog, selectedCategory]);

  const enabledPackCount = useMemo(
    () => (catalog?.packs || []).filter((p) => p.enabled).length,
    [catalog]
  );

  const whitelistCount = useMemo(
    () => accounts.filter((a) => a.themeUnlimited).length,
    [accounts]
  );

  // 未输入搜索词时默认仅展示已开启免限白名单的用户，避免平铺大量普通用户撑长页面
  const visibleAccounts = useMemo(
    () => (submittedKeyword ? accounts : accounts.filter((a) => a.themeUnlimited)),
    [accounts, submittedKeyword]
  );

  // 实时解析 JSON 编辑器里的结构与所有图片 URL，供预检缩略图与实测尺寸
  const parsedJsonState = useMemo(() => {
    if (!jsonModalOpen || !jsonDraft.trim()) {
      return { ok: false as const, error: "", data: null, images: [] as ExtractedImageItem[] };
    }
    try {
      const obj = JSON.parse(jsonDraft);
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
        return {
          ok: false as const,
          error: "根节点必须是 JSON 对象（{ ... }）",
          data: null,
          images: [] as ExtractedImageItem[],
        };
      }
      const images: ExtractedImageItem[] = [];
      const seen = new Set<string>();
      const pushImg = (label: string, url: unknown, size: string, ratio: number) => {
        if (typeof url !== "string") return;
        const clean = url.trim();
        if (!/^https?:\/\//i.test(clean) || seen.has(`${label}|${clean}`)) return;
        seen.add(`${label}|${clean}`);
        images.push({ label, url: clean, recommendedSize: size, targetRatio: ratio });
      };
      pushImg("主画报 posterUrl", obj.posterUrl, "1080×810 (4:3)", 1080 / 810);
      pushImg("悬浮挂件 fabUrl", obj.fabUrl, "360×360 (1:1)", 1.0);
      if (obj.fabAnimUrl) {
        pushImg("动图挂件 fabAnimUrl", obj.fabAnimUrl, "200×200 (1:1 GIF)", 1.0);
      }
      if (Array.isArray(obj.cards)) {
        obj.cards.forEach((c: any, idx: number) => {
          if (c && typeof c.bgImage === "string" && c.bgImage.trim()) {
            const spec = recommendedSpecForSpan(c.span, c.type);
            pushImg(
              `卡片#${idx + 1} ${c.type || "card"} (${c.span || ""})`,
              c.bgImage,
              spec.size,
              spec.ratio
            );
          }
        });
      }
      if (obj.backgrounds && typeof obj.backgrounds === "object") {
        Object.entries(obj.backgrounds).forEach(([k, v]) => {
          if (typeof v === "string" && v.trim() && !images.some((it) => it.url === v.trim())) {
            const guessSpan = k.toLowerCase().includes("summary")
              ? "span-12"
              : k.toLowerCase().includes("budget")
                ? "span-12x2"
                : k.toLowerCase().includes("half")
                  ? "span-6"
                  : k.toLowerCase().includes("cat")
                    ? "span-4"
                    : "poster";
            const spec = recommendedSpecForSpan(guessSpan);
            pushImg(`backgrounds.${k}`, v, spec.size, spec.ratio);
          }
        });
      }
      return { ok: true as const, error: "", data: obj as Record<string, any>, images };
    } catch (err: any) {
      return {
        ok: false as const,
        error: err?.message || "JSON 语法错误",
        data: null,
        images: [] as ExtractedImageItem[],
      };
    }
  }, [jsonModalOpen, jsonDraft]);

  const handleDownloadTemplateJson = () => {
    const firstCat = catalog?.categories?.[0]?.key || "sweet";
    const tpl = buildStandardThemeTemplate("my-new-theme", firstCat);
    const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "official-theme-template.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("已下载标准主题 JSON 模板（内置各部位尺寸说明）");
  };

  const handleOpenCreateJsonModal = () => {
    const firstCat = catalog?.categories?.[0]?.key || "sweet";
    const tpl = buildStandardThemeTemplate("my-new-theme", firstCat);
    setJsonModalMode("create");
    setJsonSlugHelper("my-new-theme");
    setJsonDraft(JSON.stringify(tpl, null, 2));
    setImageProbeMap({});
    // 移动端默认收起尺寸规范表，优先展示导入与编辑区；桌面端默认展开
    setShowSizeGuide(typeof window !== "undefined" ? window.innerWidth >= 768 : false);
    setJsonPreviewTab("phone");
    setJsonModalOpen(true);
  };

  const handleOpenEditJsonModal = (pack: ThemePack) => {
    const { category: _omitCategory, ...editable } = pack;
    setJsonModalMode("edit");
    setJsonSlugHelper(pack.slug || "");
    setJsonDraft(JSON.stringify(editable, null, 2));
    setImageProbeMap({});
    setShowSizeGuide(false);
    setJsonPreviewTab("phone");
    setJsonModalOpen(true);
  };

  const handleUploadJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      setJsonDraft(JSON.stringify(parsed, null, 2));
      if (parsed?.slug && typeof parsed.slug === "string") {
        setJsonSlugHelper(parsed.slug);
      }
      setImageProbeMap({});
      toast.success(`已导入文件 ${file.name}`);
    } catch {
      toast.error("所选文件不是有效的 JSON 格式");
    }
  };

  const handleReplaceSlugInJson = () => {
    const nextSlug = jsonSlugHelper.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    if (!nextSlug) {
      toast.error("请先输入新的 OSS 目录名（slug），如 spring-cherry");
      return;
    }
    if (!parsedJsonState.ok || !parsedJsonState.data) {
      toast.error("当前 JSON 语法有误，请先修复再替换");
      return;
    }
    const oldSlug = String(parsedJsonState.data.slug || "").trim();
    let updatedText = jsonDraft;
    if (oldSlug) {
      updatedText = updatedText.split(`official-themes/${oldSlug}/`).join(`official-themes/${nextSlug}/`);
    } else {
      updatedText = updatedText.replace(/official-themes\/[^/"']+\//g, `official-themes/${nextSlug}/`);
    }
    try {
      const obj = JSON.parse(updatedText);
      obj.slug = nextSlug;
      if (jsonModalMode === "create" || !obj.key || obj.key === `official-${oldSlug}`) {
        obj.key = `official-${nextSlug}`;
      }
      setJsonSlugHelper(nextSlug);
      setJsonDraft(JSON.stringify(obj, null, 2));
      setImageProbeMap({});
      toast.success(`已将全部 OSS 目录与 slug 批量替换为「${nextSlug}」`);
    } catch {
      toast.error("替换失败，请检查 JSON 结构");
    }
  };

  const handleFormatJsonDraft = () => {
    try {
      const obj = JSON.parse(jsonDraft);
      setJsonDraft(JSON.stringify(obj, null, 2));
      toast.success("已格式化 JSON");
    } catch (err: any) {
      toast.error(err?.message || "JSON 语法错误，无法格式化");
    }
  };

  const handleCopyJsonDraft = async () => {
    try {
      await navigator.clipboard.writeText(jsonDraft);
      toast.success("已复制当前 JSON 到剪贴板");
    } catch {
      toast.error("复制失败，请手动全选复制");
    }
  };

  const handleSubmitJsonPack = async () => {
    if (savingJsonPack) return;
    if (!parsedJsonState.ok || !parsedJsonState.data) {
      toast.error(parsedJsonState.error || "请先填写有效的 JSON");
      return;
    }
    const raw = { ...parsedJsonState.data };
    // 自动剥离以 _ 开头的文档注释字段（如 _imageSizeGuide）及只读的 category 展示名
    Object.keys(raw).forEach((k) => {
      if (k.startsWith("_")) delete raw[k];
    });
    delete raw.category;

    const requiredText: [string, string][] = [
      ["key", "主题 key（如 official-spring-cherry）"],
      ["slug", "目录 slug（如 spring-cherry）"],
      ["name", "主题名称"],
      ["categoryKey", "所属类目 categoryKey"],
      ["posterUrl", "主画报 posterUrl"],
      ["fabUrl", "悬浮挂件 fabUrl"],
    ];
    for (const [field, label] of requiredText) {
      if (!raw[field] || typeof raw[field] !== "string" || !raw[field].trim()) {
        toast.error(`缺少必填字段：${label}`);
        return;
      }
    }

    setSavingJsonPack(true);
    try {
      await axios.post("/api/admin/cost-sharing/themes/packs", raw, {
        headers: authHeaders(),
      });
      toast.success(
        jsonModalMode === "create"
          ? `已创建并上线主题「${raw.name}」，小程序 30 秒内生效`
          : `已更新主题「${raw.name}」配置`
      );
      setJsonModalOpen(false);
      await fetchCatalog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "保存主题失败，请检查字段格式");
    } finally {
      setSavingJsonPack(false);
    }
  };

  if (loading && !catalog) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-8">
        <Spinner className="size-6 text-primary" />
        <p className="text-xs text-muted-foreground">正在拉取小脑瓜官方主题与提审开关配置...</p>
      </div>
    );
  }

  if (error && !catalog) {
    return (
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 sm:p-6">
        <p className="text-sm font-semibold text-destructive">加载主题库配置失败</p>
        <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        <Button size="sm" variant="outline" className="mt-4" onClick={fetchCatalog}>
          <RefreshCw className="mr-1.5 size-3.5" />
          重试
        </Button>
      </div>
    );
  }

  const isMaintenance = Boolean(catalog?.maintenanceMode);

  return (
    <div className="space-y-5">
      {/* 1. 核心：提审装修升级总开关 */}
      <section
        className={`rounded-2xl border p-4 shadow-xs transition-colors sm:p-6 ${
          isMaintenance
            ? "border-amber-500/40 bg-amber-500/5"
            : "border-emerald-500/30 bg-card"
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {isMaintenance ? (
                <ShieldAlert className="size-5 text-amber-500" />
              ) : (
                <CheckCircle2 className="size-5 text-emerald-500" />
              )}
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                小程序提审期「装修升级」总开关
              </h2>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isMaintenance
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {isMaintenance ? "提审模式已开启（官方主题已隐藏）" : "正常营业中（全部已上架主题可见）"}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              开启后，小程序端 <code className="rounded bg-secondary px-1 py-0.5 text-[11px]">GET /themes/official</code>{" "}
              将立即返回空类目与空主题（不暴露任何官方 OSS 主题图片），并在「外观主题」页显示下方提示文案；21 套纯色预设皮肤与用户 DIY 个性主题不受影响。过审后点击恢复即可秒级放开。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenOssModal}
              className="flex-1 sm:flex-none"
            >
              <Trash2 className="mr-1.5 size-3.5 text-rose-500" />
              清理废弃 OSS 图片
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleEvictCache}
              disabled={evictingCache}
              className="flex-1 sm:flex-none"
            >
              <RefreshCw className={`mr-1.5 size-3.5 ${evictingCache ? "animate-spin" : ""}`} />
              刷新缓存
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savingMaintenance}
              onClick={() => handleToggleMaintenance(!isMaintenance)}
              className={`flex-1 sm:flex-none ${
                isMaintenance
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-amber-500 text-white hover:bg-amber-600"
              }`}
            >
              {savingMaintenance ? (
                <Spinner className="mr-1.5 size-3.5" />
              ) : isMaintenance ? (
                <Eye className="mr-1.5 size-3.5" />
              ) : (
                <EyeOff className="mr-1.5 size-3.5" />
              )}
              {isMaintenance ? "关闭提审模式 · 恢复营业" : "开启提审装修升级模式"}
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center">
          <label className="text-xs font-medium text-muted-foreground sm:w-28 sm:shrink-0">
            装修提示文案
          </label>
          <input
            type="text"
            value={maintenanceMsgDraft}
            onChange={(e) => setMaintenanceMsgDraft(e.target.value)}
            maxLength={120}
            placeholder="主题商店正在装修升级中，敬请期待 ✨"
            className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary sm:text-sm"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={savingMaintenance}
            onClick={handleSaveMaintenanceMessage}
            className="sm:w-auto"
          >
            保存文案
          </Button>
        </div>
      </section>

      {/* 2. 用户免限白名单与装扮权益管理 */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Users className="size-4 text-primary" />
              <h3 className="text-sm font-bold text-foreground sm:text-base">
                用户免限白名单与装扮权益
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <Crown className="size-3" />
                白名单 {whitelistCount} 人
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  referralGateEnabled
                    ? "bg-primary/10 text-primary"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {referralGateEnabled ? "拉新限制运行中（免费 3 槽位）" : "活动限免中（全站免限）"}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              开启白名单的账号（如本人与亲友）可免限使用全部精品主题与 30 个自定义主题槽位，且发出的分享仍可正常送新好友 1 张装扮券。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={savingGate}
              onClick={() => handleToggleReferralGate(!referralGateEnabled)}
              className="flex-1 sm:flex-none"
            >
              {savingGate ? (
                <Spinner className="mr-1.5 size-3.5" />
              ) : referralGateEnabled ? (
                <Gift className="mr-1.5 size-3.5 text-emerald-600" />
              ) : (
                <Lock className="mr-1.5 size-3.5 text-primary" />
              )}
              {referralGateEnabled ? "开启全站限时免费" : "恢复拉新限制"}
            </Button>
          </div>
        </div>

        {/* 搜索与筛选工具栏 */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={accountKeyword}
              onChange={(e) => setAccountKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearchAccounts();
              }}
              placeholder="输入账号 ID（如 1）或微信昵称搜索..."
              className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-xs text-foreground outline-none focus:border-primary sm:text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={accountsLoading}
              onClick={handleSearchAccounts}
            >
              搜索
            </Button>
            {submittedKeyword && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={accountsLoading}
                onClick={handleClearAccountSearch}
              >
                <Crown className="mr-1 size-3.5 text-amber-500" />
                返回白名单
              </Button>
            )}
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={accountsLoading}
              onClick={() => fetchGateAndAccounts(submittedKeyword)}
              className="size-9"
              title="刷新"
            >
              <RefreshCw className={`size-3.5 ${accountsLoading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {submittedKeyword && !accountsError && (
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              搜索「<strong className="text-foreground">{submittedKeyword}</strong>」找到{" "}
              <strong className="text-foreground">{visibleAccounts.length}</strong> 位用户
            </span>
            <button
              type="button"
              onClick={handleClearAccountSearch}
              className="text-primary hover:underline"
            >
              清空搜索
            </button>
          </div>
        )}

        {accountsError ? (
          <div className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {accountsError}
          </div>
        ) : accountsLoading && !accounts.length ? (
          <div className="mt-4 flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
            <Spinner className="size-4 text-primary" />
            正在查询用户权益...
          </div>
        ) : !visibleAccounts.length ? (
          <div className="mt-4 rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
            {submittedKeyword
              ? `未找到匹配「${submittedKeyword}」的用户账号，可尝试输入精确账号 ID`
              : "当前暂无免限白名单用户，在上方输入账号 ID（如 1）或微信昵称搜索后即可一键添加"}
          </div>
        ) : (
          <div className="mt-3 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {visibleAccounts.map((acc) => {
              const busy = busyAccountId === acc.accountId;
              return (
                <div
                  key={acc.accountId}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    acc.themeUnlimited
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "border-border bg-background"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
                        #{acc.accountId}
                      </span>
                      <span className="text-sm font-bold text-foreground">{acc.displayName}</span>
                      {acc.themeUnlimited ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          <Crown className="size-3" />
                          免限白名单
                        </span>
                      ) : (
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          普通用户
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Ticket className="size-3 text-primary" />
                        装扮券：<strong className="text-foreground">{acc.tickets}</strong> 张
                      </span>
                      <span>
                        我的主题槽位：<strong className="text-foreground">{acc.savedThemeCount}</strong> / {acc.maxSlots}
                        {!acc.themeUnlimited && acc.extraSlots > 0 && `（已扩容 +${acc.extraSlots}）`}
                      </span>
                      <span>
                        已邀好友：<strong className="text-foreground">{acc.invitedCount}</strong> 人
                      </span>
                      <span>
                        已解锁精品：<strong className="text-foreground">{acc.unlockedPackCount}</strong> 套
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={acc.themeUnlimited ? "outline" : "default"}
                      disabled={busy}
                      onClick={() =>
                        handleUpdateAccountEntitlement(
                          acc.accountId,
                          { themeUnlimited: !acc.themeUnlimited },
                          !acc.themeUnlimited
                            ? `已为「${acc.displayName} (#${acc.accountId})」开启免限白名单 ✨`
                            : `已取消「${acc.displayName} (#${acc.accountId})」的免限白名单`
                        )
                      }
                      className={
                        acc.themeUnlimited
                          ? "h-8 border-amber-500/50 text-xs text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                          : "h-8 bg-amber-500 text-xs text-white hover:bg-amber-600"
                      }
                    >
                      {busy ? (
                        <Spinner className="mr-1 size-3" />
                      ) : (
                        <Crown className="mr-1 size-3.5" />
                      )}
                      {acc.themeUnlimited ? "取消白名单" : "设为白名单免限"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        handleUpdateAccountEntitlement(
                          acc.accountId,
                          { addTickets: 1 },
                          `已为「${acc.displayName}」补发 +1 张装扮券`
                        )
                      }
                      className="h-8 px-2.5 text-xs"
                    >
                      <Plus className="mr-0.5 size-3" />
                      1券
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        handleUpdateAccountEntitlement(
                          acc.accountId,
                          { addExtraSlots: 2 },
                          `已为「${acc.displayName}」扩容 +2 个主题槽位`
                        )
                      }
                      className="h-8 px-2.5 text-xs"
                    >
                      <Plus className="mr-0.5 size-3" />
                      2槽位
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => openEditAccountModal(acc)}
                      className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      精确调整
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 精确调整券数与槽位弹层 */}
        {editingAccount && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setEditingAccount(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="text-base font-bold text-foreground">
                调整「{editingAccount.displayName} (#{editingAccount.accountId})」权益
              </h4>
              <p className="mt-1 text-xs text-muted-foreground">
                基础免费槽位为 3 个，总上限 30 个（额外槽位范围 0～27）。
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    可用装扮兑换券数量（0～999）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={editTicketsDraft}
                    onChange={(e) => setEditTicketsDraft(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    额外扩容主题槽位数（0～27，总可用 = 3 + 额外槽位）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={27}
                    value={editExtraSlotsDraft}
                    onChange={(e) => setEditExtraSlotsDraft(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setEditingAccount(null)}>
                  取消
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyAccountId === editingAccount.accountId}
                  onClick={handleSubmitEditAccount}
                >
                  保存调整
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. 动态主题类目管理 */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground sm:text-base">
              动态主题类目（{catalog?.categories.length || 0} 个）
            </h3>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setNewCatOpen((v) => !v)}
            className="w-full sm:w-auto"
          >
            <FolderPlus className="mr-1.5 size-3.5" />
            {newCatOpen ? "收起表单" : "新增风格类目"}
          </Button>
        </div>

        {newCatOpen && (
          <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-border bg-secondary/40 p-3 sm:grid-cols-4">
            <input
              type="text"
              value={newCatKey}
              onChange={(e) => setNewCatKey(e.target.value)}
              placeholder="类目 key（如 retro）"
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
            />
            <input
              type="text"
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="展示名称（如 复古胶片风）"
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
            />
            <input
              type="number"
              value={newCatSort}
              onChange={(e) => setNewCatSort(e.target.value)}
              placeholder="排序（越小越前）"
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
            />
            <Button type="button" size="sm" disabled={creatingCat} onClick={handleCreateCategory}>
              {creatingCat ? <Spinner className="mr-1.5 size-3.5" /> : <Sparkles className="mr-1.5 size-3.5" />}
              创建类目
            </Button>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {(catalog?.categories || []).map((cat) => {
            const count = categoryCountMap.get(cat.key) || 0;
            const busy = busyCategoryKey === cat.key;
            return (
              <div
                key={cat.key}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                  cat.enabled
                    ? "border-border bg-background"
                    : "border-border/60 bg-secondary/40 opacity-75"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">{cat.label}</span>
                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {count} 套
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    key: {cat.key} · 排序 {cat.sortOrder}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={cat.enabled ? "secondary" : "outline"}
                    disabled={busy}
                    onClick={() => handleToggleCategory(cat)}
                    className="h-7 px-2 text-[11px]"
                  >
                    {cat.enabled ? "启用中" : "已停用"}
                  </Button>
                  {count === 0 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleDeleteCategory(cat)}
                      className="size-7 text-muted-foreground hover:text-destructive"
                      title="删除空类目"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. 官方主题列表、JSON 导入与单独上下架 */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Palette className="size-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground sm:text-base">
              官方精品主题（上架 {enabledPackCount} / 共 {catalog?.packs.length || 0} 套）
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadTemplateJson}
            >
              <Download className="mr-1.5 size-3.5" />
              下载标准模板 JSON
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleOpenCreateJsonModal}
            >
              <Upload className="mr-1.5 size-3.5" />
              导入 JSON 新建主题
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              selectedCategory === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            全部 ({catalog?.packs.length || 0})
          </button>
          {(catalog?.categories || []).map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                selectedCategory === cat.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat.label} ({categoryCountMap.get(cat.key) || 0})
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPacks.map((pack) => {
            const busy = busyPackKey === pack.key;
            return (
              <div
                key={pack.key}
                className={`overflow-hidden rounded-xl border transition-opacity ${
                  pack.enabled
                    ? "border-border bg-background"
                    : "border-border/60 bg-secondary/30 opacity-65"
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-secondary">
                  <img
                    src={`${pack.posterUrl}?x-oss-process=image/resize,m_fill,w_480,h_300,limit_1/format,webp/quality,q_80`}
                    alt={pack.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute left-2 top-2 flex items-center gap-1.5">
                    <span className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                      {pack.category}
                    </span>
                    {pack.badge && (
                      <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-800">
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <img
                    src={`${pack.fabUrl}?x-oss-process=image/resize,m_lfit,w_120,h_120,limit_1/format,webp/quality,q_85`}
                    alt=""
                    loading="lazy"
                    className="absolute bottom-2 right-2 size-10 rounded-full border-2 border-white bg-white object-contain shadow-sm"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{pack.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {pack.tagline || pack.slug}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handleTogglePackUnlockMode(pack)}
                      className={`h-7 px-2 text-[11px] ${
                        pack.unlockMode === "TICKET"
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                      }`}
                      title="切换免费体验或 1 张兑换券解锁"
                    >
                      {pack.unlockMode === "TICKET" ? (
                        <>
                          <Lock className="mr-1 size-3" />
                          1券
                        </>
                      ) : (
                        <>
                          <Unlock className="mr-1 size-3" />
                          免费
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={pack.enabled ? "secondary" : "outline"}
                      disabled={busy}
                      onClick={() => handleTogglePack(pack)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {busy ? (
                        <Spinner className="size-3" />
                      ) : pack.enabled ? (
                        "已上架"
                      ) : (
                        "已下架"
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setPreviewPack(pack)}
                      className="size-7 text-muted-foreground hover:text-primary"
                      title="模拟手机首页预览该主题效果"
                    >
                      <Eye className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleOpenEditJsonModal(pack)}
                      className="size-7 text-muted-foreground hover:text-primary"
                      title="编辑主题 JSON（也可改 key/slug 复制为新主题）"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleDeletePack(pack)}
                      className="size-7 text-muted-foreground hover:text-destructive"
                      title="删除主题"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* JSON 导入 / 编辑官方主题弹层（含各部位图片标准尺寸表 + OSS 目录一键替换 + 实时图片实测尺寸预检） */}
      {jsonModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-6"
          onClick={() => !savingJsonPack && setJsonModalOpen(false)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 弹层顶栏（shrink-0 防止移动端 flex 压缩导致与正文重叠） */}
            <div className="shrink-0 space-y-2.5 border-b border-border px-4 py-3 sm:px-6 sm:py-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <FileCode2 className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold leading-snug text-foreground sm:text-base">
                      {jsonModalMode === "create" ? "导入 JSON 新建官方精品主题" : "编辑官方主题 JSON 配置"}
                    </h4>
                    <p className="mt-0.5 break-words text-[11px] leading-relaxed text-muted-foreground">
                      上传图片至 OSS 目录{" "}
                      <code className="break-all rounded bg-secondary px-1 py-0.5">
                        cost-sharing/official-themes/&lt;slug&gt;/
                      </code>
                      ，替换目录名后点保存即秒生效
                    </p>
                  </div>
                </div>

                {/* 桌面端操作按钮 + 关闭按钮；移动端仅保留关闭按钮在右上角 */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowSizeGuide((v) => !v)}
                    className="hidden h-8 text-xs sm:inline-flex"
                  >
                    <Info className="mr-1 size-3.5 text-primary" />
                    {showSizeGuide ? "收起尺寸规范" : "查看图片尺寸规范"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleDownloadTemplateJson}
                    className="hidden h-8 text-xs sm:inline-flex"
                  >
                    <Download className="mr-1 size-3.5" />
                    下载模板
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={savingJsonPack}
                    onClick={() => setJsonModalOpen(false)}
                    className="size-8 shrink-0"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </div>

              {/* 移动端专属快捷按钮行 */}
              <div className="flex flex-wrap items-center gap-2 sm:hidden">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowSizeGuide((v) => !v)}
                  className="h-8 flex-1 text-xs"
                >
                  <Info className="mr-1 size-3.5 text-primary" />
                  {showSizeGuide ? "收起尺寸规范" : "图片尺寸规范"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadTemplateJson}
                  className="h-8 flex-1 text-xs"
                >
                  <Download className="mr-1 size-3.5" />
                  下载模板
                </Button>
              </div>
            </div>

            {/* 弹层滚动主体（min-h-0 确保在移动端正确内部滚动不撑破顶/底栏） */}
            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-3.5 sm:space-y-4 sm:p-6">
              {/* 1. 可折叠：各部位图片标准尺寸规范 */}
              {showSizeGuide && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 sm:p-3.5">
                  <div className="mb-2 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <span className="inline-flex items-start gap-1.5 text-xs font-bold leading-snug text-foreground">
                      <ImageIcon className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      <span>各部位图片标准尺寸与命名规范（2x 高清屏）</span>
                    </span>
                    <span className="text-[11px] leading-relaxed text-muted-foreground">
                      静态图自动 OSS WebP 缩放，动图（.gif）原样直出
                    </span>
                  </div>

                  {/* 移动端卡片式展示：彻底避免窄屏表格挤压拉长与横向截断 */}
                  <div className="space-y-2 sm:hidden">
                    {IMAGE_SIZE_SPECS.map((spec) => (
                      <div
                        key={spec.slot}
                        className="rounded-lg border border-border/60 bg-background/85 p-2.5 text-[11px]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-foreground">{spec.slot}</span>
                          <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                            {spec.size2x} · {spec.ratio}
                          </span>
                        </div>
                        <p className="mt-1 break-all font-mono text-[10px] text-primary">
                          {spec.fileName}
                        </p>
                        <p className="mt-1 leading-relaxed text-muted-foreground">{spec.tip}</p>
                      </div>
                    ))}
                  </div>

                  {/* 桌面端紧凑表格 */}
                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-border/70 text-muted-foreground">
                          <th className="py-1.5 pr-3 font-semibold">展示部位</th>
                          <th className="py-1.5 pr-3 font-semibold">标准文件名</th>
                          <th className="py-1.5 pr-3 font-semibold">推荐像素 (2x)</th>
                          <th className="py-1.5 pr-3 font-semibold">比例</th>
                          <th className="py-1.5 font-semibold">构图建议</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {IMAGE_SIZE_SPECS.map((spec) => (
                          <tr key={spec.slot}>
                            <td className="whitespace-nowrap py-1.5 pr-3 font-semibold text-foreground">
                              {spec.slot}
                            </td>
                            <td className="whitespace-nowrap py-1.5 pr-3 font-mono text-primary">
                              {spec.fileName}
                            </td>
                            <td className="whitespace-nowrap py-1.5 pr-3 font-mono font-semibold text-foreground">
                              {spec.size2x}
                            </td>
                            <td className="whitespace-nowrap py-1.5 pr-3 text-muted-foreground">
                              {spec.ratio}
                            </td>
                            <td className="py-1.5 text-muted-foreground">{spec.tip}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 2. 工具条：一键替换 OSS 目录名 + 本地导入 JSON 文件 + 格式化/复制 */}
              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-secondary/35 p-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap text-xs font-semibold text-foreground">
                      OSS 目录名:
                    </span>
                    <input
                      type="text"
                      value={jsonSlugHelper}
                      onChange={(e) => setJsonSlugHelper(e.target.value)}
                      placeholder="如 spring-cherry"
                      className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary sm:w-44 sm:flex-none"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleReplaceSlugInJson}
                    className="h-8 w-full text-xs sm:w-auto"
                  >
                    <Wand2 className="mr-1 size-3.5 text-primary" />
                    一键替换全部图片目录
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
                  <label className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary">
                    <Upload className="size-3.5 shrink-0" />
                    <span className="truncate">导入文件</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleUploadJsonFile}
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleFormatJsonDraft}
                    className="h-8 text-xs"
                  >
                    格式化
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleCopyJsonDraft}
                    className="h-8 text-xs"
                  >
                    <Copy className="mr-1 size-3 shrink-0" />
                    复制
                  </Button>
                </div>
              </div>

              {/* 3. 响应式双栏：移动端单列顺滑滚动，桌面端左右双栏 */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="flex flex-col lg:col-span-7">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="font-semibold text-foreground">主题 JSON 内容</span>
                    {parsedJsonState.ok ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="size-3.5 shrink-0" />
                        语法有效 · {Array.isArray(parsedJsonState.data?.cards) ? parsedJsonState.data.cards.length : 0} 张卡片
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 break-all text-destructive">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        {parsedJsonState.error || "请填入 JSON"}
                      </span>
                    )}
                  </div>
                  <textarea
                    value={jsonDraft}
                    onChange={(e) => setJsonDraft(e.target.value)}
                    spellCheck={false}
                    rows={12}
                    className="min-h-[210px] w-full flex-1 rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-primary sm:min-h-[340px]"
                    placeholder="粘贴或上传标准主题 JSON..."
                  />
                </div>

                {/* 右侧实时预览：默认手机端首页装扮实景，可一键切换至素材尺寸预检 */}
                <div className="flex flex-col lg:col-span-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
                      <button
                        type="button"
                        onClick={() => setJsonPreviewTab("phone")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          jsonPreviewTab === "phone"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Smartphone className="size-3.5 text-primary" />
                        手机首页预览
                      </button>
                      <button
                        type="button"
                        onClick={() => setJsonPreviewTab("images")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          jsonPreviewTab === "images"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <ImageIcon className="size-3.5" />
                        素材尺寸 ({parsedJsonState.images.length})
                      </button>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {jsonPreviewTab === "phone" ? "实时同步 JSON 效果" : "自动检测 404 与宽高比"}
                    </span>
                  </div>

                  {jsonPreviewTab === "phone" ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-border bg-secondary/20 p-3">
                      <ThemePhonePreview
                        theme={parsedJsonState.ok ? parsedJsonState.data : null}
                        categoryLabel={
                          catalog?.categories?.find(
                            (c) => c.key === parsedJsonState.data?.categoryKey
                          )?.label
                        }
                        scrollHeight={360}
                      />
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-2.5 lg:max-h-[460px] lg:flex-1 lg:overflow-y-auto">
                      {!parsedJsonState.images.length ? (
                        <div className="py-10 text-center text-xs text-muted-foreground">
                          解析 JSON 后会在此自动加载每张 OSS 图片并回显实际像素尺寸
                        </div>
                      ) : (
                        parsedJsonState.images.map((img) => {
                          const probe = imageProbeMap[img.url];
                          const actualRatio = probe?.w && probe?.h ? probe.w / probe.h : null;
                          const ratioDiff =
                            actualRatio && img.targetRatio
                              ? Math.abs(actualRatio - img.targetRatio) / img.targetRatio
                              : 0;
                          const ratioWarn = probe?.status === "ok" && ratioDiff > 0.35;
                          return (
                            <div
                              key={`${img.label}|${img.url}`}
                              className="flex items-center gap-2.5 rounded-lg border border-border bg-background p-2"
                            >
                              <div className="relative size-14 shrink-0 overflow-hidden rounded-md border border-border/60 bg-secondary">
                                <img
                                  src={img.url}
                                  alt={img.label}
                                  className="h-full w-full object-contain"
                                  onLoad={(e) => {
                                    const w = e.currentTarget.naturalWidth;
                                    const h = e.currentTarget.naturalHeight;
                                    setImageProbeMap((prev) =>
                                      prev[img.url]?.status === "ok" &&
                                      prev[img.url]?.w === w &&
                                      prev[img.url]?.h === h
                                        ? prev
                                        : { ...prev, [img.url]: { status: "ok", w, h } }
                                    );
                                  }}
                                  onError={() => {
                                    setImageProbeMap((prev) =>
                                      prev[img.url]?.status === "error"
                                        ? prev
                                        : { ...prev, [img.url]: { status: "error" } }
                                    );
                                  }}
                                />
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="truncate text-xs font-semibold text-foreground">{img.label}</p>
                                <p className="truncate font-mono text-[10px] text-muted-foreground" title={img.url}>
                                  {img.url.replace(`${OSS_THEME_BASE}/`, "")}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                                    推荐 {img.recommendedSize}
                                  </span>
                                  {probe?.status === "ok" && (
                                    <span
                                      className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                                        ratioWarn
                                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      }`}
                                    >
                                      实测 {probe.w}×{probe.h} {ratioWarn ? "· 比例偏离" : "✓"}
                                    </span>
                                  )}
                                  {probe?.status === "error" && (
                                    <span className="rounded bg-destructive/15 px-1.5 py-0.5 font-semibold text-destructive">
                                      图片无法访问 (404)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 弹层底栏（shrink-0 防止移动端裁剪） */}
            <div className="shrink-0 flex flex-col gap-2.5 border-t border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                提示：保存会自动剔除 <code className="rounded bg-secondary px-1">_imageSizeGuide</code>，若 key 已存在则覆盖更新。
              </p>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={savingJsonPack}
                  onClick={() => setJsonModalOpen(false)}
                  className="w-full sm:w-auto"
                >
                  取消
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingJsonPack || !parsedJsonState.ok}
                  onClick={handleSubmitJsonPack}
                  className="w-full sm:w-auto"
                >
                  {savingJsonPack ? (
                    <Spinner className="mr-1.5 size-3.5" />
                  ) : (
                    <Sparkles className="mr-1.5 size-3.5" />
                  )}
                  {jsonModalMode === "create" ? "保存并上线" : "保存修改"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 单套主题快捷手机首页实景预览弹窗（支持验收后一键上架/下架） */}
      {previewPack && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-6"
          onClick={() => setPreviewPack(null)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Smartphone className="size-4 shrink-0 text-primary" />
                  <h4 className="truncate text-sm font-bold text-foreground">{previewPack.name}</h4>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      previewPack.enabled
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {previewPack.enabled ? "已上架" : "草稿未上架"}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {previewPack.tagline || previewPack.slug}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => setPreviewPack(null)}
                className="size-8 shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-secondary/20 px-4 py-4">
              <ThemePhonePreview
                theme={previewPack}
                categoryLabel={previewPack.category}
                scrollHeight={380}
              />
            </div>

            <div className="shrink-0 grid grid-cols-2 gap-2 border-t border-border bg-card px-4 py-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const target = previewPack;
                  setPreviewPack(null);
                  handleOpenEditJsonModal(target);
                }}
              >
                <Pencil className="mr-1.5 size-3.5" />
                编辑 JSON
              </Button>
              <Button
                type="button"
                size="sm"
                variant={previewPack.enabled ? "secondary" : "default"}
                disabled={busyPackKey === previewPack.key}
                onClick={async () => {
                  const target = previewPack;
                  await handleTogglePack(target);
                  setPreviewPack((prev) =>
                    prev && prev.key === target.key ? { ...prev, enabled: !target.enabled } : prev
                  );
                }}
              >
                {busyPackKey === previewPack.key ? (
                  <Spinner className="mr-1.5 size-3.5" />
                ) : (
                  <Sparkles className="mr-1.5 size-3.5" />
                )}
                {previewPack.enabled ? "下架主题" : "验收通过 · 立即上架"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* OSS 废弃图片扫描与清理弹窗 */}
      {ossModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-6"
          onClick={() => !ossDeleting && setOssModalOpen(false)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部 */}
            <div className="shrink-0 flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-6">
              <div>
                <div className="flex items-center gap-2">
                  <Trash2 className="size-4 text-rose-500" />
                  <h3 className="text-base font-bold text-foreground">
                    扫描并清理未引用的 OSS 废弃图片
                  </h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  仅扫描 <code className="rounded bg-secondary px-1">cost-sharing/</code> 目录，自动比对全库 8 张业务表（含用户首页、我的主题、下架主题与各类封面），删除前实时二次复检，确保零误删。
                </p>
              </div>
              <button
                type="button"
                disabled={ossDeleting}
                onClick={() => setOssModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* 筛选与重扫工具栏 */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-secondary/25 px-4 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
                  {(
                    [
                      ["official-themes", "官方主题图"],
                      ["user-uploads", "用户上传图"],
                      ["all", "全部目录"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={ossScanning || ossDeleting}
                      onClick={() => {
                        setOssScope(val);
                        runOssOrphanScan(val, ossMinAgeHours);
                      }}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        ossScope === val
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  value={ossMinAgeHours}
                  disabled={ossScanning || ossDeleting}
                  onChange={(e) => {
                    const nextH = Number(e.target.value);
                    setOssMinAgeHours(nextH);
                    runOssOrphanScan(ossScope, nextH);
                  }}
                  className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground outline-none focus:border-primary"
                >
                  <option value={24}>宽限期：24 小时前（推荐）</option>
                  <option value={168}>宽限期：7 天前（最保守）</option>
                  <option value={0}>不限时间（含刚删除测试主题）</option>
                </select>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={ossScanning || ossDeleting}
                onClick={() => runOssOrphanScan(ossScope, ossMinAgeHours)}
              >
                <RefreshCw className={`mr-1.5 size-3.5 ${ossScanning ? "animate-spin" : ""}`} />
                重新扫描
              </Button>
            </div>

            {/* 统计概览条 */}
            {ossScanResult && (
              <div className="shrink-0 grid grid-cols-2 gap-2 border-b border-border px-4 py-2.5 text-xs sm:grid-cols-4 sm:px-6">
                <div className="rounded-lg bg-secondary/40 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">OSS 扫描图片数</p>
                  <p className="mt-0.5 text-sm font-bold text-foreground">{ossScanResult.totalOssScanned} 张</p>
                </div>
                <div className="rounded-lg bg-emerald-500/10 px-3 py-2">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">全库活跃引用受保护</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    {ossScanResult.totalDbReferenced} 项
                  </p>
                </div>
                <div className="rounded-lg bg-amber-500/10 px-3 py-2">
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">宽限期内保护跳过</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300">
                    {ossScanResult.skippedRecentCount} 张
                  </p>
                </div>
                <div className="rounded-lg bg-rose-500/10 px-3 py-2">
                  <p className="text-[11px] text-rose-700 dark:text-rose-300">发现废弃未引用</p>
                  <p className="mt-0.5 text-sm font-bold text-rose-700 dark:text-rose-300">
                    {ossScanResult.orphanCount} 张 · {formatBytes(ossScanResult.totalOrphanBytes)}
                  </p>
                </div>
              </div>
            )}

            {/* 主体列表 */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
              {ossScanning ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center gap-3">
                  <Spinner className="size-6 text-primary" />
                  <p className="text-xs text-muted-foreground">
                    正在枚举阿里云 OSS 并比对全库 8 张表引用关系...
                  </p>
                </div>
              ) : ossError ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive">
                  <p className="font-semibold">扫描失败</p>
                  <p className="mt-1 opacity-90">{ossError}</p>
                </div>
              ) : !ossGroupedOrphans.length ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
                  <CheckCircle2 className="size-8 text-emerald-500" />
                  <p className="text-sm font-semibold text-foreground">非常干净，当前范围内没有可清理的废弃图片</p>
                  <p className="text-xs text-muted-foreground">
                    {ossScanResult?.skippedRecentCount
                      ? `另有 ${ossScanResult.skippedRecentCount} 张近期未引用图片正处于宽限期保护中，如需立即清理可将上方宽限期切换为「不限时间」。`
                      : "所有扫描到的图片均被数据库活跃引用中。"}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {ossGroupedOrphans.map(({ group, items, totalBytes }) => {
                    const allChecked = items.every((it) => selectedOrphanKeys.has(it.key));
                    return (
                      <div key={group} className="overflow-hidden rounded-xl border border-border bg-background">
                        <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/35 px-3 py-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-foreground">
                            <input
                              type="checkbox"
                              checked={allChecked}
                              onChange={() => toggleSelectOrphanGroup(items)}
                              className="size-3.5 accent-rose-600"
                            />
                            <span className="font-mono">{group}</span>
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                              {items.length} 张 · {formatBytes(totalBytes)}
                            </span>
                          </label>
                        </div>

                        <div className="grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-2">
                          {items.map((item) => {
                            const checked = selectedOrphanKeys.has(item.key);
                            const fileName = item.key.split("/").pop() || item.key;
                            return (
                              <label
                                key={item.key}
                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2 transition-colors ${
                                  checked
                                    ? "border-rose-500/50 bg-rose-500/5"
                                    : "border-border/70 bg-card hover:bg-secondary/30"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelectOrphanKey(item.key)}
                                  className="size-3.5 shrink-0 accent-rose-600"
                                />
                                <a
                                  href={item.publicUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="size-12 shrink-0 overflow-hidden rounded-md border border-border/60 bg-secondary"
                                  title="新标签查看原图"
                                >
                                  <img
                                    src={item.thumbUrl || item.publicUrl}
                                    alt={fileName}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                </a>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="truncate font-mono text-xs font-semibold text-foreground" title={item.key}>
                                    {fileName}
                                  </p>
                                  <p className="text-[10px] text-muted-foreground">
                                    {formatBytes(item.sizeBytes)} · {formatEpochShort(item.lastModifiedEpochMs)}
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {item.inSeedFallback ? (
                                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                        种子兜底仍有引用（谨慎删）
                                      </span>
                                    ) : (
                                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                        无任何引用 · 可安全清理
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 底栏 */}
            <div className="shrink-0 flex flex-col gap-2 border-t border-border bg-card px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-2 text-xs">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={ossScanning || ossDeleting || !ossScanResult?.orphans?.length}
                  onClick={handleSelectAllSafeOrphans}
                >
                  全选安全可清理项
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={ossScanning || ossDeleting || selectedOrphanKeys.size === 0}
                  onClick={() => setSelectedOrphanKeys(new Set())}
                >
                  清空勾选
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={ossDeleting}
                  onClick={() => setOssModalOpen(false)}
                >
                  关闭
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={ossScanning || ossDeleting || selectedOrphanKeys.size === 0}
                  onClick={handleDeleteSelectedOrphans}
                >
                  {ossDeleting ? (
                    <Spinner className="mr-1.5 size-3.5" />
                  ) : (
                    <Trash2 className="mr-1.5 size-3.5" />
                  )}
                  确认删除已选 {selectedOrphanKeys.size} 项（{formatBytes(selectedOrphanBytes)}）
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
