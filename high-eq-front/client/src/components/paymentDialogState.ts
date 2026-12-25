export type PaymentDialogStage = "payment" | "submitted";
export type PaymentTier = "lite" | "pro";

type PaymentAttempt = {
  tier: PaymentTier;
  email: string;
};

const PAYMENT_ATTEMPT_KEY = "high-eq-payment-attempt";

type PaymentAttemptStorage = {
  get?: (key: string) => string | undefined;
  set?: (key: string, value: string) => unknown;
  delete?: (key: string) => unknown;
  getItem?: (key: string) => string | null;
  setItem?: (key: string, value: string) => unknown;
  removeItem?: (key: string) => unknown;
};

export const ALIPAY_SCAN_SCHEME =
  "alipays://platformapi/startapp?saId=10000007";

const RESTRICTED_IN_APP_BROWSER_PATTERN = /MicroMessenger|QQ\/|Weibo|Aweme/i;

export const LITE_PLAN_AMOUNT_CENTS = 499;
export const PRO_PLAN_AMOUNT_CENTS = 999;

export interface LiteToProConversionPreview {
  remainingLiteSeconds: number;
  convertedProSeconds: number;
  remainingLiteLabel: string;
  convertedProLabel: string;
}

function formatApproxDuration(seconds: number): string {
  if (seconds <= 0) return "0 天";
  if (seconds >= 12 * 3600) {
    const days = Math.max(1, Math.round(seconds / 86400));
    return `${days} 天`;
  }
  const hours = Math.max(1, Math.round(seconds / 3600));
  return `${hours} 小时`;
}

export function getLiteToProConversionPreview(
  currentTier?: string | null,
  subscriptionRemainingSeconds?: number | null,
  targetTier?: PaymentTier,
): LiteToProConversionPreview | null {
  if (
    currentTier !== "lite" ||
    targetTier !== "pro" ||
    !subscriptionRemainingSeconds ||
    subscriptionRemainingSeconds <= 0
  ) {
    return null;
  }
  const convertedProSeconds = Math.round(
    (subscriptionRemainingSeconds * LITE_PLAN_AMOUNT_CENTS) / PRO_PLAN_AMOUNT_CENTS,
  );
  return {
    remainingLiteSeconds: subscriptionRemainingSeconds,
    convertedProSeconds,
    remainingLiteLabel: formatApproxDuration(subscriptionRemainingSeconds),
    convertedProLabel: formatApproxDuration(convertedProSeconds),
  };
}

export function isWorkspaceRoute(pathname: string) {
  return (
    pathname === "/app" ||
    pathname.startsWith("/reply-chat/") ||
    /^\/profiles\/[^/]+\/chat\/?$/.test(pathname)
  );
}

export function shouldRedirectToWorkspaceAfterPayment(pathname: string) {
  return !isWorkspaceRoute(pathname);
}

export const PAYMENT_SUBMITTED_EVENT = "higheq:payment-submitted";
export const PAYMENT_ACTIVATED_EVENT = "higheq:payment-activated";

export type PaymentLifecycleDetail = {
  orderId?: string;
  tier?: PaymentTier;
};

let activePaymentDialogCount = 0;

export function markPaymentDialogMounted() {
  activePaymentDialogCount += 1;
}

export function markPaymentDialogUnmounted() {
  activePaymentDialogCount = Math.max(0, activePaymentDialogCount - 1);
}

export function isPaymentDialogCurrentlyOpen() {
  return activePaymentDialogCount > 0;
}

export function emitPaymentSubmitted(detail: PaymentLifecycleDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PAYMENT_SUBMITTED_EVENT, { detail }));
}

export function emitPaymentActivated(detail: PaymentLifecycleDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PAYMENT_ACTIVATED_EVENT, { detail }));
}

export function isActivatedOrderStatus(status: string) {
  return status === "ACTIVATED" || status === "MAILED" || status === "ISSUED";
}

export function getPaymentDialogStage(status: string): PaymentDialogStage {
  return status === "PENDING" || status === "SUBMITTED" ? "payment" : "submitted";
}

export function shouldSubmitBeforeOpeningAlipay() {
  return false;
}

export function getMobilePaymentHref(_paymentUrl?: string) {
  return ALIPAY_SCAN_SCHEME;
}

export function openAlipayPayment(
  location: Pick<Location, "href">,
  paymentUrl?: string
) {
  location.href = getMobilePaymentHref(paymentUrl);
}

export function isRestrictedInAppBrowser(userAgent?: string) {
  if (!userAgent) return false;
  return RESTRICTED_IN_APP_BROWSER_PATTERN.test(userAgent);
}

export function getQrDownloadFilename(tier: PaymentTier, amount: string) {
  return `higheq-alipay-${tier}-${amount}.jpg`;
}

export function getDefaultQrImageUrl(tier: PaymentTier) {
  return tier === "lite"
    ? "/images/payment/alipay-lite.jpg"
    : "/images/payment/alipay-pro.jpg";
}

export function shouldShowPausePayment(status?: string) {
  return !status || status === "PENDING";
}

export function getPaymentButtonLabel(status?: string) {
  return status === "SUBMITTED" ? "再次打开扫一扫" : "打开支付宝扫一扫";
}

export function rememberPaymentAttempt(storage: PaymentAttemptStorage, attempt: PaymentAttempt) {
  writeStorage(storage, PAYMENT_ATTEMPT_KEY, JSON.stringify(attempt));
}

export function forgetPaymentAttempt(storage: PaymentAttemptStorage) {
  if (storage.removeItem) {
    storage.removeItem(PAYMENT_ATTEMPT_KEY);
    return;
  }
  storage.delete?.(PAYMENT_ATTEMPT_KEY);
}

export function getRecoverablePaymentTier(storage: PaymentAttemptStorage): PaymentTier | null {
  return readPaymentAttempt(storage)?.tier || null;
}

export function getInitialPaymentEmail(storage: PaymentAttemptStorage, userEmail?: string) {
  return readPaymentAttempt(storage)?.email || userEmail || "";
}

function readPaymentAttempt(storage: PaymentAttemptStorage): PaymentAttempt | null {
  const rawValue = readStorage(storage, PAYMENT_ATTEMPT_KEY);
  if (!rawValue) return null;

  try {
    const value = JSON.parse(rawValue) as Partial<PaymentAttempt>;
    if ((value.tier === "lite" || value.tier === "pro") && typeof value.email === "string") {
      return { tier: value.tier, email: value.email };
    }
  } catch {
    return null;
  }

  return null;
}

function readStorage(storage: PaymentAttemptStorage, key: string) {
  if (storage.getItem) return storage.getItem(key);
  return storage.get?.(key) || null;
}

function writeStorage(storage: PaymentAttemptStorage, key: string, value: string) {
  if (storage.setItem) {
    storage.setItem(key, value);
    return;
  }
  storage.set?.(key, value);
}
