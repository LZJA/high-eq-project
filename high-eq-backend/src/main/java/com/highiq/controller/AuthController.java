package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.dto.LoginRequest;
import com.highiq.dto.LoginResponse;
import com.highiq.dto.QuotaStatusDTO;
import com.highiq.dto.RegisterRequest;
import com.highiq.dto.UserDTO;
import com.highiq.service.EmailAuthService;
import com.highiq.service.EmailTrialVerificationService;
import com.highiq.service.QuotaService;
import com.highiq.service.UserService;
import com.highiq.util.JwtUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 用户认证控制器
 */
@Slf4j
@RestController
@RequestMapping("/auth")
@CrossOrigin(origins = "*", maxAge = 3600)
public class AuthController {

    private static final int MAX_REGISTRATIONS_PER_IP_PER_DAY = 6;
    private static final long REGISTER_WINDOW_MS = 24L * 60 * 60 * 1000;
    private final Map<String, Deque<Long>> registerIpTimestamps = new ConcurrentHashMap<>();

    private final UserService userService;

    @Autowired(required = false)
    private EmailTrialVerificationService emailTrialVerificationService;

    @Autowired(required = false)
    private EmailAuthService emailAuthService;

    @Autowired(required = false)
    private QuotaService quotaService;

    @Autowired(required = false)
    private JwtUtil jwtUtil;

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    /**
     * 用户注册（按 IP 做每日轻量频控，防止脚本批量刷号）
     */
    @PostMapping("/register")
    public ApiResponse<UserDTO> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest httpRequest) {
        try {
            String clientIp = extractClientIp(httpRequest);
            if (isRegisterRateLimited(clientIp)) {
                return ApiResponse.error(429, "当前网络今日注册次数过多，请明天再试");
            }
            UserDTO user = userService.register(request);
            recordRegistrationIp(clientIp);
            return ApiResponse.success("注册成功", user);
        } catch (Exception e) {
            log.error("Registration failed", e);
            return ApiResponse.error(400, e.getMessage());
        }
    }

    /**
     * 发送邮箱验证码（用于方案 B：验证邮箱免费解锁 2 次 PRO 专家军师 + 2 次聊天截图识别）
     */
    @PostMapping("/email-verification/send")
    public ApiResponse<Void> sendEmailVerificationCode(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody Map<String, String> body,
            HttpServletRequest httpRequest) {
        try {
            String userId = extractUserId(authHeader);
            String email = body == null ? null : body.get("email");
            String source = body == null ? null : body.get("source");
            String deviceId = body == null ? null : body.get("deviceId");
            String clientIp = extractClientIp(httpRequest);
            emailTrialVerificationService.sendVerificationCode(userId, email, source, deviceId, clientIp);
            return ApiResponse.success("验证码已发送至邮箱，请查收（5 分钟内有效）", null);
        } catch (IllegalArgumentException e) {
            return ApiResponse.error(400, e.getMessage());
        } catch (Exception e) {
            log.error("Send email verification code failed", e);
            return ApiResponse.error(500, "发送验证码失败，请稍后重试");
        }
    }

    /**
     * 核验邮箱验证码并立即解锁 2 次 PRO 专家军师 + 2 次聊天截图识别
     */
    @PostMapping("/email-verification/verify")
    public ApiResponse<QuotaStatusDTO> verifyEmailCode(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody Map<String, String> body,
            HttpServletRequest httpRequest) {
        try {
            String userId = extractUserId(authHeader);
            String email = body == null ? null : body.get("email");
            String code = body == null ? null : body.get("code");
            String source = body == null ? null : body.get("source");
            String deviceId = body == null ? null : body.get("deviceId");
            String clientIp = extractClientIp(httpRequest);
            emailTrialVerificationService.verifyCodeAndUnlockTrials(userId, email, code, source, deviceId, clientIp);
            QuotaStatusDTO status = quotaService.getQuotaStatus(userId);
            return ApiResponse.success("邮箱验证成功，已解锁 2 次 PRO 专家军师 + 2 次聊天截图识别体验", status);
        } catch (IllegalArgumentException e) {
            return ApiResponse.error(400, e.getMessage());
        } catch (Exception e) {
            log.error("Verify email code failed", e);
            return ApiResponse.error(500, "邮箱验证失败，请稍后重试");
        }
    }

    /**
     * 发送邮箱登录或重置密码验证码（匿名可访问）
     */
    @PostMapping("/email-code/send")
    public ApiResponse<Void> sendAuthEmailCode(
            @RequestBody Map<String, String> body,
            HttpServletRequest httpRequest) {
        try {
            String email = body == null ? null : body.get("email");
            String purpose = body == null ? null : body.get("purpose");
            String clientIp = extractClientIp(httpRequest);
            emailAuthService.sendAuthCode(email, purpose, clientIp);
            return ApiResponse.success("验证码已发送至邮箱，请查收（5 分钟内有效）", null);
        } catch (IllegalArgumentException e) {
            return ApiResponse.error(400, e.getMessage());
        } catch (Exception e) {
            log.error("Send auth email code failed", e);
            return ApiResponse.error(500, "发送验证码失败，请稍后重试");
        }
    }

    /**
     * 邮箱验证码快捷登录（匿名可访问）
     */
    @PostMapping("/login-by-email-code")
    public ApiResponse<LoginResponse> loginByEmailCode(@RequestBody Map<String, String> body) {
        try {
            String email = body == null ? null : body.get("email");
            String code = body == null ? null : body.get("code");
            LoginResponse response = emailAuthService.loginByEmailCode(email, code);
            return ApiResponse.success("登录成功", response);
        } catch (IllegalArgumentException e) {
            return ApiResponse.error(400, e.getMessage());
        } catch (Exception e) {
            log.error("Login by email code failed", e);
            return ApiResponse.error(401, e.getMessage());
        }
    }

    /**
     * 邮箱验证码重置密码（匿名可访问）
     */
    @PostMapping("/password/reset")
    public ApiResponse<Void> resetPasswordByEmailCode(@RequestBody Map<String, String> body) {
        try {
            String email = body == null ? null : body.get("email");
            String code = body == null ? null : body.get("code");
            String newPassword = body == null ? null : body.get("newPassword");
            emailAuthService.resetPasswordByEmailCode(email, code, newPassword);
            return ApiResponse.success("密码已重置，请使用新密码登录", null);
        } catch (IllegalArgumentException e) {
            return ApiResponse.error(400, e.getMessage());
        } catch (Exception e) {
            log.error("Reset password by email code failed", e);
            return ApiResponse.error(500, "重置密码失败，请稍后重试");
        }
    }

    /**
     * 用户登录
     */
    @PostMapping("/login")
    public ApiResponse<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        try {
            LoginResponse response = userService.login(request);
            return ApiResponse.success("登录成功", response);
        } catch (Exception e) {
            log.error("Login failed", e);
            return ApiResponse.error(401, e.getMessage());
        }
    }

    /**
     * 刷新 Token
     */
    @PostMapping("/refresh")
    public ApiResponse<LoginResponse> refreshToken(@RequestHeader("Authorization") String authHeader) {
        try {
            String token = authHeader.replace("Bearer ", "");
            LoginResponse response = userService.refreshToken(token);
            return ApiResponse.success("Token 刷新成功", response);
        } catch (Exception e) {
            log.error("Token refresh failed", e);
            return ApiResponse.error(401, e.getMessage());
        }
    }

    /**
     * 校验 access token 是否有效
     */
    @GetMapping("/token/validate")
    public ApiResponse<Void> validateToken(@RequestHeader("Authorization") String authHeader) {
        try {
            String token = authHeader.replace("Bearer ", "");
            if (token.isBlank()) {
                return ApiResponse.error(401, "Token 无效");
            }
            return ApiResponse.success("Token 有效", null);
        } catch (Exception e) {
            log.error("Validate token failed", e);
            return ApiResponse.error(401, e.getMessage());
        }
    }

    /**
     * 兼容旧接口：仅校验 token，不返回用户信息
     */
    @GetMapping("/me")
    public ApiResponse<Void> getCurrentUser(@RequestHeader("Authorization") String authHeader) {
        return validateToken(authHeader);
    }

    private String extractUserId(String authHeader) {
        if (authHeader == null || authHeader.isBlank()) {
            throw new IllegalArgumentException("请先登录");
        }
        String token = authHeader.replace("Bearer ", "").trim();
        return jwtUtil.getUserIdFromToken(token);
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) return null;
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        return request.getRemoteAddr();
    }

    private boolean isRegisterRateLimited(String ip) {
        if (ip == null || ip.isBlank() || "127.0.0.1".equals(ip) || "0:0:0:0:0:0:0:1".equals(ip)) {
            return false;
        }
        long cutoff = System.currentTimeMillis() - REGISTER_WINDOW_MS;
        Deque<Long> deque = registerIpTimestamps.get(ip);
        if (deque == null) return false;
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() < cutoff) {
                deque.pollFirst();
            }
            return deque.size() >= MAX_REGISTRATIONS_PER_IP_PER_DAY;
        }
    }

    private void recordRegistrationIp(String ip) {
        if (ip == null || ip.isBlank() || "127.0.0.1".equals(ip) || "0:0:0:0:0:0:0:1".equals(ip)) {
            return;
        }
        long now = System.currentTimeMillis();
        long cutoff = now - REGISTER_WINDOW_MS;
        Deque<Long> deque = registerIpTimestamps.computeIfAbsent(ip, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() < cutoff) {
                deque.pollFirst();
            }
            deque.addLast(now);
        }
    }
}
