package com.highiq.controller;

import com.highiq.dto.AdoptChatSuggestionRequest;
import com.highiq.dto.ApiResponse;
import com.highiq.dto.AppendChatMessageRequest;
import com.highiq.dto.CreateReplyChatSessionRequest;
import com.highiq.dto.GenerateChatSuggestionsRequest;
import com.highiq.dto.GenerateChatSuggestionsResponse;
import com.highiq.dto.PageResponse;
import com.highiq.dto.ReplyChatSessionDTO;
import com.highiq.dto.ReplyChatSessionListItemDTO;
import com.highiq.dto.UpdateReplyChatSessionRequest;
import com.highiq.exception.ProfileLimitExceededException;
import com.highiq.service.ReplyChatSessionService;
import com.highiq.service.SessionProfileConversionService;
import com.highiq.util.JwtUtil;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Slf4j
@RestController
@RequestMapping("/reply/chat-sessions")
@CrossOrigin(origins = "*", maxAge = 3600)
public class ReplyChatSessionController {

    private final ReplyChatSessionService chatSessionService;
    private final JwtUtil jwtUtil;

    @Autowired(required = false)
    private SessionProfileConversionService sessionProfileConversionService;
    private final ExecutorService streamExecutor = Executors.newCachedThreadPool(runnable -> {
        Thread thread = new Thread(runnable, "reply-sse-worker");
        thread.setDaemon(true);
        return thread;
    });

    public ReplyChatSessionController(ReplyChatSessionService chatSessionService, JwtUtil jwtUtil) {
        this.chatSessionService = chatSessionService;
        this.jwtUtil = jwtUtil;
    }

    @PostMapping
    public ApiResponse<ReplyChatSessionDTO> createSession(
            @RequestBody(required = false) CreateReplyChatSessionRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("会话创建成功", chatSessionService.createSession(userId, request));
        } catch (Exception e) {
            log.error("Failed to create reply chat session", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @GetMapping
    public ApiResponse<PageResponse<ReplyChatSessionListItemDTO>> listSessions(
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String profileId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("获取成功", chatSessionService.listSessions(userId, page, size, keyword, profileId));
        } catch (Exception e) {
            log.error("Failed to list reply chat sessions", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @GetMapping("/{sessionId}")
    public ApiResponse<ReplyChatSessionDTO> getSession(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("获取成功", chatSessionService.getSession(userId, sessionId));
        } catch (Exception e) {
            log.error("Failed to get reply chat session", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PatchMapping("/{sessionId}")
    public ApiResponse<ReplyChatSessionDTO> updateSession(
            @PathVariable String sessionId,
            @RequestBody UpdateReplyChatSessionRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("会话已更新", chatSessionService.updateSession(userId, sessionId, request));
        } catch (Exception e) {
            log.error("Failed to update reply chat session", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping("/{sessionId}/messages")
    public ApiResponse<ReplyChatSessionDTO> appendMessage(
            @PathVariable String sessionId,
            @Valid @RequestBody AppendChatMessageRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("消息已补录", chatSessionService.appendManualMessage(userId, sessionId, request));
        } catch (Exception e) {
            log.error("Failed to append manual chat message", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping("/{sessionId}/suggestions")
    public ApiResponse<GenerateChatSuggestionsResponse> generateSuggestions(
            @PathVariable String sessionId,
            @Valid @RequestBody GenerateChatSuggestionsRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("回复生成成功", chatSessionService.generateSuggestions(userId, sessionId, request));
        } catch (Exception e) {
            log.error("Failed to generate reply chat suggestions", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping(value = "/{sessionId}/suggestions/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter generateSuggestionsStream(
            @PathVariable String sessionId,
            @Valid @RequestBody GenerateChatSuggestionsRequest request,
            @RequestHeader("Authorization") String authHeader,
            HttpServletResponse response) {
        response.setHeader("X-Accel-Buffering", "no");
        response.setHeader("Cache-Control", "no-cache");
        SseEmitter emitter = new SseEmitter(180_000L);
        String userId = getUserId(authHeader);

        streamExecutor.submit(() -> {
            try {
                sendEventQuietly(emitter, "stage", Map.of("stage",
                        "rewrite".equalsIgnoreCase(request.getMode()) ? "正在诊断原草稿语气风险…" : "正在拆解对方潜台词…"));
                GenerateChatSuggestionsResponse finalResult = chatSessionService.generateSuggestionsStreaming(
                        userId,
                        sessionId,
                        request,
                        stage -> sendEventQuietly(emitter, "stage", Map.of("stage", stage)),
                        insight -> sendEventQuietly(emitter, "insight", insight),
                        suggestion -> sendEventQuietly(emitter, "suggestion", suggestion)
                );
                sendEventQuietly(emitter, "done", finalResult);
                emitter.complete();
            } catch (Exception e) {
                log.error("Failed to stream reply chat suggestions", e);
                sendEventQuietly(emitter, "error", Map.of("message", e.getMessage() == null ? "生成失败，请稍后重试" : e.getMessage()));
                emitter.complete();
            }
        });
        return emitter;
    }

    private void sendEventQuietly(SseEmitter emitter, String name, Object data) {
        try {
            emitter.send(SseEmitter.event().name(name).data(data));
        } catch (IOException ignored) {
            // Client disconnected
        }
    }

    @PostMapping("/{sessionId}/suggestions/regenerate")
    public ApiResponse<GenerateChatSuggestionsResponse> regenerateSuggestions(
            @PathVariable String sessionId,
            @RequestBody(required = false) GenerateChatSuggestionsRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("换一批成功", chatSessionService.regenerateLatestSuggestions(userId, sessionId, request));
        } catch (Exception e) {
            log.error("Failed to regenerate reply chat suggestions", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping(value = "/{sessionId}/suggestions/regenerate/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter regenerateSuggestionsStream(
            @PathVariable String sessionId,
            @RequestBody(required = false) GenerateChatSuggestionsRequest request,
            @RequestHeader("Authorization") String authHeader,
            HttpServletResponse response) {
        response.setHeader("X-Accel-Buffering", "no");
        response.setHeader("Cache-Control", "no-cache");
        SseEmitter emitter = new SseEmitter(180_000L);
        String userId = getUserId(authHeader);

        streamExecutor.submit(() -> {
            try {
                boolean hasSupplement = request != null && request.getUserIntent() != null && !request.getUserIntent().isBlank();
                sendEventQuietly(emitter, "stage", Map.of("stage",
                        hasSupplement ? "正在结合你的补充想法重新构思…" : "正在换个角度重新构思 5 条回复…"));
                GenerateChatSuggestionsResponse finalResult = chatSessionService.regenerateLatestSuggestionsStreaming(
                        userId,
                        sessionId,
                        request,
                        stage -> sendEventQuietly(emitter, "stage", Map.of("stage", stage)),
                        insight -> sendEventQuietly(emitter, "insight", insight),
                        suggestion -> sendEventQuietly(emitter, "suggestion", suggestion)
                );
                sendEventQuietly(emitter, "done", finalResult);
                emitter.complete();
            } catch (Exception e) {
                log.error("Failed to stream regenerated reply chat suggestions", e);
                sendEventQuietly(emitter, "error", Map.of("message", e.getMessage() == null ? "换一批失败，请稍后重试" : e.getMessage()));
                emitter.complete();
            }
        });
        return emitter;
    }

    @PostMapping("/{sessionId}/adopt")
    public ApiResponse<ReplyChatSessionDTO> adoptSuggestion(
            @PathVariable String sessionId,
            @Valid @RequestBody AdoptChatSuggestionRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("保存成功", chatSessionService.adoptSuggestion(userId, sessionId, request));
        } catch (Exception e) {
            log.error("Failed to adopt reply chat suggestion", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping("/{sessionId}/extract-profile-draft")
    public ResponseEntity<ApiResponse<SessionProfileConversionService.ProfileDraft>> extractProfileDraft(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success(
                    "人物档案草稿已提炼",
                    sessionProfileConversionService.extractDraft(userId, sessionId)
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to extract profile draft from session", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "提炼失败，请稍后重试"));
        }
    }

    @PostMapping("/{sessionId}/convert-to-profile")
    public ResponseEntity<ApiResponse<Map<String, Object>>> convertToProfile(
            @PathVariable String sessionId,
            @RequestBody SessionProfileConversionService.ConvertRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ResponseEntity.ok(ApiResponse.success(
                    "已存为专属人物档案并关联当前会话",
                    sessionProfileConversionService.convertToProfile(userId, sessionId, request)
            ));
        } catch (ProfileLimitExceededException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(403, e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ApiResponse.error(400, e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to convert session to profile", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.error(500, "创建档案失败，请稍后重试"));
        }
    }

    @DeleteMapping("/{sessionId}")
    public ApiResponse<Void> deleteSession(
            @PathVariable String sessionId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            chatSessionService.deleteSession(userId, sessionId);
            return ApiResponse.success("删除成功", null);
        } catch (Exception e) {
            log.error("Failed to delete reply chat session", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    private String getUserId(String authHeader) {
        String token = authHeader.replace("Bearer ", "");
        return jwtUtil.getUserIdFromToken(token);
    }
}
