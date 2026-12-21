package com.highiq.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.*;

class QwenAsrServiceTest {

    @Test
    void extractsTextFromDashScopeResponse() {
        Map<String, Object> response = Map.of(
                "choices", List.of(Map.of(
                        "message", Map.of("content", "  语气不用太客气，我们平时挺熟的  ")
                ))
        );
        assertThat(QwenAsrService.extractText(response)).isEqualTo("语气不用太客气，我们平时挺熟的");
        assertThat(QwenAsrService.extractText(Map.of())).isEmpty();
    }

    @Test
    void resolvesMimeTypesFromHeaderOrFilename() {
        assertThat(QwenAsrService.resolveMimeType("audio/webm;codecs=opus", "voice.webm")).isEqualTo("audio/webm");
        assertThat(QwenAsrService.resolveMimeType("application/octet-stream", "voice.m4a")).isEqualTo("audio/mp4");
        assertThat(QwenAsrService.resolveMimeType(null, "record.wav")).isEqualTo("audio/wav");
    }

    @Test
    void rejectsEmptyOrTooShortAudio() {
        QwenAsrService service = new QwenAsrService(WebClient.builder());
        assertThatThrownBy(() -> service.transcribe(null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("未检测到录音内容");
        assertThatThrownBy(() -> service.transcribeBytes(new byte[10], "audio/wav"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("太短");
    }
}
