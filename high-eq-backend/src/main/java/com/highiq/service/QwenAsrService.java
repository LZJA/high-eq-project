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
 * 基于阿里云百炼 DashScope qwen-audio-4-asr 的语音转文字服务
 * （兼容原生 multimodal-generation 协议与历史 OpenAI 兼容协议）
 */
@Slf4j
@Service
public class QwenAsrService {
    private static final long MAX_AUDIO_BYTES = 5L * 1024 * 1024;
    private static final String DEFAULT_NATIVE_ASR_URL =
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "audio/wav", "audio/x-wav", "audio/wave",
            "audio/webm", "audio/mp4", "audio/m4a", "audio/x-m4a",
            "audio/mpeg", "audio/mp3", "audio/ogg", "audio/aac", "audio/flac"
    );

    @Value("${ai.qwen.api-key:}")
    private String apiKey;

    @Value("${ai.qwen.api-url:https://dashscope.aliyuncs.com/compatible-mode/v1}")
    private String apiUrl;

    @Value("${ai.qwen.asr-url:" + DEFAULT_NATIVE_ASR_URL + "}")
    private String asrUrl;

    @Value("${ai.qwen.asr-model:qwen-audio-4-asr}")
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
        String resolvedModel = (asrModel == null || asrModel.isBlank()) ? "qwen-audio-4-asr" : asrModel.trim();
        boolean useNative = isNativeAudioAsrModel(resolvedModel);

        String endpoint = useNative
                ? ((asrUrl == null || asrUrl.isBlank()) ? DEFAULT_NATIVE_ASR_URL : asrUrl.trim())
                : (trimSlash(apiUrl) + "/chat/completions");

        Map<String, Object> body = useNative
                ? buildNativePayload(resolvedModel, dataUri, resolveAudioFormat(safeMime))
                : buildCompatiblePayload(resolvedModel, dataUri);

        try {
            Map<String, Object> response = webClientBuilder.build()
                    .post()
                    .uri(endpoint)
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
            String errBody = e.getResponseBodyAsString();
            if (errBody != null && errBody.contains("ASR_RESPONSE_HAVE_NO_WORDS")) {
                throw new IllegalArgumentException("没有听清语音内容，请靠近麦克风再试一次");
            }
            log.error("DashScope ASR API error (model={}): status={}, body={}", resolvedModel, e.getStatusCode(), errBody);
            throw new RuntimeException("语音识别服务暂时繁忙，请稍后重试");
        } catch (Exception e) {
            log.error("DashScope ASR call failed (model={})", resolvedModel, e);
            throw new RuntimeException("语音识别失败，请稍后重试");
        }
    }

    static boolean isNativeAudioAsrModel(String model) {
        if (model == null) return true;
        String lower = model.trim().toLowerCase(Locale.ROOT);
        return lower.startsWith("qwen-audio-");
    }

    static Map<String, Object> buildNativePayload(String model, String dataUri, String format) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("input", Map.of(
                "messages", List.of(Map.of(
                        "role", "user",
                        "content", List.of(Map.of("audio", dataUri))
                ))
        ));
        body.put("parameters", Map.of(
                "format", format,
                "asr_options", Map.of(
                        "language", "zh",
                        "enable_itn", true
                )
        ));
        return body;
    }

    static Map<String, Object> buildCompatiblePayload(String model, String dataUri) {
        Map<String, Object> audioPart = Map.of(
                "type", "input_audio",
                "input_audio", Map.of("data", dataUri)
        );
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("messages", List.of(Map.of(
                "role", "user",
                "content", List.of(audioPart)
        )));
        body.put("asr_options", Map.of(
                "language", "zh",
                "enable_itn", true
        ));
        return body;
    }

    @SuppressWarnings("unchecked")
    static String extractText(Map<String, Object> response) {
        if (response == null) return "";

        // 1. DashScope 原生 qwen-audio-4-asr / 3.1-asr-flash 顶层 text 或 output.text / sentence.text
        Object directText = response.get("text");
        if (directText instanceof String s && !s.isBlank()) {
            return s.trim();
        }
        Object outputObj = response.get("output");
        if (outputObj instanceof Map<?, ?> outputMap) {
            Object outText = outputMap.get("text");
            if (outText instanceof String s && !s.isBlank()) {
                return s.trim();
            }
            Object outSentence = outputMap.get("sentence");
            if (outSentence instanceof Map<?, ?> sentMap) {
                Object sentText = sentMap.get("text");
                if (sentText instanceof String s && !s.isBlank()) {
                    return s.trim();
                }
            }
            String fromOutputChoices = extractFromChoices(outputMap.get("choices"));
            if (!fromOutputChoices.isBlank()) {
                return fromOutputChoices;
            }
        }
        Object sentenceObj = response.get("sentence");
        if (sentenceObj instanceof Map<?, ?> sentMap) {
            Object sentText = sentMap.get("text");
            if (sentText instanceof String s && !s.isBlank()) {
                return s.trim();
            }
        }

        // 2. 兼容模式 choices[0].message.content
        return extractFromChoices(response.get("choices"));
    }

    private static String extractFromChoices(Object choicesObj) {
        if (!(choicesObj instanceof List<?> choices) || choices.isEmpty()) return "";
        Object first = choices.get(0);
        if (!(first instanceof Map<?, ?> choiceMap)) return "";
        Object msgObj = choiceMap.get("message");
        if (!(msgObj instanceof Map<?, ?> msgMap)) return "";
        Object content = msgMap.get("content");
        if (content instanceof String s) {
            return s.trim();
        }
        if (content instanceof List<?> parts) {
            StringBuilder sb = new StringBuilder();
            for (Object part : parts) {
                if (part instanceof Map<?, ?> partMap) {
                    Object t = partMap.get("text");
                    if (t instanceof String s) sb.append(s);
                }
            }
            return sb.toString().trim();
        }
        return content == null ? "" : content.toString().trim();
    }

    static String resolveAudioFormat(String mimeType) {
        if (mimeType == null || mimeType.isBlank()) return "wav";
        String lower = mimeType.toLowerCase(Locale.ROOT);
        if (lower.contains("wav")) return "wav";
        if (lower.contains("mpeg") || lower.contains("mp3")) return "mp3";
        if (lower.contains("webm")) return "webm";
        if (lower.contains("m4a")) return "m4a";
        if (lower.contains("mp4")) return "mp4";
        if (lower.contains("aac")) return "aac";
        if (lower.contains("ogg")) return "ogg";
        if (lower.contains("flac")) return "flac";
        return "wav";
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
            if (lower.endsWith(".m4a")) return "audio/m4a";
            if (lower.endsWith(".mp4")) return "audio/mp4";
            if (lower.endsWith(".webm")) return "audio/webm";
            if (lower.endsWith(".aac")) return "audio/aac";
            if (lower.endsWith(".ogg")) return "audio/ogg";
            if (lower.endsWith(".flac")) return "audio/flac";
        }
        return "audio/wav";
    }

    private static String trimSlash(String url) {
        return url != null && url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
