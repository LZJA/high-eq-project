package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.highiq.entity.EmailVerificationCode;
import com.highiq.entity.TrialFunnelEvent;
import com.highiq.entity.User;
import com.highiq.mapper.EmailVerificationCodeMapper;
import com.highiq.mapper.TrialFunnelEventMapper;
import com.highiq.mapper.UserMapper;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * 邮箱验证码验证与免费体验礼包防薅服务：
 * - 10 秒极简注册不变，仅在领取高成本免费体验（2 次 PRO 专家军师 + 2 次聊天截图识别）时验证真实邮箱
 * - 防薅三道闸：屏蔽一次性临时邮箱 + 归一化邮箱唯一（去 + 别名与 Gmail 点号）+ 同设备/同 IP 复领拦截
 * - 全链路埋点：写入 trial_funnel_event 供管理后台可视化漏斗分析
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailTrialVerificationService {

    public static final int CODE_TTL_MINUTES = 5;
    public static final int RESEND_COOLDOWN_SECONDS = 60;
    public static final int MAX_CODES_PER_EMAIL_PER_DAY = 5;
    public static final int MAX_CODES_PER_IP_PER_DAY = 10;
    public static final int MAX_VERIFY_ATTEMPTS = 5;
    public static final int MAX_TRIAL_CLAIMS_PER_DEVICE = 1;
    public static final int MAX_TRIAL_CLAIMS_PER_IP = 2;

    private static final SecureRandom RANDOM = new SecureRandom();

    /**
     * 常见一次性/临时邮箱域名黑名单（含国内外高频 10 分钟邮箱服务）
     */
    private static final Set<String> DISPOSABLE_DOMAINS = Set.of(
            "tempmail.com", "temp-mail.org", "temp-mail.io", "temp-mail.ru",
            "10minutemail.com", "10minutemail.net", "10minutemail.org", "10minmail.com",
            "guerrillamail.com", "guerrillamail.org", "guerrillamail.net", "guerrillamail.biz",
            "guerrillamailblock.com", "sharklasers.com", "grr.la", "pokemail.net",
            "mailinator.com", "mailinator.net", "mailinator2.com",
            "yopmail.com", "yopmail.fr", "yopmail.net",
            "trashmail.com", "trashmail.me", "trashmail.net", "trashmail.org",
            "dispostable.com", "maildrop.cc", "getnada.com", "nada.email",
            "mohmal.com", "mohmal.im", "emailondeck.com", "mintemail.com",
            "throwawaymail.com", "fakeinbox.com", "fakemailgenerator.com",
            "mailnesia.com", "mailcatch.com", "mytrashmail.com", "spamgourmet.com",
            "linshi-email.com", "bccto.me", "chacuo.net", "027168.com", "snapmail.cc",
            "moakt.com", "moakt.cc", "moakt.ws", "tmail.ws", "tmpmail.org", "tmpmail.net",
            "dropmail.me", "minuteinbox.com", "mail.tm", "mail.gw", "internxt.com"
    );

    private final UserMapper userMapper;
    private final EmailVerificationCodeMapper codeMapper;
    private final TrialFunnelEventMapper funnelEventMapper;
    private final RedemptionMailService mailService;

    /**
     * 规范化邮箱地址：校验格式、转小写、去除 + 别名（以及 Gmail 点号），防止 foo+1@gmail.com 重复薅羊毛
     */
    public static String normalizeEmail(String rawEmail) {
        if (rawEmail == null || rawEmail.isBlank()) {
            throw new IllegalArgumentException("请输入邮箱地址");
        }
        String trimmed = rawEmail.trim();
        try {
            InternetAddress address = new InternetAddress(trimmed, true);
            address.validate();
            if (!trimmed.equals(address.getAddress()) || !trimmed.contains("@")) {
                throw new AddressException("格式无效");
            }
        } catch (AddressException e) {
            throw new IllegalArgumentException("请输入有效的邮箱地址");
        }

        int at = trimmed.lastIndexOf('@');
        String local = trimmed.substring(0, at).toLowerCase(Locale.ROOT);
        String domain = trimmed.substring(at + 1).toLowerCase(Locale.ROOT);
        if (!domain.contains(".") || domain.startsWith(".") || domain.endsWith(".")) {
            throw new IllegalArgumentException("请输入有效的邮箱地址");
        }

        int plusIdx = local.indexOf('+');
        if (plusIdx > 0) {
            local = local.substring(0, plusIdx);
        }
        if ("gmail.com".equals(domain) || "googlemail.com".equals(domain)) {
            domain = "gmail.com";
            local = local.replace(".", "");
        }
        return local + "@" + domain;
    }

    public static boolean isDisposableEmail(String normalizedEmail) {
        if (normalizedEmail == null || !normalizedEmail.contains("@")) {
            return true;
        }
        String domain = normalizedEmail.substring(normalizedEmail.lastIndexOf('@') + 1).toLowerCase(Locale.ROOT);
        if (DISPOSABLE_DOMAINS.contains(domain)) {
            return true;
        }
        for (String blocked : DISPOSABLE_DOMAINS) {
            if (domain.endsWith("." + blocked)) {
                return true;
            }
        }
        return false;
    }

    /**
     * 发送 6 位邮箱验证码（发信前即校验防薅规则，节省 QQ SMTP 额度）
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void sendVerificationCode(String userId, String rawEmail, String source, String deviceId, String clientIp) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new IllegalArgumentException("用户不存在");
        }
        if (Boolean.TRUE.equals(user.getEmailVerified())) {
            throw new IllegalArgumentException("当前账号已完成邮箱验证，无需重复验证");
        }

        String normalized = normalizeEmail(rawEmail);
        String cleanEmail = rawEmail.trim();
        String safeDevice = sanitizeShort(deviceId, 64);
        String safeIp = sanitizeShort(clientIp, 64);
        String safeSource = sanitizeShort(source, 32);

        if (isDisposableEmail(normalized)) {
            recordFunnelEvent(userId, "email_claim_blocked", safeSource, "disposable_email", safeDevice, safeIp);
            throw new IllegalArgumentException("暂不支持临时/一次性邮箱，请使用常用邮箱（如 QQ、163、Gmail 等）");
        }

        checkAntiAbuseEligibility(userId, normalized, safeSource, safeDevice, safeIp);

        LocalDateTime now = LocalDateTime.now();
        // 60 秒冷却校验
        EmailVerificationCode latest = codeMapper.selectOne(new QueryWrapper<EmailVerificationCode>()
                .eq("user_id", userId)
                .orderByDesc("create_time")
                .last("LIMIT 1"));
        if (latest != null && latest.getCreateTime() != null
                && latest.getCreateTime().plusSeconds(RESEND_COOLDOWN_SECONDS).isAfter(now)) {
            throw new IllegalArgumentException("验证码发送过于频繁，请 60 秒后再试");
        }

        // 单邮箱每日上限
        LocalDateTime dayAgo = now.minusHours(24);
        Long emailCount = codeMapper.selectCount(new QueryWrapper<EmailVerificationCode>()
                .eq("email_normalized", normalized)
                .ge("create_time", dayAgo));
        if (emailCount != null && emailCount >= MAX_CODES_PER_EMAIL_PER_DAY) {
            recordFunnelEvent(userId, "email_claim_blocked", safeSource, "email_send_rate_limit", safeDevice, safeIp);
            throw new IllegalArgumentException("该邮箱今日获取验证码次数已达上限，请明天再试");
        }

        // 单 IP 每日上限
        if (safeIp != null) {
            Long ipCount = codeMapper.selectCount(new QueryWrapper<EmailVerificationCode>()
                    .eq("client_ip", safeIp)
                    .ge("create_time", dayAgo));
            if (ipCount != null && ipCount >= MAX_CODES_PER_IP_PER_DAY) {
                recordFunnelEvent(userId, "email_claim_blocked", safeSource, "ip_send_rate_limit", safeDevice, safeIp);
                throw new IllegalArgumentException("当前网络今日获取验证码次数过多，请稍后再试");
            }
        }

        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        mailService.sendEmailVerificationCode(cleanEmail, code);

        EmailVerificationCode record = EmailVerificationCode.builder()
                .id(UUID.randomUUID().toString())
                .userId(userId)
                .email(cleanEmail)
                .emailNormalized(normalized)
                .code(code)
                .purpose("trial_unlock")
                .source(safeSource)
                .deviceId(safeDevice)
                .clientIp(safeIp)
                .expiresAt(now.plusMinutes(CODE_TTL_MINUTES))
                .attemptCount(0)
                .createTime(now)
                .build();
        codeMapper.insert(record);

        recordFunnelEvent(userId, "email_code_sent", safeSource, null, safeDevice, safeIp);
        log.info("Email verification code sent: userId={}, source={}", userId, safeSource);
    }

    /**
     * 核验 6 位验证码并立即解锁 2 次 PRO 专家军师 + 2 次聊天截图识别体验
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void verifyCodeAndUnlockTrials(String userId, String rawEmail, String rawCode,
                                          String source, String deviceId, String clientIp) {
        User user = userMapper.selectOne(new QueryWrapper<User>().eq("id", userId).last("FOR UPDATE"));
        if (user == null) {
            throw new IllegalArgumentException("用户不存在");
        }
        if (Boolean.TRUE.equals(user.getEmailVerified())) {
            return;
        }

        String normalized = normalizeEmail(rawEmail);
        String cleanEmail = rawEmail.trim();
        String code = rawCode == null ? "" : rawCode.trim();
        if (!code.matches("\\d{6}")) {
            throw new IllegalArgumentException("请输入 6 位数字验证码");
        }

        String safeDevice = sanitizeShort(deviceId, 64);
        String safeIp = sanitizeShort(clientIp, 64);
        String safeSource = sanitizeShort(source, 32);

        if (isDisposableEmail(normalized)) {
            recordFunnelEvent(userId, "email_claim_blocked", safeSource, "disposable_email", safeDevice, safeIp);
            throw new IllegalArgumentException("暂不支持临时/一次性邮箱，请使用常用邮箱");
        }

        checkAntiAbuseEligibility(userId, normalized, safeSource, safeDevice, safeIp);

        EmailVerificationCode latest = codeMapper.selectOne(new QueryWrapper<EmailVerificationCode>()
                .eq("user_id", userId)
                .eq("email_normalized", normalized)
                .isNull("used_at")
                .orderByDesc("create_time")
                .last("LIMIT 1"));

        LocalDateTime now = LocalDateTime.now();
        if (latest == null) {
            throw new IllegalArgumentException("请先获取邮箱验证码");
        }
        if (latest.getExpiresAt() != null && latest.getExpiresAt().isBefore(now)) {
            throw new IllegalArgumentException("验证码已过期，请重新获取");
        }
        int attempts = latest.getAttemptCount() == null ? 0 : latest.getAttemptCount();
        if (attempts >= MAX_VERIFY_ATTEMPTS) {
            throw new IllegalArgumentException("验证码尝试次数过多，请重新获取");
        }
        if (!code.equals(latest.getCode())) {
            latest.setAttemptCount(attempts + 1);
            codeMapper.updateById(latest);
            throw new IllegalArgumentException("验证码不正确，请检查邮件后重试");
        }

        latest.setUsedAt(now);
        codeMapper.updateById(latest);

        user.setEmail(cleanEmail);
        user.setEmailNormalized(normalized);
        user.setEmailVerified(true);
        user.setEmailVerifiedAt(now);
        if (safeDevice != null) {
            user.setTrialClaimedDeviceId(safeDevice);
        }
        if (safeIp != null) {
            user.setTrialClaimedIp(safeIp);
        }
        userMapper.updateById(user);

        recordFunnelEvent(userId, "email_verified", safeSource, null, safeDevice, safeIp);
        log.info("User verified email and unlocked free trials: userId={}, source={}", userId, safeSource);
    }

    private void checkAntiAbuseEligibility(String userId, String normalizedEmail,
                                           String source, String deviceId, String clientIp) {
        // 1. 同一归一化邮箱只能领 1 次免费体验
        Long existingEmailUsers = userMapper.selectCount(new QueryWrapper<User>()
                .eq("email_normalized", normalizedEmail)
                .ne("id", userId));
        if (existingEmailUsers != null && existingEmailUsers > 0) {
            recordFunnelEvent(userId, "email_claim_blocked", source, "email_already_used", deviceId, clientIp);
            throw new IllegalArgumentException("该邮箱已在其他账号绑定并领取过体验礼包，请直接登录原账号");
        }

        // 2. 同一设备只能领 1 次免费体验
        if (deviceId != null) {
            Long existingDeviceClaims = userMapper.selectCount(new QueryWrapper<User>()
                    .eq("trial_claimed_device_id", deviceId)
                    .eq("email_verified", 1)
                    .ne("id", userId));
            if (existingDeviceClaims != null && existingDeviceClaims >= MAX_TRIAL_CLAIMS_PER_DEVICE) {
                recordFunnelEvent(userId, "email_claim_blocked", source, "device_already_claimed", deviceId, clientIp);
                throw new IllegalArgumentException("当前设备已领取过免费体验礼包，请登录原账号使用或直接升级会员");
            }
        }

        // 3. 同一 IP 最多允许 2 个账号领取免费体验（兼容家庭/公司共用 WiFi，堵死清缓存换号刷体验）
        if (clientIp != null && !"127.0.0.1".equals(clientIp) && !"0:0:0:0:0:0:0:1".equals(clientIp)) {
            Long existingIpClaims = userMapper.selectCount(new QueryWrapper<User>()
                    .eq("trial_claimed_ip", clientIp)
                    .eq("email_verified", 1)
                    .ne("id", userId));
            if (existingIpClaims != null && existingIpClaims >= MAX_TRIAL_CLAIMS_PER_IP) {
                recordFunnelEvent(userId, "email_claim_blocked", source, "ip_limit_reached", deviceId, clientIp);
                throw new IllegalArgumentException("当前网络下免费体验领取次数已达上限，请登录原账号使用或直接升级会员");
            }
        }
    }

    public void recordFunnelEvent(String userId, String eventType, String triggerSource,
                                  String detail, String deviceId, String clientIp) {
        if (userId == null || userId.isBlank() || eventType == null || eventType.isBlank()) {
            return;
        }
        try {
            TrialFunnelEvent event = TrialFunnelEvent.builder()
                    .id(UUID.randomUUID().toString())
                    .userId(userId)
                    .eventType(sanitizeShort(eventType, 40))
                    .triggerSource(sanitizeShort(triggerSource, 32))
                    .detail(sanitizeShort(detail, 160))
                    .deviceId(sanitizeShort(deviceId, 64))
                    .clientIp(sanitizeShort(clientIp, 64))
                    .createTime(LocalDateTime.now())
                    .build();
            funnelEventMapper.insert(event);
        } catch (Exception e) {
            log.warn("Failed to record trial funnel event ({}): {}", eventType, e.getMessage());
        }
    }

    private String sanitizeShort(String value, int maxLen) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }
}
