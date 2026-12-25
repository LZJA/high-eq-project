package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.SubtextInsightDTO;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class IncrementalReplyStreamParserTest {

    @Test
    void emitsPartialTypewriterUpdatesAndFinalStructuredSuggestions() {
        List<SubtextInsightDTO> insights = new ArrayList<>();
        List<Map<String, String>> suggestionUpdates = new ArrayList<>();
        Map<String, Map<String, String>> latestByIndex = new LinkedHashMap<>();

        IncrementalReplyStreamParser parser = new IncrementalReplyStreamParser(
                new ObjectMapper(),
                insights::add,
                payload -> {
                    suggestionUpdates.add(payload);
                    latestByIndex.put(payload.get("index"), payload);
                }
        );

        String fullJson = """
                {
                  "insight": {"emotion":"略带委屈","subtext":"希望得到你的重视","warning":"不要敷衍回复好吧"},
                  "suggestions": [
                    {"styleLabel":"柔软安抚","content":"听你这么说我反而更在意了，给我15分钟收个尾马上陪你。","reason":"接住委屈并给时间承诺"},
                    {"styleLabel":"俏皮亲近","content":"警报拉响，是不是需要我立刻上线哄一下？","reason":"用轻松语气缓解紧绷"}
                  ]
                }
                """;

        int step = 8;
        for (int i = 0; i < fullJson.length(); i += step) {
            parser.append(fullJson.substring(i, Math.min(fullJson.length(), i + step)));
        }

        // 应产生多次增量打字更新，而不是等整段 JSON 闭合才触发一次
        assertThat(insights.size()).isGreaterThan(1);
        SubtextInsightDTO lastInsight = insights.get(insights.size() - 1);
        assertThat(lastInsight.getEmotion()).isEqualTo("略带委屈");
        assertThat(lastInsight.getSubtext()).isEqualTo("希望得到你的重视");
        assertThat(lastInsight.getWarning()).isEqualTo("不要敷衍回复好吧");

        assertThat(suggestionUpdates.size()).isGreaterThan(2);
        assertThat(latestByIndex).hasSize(2);
        assertThat(latestByIndex.get("0").get("styleLabel")).isEqualTo("柔软安抚");
        assertThat(latestByIndex.get("0").get("complete")).isEqualTo("true");
        assertThat(latestByIndex.get("1").get("styleLabel")).isEqualTo("俏皮亲近");
        assertThat(latestByIndex.get("1").get("complete")).isEqualTo("true");
    }
}
