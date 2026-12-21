package com.highiq.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.time.Duration;
import java.util.*;

/**
 * 基于阿里云百炼 DashScope qwen3-asr-flash 的语音转文字服务
 */
@Slf4j
@Service
public class QwenAsrService {
    private static final long MAX_AUDIO_BYTES = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "audio/wav", "audio/x-wav", "audio/wave",
            "audio/webm", "audio/mp4", "audio/m4a", "audio/x-m4a",
            "audio/mpeg", "audio/mp3", "audio/ogg", "audio/aac", "audio/flac"
    );

    @Value("${ai.qwen.api-key:}")
    private String apiKey;

    @Value("${ai.qwen.api-url:https://dashscope.aliyuncs.com/compatible-mode/v1}")
    private String apiUrl;

    @Value("${ai.qwen.asr-model:qwen3-asr-flash}")
    private String asrModel;

    private final WebClient.Builder webClientBuilder;

    public QwenAsrService(WebClient.Builder webClientBuilder) {
        this.webClientBuilder = webClientBuilder;
    }

    public String transcribe(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("未检测到录音内容，请重试");
        }
        if (file.getSize() > MAX_AUDIO_BYTES) {
            throw new IllegalArgumentException("录音文件过大，请控制在 60 秒以内");
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("语音识别服务暂未配置");
        }

        String mimeType = resolveMimeType(file.getContentType(), file.getOriginalFilename());
        try {
            byte[] bytes = file.getBytes();
            return transcribeBytes(bytes, mimeType);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            log.error("Failed to read uploaded audio file", e);
            throw new RuntimeException("读取录音文件失败，请重试");
        }
    }

    @SuppressWarnings("unchecked")
    public String transcribeBytes(byte[] audioBytes, String mimeType) {
        if (audioBytes == null || audioBytes.length < 100) {
            throw new IllegalArgumentException("录音时间太短，请按住说完再松手");
        }
        String safeMime = ALLOWED_MIME_TYPES.contains(mimeType) ? mimeType : "audio/wav";
        String dataUri = "data:" + safeMime + ";base64," + Base64.getEncoder().encodeToString(audioBytes);

        Map<String, Object> audioPart = Map.of(
                "type", "input_audio",
                "input_audio", Map.of("data", dataUri)
        );
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", asrModel);
        body.put("messages", List.of(Map.of(
                "role", "user",
                "content", List.of(audioPart)
        )));
        body.put("asr_options", Map.of(
                "language", "zh",
                "enable_itn", true
        ));

        try {
            Map<String, Object> response = webClientBuilder.baseUrl(apiUrl).build()
                    .post()
                    .uri("/chat/completions")
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(body)
                    .retrieve()
                    .bodyToMono(Map.class)
                    .timeout(Duration.ofSeconds(30))
                    .block();

            String text = extractText(response);
            if (text.isBlank()) {
                throw new IllegalArgumentException("没有听清语音内容，请靠近麦克风再试一次");
            }
            return text;
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (WebClientResponseException e) {
            log.error("DashScope ASR API error: status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new RuntimeException("语音识别服务暂时繁忙，请稍后重试");
        } catch (Exception e) {
            log.error("DashScope ASR call failed", e);
            throw new RuntimeException("语音识别失败，请稍后重试");
        }
    }

    @SuppressWarnings("unchecked")
    static String extractText(Map<String, Object> response) {
        if (response == null) return "";
        Object choicesObj = response.get("choices");
        if (!(choicesObj instanceof List<?> choices) || choices.isEmpty()) return "";
        Object first = choices.get(0);
        if (!(first instanceof Map<?, ?> choiceMap)) return "";
        Object msgObj = choiceMap.get("message");
        if (!(msgObj instanceof Map<?, ?> msgMap)) return "";
        Object content = msgMap.get("content");
        return content == null ? "" : content.toString().trim();
    }

    static String resolveMimeType(String contentType, String filename) {
        if (contentType != null && !contentType.isBlank()) {
            String base = contentType.split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (ALLOWED_MIME_TYPES.contains(base)) return base;
        }
        if (filename != null) {
            String lower = filename.toLowerCase(Locale.ROOT);
            if (lower.endsWith(".wav")) return "audio/wav";
            if (lower.endsWith(".mp3")) return "audio/mpeg";
            if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return "audio/mp4";
            if (lower.endsWith(".webm")) return "audio/webm";
            if (lower.endsWith(".ogg")) return "audio/ogg";
        }
        return "audio/wav";
    }
}
