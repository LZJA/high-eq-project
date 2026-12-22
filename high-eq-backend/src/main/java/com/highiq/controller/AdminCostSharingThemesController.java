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
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * 管理员代理接口：转发管理「小脑瓜共享记账分账」小程序的官方主题库、动态类目与提审装修升级开关。
 */
@RestController
@RequestMapping("/admin/cost-sharing/themes")
public class AdminCostSharingThemesController {

    private final UserMapper userMapper;
    private final JwtUtil jwtUtil;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Value("${cost-sharing.admin-base-url:https://cost.higheq.top/api}")
    private String baseUrl;

    @Value("${cost-sharing.internal-admin-key:}")
    private String internalAdminKey;

    public AdminCostSharingThemesController(UserMapper userMapper, JwtUtil jwtUtil, ObjectMapper objectMapper) {
        this.userMapper = userMapper;
        this.jwtUtil = jwtUtil;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(6))
                .build();
    }

    @GetMapping("/catalog")
    public ApiResponse<JsonNode> catalog(@RequestHeader("Authorization") String authorization) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/catalog";
        return ApiResponse.success("获取成功", forward("GET", target, null));
    }

    @PutMapping("/maintenance")
    public ApiResponse<JsonNode> updateMaintenance(
            @RequestHeader("Authorization") String authorization,
            @RequestBody JsonNode payload) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/maintenance";
        return ApiResponse.success("开关已更新", forward("PUT", target, payload));
    }

    @PostMapping("/categories")
    public ApiResponse<JsonNode> upsertCategory(
            @RequestHeader("Authorization") String authorization,
            @RequestBody JsonNode payload) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/categories";
        return ApiResponse.success("类目已保存", forward("POST", target, payload));
    }

    @DeleteMapping("/categories/{categoryKey}")
    public ApiResponse<JsonNode> deleteCategory(
            @RequestHeader("Authorization") String authorization,
            @PathVariable String categoryKey) {
        requireAdmin(authorization);
        String encoded = URLEncoder.encode(categoryKey, StandardCharsets.UTF_8);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/categories/" + encoded;
        return ApiResponse.success("类目已删除", forward("DELETE", target, null));
    }

    @PostMapping("/packs")
    public ApiResponse<JsonNode> upsertPack(
            @RequestHeader("Authorization") String authorization,
            @RequestBody JsonNode payload) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/packs";
        return ApiResponse.success("主题已保存", forward("POST", target, payload));
    }

    @DeleteMapping("/packs/{themeKey}")
    public ApiResponse<JsonNode> deletePack(
            @RequestHeader("Authorization") String authorization,
            @PathVariable String themeKey) {
        requireAdmin(authorization);
        String encoded = URLEncoder.encode(themeKey, StandardCharsets.UTF_8);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/packs/" + encoded;
        return ApiResponse.success("主题已删除", forward("DELETE", target, null));
    }

    @PostMapping("/cache/evict")
    public ApiResponse<JsonNode> evictCache(@RequestHeader("Authorization") String authorization) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/cache/evict";
        return ApiResponse.success("缓存已刷新", forward("POST", target, null));
    }

    @GetMapping("/gate")
    public ApiResponse<JsonNode> getReferralGate(@RequestHeader("Authorization") String authorization) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/gate";
        return ApiResponse.success("获取成功", forward("GET", target, null));
    }

    @PutMapping("/gate")
    public ApiResponse<JsonNode> updateReferralGate(
            @RequestHeader("Authorization") String authorization,
            @RequestBody JsonNode payload) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/gate";
        return ApiResponse.success("活动总开关已更新", forward("PUT", target, payload));
    }

    @GetMapping("/accounts")
    public ApiResponse<JsonNode> listAccounts(
            @RequestHeader("Authorization") String authorization,
            @RequestParam(required = false) String keyword) {
        requireAdmin(authorization);
        String query = (keyword == null || keyword.isBlank())
                ? ""
                : ("?keyword=" + URLEncoder.encode(keyword.trim(), StandardCharsets.UTF_8));
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/accounts" + query;
        return ApiResponse.success("获取成功", forward("GET", target, null));
    }

    @PutMapping("/accounts/{accountId}/entitlement")
    public ApiResponse<JsonNode> updateAccountEntitlement(
            @RequestHeader("Authorization") String authorization,
            @PathVariable Long accountId,
            @RequestBody JsonNode payload) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/accounts/" + accountId + "/entitlement";
        return ApiResponse.success("用户权益已更新", forward("PUT", target, payload));
    }

    @GetMapping("/oss/orphans")
    public ApiResponse<JsonNode> scanOssOrphans(
            @RequestHeader("Authorization") String authorization,
            @RequestParam(defaultValue = "official-themes") String scope,
            @RequestParam(defaultValue = "24") Integer minAgeHours) {
        requireAdmin(authorization);
        String qScope = URLEncoder.encode(scope == null ? "official-themes" : scope.trim(), StandardCharsets.UTF_8);
        int safeHours = minAgeHours == null ? 24 : Math.max(0, Math.min(720, minAgeHours));
        String target = normalizeBaseUrl()
                + "/internal/admin/official-themes/oss/orphans?scope=" + qScope + "&minAgeHours=" + safeHours;
        return ApiResponse.success("扫描完成", forward("GET", target, null));
    }

    @PostMapping("/oss/orphans/delete")
    public ApiResponse<JsonNode> deleteOssOrphans(
            @RequestHeader("Authorization") String authorization,
            @RequestBody JsonNode payload) {
        requireAdmin(authorization);
        String target = normalizeBaseUrl() + "/internal/admin/official-themes/oss/orphans/delete";
        return ApiResponse.success("清理完成", forward("POST", target, payload));
    }

    private JsonNode forward(String method, String url, JsonNode body) {
        if (internalAdminKey == null || internalAdminKey.isBlank()) {
            throw new IllegalStateException("后端尚未配置 COST_SHARING_INTERNAL_ADMIN_KEY，请先在环境变量中配置共享密钥");
        }
        try {
            String jsonBody = body == null ? "" : objectMapper.writeValueAsString(body);
            HttpRequest.Builder builder = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(30))
                    .header("X-Internal-Admin-Key", internalAdminKey.trim())
                    .header("Accept", "application/json");
            if ("POST".equals(method)) {
                builder.header("Content-Type", "application/json; charset=UTF-8")
                        .POST(jsonBody.isEmpty()
                                ? HttpRequest.BodyPublishers.noBody()
                                : HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8));
            } else if ("PUT".equals(method)) {
                builder.header("Content-Type", "application/json; charset=UTF-8")
                        .PUT(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8));
            } else if ("DELETE".equals(method)) {
                builder.DELETE();
            } else {
                builder.GET();
            }
            HttpRequest request = builder.build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            String respBody = response.body();
            JsonNode root = (respBody == null || respBody.isBlank()) ? null : objectMapper.readTree(respBody);
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String upstreamMsg = root != null ? root.path("message").asText("") : "";
                throw new IllegalStateException(
                        upstreamMsg.isBlank()
                                ? ("记账分账主题服务返回异常状态: " + response.statusCode())
                                : upstreamMsg
                );
            }
            if (root != null && root.has("code") && root.path("code").asInt(200) != 200) {
                throw new IllegalStateException(root.path("message").asText("操作主题配置失败"));
            }
            return root != null && root.has("data") ? root.get("data") : root;
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("无法连接记账分账主题服务: " + e.getMessage());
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
