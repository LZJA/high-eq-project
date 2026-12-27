package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.dto.UpgradeClickDTO;
import com.highiq.dto.UpgradeClickStatsDTO;
import com.highiq.service.EmailTrialVerificationService;
import com.highiq.service.StatisticsService;
import com.highiq.util.GuestClientKeyUtil;
import com.highiq.util.JwtUtil;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/analytics")
@RequiredArgsConstructor
@Slf4j
public class AnalyticsController {

    private static final Set<String> ALLOWED_CLIENT_TRIAL_EVENTS = Set.of("email_prompt_open");

    private final StatisticsService statisticsService;
    private final JwtUtil jwtUtil;

    @Autowired(required = false)
    private EmailTrialVerificationService emailTrialVerificationService;

    @PostMapping("/trial-event")
    public ApiResponse<Void> trackTrialEvent(
            @RequestBody Map<String, String> body,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        try {
            if (emailTrialVerificationService == null || authHeader == null || authHeader.isBlank()) {
                return ApiResponse.success("忽略", null);
            }
            String eventType = body == null ? null : body.get("eventType");
            if (eventType == null || !ALLOWED_CLIENT_TRIAL_EVENTS.contains(eventType)) {
                return ApiResponse.error(400, "不支持的事件类型");
            }
            String token = authHeader.replace("Bearer ", "").trim();
            String userId = jwtUtil.getUserIdFromToken(token);
            String triggerSource = body.get("triggerSource");
            String deviceId = body.get("deviceId");
            String xff = request.getHeader("X-Forwarded-For");
            String clientIp = (xff != null && !xff.isBlank()) ? xff.split(",")[0].trim() : request.getRemoteAddr();
            emailTrialVerificationService.recordFunnelEvent(userId, eventType, triggerSource, null, deviceId, clientIp);
            return ApiResponse.success("记录成功", null);
        } catch (Exception e) {
            log.warn("Failed to record trial funnel event", e);
            return ApiResponse.success("忽略", null);
        }
    }

    @PostMapping("/upgrade-click")
    public ApiResponse<Void> trackUpgradeClick(
            @RequestBody UpgradeClickDTO dto,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request
    ) {
        try {
            if (authHeader != null && !authHeader.isEmpty()) {
                String token = authHeader.replace("Bearer ", "");
                String userId = jwtUtil.getUserIdFromToken(token);
                statisticsService.recordUpgradeClick(userId, dto.getTargetTier());
            } else {
                statisticsService.recordGuestUpgradeClick(GuestClientKeyUtil.getClientKey(request), dto.getTargetTier());
            }
            return ApiResponse.success("记录成功", null);
        } catch (Exception e) {
            log.warn("Failed to record upgrade click", e);
            return ApiResponse.error(500, "记录失败");
        }
    }

    @GetMapping("/upgrade-clicks")
    public ApiResponse<UpgradeClickStatsDTO> getUpgradeClicks(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request
    ) {
        try {
            String userId = null;
            if (authHeader != null && !authHeader.isBlank()) {
                String token = authHeader.replace("Bearer ", "");
                userId = jwtUtil.getUserIdFromToken(token);
            }
            UpgradeClickStatsDTO stats = statisticsService.getUpgradeClickStats(userId, GuestClientKeyUtil.getClientKey(request));
            return ApiResponse.success("获取成功", stats);
        } catch (Exception e) {
            log.warn("Failed to get upgrade clicks", e);
            return ApiResponse.error(500, "获取失败");
        }
    }
}
