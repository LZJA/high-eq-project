package com.highiq.service;

import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;

class CopilotToolsTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final QuotaService quota = mock(QuotaService.class);
    private final AiService ai = mock(AiService.class);
    private final OssPresignService oss = mock(OssPresignService.class);
    private final QwenVisionService vision = mock(QwenVisionService.class);
    private final CopilotTools tools = new CopilotTools(jdbc,quota,ai,oss,vision,mock(DoubaoVisionService.class));

    @Test void chargesOnlyOnceForOrderedScreenshots() {
        var urls = List.of("second", "first");
        when(quota.isModelAvailable("u","qwen3-vl-plus")).thenReturn(true);
        when(oss.ownsChatImage(eq("u"),anyString())).thenReturn(true);
        when(quota.checkAndConsumeQuota("u","qwen3-vl-plus","截图识别")).thenReturn(true);
        when(vision.readConversation(urls)).thenReturn("对方：你好");
        assertThat(tools.analyze("u", new CopilotTools.Analysis("read","","qwen3-vl-plus",urls))).isEqualTo("对方：你好");
        verify(quota).checkAndConsumeQuota("u","qwen3-vl-plus","截图识别");
    }

    @Test void rejectsForeignOrTooManyScreenshotsBeforeBilling() {
        when(quota.isModelAvailable("u","qwen3-vl-plus")).thenReturn(true);
        for (var urls : List.of(List.of("foreign"),List.of("a","b","c","d","e","f"))) {
            assertThatThrownBy(()->tools.analyze("u",new CopilotTools.Analysis("read","","qwen3-vl-plus",urls)))
                    .isInstanceOf(IllegalArgumentException.class);
        }
        verify(quota,never()).checkAndConsumeQuota(anyString(),anyString(),anyString());
        verifyNoInteractions(vision);
    }

    @Test void insufficientPointsDoNotStartAnalysis() {
        when(quota.isModelAvailable("u","deepseek-v4-flash")).thenReturn(true);
        assertThatThrownBy(()->tools.analyze("u",new CopilotTools.Analysis("risk","测试",null,null)))
                .hasMessageContaining("点数不足");
        verifyNoInteractions(ai);
    }

    @Test void parsesStructuredMemoryCandidatesAndDeduplicates() {
        String raw = "```json\n" +
                "[{\"category\":\"taboo\",\"content\":\"不喜欢工作时间被连发语音\"}," +
                "{\"category\":\"promise\",\"content\":\"周六下午一起看展\"}," +
                "{\"category\":\"fact\",\"content\":\"已经记住过的内容\"}]\n```";
        var result = tools.parseMemoryCandidates(raw, Set.of("已经记住过的内容"));
        assertThat(result).hasSize(2);
        assertThat(result.get(0)).isEqualTo(new CopilotTools.MemoryCandidate("taboo", "不喜欢工作时间被连发语音"));
        assertThat(result.get(1)).isEqualTo(new CopilotTools.MemoryCandidate("promise", "周六下午一起看展"));
    }

    @Test void extractMemoriesDoesNotChargeWhenNoChatRecordsExist() {
        when(jdbc.queryForObject(contains("person_profile"), eq(Integer.class), eq("p1"), eq("u1"))).thenReturn(1);
        when(jdbc.queryForList(contains("reply_chat_message"), eq("u1"), eq("p1"))).thenReturn(List.of());
        when(jdbc.queryForList(contains("profile_chat_history"), eq("u1"), eq("p1"))).thenReturn(List.of());
        assertThatThrownBy(() -> tools.extractMemories("u1", "p1", ""))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("暂无可整理的聊天记录");
        verifyNoInteractions(quota, ai);
    }
}
