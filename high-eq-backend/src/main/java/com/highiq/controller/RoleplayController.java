package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.service.RoleplayService;
import com.highiq.util.JwtUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 「重要场景模拟对练」控制器（动态场景库 + AI 现编场景 + 分层权益额度）
 */
@Slf4j
@RestController
@RequestMapping("/roleplay")
@CrossOrigin(origins = "*", maxAge = 3600)
@RequiredArgsConstructor
public class RoleplayController {

    private final RoleplayService roleplayService;
    private final JwtUtil jwtUtil;

    @GetMapping("/presets")
    public ApiResponse<Map<String, Object>> presets(@RequestHeader("Authorization") String authHeader) {
        String userId = extractUserId(authHeader);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("categories", roleplayService.getCategories());
        data.put("presets", roleplayService.getPresets());
        data.put("sampleReview", roleplayService.getSampleReview());
        data.put("entitlement", roleplayService.getEntitlement(userId));
        return ApiResponse.success("获取成功", data);
    }

    @PostMapping("/scenarios/generate")
    public ResponseEntity<ApiResponse<Map<String, Object>>> generateScenarios(
            @RequestBody(required = false) RoleplayService.GenerateScenariosRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = extractUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success(
                    "已为你现编新场景",
                    roleplayService.generateScenarios(userId, request)
            ));
        } catch (RoleplayService.RoleplayAccessException e) {
            return forbiddenAccess(e);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(403, e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to generate AI roleplay scenarios", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "现编场景失败，请稍后重试"));
        }
    }

    @GetMapping("/sessions")
    public ApiResponse<List<Map<String, Object>>> listSessions(@RequestHeader("Authorization") String authHeader) {
        String userId = extractUserId(authHeader);
        return ApiResponse.success("获取成功", roleplayService.listSessions(userId));
    }

    @GetMapping("/sessions/{sessionId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getSession(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = extractUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success("获取成功", roleplayService.getSession(userId, sessionId)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        }
    }

    @PostMapping("/sessions")
    public ResponseEntity<ApiResponse<Map<String, Object>>> startSession(
            @RequestBody RoleplayService.StartRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = extractUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success("对练已开始", roleplayService.startSession(userId, request)));
        } catch (RoleplayService.RoleplayAccessException e) {
            return forbiddenAccess(e);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(403, e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to start roleplay session", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "开启对练失败，请稍后重试"));
        }
    }

    @PostMapping("/sessions/{sessionId}/turn")
    public ResponseEntity<ApiResponse<Map<String, Object>>> sendTurn(
            @PathVariable String sessionId,
            @RequestBody Map<String, String> body,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = extractUserId(authHeader);
            String message = body == null ? null : body.get("message");
            return ResponseEntity.ok(ApiResponse.success("已回复", roleplayService.sendTurn(userId, sessionId, message)));
        } catch (RoleplayService.RoleplayAccessException e) {
            return forbiddenAccess(e);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(403, e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to advance roleplay turn", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "对练回复失败，请稍后重试"));
        }
    }

    @PostMapping("/sessions/{sessionId}/finish")
    public ResponseEntity<ApiResponse<Map<String, Object>>> finishSession(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = extractUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success("复盘报告已生成", roleplayService.finishSession(userId, sessionId)));
        } catch (RoleplayService.RoleplayAccessException e) {
            return forbiddenAccess(e);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(403, e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to finish roleplay session", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "生成复盘报告失败，请稍后重试"));
        }
    }

    @PostMapping("/sessions/{sessionId}/hint")
    public ResponseEntity<ApiResponse<List<RoleplayService.CoachHintOption>>> getCoachHints(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = extractUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success("军师灵感已生成", roleplayService.getCoachHints(userId, sessionId)));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(403, e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to generate roleplay coach hints", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "获取灵感失败，请稍后重试"));
        }
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ApiResponse<Void> deleteSession(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        String userId = extractUserId(authHeader);
        roleplayService.deleteSession(userId, sessionId);
        return ApiResponse.success("已删除", null);
    }

    private ResponseEntity<ApiResponse<Map<String, Object>>> forbiddenAccess(RoleplayService.RoleplayAccessException e) {
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("reasonCode", e.getReasonCode());
        meta.put("requiredTier", e.getRequiredTier());
        ApiResponse<Map<String, Object>> body = ApiResponse.<Map<String, Object>>builder()
                .code(403)
                .message(e.getMessage())
                .data(meta)
                .timestamp(System.currentTimeMillis())
                .build();
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(body);
    }

    private String extractUserId(String authHeader) {
        if (authHeader == null || authHeader.isBlank()) {
            throw new IllegalArgumentException("请先登录");
        }
        return jwtUtil.getUserIdFromToken(authHeader.replace("Bearer ", "").trim());
    }
}
