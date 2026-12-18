package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.entity.User;
import com.highiq.mapper.UserMapper;
import com.highiq.service.AdminHighEqAnalyticsService;
import com.highiq.util.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * 高情商回复管理端增强看板接口（趋势、变现漏斗、功能热力与单用户脱敏时间轴）。
 */
@RestController
@RequestMapping("/admin/analytics")
@RequiredArgsConstructor
public class AdminHighEqAnalyticsController {

    private final AdminHighEqAnalyticsService analyticsService;
    private final UserMapper userMapper;
    private final JwtUtil jwtUtil;

    @GetMapping("/dashboard")
    public ApiResponse<Map<String, Object>> dashboard(
            @RequestHeader("Authorization") String authorization,
            @RequestParam(defaultValue = "14") int days,
            @RequestParam(defaultValue = "true") boolean excludeAdmin) {
        requireAdmin(authorization);
        return ApiResponse.success("获取成功", analyticsService.getDashboard(days, excludeAdmin));
    }

    @GetMapping("/users/{userId}/timeline")
    public ApiResponse<Map<String, Object>> userTimeline(
            @RequestHeader("Authorization") String authorization,
            @PathVariable String userId,
            @RequestParam(defaultValue = "80") int limit) {
        requireAdmin(authorization);
        return ApiResponse.success("获取成功", analyticsService.getUserTimeline(userId, limit));
    }

    private void requireAdmin(String authorization) {
        if (authorization == null || authorization.isBlank()) {
            throw new IllegalArgumentException("无权限访问");
        }
        String userId = jwtUtil.getUserIdFromToken(authorization.replace("Bearer ", ""));
        User user = userMapper.selectById(userId);
        if (user == null || !"ADMIN".equalsIgnoreCase(user.getRole())) {
            throw new IllegalArgumentException("无权限访问");
        }
    }
}
