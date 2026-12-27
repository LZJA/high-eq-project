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

    @Test
    void emitsProTierExpertFieldsIncludingStrategyStepsAndNextMoves() {
        List<SubtextInsightDTO> insights = new ArrayList<>();

        IncrementalReplyStreamParser parser = new IncrementalReplyStreamParser(
                new ObjectMapper(),
                "pro",
                insights::add,
                payload -> {}
        );

        String proJson = """
                {
                  "insight": {
                    "emotion":"试探施压",
                    "subtext":"对方想用时间紧迫感把责任提前转嫁给你",
                    "warning":"别直接说做不了，也别满口答应通宵赶工",
                    "powerDynamic":"对方占先手施压，但你手握交付质量和时间节点主动权",
                    "strategySteps":["看破对方借老板名义转嫁紧急度","先肯定配合意愿再锚定可交付框架","用自然口语给出两段式缓冲"],
                    "timingAdvice":"间隔 3-5 分钟回复，先稳住节奏再给方案",
                    "topPickIndex":1,
                    "topPickReason":"既给足了配合诚意，又守住今天下班的底线",
                    "nextMoveIfCold":"对方若追问能不能加把劲，回：我先把核心三页发你过目，明早九点前补齐细节",
                    "nextMoveIfWarm":"对方若说框架就行，回：好嘞，我五点半前先发你一版核心思路"
                  },
                  "suggestions": [
                    {"styleLabel":"高情商婉拒","content":"明白，这版挺急的\\n我先整理核心框架五点半发你","reason":"分步交付稳住预期"}
                  ]
                }
                """;

        int step = 11;
        for (int i = 0; i < proJson.length(); i += step) {
            parser.append(proJson.substring(i, Math.min(proJson.length(), i + step)));
        }

        assertThat(insights).isNotEmpty();
        SubtextInsightDTO last = insights.get(insights.size() - 1);
        assertThat(last.getAnalysisTier()).isEqualTo("pro");
        assertThat(last.getPowerDynamic()).contains("主动权");
        assertThat(last.getStrategySteps()).hasSize(3);
        assertThat(last.getTimingAdvice()).contains("3-5 分钟");
        assertThat(last.getTopPickIndex()).isEqualTo(1);
        assertThat(last.getTopPickReason()).contains("底线");
        assertThat(last.getNextMoveIfCold()).contains("核心三页");
        assertThat(last.getNextMoveIfWarm()).contains("五点半前");
    }
}
