package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.AppendChatMessageRequest;
import com.highiq.dto.ReplyChatSessionDTO;
import com.highiq.entity.ReplyChatMessage;
import com.highiq.entity.ReplyChatSession;
import com.highiq.mapper.HistoryMapper;
import com.highiq.mapper.ProfileChatHistoryMapper;
import com.highiq.mapper.ProfileReplySuggestionMapper;
import com.highiq.mapper.ReplyChatMessageMapper;
import com.highiq.mapper.ReplyChatSessionMapper;
import com.highiq.mapper.ReplyChatSuggestionMapper;
import com.highiq.mapper.ReplySuggestionMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReplyChatSessionServiceTest {

    @Mock
    private ReplyChatSessionMapper sessionMapper;
    @Mock
    private HistoryMapper historyMapper;
    @Mock
    private ReplySuggestionMapper replySuggestionMapper;
    @Mock
    private ProfileChatHistoryMapper profileChatHistoryMapper;
    @Mock
    private ProfileReplySuggestionMapper profileReplySuggestionMapper;
    @Mock
    private ReplyChatMessageMapper messageMapper;
    @Mock
    private ReplyChatSuggestionMapper suggestionMapper;
    @Mock
    private AiService aiService;
    @Mock
    private QwenVisionService qwenVisionService;
    @Mock
    private DoubaoVisionService doubaoVisionService;
    @Mock
    private QuotaService quotaService;

    private ReplyChatSessionService service;

    @BeforeEach
    void setUp() {
        service = new ReplyChatSessionService(
                historyMapper,
                replySuggestionMapper,
                profileChatHistoryMapper,
                profileReplySuggestionMapper,
                messageMapper,
                suggestionMapper,
                aiService,
                qwenVisionService,
                doubaoVisionService,
                quotaService,
                new ObjectMapper()
        );
        ReflectionTestUtils.setField(service, "baseMapper", sessionMapper);
    }

    @Test
    void appendManualMessageAssignsStrictlyIncreasingOrderEvenWithinSameSecond() {
        ReplyChatSession session = ReplyChatSession.builder()
                .id("session-1")
                .userId("user-1")
                .roleBackground("朋友")
                .mode("reply")
                .turnCount(0)
                .maxTurnCount(100)
                .warnTurnCount(85)
                .messageCount(0)
                .status("active")
                .build();

        List<ReplyChatMessage> stored = new ArrayList<>();
        when(sessionMapper.selectById("session-1")).thenReturn(session);
        when(messageMapper.insert(any(ReplyChatMessage.class))).thenAnswer(inv -> {
            stored.add(inv.getArgument(0));
            return 1;
        });
        when(messageMapper.selectOne(any(QueryWrapper.class))).thenAnswer(inv ->
                stored.stream()
                        .max(Comparator.comparingInt(m -> m.getTurnIndex() == null ? 0 : m.getTurnIndex()))
                        .orElse(null)
        );
        when(messageMapper.selectList(any(QueryWrapper.class))).thenAnswer(inv ->
                stored.stream()
                        .sorted(Comparator.comparingInt(m -> m.getTurnIndex() == null ? 0 : m.getTurnIndex()))
                        .toList()
        );
        when(suggestionMapper.selectOne(any(QueryWrapper.class))).thenReturn(null);

        String[][] inputs = {
                {"opponent", "第一句对方说"},
                {"user", "第一句我回"},
                {"opponent", "第二句对方说"},
                {"user", "第二句我回"},
                {"opponent", "第三句对方说"},
                {"user", "第三句我回"}
        };

        ReplyChatSessionDTO dto = null;
        for (String[] pair : inputs) {
            AppendChatMessageRequest req = new AppendChatMessageRequest();
            req.setRole(pair[0]);
            req.setContent(pair[1]);
            dto = service.appendManualMessage("user-1", "session-1", req);
        }

        assertEquals(6, stored.size());
        for (int i = 0; i < inputs.length; i++) {
            assertEquals(i + 1, stored.get(i).getTurnIndex());
            assertEquals(inputs[i][0], dto.getMessages().get(i).getRole());
            assertEquals(inputs[i][1], dto.getMessages().get(i).getContent());
        }
        assertEquals(3, session.getTurnCount());
    }

    @Test
    void checkModelAndQuotaUsesFreeProTrialWithoutConsumingDailyPoints() {
        when(quotaService.isModelAvailable("user-1", "doubao-seed-2.0-pro")).thenReturn(false);
        when(quotaService.consumeFreeProTrial("user-1", "生成回复")).thenReturn(true);

        service.checkModelAndQuota("user-1", "doubao-seed-2.0-pro", "生成回复");

        verify(quotaService).consumeFreeProTrial("user-1", "生成回复");
        verify(quotaService, never()).checkAndConsumeQuota(any(), any(), any());
    }

    @Test
    void checkModelAndQuotaRejectsProModelWhenNoFreeTrialLeft() {
        when(quotaService.isModelAvailable("user-1", "doubao-seed-2.0-pro")).thenReturn(false);
        when(quotaService.consumeFreeProTrial("user-1", "生成回复")).thenReturn(false);

        assertThrows(RuntimeException.class,
                () -> service.checkModelAndQuota("user-1", "doubao-seed-2.0-pro", "生成回复"));
    }

    @Test
    void buildContextBadgesSurfacesActivePersonalizationSignals() {
        ReplyChatSession session = ReplyChatSession.builder()
                .id("session-1")
                .personProfileId("profile-1")
                .roleBackground("林总，领导，偏严谨")
                .build();
        List<ReplyChatMessage> messages = List.of(
                ReplyChatMessage.builder().role("opponent").content("下周前给我").build(),
                ReplyChatMessage.builder().role("user").content("收到，我先对齐框架").build()
        );
        String talkTypeContext = "用户 TalkType 沟通人格：温和战略家（WSC）\n"
                + "回复长度：极简；立场：平衡\n"
                + "已确认的关系记忆（雷区忌讳）：【务必避开】不喜欢拖延汇报\n"
                + "已确认的关系记忆（喜好偏好）：喜欢先说结论";

        List<String> badges = service.buildContextBadges(session, messages, talkTypeContext, "偏极简短句");

        assertTrue(badges.contains("人物档案：林总"));
        assertTrue(badges.contains("关系记忆（2条）"));
        assertTrue(badges.contains("TalkType 沟通人格"));
        assertTrue(badges.contains("个人风格偏好"));
        assertTrue(badges.contains("多轮脉络（2条）"));
        assertTrue(badges.contains("历史口癖适配"));
    }
}
