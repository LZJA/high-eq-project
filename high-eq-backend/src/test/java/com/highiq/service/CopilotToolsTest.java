package com.highiq.service;

import org.junit.jupiter.api.Test;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;

class CopilotToolsTest {
    private final QuotaService quota = mock(QuotaService.class);
    private final AiService ai = mock(AiService.class);
    private final OssPresignService oss = mock(OssPresignService.class);
    private final QwenVisionService vision = mock(QwenVisionService.class);
    private final CopilotTools tools = new CopilotTools(mock(JdbcTemplate.class),quota,ai,oss,vision,mock(DoubaoVisionService.class));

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
}
