import { describe, expect, it } from "vitest";

import {
  ALIPAY_SCAN_SCHEME,
  forgetPaymentAttempt,
  getDefaultQrImageUrl,
  getInitialPaymentEmail,
  getInitialPollAttemptFromSubmittedTime,
  getLiteToProConversionPreview,
  getMobilePaymentHref,
  getNextPaymentPollDelayMs,
  getPaymentButtonLabel,
  getPaymentDialogStage,
  getQrDownloadFilename,
  getRecoverablePaymentTier,
  isActivatedOrderStatus,
  isRestrictedInAppBrowser,
  isWorkspaceRoute,
  openAlipayPayment,
  rememberPaymentAttempt,
  shouldRedirectToWorkspaceAfterPayment,
  shouldShowPausePayment,
  shouldSubmitBeforeOpeningAlipay,
} from "./paymentDialogState";

describe("payment dialog state", () => {
  it("keeps submitted manual orders payable so users can recover from an abandoned Alipay launch", () => {
    expect(getPaymentDialogStage("SUBMITTED")).toBe("payment");
  });

  it("does not submit a manual order before opening Alipay", () => {
    expect(shouldSubmitBeforeOpeningAlipay()).toBe(false);
  });

  it("remembers the payment attempt so a refreshed page can reopen the dialog", () => {
    const storage = new Map<string, string>();

    rememberPaymentAttempt(storage, { tier: "pro", email: "buyer@example.com" });

    expect(getRecoverablePaymentTier(storage)).toBe("pro");
    expect(getInitialPaymentEmail(storage, undefined)).toBe("buyer@example.com");
  });

  it("prefers the authenticated email when there is no remembered payment email", () => {
    const storage = new Map<string, string>();

    expect(getInitialPaymentEmail(storage, "account@example.com")).toBe("account@example.com");
  });

  it("prefers the remembered payment email over the account email", () => {
    const storage = new Map<string, string>();

    rememberPaymentAttempt(storage, { tier: "lite", email: "payment@example.com" });

    expect(getInitialPaymentEmail(storage, "account@example.com")).toBe("payment@example.com");
  });

  it("forgets the payment attempt so the homepage stops reopening the dialog", () => {
    const storage = new Map<string, string>();

    rememberPaymentAttempt(storage, { tier: "lite", email: "payment@example.com" });
    forgetPaymentAttempt(storage);

    expect(getRecoverablePaymentTier(storage)).toBeNull();
  });

  it("uses the bare Alipay scan scheme without personal QR parameters to avoid client risk blocks", () => {
    const blockedHref =
      "alipays://platformapi/startapp?saId=10000007&qrcode=https%3A%2F%2Fqr.alipay.com%2Ffkx123";

    expect(getMobilePaymentHref(blockedHref)).toBe(ALIPAY_SCAN_SCHEME);
    expect(getMobilePaymentHref()).toBe(ALIPAY_SCAN_SCHEME);
  });

  it("opens Alipay scanner via location navigation", () => {
    const location = { href: "" };

    openAlipayPayment(location);

    expect(location.href).toBe(ALIPAY_SCAN_SCHEME);
  });

  it("detects restricted in-app browsers where Alipay URL schemes are blocked", () => {
    expect(
      isRestrictedInAppBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.47"
      )
    ).toBe(true);
    expect(
      isRestrictedInAppBrowser(
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 QQ/8.9.70"
      )
    ).toBe(true);
    expect(
      isRestrictedInAppBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe(false);
    expect(isRestrictedInAppBrowser(undefined)).toBe(false);
  });

  it("builds a clear download filename for the payment QR image", () => {
    expect(getQrDownloadFilename("lite", "4.99")).toBe("higheq-alipay-lite-4.99.jpg");
    expect(getQrDownloadFilename("pro", "9.99")).toBe("higheq-alipay-pro-9.99.jpg");
  });

  it("shows pause payment before creating or submitting an order", () => {
    expect(shouldShowPausePayment(undefined)).toBe(true);
    expect(shouldShowPausePayment("PENDING")).toBe(true);
    expect(shouldShowPausePayment("SUBMITTED")).toBe(false);
  });

  it("labels mobile scan button cleanly before and after submission", () => {
    expect(getPaymentButtonLabel(undefined)).toBe("打开支付宝扫一扫");
    expect(getPaymentButtonLabel("PENDING")).toBe("打开支付宝扫一扫");
    expect(getPaymentButtonLabel("SUBMITTED")).toBe("再次打开扫一扫");
    expect(getDefaultQrImageUrl("lite")).toBe("/images/payment/alipay-lite.jpg");
    expect(getDefaultQrImageUrl("pro")).toBe("/images/payment/alipay-pro.jpg");
  });

  it("recognizes activated order statuses across current and legacy records", () => {
    expect(isActivatedOrderStatus("ACTIVATED")).toBe(true);
    expect(isActivatedOrderStatus("MAILED")).toBe(true);
    expect(isActivatedOrderStatus("ISSUED")).toBe(true);
    expect(isActivatedOrderStatus("SUBMITTED")).toBe(false);
    expect(isActivatedOrderStatus("PENDING")).toBe(false);
  });

  it("redirects to reply workspace after payment unless already in workspace", () => {
    expect(isWorkspaceRoute("/app")).toBe(true);
    expect(isWorkspaceRoute("/reply-chat/abc123")).toBe(true);
    expect(isWorkspaceRoute("/profiles/p1/chat")).toBe(true);
    expect(isWorkspaceRoute("/orders")).toBe(false);
    expect(isWorkspaceRoute("/")).toBe(false);

    expect(shouldRedirectToWorkspaceAfterPayment("/orders")).toBe(true);
    expect(shouldRedirectToWorkspaceAfterPayment("/")).toBe(true);
    expect(shouldRedirectToWorkspaceAfterPayment("/app")).toBe(false);
    expect(shouldRedirectToWorkspaceAfterPayment("/reply-chat/abc123")).toBe(false);
    expect(shouldRedirectToWorkspaceAfterPayment("/profiles/p1/chat")).toBe(false);
  });

  it("estimates proportional Lite-to-Pro conversion days for active Lite subscribers", () => {
    const thirtyDays = 30 * 86400;
    const preview = getLiteToProConversionPreview("lite", thirtyDays, "pro");
    expect(preview).not.toBeNull();
    expect(preview?.remainingLiteLabel).toBe("30 天");
    expect(preview?.convertedProLabel).toBe("15 天");

    const oneDay = 86400;
    const shortPreview = getLiteToProConversionPreview("lite", oneDay, "pro");
    expect(shortPreview?.remainingLiteLabel).toBe("1 天");
    expect(shortPreview?.convertedProLabel).toBe("12 小时");

    expect(getLiteToProConversionPreview("free", thirtyDays, "pro")).toBeNull();
    expect(getLiteToProConversionPreview("pro", thirtyDays, "pro")).toBeNull();
    expect(getLiteToProConversionPreview("lite", thirtyDays, "lite")).toBeNull();
    expect(getLiteToProConversionPreview("lite", 0, "pro")).toBeNull();
  });

  it("backs off manual reconciliation polling and stops automatically after 5 minutes", () => {
    expect(getNextPaymentPollDelayMs(0)).toBe(15_000);
    expect(getNextPaymentPollDelayMs(7)).toBe(15_000);
    expect(getNextPaymentPollDelayMs(8)).toBe(30_000);
    expect(getNextPaymentPollDelayMs(13)).toBe(30_000);
    expect(getNextPaymentPollDelayMs(14)).toBeNull();

    const now = Date.parse("2026-12-26T00:10:00");
    expect(getInitialPollAttemptFromSubmittedTime("2026-12-26T00:09:50", now)).toBe(0);
    expect(getInitialPollAttemptFromSubmittedTime("2026-12-26T00:07:30", now)).toBe(9);
    expect(getInitialPollAttemptFromSubmittedTime("2026-12-25T21:00:00", now)).toBe(14);
  });
});
