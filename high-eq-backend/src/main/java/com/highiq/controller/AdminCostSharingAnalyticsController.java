package com.highiq.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.ApiResponse;
import com.highiq.entity.User;
import com.highiq.mapper.UserMapper;
import com.highiq.util.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * 管理员代理接口：转发查询「小脑瓜共享记账分账」小程序的埋点与活跃度统计看板。
 */
@RestController
@RequestMapping("/admin/cost-sharing/analytics")
public class AdminCostSharingAnalyticsController {

    private final UserMapper userMapper;
    private final JwtUtil jwtUtil;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Value("${cost-sharing.admin-base-url:https://cost.higheq.top/api}")
    private String baseUrl;

    @Value("${cost-sharing.internal-admin-key:}")
    private String internalAdminKey;

    public AdminCostSharingAnalyticsController(UserMapper userMapper, JwtUtil jwtUtil, ObjectMapper objectMapper) {
        this.userMapper = userMapper;
        this.jwtUtil = jwtUtil;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(6))
                .build();
    }

    @GetMapping("/dashboard")
    public ApiResponse<JsonNode> dashboard(
            @RequestHeader("Authorization") String authorization,
            @RequestParam(defaultValue = "14") int days,
            @RequestParam(defaultValue = "true") boolean excludeTest) {
        requireAdmin(authorization);
        int safeDays = days == 0 ? 0 : Math.max(1, Math.min(days, 90));
        String target = normalizeBaseUrl() + "/internal/admin/analytics/dashboard?days=" + safeDays + "&excludeTest=" + excludeTest;
        return ApiResponse.success("获取成功", forward("GET", target));
    }

    @GetMapping("/users/{accountId}/timeline")
    public ApiResponse<JsonNode> userTimeline(
            @RequestHeader("Authorization") String authorization,
            @PathVariable Long accountId,
            @RequestParam(defaultValue = "80") int limit) {
        requireAdmin(authorization);
        int safeLimit = Math.max(10, Math.min(limit, 150));
        String target = normalizeBaseUrl() + "/internal/admin/analytics/users/" + accountId + "/timeline?limit=" + safeLimit;
        return ApiResponse.success("获取成功", forward("GET", target));
    }

    @PostMapping("/exclusions/{accountId}")
    public ApiResponse<JsonNode> excludeAccount(
            @RequestHeader("Authorization") String authorization,
            @PathVariable Long accountId,
            @RequestParam(defaultValue = "AUDIT_BOT") String reason) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/analytics/exclusions/" + accountId + "?reason=" + reason;
        return ApiResponse.success("已标记排除", forward("POST", target));
    }

    @DeleteMapping("/exclusions/{accountId}")
    public ApiResponse<JsonNode> unexcludeAccount(
            @RequestHeader("Authorization") String authorization,
            @PathVariable Long accountId) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/analytics/exclusions/" + accountId;
        return ApiResponse.success("已取消排除", forward("DELETE", target));
    }

    private JsonNode forward(String method, String url) {
        if (internalAdminKey == null || internalAdminKey.isBlank()) {
            throw new IllegalStateException("后端尚未配置 COST_SHARING_INTERNAL_ADMIN_KEY，请先在环境变量中配置共享密钥");
        }
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(12))
                    .header("X-Internal-Admin-Key", internalAdminKey.trim())
                    .header("Accept", "application/json");
            if ("POST".equals(method)) {
                builder.POST(HttpRequest.BodyPublishers.noBody());
            } else if ("DELETE".equals(method)) {
                builder.DELETE();
            } else {
                builder.GET();
            }
            HttpRequest request = builder.build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException("记账分账统计服务返回异常状态: " + response.statusCode());
            }
            JsonNode root = objectMapper.readTree(response.body());
            if (root.has("code") && root.path("code").asInt(200) != 200) {
                throw new IllegalStateException(root.path("message").asText("获取记账分账统计失败"));
            }
            return root.has("data") ? root.get("data") : root;
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("无法连接记账分账统计服务: " + e.getMessage());
        }
    }

    private String normalizeBaseUrl() {
        String trimmed = baseUrl == null ? "" : baseUrl.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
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
