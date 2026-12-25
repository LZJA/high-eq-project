package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.dto.GenerateReplyRequest;
import com.highiq.dto.GenerateReplyResponse;
import com.highiq.service.GuestReplyService;
import com.highiq.util.GuestClientKeyUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Slf4j
@RestController
@RequestMapping("/guest/reply")
@CrossOrigin(origins = "*", allowedHeaders = "*", maxAge = 3600)
public class GuestReplyController {

    private final GuestReplyService guestReplyService;
    private final ExecutorService streamExecutor = Executors.newCachedThreadPool(runnable -> {
        Thread thread = new Thread(runnable, "guest-reply-sse-worker");
        thread.setDaemon(true);
        return thread;
    });

    public GuestReplyController(GuestReplyService guestReplyService) {
        this.guestReplyService = guestReplyService;
    }

    @PostMapping("/generate")
    public ApiResponse<GenerateReplyResponse> generateReplies(
            @Valid @RequestBody GenerateReplyRequest request,
            HttpServletRequest httpRequest) {
        try {
            String clientKey = GuestClientKeyUtil.getClientKey(httpRequest);
            GenerateReplyResponse response = guestReplyService.generateReplies(clientKey, request);
            return ApiResponse.success("回复生成成功", response);
        } catch (IllegalStateException e) {
            return ApiResponse.error(429, e.getMessage());
        } catch (Exception e) {
            log.error("Failed to generate replies for guest", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping(value = "/generate/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter generateRepliesStream(
            @Valid @RequestBody GenerateReplyRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        httpResponse.setHeader("X-Accel-Buffering", "no");
        httpResponse.setHeader("Cache-Control", "no-cache");
        SseEmitter emitter = new SseEmitter(180_000L);
        String clientKey = GuestClientKeyUtil.getClientKey(httpRequest);

        streamExecutor.submit(() -> {
            try {
                sendEventQuietly(emitter, "stage", Map.of("stage",
                        "rewrite".equalsIgnoreCase(request.getMode()) ? "正在诊断原草稿语气风险…" : "正在拆解对方潜台词…"));
                GenerateReplyResponse response = guestReplyService.generateRepliesStream(
                        clientKey,
                        request,
                        stage -> sendEventQuietly(emitter, "stage", Map.of("stage", stage)),
                        insight -> sendEventQuietly(emitter, "insight", insight),
                        suggestion -> sendEventQuietly(emitter, "suggestion", suggestion)
                );
                sendEventQuietly(emitter, "done", response);
                emitter.complete();
            } catch (IllegalStateException e) {
                sendEventQuietly(emitter, "error", Map.of("code", 429, "message", e.getMessage()));
                emitter.complete();
            } catch (Exception e) {
                log.error("Failed to stream replies for guest", e);
                sendEventQuietly(emitter, "error", Map.of("code", 500, "message", e.getMessage() == null ? "生成失败，请稍后重试" : e.getMessage()));
                emitter.complete();
            }
        });
        return emitter;
    }

    @GetMapping("/quota")
    public ApiResponse<Integer> getRemainingQuota(HttpServletRequest httpRequest) {
        try {
            String clientKey = GuestClientKeyUtil.getClientKey(httpRequest);
            int remaining = guestReplyService.getRemainingQuota(clientKey);
            return ApiResponse.success("获取成功", remaining);
        } catch (Exception e) {
            log.error("Failed to get quota", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    private void sendEventQuietly(SseEmitter emitter, String name, Object data) {
        try {
            emitter.send(SseEmitter.event().name(name).data(data));
        } catch (IOException ignored) {
            // Client disconnected
        }
    }
}
