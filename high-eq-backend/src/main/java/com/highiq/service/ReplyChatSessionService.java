package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.AdoptChatSuggestionRequest;
import com.highiq.dto.AppendChatMessageRequest;
import com.highiq.dto.CreateReplyChatSessionRequest;
import com.highiq.dto.GenerateChatSuggestionsRequest;
import com.highiq.dto.GenerateChatSuggestionsResponse;
import com.highiq.dto.PageResponse;
import com.highiq.dto.ReplyChatMessageDTO;
import com.highiq.dto.ReplyChatSessionDTO;
import com.highiq.dto.ReplyChatSessionListItemDTO;
import com.highiq.dto.ReplyChatSuggestionDTO;
import com.highiq.dto.SubtextInsightDTO;
import com.highiq.dto.UpdateReplyChatSessionRequest;
import com.highiq.entity.History;
import com.highiq.entity.ProfileChatHistory;
import com.highiq.entity.ProfileReplySuggestion;
import com.highiq.entity.ReplyChatMessage;
import com.highiq.entity.ReplyChatSession;
import com.highiq.entity.ReplyChatSuggestion;
import com.highiq.entity.ReplySuggestion;
import com.highiq.enums.AiModel;
import com.highiq.mapper.HistoryMapper;
import com.highiq.mapper.ProfileChatHistoryMapper;
import com.highiq.mapper.ProfileReplySuggestionMapper;
import com.highiq.mapper.ReplyChatMessageMapper;
import com.highiq.mapper.ReplyChatSessionMapper;
import com.highiq.mapper.ReplyChatSuggestionMapper;
import com.highiq.mapper.ReplySuggestionMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Collectors;

@Slf4j
@Service
public class ReplyChatSessionService extends ServiceImpl<ReplyChatSessionMapper, ReplyChatSession> {

    private static final int MAX_TURN_COUNT = 100;
    private static final int WARN_TURN_COUNT = 85;
    private static final int MAX_CONTEXT_MESSAGES = 16;
    private static final int MAX_MESSAGE_LENGTH = 5000;
    private static final int MAX_INTENT_LENGTH = 600;
    private static final int MAX_TITLE_LENGTH = 80;
    private static final int MAX_SUMMARY_LENGTH = 1200;

    private final HistoryMapper historyMapper;
    private final ReplySuggestionMapper replySuggestionMapper;
    private final ProfileChatHistoryMapper profileChatHistoryMapper;
    private final ProfileReplySuggestionMapper profileReplySuggestionMapper;
    private final ReplyChatMessageMapper messageMapper;
    private final ReplyChatSuggestionMapper suggestionMapper;
    private final AiService aiService;
    private final QwenVisionService qwenVisionService;
    private final DoubaoVisionService doubaoVisionService;
    private final QuotaService quotaService;
    private final ObjectMapper objectMapper;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private OssPresignService ossPresignService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    public ReplyChatSessionService(
            HistoryMapper historyMapper,
            ReplySuggestionMapper replySuggestionMapper,
            ProfileChatHistoryMapper profileChatHistoryMapper,
            ProfileReplySuggestionMapper profileReplySuggestionMapper,
            ReplyChatMessageMapper messageMapper,
            ReplyChatSuggestionMapper suggestionMapper,
            AiService aiService,
            QwenVisionService qwenVisionService,
            DoubaoVisionService doubaoVisionService,
            QuotaService quotaService,
            ObjectMapper objectMapper) {
        this.historyMapper = historyMapper;
        this.replySuggestionMapper = replySuggestionMapper;
        this.profileChatHistoryMapper = profileChatHistoryMapper;
        this.profileReplySuggestionMapper = profileReplySuggestionMapper;
        this.messageMapper = messageMapper;
        this.suggestionMapper = suggestionMapper;
        this.aiService = aiService;
        this.qwenVisionService = qwenVisionService;
        this.doubaoVisionService = doubaoVisionService;
        this.quotaService = quotaService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public ReplyChatSessionDTO createSession(String userId, CreateReplyChatSessionRequest request) {
        boolean fromHistory = request != null
                && request.getHistoryId() != null && !request.getHistoryId().isBlank()
                && request.getSuggestionId() != null && !request.getSuggestionId().isBlank();

        if (fromHistory) {
            SourceContext source = requireSourceContext(userId, request.getHistoryId(), request.getSuggestionId());
            String sentReply = trimAndLimit(request.getSentReply(), MAX_MESSAGE_LENGTH, "发送内容");
            if (sentReply == null || sentReply.isBlank()) {
                sentReply = source.suggestionContent();
            }

            String sessionId = UUID.randomUUID().toString();
            String autoTitle = buildAutoTitle(source.chatContent(), source.roleBackground());
            ReplyChatSession session = ReplyChatSession.builder()
                    .id(sessionId)
                    .userId(userId)
                    .personProfileId(source.personProfileId())
                    .title(autoTitle)
                    .mode("reply")
                    .historyId(request.getHistoryId())
                    .sourceSuggestionId(request.getSuggestionId())
                    .roleBackground(source.roleBackground())
                    .initialChatContent(source.chatContent())
                    .initialUserIntent(source.userIntent())
                    .modelPreference(source.modelUsed())
                    .sessionSummary("")
                    .turnCount(1)
                    .maxTurnCount(MAX_TURN_COUNT)
                    .warnTurnCount(WARN_TURN_COUNT)
                    .messageCount(2)
                    .status("active")
                    .build();
            baseMapper.insert(session);

            insertMessage(sessionId, "opponent", source.chatContent(), "initial", null, 1);
            insertMessage(sessionId, "user", sentReply, "ai_adopted", request.getSuggestionId(), 2);
            return getSession(userId, sessionId);
        }

        // v2.0 直接在副驾工作台开启新会话
        String sessionId = UUID.randomUUID().toString();
        String roleBackground = request == null ? null : trimToNull(request.getRoleBackground());
        String personProfileId = request == null ? null : trimToNull(request.getPersonProfileId());
        String title = request == null ? null : trimAndLimit(request.getTitle(), MAX_TITLE_LENGTH, "会话标题");
        String mode = normalizeMode(request == null ? null : request.getMode());
        String modelPref = request == null ? AiModel.DEFAULT_MODEL : defaultModel(request.getModelPreference());

        ReplyChatSession session = ReplyChatSession.builder()
                .id(sessionId)
                .userId(userId)
                .personProfileId(personProfileId)
                .title(title)
                .mode(mode)
                .roleBackground(roleBackground != null ? roleBackground : "日常聊天对象")
                .initialChatContent("")
                .initialUserIntent("")
                .modelPreference(modelPref)
                .sessionSummary("")
                .turnCount(0)
                .maxTurnCount(MAX_TURN_COUNT)
                .warnTurnCount(WARN_TURN_COUNT)
                .messageCount(0)
                .status("active")
                .build();
        baseMapper.insert(session);
        return getSession(userId, sessionId);
    }

    public ReplyChatSessionDTO getSession(String userId, String sessionId) {
        ReplyChatSession session = requireSession(userId, sessionId);
        return toSessionDTO(session, listMessages(sessionId), listLatestSuggestions(sessionId));
    }

    private QueryWrapper<ReplyChatSession> sessionFilter(String userId, String keyword, String profileId) {
        QueryWrapper<ReplyChatSession> q = new QueryWrapper<>();
        q.eq("user_id", userId);
        if (trimToNull(profileId) != null) q.eq("person_profile_id", profileId);
        if (trimToNull(keyword) != null) {
            String kw = trimAndLimit(keyword, 100, "关键词");
            q.and(w -> w.like("title",kw).or().like("role_background",kw).or().like("initial_chat_content",kw)
                    .or().apply("EXISTS (SELECT 1 FROM reply_chat_message m WHERE m.session_id = reply_chat_session.id AND LOCATE({0},m.content)>0)",kw));
        }
        return q;
    }

    public PageResponse<ReplyChatSessionListItemDTO> listSessions(String userId, Integer page, Integer size, String keyword, String profileId) {
        if (page == null || page < 1) page = 1;
        if (size == null || size < 1) size = 20;
        size = Math.min(size, 100);
        long offset = (page - 1L) * size;

        QueryWrapper<ReplyChatSession> countWrapper = sessionFilter(userId,keyword,profileId);
        Long total = baseMapper.selectCount(countWrapper);

        QueryWrapper<ReplyChatSession> dataWrapper = sessionFilter(userId,keyword,profileId);
        dataWrapper
                .orderByDesc("update_time")
                .orderByDesc("create_time")
                .last("LIMIT " + offset + ", " + size);
        List<ReplyChatSessionListItemDTO> items = baseMapper.selectList(dataWrapper).stream()
                .peek(this::normalizeSessionLimit)
                .map(this::toListItemDTO)
                .collect(Collectors.toList());

        int totalPages = (int) Math.ceil((double) total / size);
        return PageResponse.<ReplyChatSessionListItemDTO>builder()
                .items(items)
                .totalPages(totalPages)
                .total(total)
                .currentPage(page)
                .pageSize(size)
                .build();
    }

    @Transactional
    public ReplyChatSessionDTO updateSession(String userId, String sessionId, UpdateReplyChatSessionRequest request) {
        ReplyChatSession session = requireSession(userId, sessionId);
        if (request.getTitle() != null) {
            session.setTitle(trimAndLimit(request.getTitle(), MAX_TITLE_LENGTH, "会话标题"));
        }
        if (request.getRoleBackground() != null && !request.getRoleBackground().isBlank()) {
            session.setRoleBackground(request.getRoleBackground().trim());
        }
        if (request.getPersonProfileId() != null) {
            session.setPersonProfileId(trimToNull(request.getPersonProfileId()));
        }
        if (request.getMode() != null && !request.getMode().isBlank()) {
            session.setMode(normalizeMode(request.getMode()));
        }
        baseMapper.updateById(session);
        return getSession(userId, sessionId);
    }

    @Transactional
    public ReplyChatSessionDTO appendManualMessage(String userId, String sessionId, AppendChatMessageRequest request) {
        ReplyChatSession session = requireActiveSession(userId, sessionId);
        String role = "user".equalsIgnoreCase(request.getRole()) ? "user" : "opponent";
        String content = trimAndLimit(request.getContent(), MAX_MESSAGE_LENGTH, "消息内容");
        if (content == null) {
            throw new RuntimeException("消息内容不能为空");
        }
        int nextOrder = nextMessageOrder(sessionId);
        insertMessage(sessionId, role, content, "manual_log", null, nextOrder);
        session.setMessageCount(defaultInt(session.getMessageCount()) + 1);
        int maxTurns = session.getMaxTurnCount() == null ? MAX_TURN_COUNT : session.getMaxTurnCount();
        if ("user".equals(role) && defaultInt(session.getTurnCount()) < maxTurns) {
            session.setTurnCount(defaultInt(session.getTurnCount()) + 1);
        }
        if ((session.getTitle() == null || session.getTitle().isBlank()) && "opponent".equals(role)) {
            session.setTitle(buildAutoTitle(content, session.getRoleBackground()));
        }
        if (session.getInitialChatContent() == null || session.getInitialChatContent().isBlank()) {
            session.setInitialChatContent(content);
        }
        refreshSessionSummary(session);
        baseMapper.updateById(session);
        return getSession(userId, sessionId);
    }

    @Transactional
    public GenerateChatSuggestionsResponse generateSuggestions(String userId, String sessionId, GenerateChatSuggestionsRequest request) {
        return generateSuggestionsInternal(userId, sessionId, request, null, null, null);
    }

    @Transactional
    public GenerateChatSuggestionsResponse generateSuggestionsStreaming(
            String userId,
            String sessionId,
            GenerateChatSuggestionsRequest request,
            Consumer<String> onStage,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        return generateSuggestionsInternal(userId, sessionId, request, onStage, onInsight, onSuggestion);
    }

    private GenerateChatSuggestionsResponse generateSuggestionsInternal(
            String userId,
            String sessionId,
            GenerateChatSuggestionsRequest request,
            Consumer<String> onStage,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        ReplyChatSession session = requireActiveSession(userId, sessionId);
        if (session.getTurnCount() != null && session.getTurnCount() >= session.getMaxTurnCount()) {
            throw new RuntimeException("这段继续聊已经到达上限，可以重新开启一段新的对话");
        }

        String mode = normalizeMode(request.getMode() != null ? request.getMode() : session.getMode());
        boolean isRewriteMode = "rewrite".equals(mode);

        String chatImage = trimToNull(request.getChatImage());
        String opponentMessage = trimAndLimit(request.getOpponentMessage(), MAX_MESSAGE_LENGTH, "对方消息");
        String draftReply = trimAndLimit(request.getDraftReply(), MAX_MESSAGE_LENGTH, "待润色草稿");

        if (isRewriteMode && draftReply == null) {
            throw new RuntimeException("请输入你原本想发的草稿内容");
        }
        if (!isRewriteMode && opponentMessage == null && chatImage == null) {
            throw new RuntimeException("请输入对方说了什么或上传聊天截图");
        }

        if (request.getRoleBackground() != null && !request.getRoleBackground().isBlank()) {
            session.setRoleBackground(request.getRoleBackground().trim());
        }

        String userIntent = trimAndLimit(request.getUserIntent(), MAX_INTENT_LENGTH, "真实想法");
        String requestedModel = request.getModelPreference() != null && !request.getModelPreference().isBlank()
                ? request.getModelPreference()
                : defaultModel(session.getModelPreference());
        AiModel model = AiModel.fromId(requestedModel);
        if (!isRewriteMode && chatImage != null && !model.isSupportsImage()) {
            throw new RuntimeException("上传聊天截图需要选择支持截图的模型");
        }
        checkModelAndQuota(userId, requestedModel, isRewriteMode ? "草稿润色" : "生成回复");
        if (onStage != null) {
            boolean isProModel = AiModel.DOUBAO_SEED_2_PRO.getId().equalsIgnoreCase(requestedModel);
            if (isProModel) {
                onStage.accept(isRewriteMode ? "PRO 专家军师正在拆解局势与草稿风险…" : "PRO 专家军师正在拆解局势与博弈筹码…");
            } else {
                onStage.accept(isRewriteMode ? "正在诊断原草稿语气风险…" : "正在拆解对方潜台词…");
            }
        }

        int nextOrder = nextMessageOrder(sessionId);
        List<ReplyChatSuggestionDTO> suggestions;
        SubtextInsightDTO insight = null;
        ReplyChatMessage anchorMessage;

        if (!isRewriteMode && chatImage != null) {
            ContinueChatGeneration generation = generateFromScreenshot(session, requestedModel, opponentMessage,
                    chatImage, userIntent, collectExcludedContents(sessionId, request.getExcludeSuggestionIds()));
            String summary = trimAndLimit(generation.opponentSummary(), MAX_MESSAGE_LENGTH, "对方说了什么");
            if (summary == null) {
                summary = opponentMessage != null ? opponentMessage : "已根据聊天截图识别对方说了什么";
            }
            anchorMessage = insertMessage(sessionId, "opponent", summary, "screenshot_summary", null, nextOrder);
            suggestions = saveSuggestions(session, anchorMessage, generation.suggestions());
            session.setMessageCount(defaultInt(session.getMessageCount()) + 1);
        } else {
            String messageToRecord = isRewriteMode
                    ? (opponentMessage != null ? opponentMessage : "【草稿润色】" + draftReply)
                    : opponentMessage;
            String messageSource = isRewriteMode ? "rewrite_context" : "manual";
            anchorMessage = insertMessage(sessionId, isRewriteMode && opponentMessage == null ? "draft" : "opponent", messageToRecord, messageSource, null, nextOrder);
            session.setMessageCount(defaultInt(session.getMessageCount()) + 1);

            boolean streaming = onInsight != null || onSuggestion != null;
            AiGenerationResult generationResult = streaming
                    ? generateStructuredForSessionStream(
                            session,
                            anchorMessage,
                            requestedModel,
                            userIntent,
                            mode,
                            draftReply,
                            request.getRewriteGoals(),
                            request.getTalkTypeContext(),
                            collectExcludedContents(sessionId, request.getExcludeSuggestionIds()),
                            onInsight,
                            onSuggestion)
                    : generateStructuredForSession(
                            session,
                            anchorMessage,
                            requestedModel,
                            userIntent,
                            mode,
                            draftReply,
                            request.getRewriteGoals(),
                            request.getTalkTypeContext(),
                            collectExcludedContents(sessionId, request.getExcludeSuggestionIds()));
            insight = generationResult.insight();
            suggestions = saveSuggestions(session, anchorMessage, generationResult.suggestions());
        }

        if (session.getInitialChatContent() == null || session.getInitialChatContent().isBlank()) {
            if (!"draft".equals(anchorMessage.getRole())) session.setInitialChatContent(anchorMessage.getContent());
        }
        if (session.getTitle() == null || session.getTitle().isBlank()) {
            session.setTitle(buildAutoTitle(
                    isRewriteMode ? draftReply : anchorMessage.getContent(),
                    session.getRoleBackground()
            ));
        }
        session.setLastDraft(isRewriteMode ? draftReply : "");
        session.setLastGoals(isRewriteMode && request.getRewriteGoals() != null ? String.join("、", request.getRewriteGoals()) : "");
        session.setLastIntent(userIntent == null ? "" : userIntent);
        session.setMode(mode);
        session.setModelPreference(requestedModel);
        session.setLatestInsightJson(insight == null ? "" : serializeInsight(insight));
        refreshSessionSummary(session);
        baseMapper.updateById(session);

        return GenerateChatSuggestionsResponse.builder()
                .sessionId(sessionId)
                .turnCount(session.getTurnCount())
                .maxTurnCount(session.getMaxTurnCount())
                .warnTurnCount(session.getWarnTurnCount())
                .opponentMessageId(anchorMessage.getId())
                .insight(insight)
                .suggestions(suggestions)
                .build();
    }

    @Transactional
    public GenerateChatSuggestionsResponse regenerateLatestSuggestions(String userId, String sessionId, GenerateChatSuggestionsRequest request) {
        return regenerateLatestSuggestionsInternal(userId, sessionId, request, null, null, null);
    }

    @Transactional
    public GenerateChatSuggestionsResponse regenerateLatestSuggestionsStreaming(
            String userId,
            String sessionId,
            GenerateChatSuggestionsRequest request,
            Consumer<String> onStage,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        return regenerateLatestSuggestionsInternal(userId, sessionId, request, onStage, onInsight, onSuggestion);
    }

    private GenerateChatSuggestionsResponse regenerateLatestSuggestionsInternal(
            String userId,
            String sessionId,
            GenerateChatSuggestionsRequest request,
            Consumer<String> onStage,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        ReplyChatSession session = requireActiveSession(userId, sessionId);
        ReplyChatSuggestion anchor = suggestionMapper.selectOne(new QueryWrapper<ReplyChatSuggestion>()
                .eq("session_id",sessionId).orderByDesc("batch_index").last("LIMIT 1"));
        ReplyChatMessage latestOpponent = anchor == null ? null : messageMapper.selectById(anchor.getAfterMessageId());
        if (latestOpponent == null || !sessionId.equals(latestOpponent.getSessionId())) {
            throw new RuntimeException("暂无可换一批的对话内容");
        }

        String requestedIntent = request == null ? null : trimAndLimit(request.getUserIntent(), MAX_INTENT_LENGTH, "补充想法");
        String userIntent = requestedIntent != null ? requestedIntent : session.getLastIntent();
        if (requestedIntent != null) {
            session.setLastIntent(requestedIntent);
        }
        String mode = normalizeMode(session.getMode());
        String draftReply = request == null ? null : trimAndLimit(request.getDraftReply(), MAX_MESSAGE_LENGTH, "待润色草稿");
        String requestedModel = request != null && request.getModelPreference() != null && !request.getModelPreference().isBlank()
                ? request.getModelPreference()
                : defaultModel(session.getModelPreference());
        if ("rewrite".equals(mode)) {
            draftReply = trimToNull(session.getLastDraft()) != null ? session.getLastDraft() : draftReply;
            if (draftReply == null) throw new IllegalArgumentException("请重新输入原稿再润色");
        }
        checkModelAndQuota(userId, requestedModel, requestedIntent != null ? "补充重写" : "换一批");
        if (onStage != null) {
            boolean isProModel = AiModel.DOUBAO_SEED_2_PRO.getId().equalsIgnoreCase(requestedModel);
            if (isProModel) {
                onStage.accept(requestedIntent != null
                        ? "PRO 专家军师正在结合你的补充重新拆局…"
                        : "PRO 专家军师正在换个角度重新拆局推演…");
            } else {
                onStage.accept(requestedIntent != null ? "正在结合你的补充想法重新构思…" : "正在换个角度重新构思 5 条回复…");
            }
        }

        List<String> excludeContents = collectExcludedContents(sessionId, request == null ? null : request.getExcludeSuggestionIds());
        List<String> resolvedGoals = trimToNull(session.getLastGoals()) != null
                ? List.of(session.getLastGoals().split("、"))
                : (request == null ? null : request.getRewriteGoals());
        String resolvedTalkType = request == null ? null : request.getTalkTypeContext();
        boolean streaming = onInsight != null || onSuggestion != null;
        AiGenerationResult generationResult = streaming
                ? generateStructuredForSessionStream(
                        session,
                        latestOpponent,
                        requestedModel,
                        userIntent,
                        mode,
                        draftReply,
                        resolvedGoals,
                        resolvedTalkType,
                        excludeContents,
                        onInsight,
                        onSuggestion)
                : generateStructuredForSession(
                        session,
                        latestOpponent,
                        requestedModel,
                        userIntent,
                        mode,
                        draftReply,
                        resolvedGoals,
                        resolvedTalkType,
                        excludeContents
                );
        List<ReplyChatSuggestionDTO> suggestions = saveSuggestions(session, latestOpponent, generationResult.suggestions());
        session.setModelPreference(requestedModel);
        if (generationResult.insight() != null) {
            session.setLatestInsightJson(serializeInsight(generationResult.insight()));
        }
        baseMapper.updateById(session);

        return GenerateChatSuggestionsResponse.builder()
                .sessionId(sessionId)
                .turnCount(session.getTurnCount())
                .maxTurnCount(session.getMaxTurnCount())
                .warnTurnCount(session.getWarnTurnCount())
                .opponentMessageId(latestOpponent.getId())
                .insight(generationResult.insight() != null ? generationResult.insight() : deserializeInsight(session.getLatestInsightJson()))
                .suggestions(suggestions)
                .build();
    }

    @Transactional
    public ReplyChatSessionDTO adoptSuggestion(String userId, String sessionId, AdoptChatSuggestionRequest request) {
        ReplyChatSession session = requireActiveSession(userId, sessionId);
        ReplyChatSuggestion suggestion = suggestionMapper.selectOne(new QueryWrapper<ReplyChatSuggestion>()
                .eq("session_id",sessionId).eq("id",request.getSuggestionId()).last("FOR UPDATE"));
        if (suggestion != null && Integer.valueOf(1).equals(suggestion.getIsAdopted())) {
            throw new IllegalArgumentException("这条回复已经记入对话");
        }
        if (suggestion == null || !sessionId.equals(suggestion.getSessionId())) {
            throw new RuntimeException("回复建议不存在");
        }
        if (session.getTurnCount() != null && session.getTurnCount() >= session.getMaxTurnCount()) {
            throw new RuntimeException("这段继续聊已经到达上限，可以重新开启一段新的对话");
        }

        String finalContent = trimAndLimit(request.getFinalContent(), MAX_MESSAGE_LENGTH, "发送内容");
        if (finalContent == null) {
            throw new RuntimeException("发送内容不能为空");
        }
        String originalContent = suggestion.getContent() == null ? "" : suggestion.getContent().trim();
        int nextTurnIndex = defaultInt(session.getTurnCount()) + 1;
        int nextOrder = nextMessageOrder(sessionId);
        insertMessage(sessionId, "user", finalContent, "ai_adopted", suggestion.getId(), nextOrder);

        // 隐式改写学习：记录用户将 AI 原句手动修改后的真实发出版本
        recordImplicitStyleEdit(userId, sessionId, suggestion.getId(), originalContent, finalContent);

        suggestion.setIsAdopted(1);
        suggestion.setContent(finalContent);
        suggestionMapper.updateById(suggestion);

        session.setTurnCount(nextTurnIndex);
        session.setMessageCount(defaultInt(session.getMessageCount()) + 1);
        if (nextTurnIndex >= session.getMaxTurnCount()) {
            session.setStatus("completed");
        }
        baseMapper.updateById(session);
        return getSession(userId, sessionId);
    }

    @Transactional
    public void deleteSession(String userId, String sessionId) {
        requireSession(userId, sessionId);

        QueryWrapper<ReplyChatSuggestion> suggestionWrapper = new QueryWrapper<>();
        suggestionWrapper.eq("session_id", sessionId);
        suggestionMapper.delete(suggestionWrapper);

        QueryWrapper<ReplyChatMessage> messageWrapper = new QueryWrapper<>();
        messageWrapper.eq("session_id", sessionId);
        messageMapper.delete(messageWrapper);

        baseMapper.deleteById(sessionId);
    }

    private AiGenerationResult generateStructuredForSession(
            ReplyChatSession session,
            ReplyChatMessage opponent,
            String requestedModel,
            String userIntent,
            String mode,
            String draftReply,
            List<String> rewriteGoals,
            String talkTypeContext,
            List<String> excludeContents) {
        List<ReplyChatMessage> messages = listMessages(session.getId());
        List<String> recentMessages = messages.stream()
                .skip(Math.max(0, messages.size() - MAX_CONTEXT_MESSAGES))
                .map(message -> ("draft".equals(message.getRole()) ? "未发送草稿：" : "opponent".equals(message.getRole()) ? "对方：" : "我：") + message.getContent())
                .collect(Collectors.toList());
        String implicitStyle = buildImplicitUserStyleHint(session.getUserId());
        String enrichedTalkType = combineStyleContext(talkTypeContext, implicitStyle);
        List<String> contextBadges = buildContextBadges(session, messages, talkTypeContext, implicitStyle);

        AiGenerationResult result = aiService.generateContinueChatWithInsight(
                session.getRoleBackground(),
                session.getInitialChatContent(),
                session.getInitialUserIntent(),
                session.getSessionSummary(),
                recentMessages,
                "draft".equals(opponent.getRole()) ? "未提供" : opponent.getContent(),
                userIntent,
                mode,
                draftReply,
                rewriteGoals,
                enrichedTalkType,
                requestedModel,
                excludeContents
        );
        attachContextBadges(result == null ? null : result.insight(), contextBadges, requestedModel);
        return result;
    }

    private AiGenerationResult generateStructuredForSessionStream(
            ReplyChatSession session,
            ReplyChatMessage opponent,
            String requestedModel,
            String userIntent,
            String mode,
            String draftReply,
            List<String> rewriteGoals,
            String talkTypeContext,
            List<String> excludeContents,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        List<ReplyChatMessage> messages = listMessages(session.getId());
        List<String> recentMessages = messages.stream()
                .skip(Math.max(0, messages.size() - MAX_CONTEXT_MESSAGES))
                .map(message -> ("draft".equals(message.getRole()) ? "未发送草稿：" : "opponent".equals(message.getRole()) ? "对方：" : "我：") + message.getContent())
                .collect(Collectors.toList());
        String implicitStyle = buildImplicitUserStyleHint(session.getUserId());
        String enrichedTalkType = combineStyleContext(talkTypeContext, implicitStyle);
        List<String> contextBadges = buildContextBadges(session, messages, talkTypeContext, implicitStyle);
        Consumer<SubtextInsightDTO> decoratedOnInsight = onInsight == null
                ? null
                : inc -> {
                    attachContextBadges(inc, contextBadges, requestedModel);
                    onInsight.accept(inc);
                };

        AiGenerationResult result = aiService.generateContinueChatWithInsightStream(
                session.getRoleBackground(),
                session.getInitialChatContent(),
                session.getInitialUserIntent(),
                session.getSessionSummary(),
                recentMessages,
                "draft".equals(opponent.getRole()) ? "未提供" : opponent.getContent(),
                userIntent,
                mode,
                draftReply,
                rewriteGoals,
                enrichedTalkType,
                requestedModel,
                excludeContents,
                decoratedOnInsight,
                onSuggestion
        );
        attachContextBadges(result == null ? null : result.insight(), contextBadges, requestedModel);
        return result;
    }

    private List<ReplyChatSuggestionDTO> saveSuggestions(ReplyChatSession session, ReplyChatMessage opponent,
                                                         List<String> suggestions) {
        int batchIndex = nextBatchIndex(session.getId());
        List<ReplyChatSuggestionDTO> result = new ArrayList<>();
        for (int i = 0; i < Math.min(suggestions.size(), AiService.DEFAULT_REPLY_COUNT); i++) {
            ReplyStyleLabelParser.ParsedSuggestion parsed = ReplyStyleLabelParser.parse(suggestions.get(i));
            ReplyChatSuggestion suggestion = ReplyChatSuggestion.builder()
                    .id(UUID.randomUUID().toString())
                    .sessionId(session.getId())
                    .afterMessageId(opponent.getId())
                    .content(parsed.content())
                    .reason(parsed.reason())
                    .styleLabel(parsed.styleLabel())
                    .batchIndex(batchIndex)
                    .orderIndex(i + 1)
                    .isAdopted(0)
                    .build();
            suggestionMapper.insert(suggestion);
            result.add(toSuggestionDTO(suggestion));
        }
        return result;
    }

    private ContinueChatGeneration generateFromScreenshot(ReplyChatSession session, String requestedModel,
                                                          String opponentMessage, String chatImage,
                                                          String userIntent, List<String> excludeContents) {
        List<ReplyChatMessage> messages = listMessages(session.getId());
        List<String> recentMessages = messages.stream()
                .skip(Math.max(0, messages.size() - MAX_CONTEXT_MESSAGES))
                .map(message -> ("draft".equals(message.getRole()) ? "未发送草稿：" : "opponent".equals(message.getRole()) ? "对方：" : "我：") + message.getContent())
                .collect(Collectors.toList());
        try {
            if (AiModel.QWEN3_VL_PLUS.getId().equals(requestedModel)) {
                return qwenVisionService.generateContinueChatWithImage(chatImage, opponentMessage, session.getRoleBackground(),
                        session.getInitialChatContent(), session.getInitialUserIntent(), session.getSessionSummary(),
                        recentMessages, userIntent, excludeContents);
            }
            if (AiModel.DOUBAO_SEED_2_PRO.getId().equals(requestedModel)) {
                return doubaoVisionService.generateContinueChatWithImage(chatImage, opponentMessage, session.getRoleBackground(),
                        session.getInitialChatContent(), session.getInitialUserIntent(), session.getSessionSummary(),
                        recentMessages, userIntent, excludeContents);
            }
            throw new RuntimeException("当前模型暂不支持聊天截图识别");
        } finally {
            if (ossPresignService != null && chatImage != null && !chatImage.isBlank()) {
                ossPresignService.deleteChatImage(session.getUserId(), chatImage);
            }
        }
    }

    private SourceContext requireSourceContext(String userId, String historyId, String suggestionId) {
        History history = historyMapper.selectById(historyId);
        if (history != null && userId.equals(history.getUserId()) && defaultInt(history.getStatus()) == 1) {
            ReplySuggestion suggestion = replySuggestionMapper.selectById(suggestionId);
            if (suggestion == null || !historyId.equals(suggestion.getHistoryId())) {
                throw new RuntimeException("回复建议不存在");
            }
            return new SourceContext(history.getChatContent(), history.getRoleBackground(), history.getUserIntent(),
                    history.getModelUsed(), ReplyStyleLabelParser.parse(suggestion.getSuggestionText()).content(), null);
        }

        ProfileChatHistory profileHistory = profileChatHistoryMapper.selectById(historyId);
        if (profileHistory != null && userId.equals(profileHistory.getUserId()) && defaultInt(profileHistory.getStatus()) == 1) {
            ProfileReplySuggestion suggestion = profileReplySuggestionMapper.selectById(suggestionId);
            if (suggestion == null || !historyId.equals(suggestion.getHistoryId())) {
                throw new RuntimeException("回复建议不存在");
            }
            return new SourceContext(profileHistory.getChatContent(), profileHistory.getRoleBackground(),
                    profileHistory.getUserIntent(), profileHistory.getModelUsed(),
                    ReplyStyleLabelParser.parse(suggestion.getSuggestionText()).content(),
                    profileHistory.getPersonProfileId());
        }

        throw new RuntimeException("历史记录不存在");
    }

    private ReplyChatSession requireSession(String userId, String sessionId) {
        ReplyChatSession session = baseMapper.selectById(sessionId);
        if (session == null || !userId.equals(session.getUserId())) {
            throw new RuntimeException("继续聊会话不存在");
        }
        normalizeSessionLimit(session);
        return session;
    }

    private void normalizeSessionLimit(ReplyChatSession session) {
        boolean changed = false;
        if (session.getMaxTurnCount() == null || session.getMaxTurnCount() < MAX_TURN_COUNT) {
            session.setMaxTurnCount(MAX_TURN_COUNT);
            changed = true;
        }
        if (session.getWarnTurnCount() == null || session.getWarnTurnCount() < WARN_TURN_COUNT) {
            session.setWarnTurnCount(WARN_TURN_COUNT);
            changed = true;
        }
        if (changed) {
            baseMapper.updateById(session);
        }
    }

    private ReplyChatSession requireActiveSession(String userId, String sessionId) {
        ReplyChatSession session = requireSession(userId, sessionId);
        if (!"active".equals(session.getStatus())) {
            throw new RuntimeException("这段继续聊已结束，可以重新开启一段新的对话");
        }
        return session;
    }

    private int nextMessageOrder(String sessionId) {
        QueryWrapper<ReplyChatMessage> wrapper = new QueryWrapper<>();
        wrapper.eq("session_id", sessionId)
                .orderByDesc("turn_index")
                .last("LIMIT 1");
        ReplyChatMessage latest = messageMapper.selectOne(wrapper);
        return latest == null || latest.getTurnIndex() == null ? 1 : latest.getTurnIndex() + 1;
    }

    private ReplyChatMessage insertMessage(String sessionId, String role, String content, String source,
                                           String sourceSuggestionId, int turnIndex) {
        ReplyChatMessage message = ReplyChatMessage.builder()
                .id(UUID.randomUUID().toString())
                .sessionId(sessionId)
                .role(role)
                .content(content)
                .source(source)
                .sourceSuggestionId(sourceSuggestionId)
                .turnIndex(turnIndex)
                .build();
        messageMapper.insert(message);
        return message;
    }

    private List<ReplyChatMessage> listMessages(String sessionId) {
        QueryWrapper<ReplyChatMessage> wrapper = new QueryWrapper<>();
        wrapper.eq("session_id", sessionId)
                .orderByAsc("turn_index")
                .orderByAsc("create_time");
        return messageMapper.selectList(wrapper);
    }

    private List<ReplyChatSuggestion> listLatestSuggestions(String sessionId) {
        int latestBatch = nextBatchIndex(sessionId) - 1;
        if (latestBatch <= 0) {
            return List.of();
        }
        QueryWrapper<ReplyChatSuggestion> wrapper = new QueryWrapper<>();
        wrapper.eq("session_id", sessionId)
                .eq("batch_index", latestBatch)
                .orderByAsc("order_index");
        return suggestionMapper.selectList(wrapper);
    }

    private String combineStyleContext(String existingTalkTypeContext, String implicitStyle) {
        if (implicitStyle == null || implicitStyle.isBlank()) {
            return existingTalkTypeContext;
        }
        if (existingTalkTypeContext == null || existingTalkTypeContext.isBlank()) {
            return implicitStyle;
        }
        return existingTalkTypeContext + "\n" + implicitStyle;
    }

    List<String> buildContextBadges(ReplyChatSession session,
                                    List<ReplyChatMessage> messages,
                                    String rawTalkTypeContext,
                                    String implicitStyle) {
        List<String> badges = new ArrayList<>();
        if (session != null && session.getPersonProfileId() != null && !session.getPersonProfileId().isBlank()) {
            String roleBg = session.getRoleBackground();
            String shortName = roleBg == null ? "" : roleBg.split("[，,]")[0].trim();
            if (!shortName.isBlank()) {
                if (shortName.length() > 8) shortName = shortName.substring(0, 8) + "…";
                badges.add("人物档案：" + shortName);
            } else {
                badges.add("已关联人物档案");
            }
        }
        if (rawTalkTypeContext != null && !rawTalkTypeContext.isBlank()) {
            int memoryCount = countOccurrences(rawTalkTypeContext, "已确认的关系记忆（");
            if (memoryCount > 0) {
                badges.add("关系记忆（" + memoryCount + "条）");
            }
            if (rawTalkTypeContext.contains("TalkType 沟通人格")) {
                badges.add("TalkType 沟通人格");
            }
            if (rawTalkTypeContext.contains("回复长度：")
                    || rawTalkTypeContext.contains("语言：")
                    || rawTalkTypeContext.contains("幽默：")
                    || rawTalkTypeContext.contains("立场：")) {
                badges.add("个人风格偏好");
            }
        }
        if (messages != null && messages.size() >= 2) {
            badges.add("多轮脉络（" + messages.size() + "条）");
        }
        if (implicitStyle != null && !implicitStyle.isBlank()) {
            if (implicitStyle.contains("真实修改偏好")) {
                badges.add("已学习你的改写习惯");
            } else {
                badges.add("历史口癖适配");
            }
        }
        return badges;
    }

    private void attachContextBadges(SubtextInsightDTO insight, List<String> contextBadges, String requestedModel) {
        if (insight == null) {
            return;
        }
        if (insight.getAnalysisTier() == null || insight.getAnalysisTier().isBlank()) {
            insight.setAnalysisTier(AiService.resolveAnalysisTier(requestedModel));
        }
        if (contextBadges != null && !contextBadges.isEmpty()) {
            insight.setContextBadges(contextBadges);
        }
    }

    private int countOccurrences(String text, String sub) {
        if (text == null || sub == null || sub.isEmpty()) return 0;
        int count = 0;
        int idx = 0;
        while ((idx = text.indexOf(sub, idx)) != -1) {
            count++;
            idx += sub.length();
        }
        return count;
    }

    private void recordImplicitStyleEdit(String userId, String sessionId, String suggestionId,
                                         String originalContent, String editedContent) {
        if (jdbcTemplate == null || userId == null || originalContent == null || editedContent == null) {
            return;
        }
        String normOrig = originalContent.trim();
        String normEdit = editedContent.trim();
        if (normOrig.isBlank() || normEdit.isBlank() || normOrig.equals(normEdit)) {
            return;
        }
        try {
            jdbcTemplate.update(
                    "INSERT INTO user_style_edit_log(id, user_id, session_id, suggestion_id, original_content, edited_content) VALUES (?, ?, ?, ?, ?, ?)",
                    UUID.randomUUID().toString(),
                    userId,
                    sessionId,
                    suggestionId,
                    normOrig.length() > 600 ? normOrig.substring(0, 600) : normOrig,
                    normEdit.length() > 600 ? normEdit.substring(0, 600) : normEdit
            );
        } catch (Exception e) {
            log.debug("Skip recording implicit style edit: {}", e.getMessage());
        }
    }

    String buildImplicitUserStyleHint(String userId) {
        if (userId == null || userId.isBlank()) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        try {
            // 1. 优先读取用户对 AI 建议的真实修改记录（隐式改写学习）
            if (jdbcTemplate != null) {
                List<Map<String, Object>> edits = jdbcTemplate.queryForList(
                        "SELECT original_content, edited_content FROM user_style_edit_log " +
                        "WHERE user_id=? ORDER BY create_time DESC LIMIT 4",
                        userId
                );
                if (edits != null && !edits.isEmpty()) {
                    sb.append("用户对 AI 建议的真实修改偏好（请深度模仿其改写后的精简度、标点和口吻，切勿照抄原句）：");
                    int count = 0;
                    for (Map<String, Object> row : edits) {
                        String orig = row.get("original_content") == null ? "" : row.get("original_content").toString().trim().replace("\n", " / ");
                        String edited = row.get("edited_content") == null ? "" : row.get("edited_content").toString().trim().replace("\n", " / ");
                        if (orig.isBlank() || edited.isBlank()) continue;
                        if (orig.length() > 42) orig = orig.substring(0, 42) + "…";
                        if (edited.length() > 42) edited = edited.substring(0, 42) + "…";
                        if (count > 0) sb.append("；");
                        sb.append("原「").append(orig).append("」→ 改为「").append(edited).append("」");
                        count++;
                    }
                    if (count > 0) {
                        sb.append("。\n");
                    }
                }
            }

            // 2. 补充用户近期真实发出消息的通用口吻统计
            QueryWrapper<ReplyChatSession> sessionQuery = new QueryWrapper<>();
            sessionQuery.eq("user_id", userId)
                    .select("id")
                    .orderByDesc("update_time")
                    .last("LIMIT 12");
            List<ReplyChatSession> userSessions = baseMapper.selectList(sessionQuery);
            if (userSessions != null && !userSessions.isEmpty()) {
                List<String> sessionIds = userSessions.stream()
                        .map(ReplyChatSession::getId)
                        .filter(id -> id != null && !id.isBlank())
                        .collect(Collectors.toList());
                if (!sessionIds.isEmpty()) {
                    QueryWrapper<ReplyChatMessage> msgQuery = new QueryWrapper<>();
                    msgQuery.in("session_id", sessionIds)
                            .eq("role", "user")
                            .orderByDesc("create_time")
                            .last("LIMIT 12");
                    List<ReplyChatMessage> sentMessages = messageMapper.selectList(msgQuery);
                    if (sentMessages != null && !sentMessages.isEmpty()) {
                        List<String> samples = sentMessages.stream()
                                .map(ReplyChatMessage::getContent)
                                .filter(c -> c != null && !c.isBlank())
                                .map(String::trim)
                                .filter(c -> !c.startsWith("【上段对话摘要】") && !c.startsWith("【草稿润色】"))
                                .distinct()
                                .limit(8)
                                .collect(Collectors.toList());
                        if (samples.size() >= 3) {
                            double avgLen = samples.stream().mapToInt(String::length).average().orElse(24);
                            String lengthPref = avgLen <= 16 ? "偏极简短句" : avgLen <= 34 ? "偏简短自然口语" : "偏完整细致表达";
                            long withoutPeriod = samples.stream().filter(s -> !s.endsWith("。")).count();
                            String punctPref = withoutPeriod * 2 >= samples.size() ? "句尾通常不加书面句号" : "标点偏工整";

                            sb.append("用户历史真实发出消息的隐式口吻偏好：").append(lengthPref).append("，").append(punctPref).append("。");
                            sb.append("口吻节奏参考（仅模仿习惯，切勿照抄内容）：");
                            int added = 0;
                            for (String s : samples) {
                                String clean = s.replace("\n", " / ");
                                if (clean.length() > 36) clean = clean.substring(0, 36) + "…";
                                if (added > 0) sb.append(" | ");
                                sb.append("「").append(clean).append("」");
                                if (++added >= 2) break;
                            }
                        }
                    }
                }
            }
            String result = sb.toString().trim();
            return result.isBlank() ? null : result;
        } catch (Exception e) {
            log.debug("Skip implicit user style enrichment: {}", e.getMessage());
            String fallback = sb.toString().trim();
            return fallback.isBlank() ? null : fallback;
        }
    }

    private List<String> collectExcludedContents(String sessionId, List<String> suggestionIds) {
        QueryWrapper<ReplyChatSuggestion> wrapper = new QueryWrapper<>();
        wrapper.eq("session_id", sessionId);
        if (suggestionIds != null && !suggestionIds.isEmpty()) {
            wrapper.in("id", suggestionIds);
        }
        return suggestionMapper.selectList(wrapper).stream()
                .map(ReplyChatSuggestion::getContent)
                .filter(content -> content != null && !content.isBlank())
                .collect(Collectors.toList());
    }

    private int nextBatchIndex(String sessionId) {
        QueryWrapper<ReplyChatSuggestion> wrapper = new QueryWrapper<>();
        wrapper.eq("session_id", sessionId)
                .orderByDesc("batch_index")
                .last("LIMIT 1");
        ReplyChatSuggestion latest = suggestionMapper.selectOne(wrapper);
        return latest == null || latest.getBatchIndex() == null ? 1 : latest.getBatchIndex() + 1;
    }

    void checkModelAndQuota(String userId, String requestedModel, String operation) {
        if (!quotaService.isModelAvailable(userId, requestedModel)) {
            if (AiModel.DOUBAO_SEED_2_PRO.getId().equalsIgnoreCase(requestedModel)
                    && quotaService.consumeFreeProTrial(userId, operation)) {
                return;
            }
            throw new RuntimeException("当前订阅级别不支持使用 " + requestedModel + " 模型，请升级到 PRO 版本");
        }
        if (!quotaService.checkAndConsumeQuota(userId, requestedModel, operation)) {
            throw new RuntimeException("今日点数不足，请切换低消耗模型或升级会员");
        }
    }

    private ReplyChatSessionDTO toSessionDTO(ReplyChatSession session, List<ReplyChatMessage> messages,
                                             List<ReplyChatSuggestion> latestSuggestions) {
        return ReplyChatSessionDTO.builder()
                .id(session.getId())
                .personProfileId(session.getPersonProfileId())
                .title(session.getTitle())
                .mode(normalizeMode(session.getMode()))
                .historyId(session.getHistoryId())
                .sourceSuggestionId(session.getSourceSuggestionId())
                .roleBackground(session.getRoleBackground())
                .initialChatContent(session.getInitialChatContent())
                .initialUserIntent(session.getInitialUserIntent())
                .modelPreference(session.getModelPreference())
                .turnCount(session.getTurnCount())
                .maxTurnCount(session.getMaxTurnCount())
                .warnTurnCount(session.getWarnTurnCount())
                .status(session.getStatus())
                .lastDraft(session.getLastDraft()).lastIntent(session.getLastIntent()).lastGoals(session.getLastGoals())
                .latestInsight(deserializeInsight(session.getLatestInsightJson()))
                .messages(messages.stream().map(this::toMessageDTO).collect(Collectors.toList()))
                .latestSuggestions(latestSuggestions.stream().map(this::toSuggestionDTO).collect(Collectors.toList()))
                .build();
    }

    private ReplyChatMessageDTO toMessageDTO(ReplyChatMessage message) {
        return ReplyChatMessageDTO.builder()
                .id(message.getId())
                .role(message.getRole())
                .content(message.getContent())
                .source(message.getSource())
                .turnIndex(message.getTurnIndex())
                .createTime(message.getCreateTime())
                .build();
    }

    private ReplyChatSuggestionDTO toSuggestionDTO(ReplyChatSuggestion suggestion) {
        return ReplyChatSuggestionDTO.builder()
                .id(suggestion.getId())
                .content(suggestion.getContent())
                .reason(suggestion.getReason())
                .styleLabel(suggestion.getStyleLabel())
                .isAdopted(suggestion.getIsAdopted())
                .build();
    }

    private ReplyChatSessionListItemDTO toListItemDTO(ReplyChatSession session) {
        ReplyChatMessage latest = latestMessage(session.getId());
        return ReplyChatSessionListItemDTO.builder()
                .id(session.getId())
                .personProfileId(session.getPersonProfileId())
                .title(session.getTitle())
                .mode(normalizeMode(session.getMode()))
                .roleBackground(session.getRoleBackground())
                .initialChatContent(session.getInitialChatContent())
                .latestMessage(latest == null ? session.getInitialChatContent() : latest.getContent())
                .turnCount(session.getTurnCount())
                .maxTurnCount(session.getMaxTurnCount())
                .status(session.getStatus())
                .createTime(session.getCreateTime())
                .updateTime(session.getUpdateTime())
                .build();
    }

    private ReplyChatMessage latestMessage(String sessionId) {
        QueryWrapper<ReplyChatMessage> wrapper = new QueryWrapper<>();
        wrapper.eq("session_id", sessionId)
                .orderByDesc("turn_index")
                .orderByDesc("create_time")
                .last("LIMIT 1");
        return messageMapper.selectOne(wrapper);
    }

    private void refreshSessionSummary(ReplyChatSession session) {
        List<ReplyChatMessage> messages = listMessages(session.getId());
        if (messages.size() <= MAX_CONTEXT_MESSAGES) {
            return;
        }
        List<ReplyChatMessage> olderMessages = messages.subList(0, messages.size() - MAX_CONTEXT_MESSAGES);
        StringBuilder summary = new StringBuilder("前情摘要：");
        for (ReplyChatMessage message : olderMessages) {
            String speaker = "draft".equals(message.getRole()) ? "未发送草稿" : "opponent".equals(message.getRole()) ? "对方" : "我";
            summary.append(speaker).append("说：").append(message.getContent()).append("；");
            if (summary.length() >= MAX_SUMMARY_LENGTH) {
                break;
            }
        }
        String nextSummary = summary.length() > MAX_SUMMARY_LENGTH
                ? summary.substring(0, MAX_SUMMARY_LENGTH)
                : summary.toString();
        session.setSessionSummary(nextSummary);
    }

    private String serializeInsight(SubtextInsightDTO insight) {
        if (insight == null) return null;
        try {
            return objectMapper.writeValueAsString(insight);
        } catch (Exception e) {
            log.warn("Failed to serialize subtext insight: {}", e.getMessage());
            return null;
        }
    }

    private SubtextInsightDTO deserializeInsight(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, SubtextInsightDTO.class);
        } catch (Exception e) {
            return null;
        }
    }

    private String buildAutoTitle(String text, String roleBackground) {
        String clean = text == null ? "" : text.replace("【草稿润色】", "").replaceAll("\\s+", " ").trim();
        if (clean.isEmpty()) {
            return roleBackground == null || roleBackground.isBlank() ? "新对话" : "与" + roleBackground + "的对话";
        }
        return clean.length() > 18 ? clean.substring(0, 18) + "…" : clean;
    }

    private String normalizeMode(String mode) {
        return "rewrite".equalsIgnoreCase(mode) ? "rewrite" : "reply";
    }

    private String trimAndLimit(String value, int maxLength, String fieldName) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new RuntimeException(fieldName + "最多 " + maxLength + " 字");
        }
        return trimmed;
    }

    private String trimToNull(String value) {
        return value == null || value.trim().isEmpty() ? null : value.trim();
    }

    private String defaultModel(String model) {
        return model == null || model.isBlank() ? AiModel.DEFAULT_MODEL : model;
    }

    private int defaultInt(Integer value) {
        return value == null ? 0 : value;
    }

    private record SourceContext(String chatContent, String roleBackground, String userIntent,
                                 String modelUsed, String suggestionContent, String personProfileId) {
    }
}
