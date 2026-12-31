package com.highiq.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.*;

class QwenAsrServiceTest {

    @Test
    void extractsTextFromNativeQwenAudio4AndCompatibleResponses() {
        Map<String, Object> nativeResp = Map.of(
                "text", "  欢迎使用阿里云。 ",
                "output", Map.of(
                        "sentence", Map.of("text", "欢迎使用阿里云。"),
                        "text", "欢迎使用阿里云。"
                )
        );
        assertThat(QwenAsrService.extractText(nativeResp)).isEqualTo("欢迎使用阿里云。");

        Map<String, Object> nestedOnly = Map.of(
                "output", Map.of("sentence", Map.of("text", "今天午饭花了35块"))
        );
        assertThat(QwenAsrService.extractText(nestedOnly)).isEqualTo("今天午饭花了35块");

        Map<String, Object> compatResp = Map.of(
                "choices", List.of(Map.of(
                        "message", Map.of("content", "  语气不用太客气，我们平时挺熟的  ")
                ))
        );
        assertThat(QwenAsrService.extractText(compatResp)).isEqualTo("语气不用太客气，我们平时挺熟的");
        assertThat(QwenAsrService.extractText(Map.of())).isEmpty();
    }

    @Test
    void resolvesMimeTypesAndAudioFormats() {
        assertThat(QwenAsrService.resolveMimeType("audio/webm;codecs=opus", "voice.webm")).isEqualTo("audio/webm");
        assertThat(QwenAsrService.resolveMimeType("application/octet-stream", "voice.m4a")).isEqualTo("audio/m4a");
        assertThat(QwenAsrService.resolveMimeType(null, "record.wav")).isEqualTo("audio/wav");

        assertThat(QwenAsrService.resolveAudioFormat("audio/webm")).isEqualTo("webm");
        assertThat(QwenAsrService.resolveAudioFormat("audio/mpeg")).isEqualTo("mp3");
        assertThat(QwenAsrService.resolveAudioFormat("audio/m4a")).isEqualTo("m4a");
        assertThat(QwenAsrService.resolveAudioFormat("audio/mp4")).isEqualTo("mp4");
        assertThat(QwenAsrService.resolveAudioFormat("audio/wav")).isEqualTo("wav");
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
