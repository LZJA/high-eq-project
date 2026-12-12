package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.SubtextInsightDTO;
import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CopilotV2Test {

    @Test
    void migrationV22UpdatesSessionAndCreatesSavedPhraseTable() throws IOException {
        try (var input = getClass().getResourceAsStream("/db/migration/V22__copilot_v2_sessions_and_saved_phrases.sql")) {
            assertThat(input).isNotNull();
            String sql = new String(input.readAllBytes(), StandardCharsets.UTF_8);

            assertThat(sql).contains("ALTER TABLE reply_chat_session");
            assertThat(sql).contains("person_profile_id");
            assertThat(sql).contains("latest_insight_json");
            assertThat(sql).contains("CREATE TABLE IF NOT EXISTS saved_phrase");
        }
    }

    @Test
    void parsesV2StructuredInsightAndSuggestions() {
        AiService aiService = new AiService(WebClient.builder(), new ObjectMapper());
        String content = """
                ```json
                {
                  "insight": {
                    "emotion": "客套中略带施压",
                    "subtext": "对方想确认进度，同时希望你给出明确时间节点。",
                    "warning": "避免只回一句好的，容易显得敷衍。"
                  },
                  "suggestions": [
                    {"styleLabel": "温和共情", "content": "明白您的担心，我下午三点前把第一版同步给您看。", "reason": "先接住焦虑，再给明确交付时间。"},
                    {"styleLabel": "专业稳妥", "content": "收到，目前核心部分已完成，预计今天 15:00 发您确认。", "reason": "同步进展加时间点，稳住对方预期。"}
                  ]
                }
                ```
                """;
        Map<String, Object> apiResponse = Map.of(
                "choices", List.of(Map.of("message", Map.of("content", content)))
        );

        AiGenerationResult result = aiService.parseStructuredResponse(apiResponse);

        SubtextInsightDTO insight = result.insight();
        assertThat(insight).isNotNull();
        assertThat(insight.getEmotion()).isEqualTo("客套中略带施压");
        assertThat(insight.getSubtext()).contains("明确时间节点");
        assertThat(insight.getWarning()).contains("避免只回一句好的");

        assertThat(result.suggestions()).hasSize(2);
        ReplyStyleLabelParser.ParsedSuggestion first = ReplyStyleLabelParser.parse(result.suggestions().get(0));
        assertThat(first.styleLabel()).isEqualTo("温和共情");
        assertThat(first.content()).contains("下午三点前");
        assertThat(first.reason()).contains("交付时间");
    }

    @Test
    void fallsBackGracefullyToLegacySuggestionArray() {
        AiService aiService = new AiService(WebClient.builder(), new ObjectMapper());
        String content = """
                [
                  {"styleLabel": "自然接话", "content": "最近刚好也在忙这个，改天约杯咖啡聊。", "reason": "轻松自然不冷场。"}
                ]
                """;
        Map<String, Object> apiResponse = Map.of(
                "choices", List.of(Map.of("message", Map.of("content", content)))
        );

        AiGenerationResult result = aiService.parseStructuredResponse(apiResponse);

        assertThat(result.insight()).isNull();
        assertThat(result.suggestions()).hasSize(1);
        ReplyStyleLabelParser.ParsedSuggestion first = ReplyStyleLabelParser.parse(result.suggestions().get(0));
        assertThat(first.styleLabel()).isEqualTo("自然接话");
        assertThat(first.content()).contains("约杯咖啡");
    }
}
