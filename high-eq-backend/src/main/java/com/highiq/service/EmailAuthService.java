package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.highiq.dto.LoginResponse;
import com.highiq.entity.EmailVerificationCode;
import com.highiq.entity.User;
import com.highiq.mapper.EmailVerificationCodeMapper;
import com.highiq.mapper.UserMapper;
import com.highiq.util.PasswordUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.UUID;

/**
 * 邮箱验证码登录 & 忘记密码重置服务（复用 email_verification_code 表与 SMTP 发信服务）
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailAuthService {

    public static final String PURPOSE_EMAIL_LOGIN = "email_login";
    public static final String PURPOSE_PASSWORD_RESET = "password_reset";

    public static final int CODE_TTL_MINUTES = 5;
    public static final int RESEND_COOLDOWN_SECONDS = 60;
    public static final int MAX_CODES_PER_EMAIL_PER_DAY = 6;
    public static final int MAX_CODES_PER_IP_PER_DAY = 12;
    public static final int MAX_VERIFY_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserMapper userMapper;
    private final EmailVerificationCodeMapper codeMapper;
    private final RedemptionMailService mailService;
    private final UserService userService;

    /**
     * 发送登录或重置密码验证码
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void sendAuthCode(String rawEmail, String rawPurpose, String clientIp) {
        String purpose = normalizePurpose(rawPurpose);
        String normalized = EmailTrialVerificationService.normalizeEmail(rawEmail);
        String cleanEmail = rawEmail.trim();
        String safeIp = sanitizeShort(clientIp, 64);

        User user = findActiveUserByEmail(cleanEmail, normalized);
        if (user == null) {
            throw new IllegalArgumentException("该邮箱尚未绑定任何账号，请确认邮箱或先使用用户名登录");
        }

        LocalDateTime now = LocalDateTime.now();
        // 60 秒冷却
        EmailVerificationCode latest = codeMapper.selectOne(new QueryWrapper<EmailVerificationCode>()
                .eq("email_normalized", normalized)
                .eq("purpose", purpose)
                .orderByDesc("create_time")
                .last("LIMIT 1"));
        if (latest != null && latest.getCreateTime() != null
                && latest.getCreateTime().plusSeconds(RESEND_COOLDOWN_SECONDS).isAfter(now)) {
            throw new IllegalArgumentException("验证码发送过于频繁，请 60 秒后再试");
        }

        LocalDateTime dayAgo = now.minusHours(24);
        Long emailCount = codeMapper.selectCount(new QueryWrapper<EmailVerificationCode>()
                .eq("email_normalized", normalized)
                .ge("create_time", dayAgo));
        if (emailCount != null && emailCount >= MAX_CODES_PER_EMAIL_PER_DAY) {
            throw new IllegalArgumentException("该邮箱今日获取验证码次数已达上限，请明天再试");
        }

        if (safeIp != null && !"127.0.0.1".equals(safeIp) && !"0:0:0:0:0:0:0:1".equals(safeIp)) {
            Long ipCount = codeMapper.selectCount(new QueryWrapper<EmailVerificationCode>()
                    .eq("client_ip", safeIp)
                    .ge("create_time", dayAgo));
            if (ipCount != null && ipCount >= MAX_CODES_PER_IP_PER_DAY) {
                throw new IllegalArgumentException("当前网络今日获取验证码次数过多，请稍后再试");
            }
        }

        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        mailService.sendAuthVerificationCode(cleanEmail, code, purpose);

        EmailVerificationCode record = EmailVerificationCode.builder()
                .id(UUID.randomUUID().toString())
                .userId(user.getId())
                .email(cleanEmail)
                .emailNormalized(normalized)
                .code(code)
                .purpose(purpose)
                .source(purpose)
                .clientIp(safeIp)
                .expiresAt(now.plusMinutes(CODE_TTL_MINUTES))
                .attemptCount(0)
                .createTime(now)
                .build();
        codeMapper.insert(record);
        log.info("Auth email code sent: userId={}, purpose={}", user.getId(), purpose);
    }

    /**
     * 邮箱验证码快捷登录
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public LoginResponse loginByEmailCode(String rawEmail, String rawCode) {
        String normalized = EmailTrialVerificationService.normalizeEmail(rawEmail);
        String cleanEmail = rawEmail.trim();
        User user = findActiveUserByEmail(cleanEmail, normalized);
        if (user == null) {
            throw new IllegalArgumentException("该邮箱尚未绑定任何账号");
        }

        verifyAndConsumeCode(user.getId(), normalized, PURPOSE_EMAIL_LOGIN, rawCode);

        // 若是早期注册填过邮箱但未标记 email_verified 的老用户，顺手补齐已验证状态
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            user.setEmailVerified(true);
            user.setEmailVerifiedAt(LocalDateTime.now());
            if (user.getEmailNormalized() == null || user.getEmailNormalized().isBlank()) {
                Long dup = userMapper.selectCount(new QueryWrapper<User>()
                        .eq("email_normalized", normalized)
                        .ne("id", user.getId()));
                if (dup == null || dup == 0) {
                    user.setEmailNormalized(normalized);
                }
            }
        }

        return userService.issueLoginResponse(user);
    }

    /**
     * 邮箱验证码重置密码
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void resetPasswordByEmailCode(String rawEmail, String rawCode, String newPassword) {
        if (newPassword == null || newPassword.length() < 6 || newPassword.length() > 64) {
            throw new IllegalArgumentException("新密码长度需在 6 至 64 位之间");
        }
        String normalized = EmailTrialVerificationService.normalizeEmail(rawEmail);
        String cleanEmail = rawEmail.trim();
        User user = findActiveUserByEmail(cleanEmail, normalized);
        if (user == null) {
            throw new IllegalArgumentException("该邮箱尚未绑定任何账号");
        }

        verifyAndConsumeCode(user.getId(), normalized, PURPOSE_PASSWORD_RESET, rawCode);

        user.setPassword(PasswordUtil.encodePassword(newPassword));
        // 清空旧会话 token，保障密码重置后的账号安全
        user.setCurrentToken(null);
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            user.setEmailVerified(true);
            user.setEmailVerifiedAt(LocalDateTime.now());
        }
        userMapper.updateById(user);
        log.info("Password reset via email code: userId={}", user.getId());
    }

    private void verifyAndConsumeCode(String userId, String normalizedEmail, String purpose, String rawCode) {
        String code = rawCode == null ? "" : rawCode.trim();
        if (!code.matches("\\d{6}")) {
            throw new IllegalArgumentException("请输入 6 位数字验证码");
        }

        EmailVerificationCode latest = codeMapper.selectOne(new QueryWrapper<EmailVerificationCode>()
                .eq("user_id", userId)
                .eq("email_normalized", normalizedEmail)
                .eq("purpose", purpose)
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
    }

    private User findActiveUserByEmail(String cleanEmail, String normalizedEmail) {
        User user = userMapper.selectByEmailNormalized(normalizedEmail);
        if (user == null) {
            user = userMapper.selectOne(new QueryWrapper<User>()
                    .apply("LOWER(email) = {0}", cleanEmail.toLowerCase(Locale.ROOT))
                    .eq("status", 1)
                    .last("LIMIT 1"));
        }
        if (user == null || Integer.valueOf(0).equals(user.getStatus())) {
            return null;
        }
        return user;
    }

    private String normalizePurpose(String rawPurpose) {
        if (PURPOSE_PASSWORD_RESET.equalsIgnoreCase(rawPurpose)) {
            return PURPOSE_PASSWORD_RESET;
        }
        if (PURPOSE_EMAIL_LOGIN.equalsIgnoreCase(rawPurpose)) {
            return PURPOSE_EMAIL_LOGIN;
        }
        throw new IllegalArgumentException("不支持的验证用途");
    }

    private String sanitizeShort(String value, int maxLen) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }
}
