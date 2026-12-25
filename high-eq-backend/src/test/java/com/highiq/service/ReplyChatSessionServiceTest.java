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
import static org.mockito.ArgumentMatchers.any;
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
}
