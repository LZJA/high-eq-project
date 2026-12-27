const STORAGE_KEY = "higheq_device_id_v1";
const COOKIE_NAME = "higheq_did";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  const maxAge = 60 * 60 * 24 * 365 * 2;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function generateDeviceId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  const envSeed =
    typeof navigator !== "undefined" && typeof screen !== "undefined"
      ? `${navigator.platform}|${navigator.language}|${screen.width}x${screen.height}|${screen.colorDepth}`
      : "ssr";
  return `d_${hashString(envSeed)}_${rand}`.slice(0, 48);
}

/**
 * 获取持久化浏览器设备标识（同时写入 localStorage 与长效 Cookie，用于体验礼包防同设备反复换号领取）
 */
export function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  let existing: string | null = null;
  try {
    existing = localStorage.getItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  if (!existing) {
    existing = readCookie(COOKIE_NAME);
  }
  const id = existing && existing.trim().length >= 8 ? existing.trim() : generateDeviceId();
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignore
  }
  writeCookie(COOKIE_NAME, id);
  return id;
}
