package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.SubtextInsightDTO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * AI 服务类 - 调用 DeepSeek API（支持潜台词诊断、草稿润色、多轮继续聊、单条原地微调）
 */
@Slf4j
@Service
public class AiService {
    public static final int DEFAULT_REPLY_COUNT = 5;
    private static final int REPLY_MAX_TOKENS = 2100;
    private static final int REFINE_MAX_TOKENS = 420;

    @Value("${ai.deepseek.api-key}")
    private String apiKey;

    @Value("${ai.deepseek.api-url}")
    private String apiUrl;

    @Value("${ai.deepseek.model}")
    private String model;

    @Value("${ai.deepseek.temperature}")
    private Double temperature;

    @Value("${ai.deepseek.max-tokens}")
    private Integer maxTokens;

    @org.springframework.beans.factory.annotation.Autowired
    private QwenVisionService qwen;
    @org.springframework.beans.factory.annotation.Autowired
    private DoubaoVisionService doubao;
    private final WebClient webClient;
    private final ObjectMapper objectMapper;

    public AiService(WebClient.Builder webClientBuilder, ObjectMapper objectMapper) {
        this.webClient = webClientBuilder.build();
        this.objectMapper = objectMapper;
    }

    public List<String> generateReplies(String chatContent, String roleBackground, String userIntent, Integer replyCount) {
        return generateReplies(chatContent, roleBackground, userIntent, replyCount, model);
    }

    public String generateText(String prompt, String requestedModel) {
        return generateText(prompt, requestedModel, null);
    }

    public String generateText(String prompt, String requestedModel, Integer maxTokensOverride) {
        try {
            Map<String, Object> response = callDeepSeekApi(prompt, requestedModel, maxTokensOverride);
            return extractContent(response);
        } catch (Exception e) {
            log.error("Failed to generate text from AI", e);
            throw new RuntimeException("AI 文本生成失败: " + e.getMessage());
        }
    }

    public List<String> generateReplies(String chatContent, String roleBackground, String userIntent, Integer replyCount, String requestedModel) {
        return generateRepliesWithInsight(chatContent, roleBackground, userIntent, null, requestedModel).suggestions();
    }

    public AiGenerationResult generateRepliesWithInsight(
            String chatContent,
            String roleBackground,
            String userIntent,
            String talkTypeContext,
            String requestedModel) {
        try {
            String prompt = buildReplyWithInsightPrompt(chatContent, roleBackground, userIntent, talkTypeContext, DEFAULT_REPLY_COUNT);
            return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT);
        } catch (Exception e) {
            log.error("Failed to generate replies with insight", e);
            throw new RuntimeException("AI 服务调用失败: " + e.getMessage());
        }
    }

    public AiGenerationResult generateRewriteReplies(
            String draftReply,
            String chatContent,
            String roleBackground,
            List<String> rewriteGoals,
            String talkTypeContext,
            String requestedModel) {
        try {
            String prompt = buildRewritePrompt(draftReply, chatContent, roleBackground, rewriteGoals, talkTypeContext, DEFAULT_REPLY_COUNT);
            return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT);
        } catch (Exception e) {
            log.error("Failed to rewrite draft replies", e);
            throw new RuntimeException("草稿润色失败: " + e.getMessage());
        }
    }

    public List<String> generateRegeneratedReplies(String chatContent, String roleBackground, String userIntent,
                                                   String requestedModel, List<String> excludeContents) {
        String prompt = buildReplyWithInsightPrompt(chatContent, roleBackground, userIntent, null, DEFAULT_REPLY_COUNT) +
                "\n\n# 已生成过的回复，新的回复不要重复这些表达和角度\n" +
                formatExcludedContents(excludeContents) +
                "\n请换一批新的表达方式，仍然贴合对方关系和用户真实意图。不要只是替换几个同义词。";
        return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT).suggestions();
    }

    public List<String> generateContinueChatReplies(String roleBackground, String initialChatContent,
                                                    String initialUserIntent, String sessionSummary,
                                                    List<String> recentMessages, String opponentMessage,
                                                    String userIntent, String requestedModel,
                                                    List<String> excludeContents) {
        return generateContinueChatWithInsight(
                roleBackground,
                initialChatContent,
                initialUserIntent,
                sessionSummary,
                recentMessages,
                opponentMessage,
                userIntent,
                "reply",
                null,
                null,
                null,
                requestedModel,
                excludeContents
        ).suggestions();
    }

    public AiGenerationResult generateContinueChatWithInsight(
            String roleBackground,
            String initialChatContent,
            String initialUserIntent,
            String sessionSummary,
            List<String> recentMessages,
            String opponentMessage,
            String userIntent,
            String mode,
            String draftReply,
            List<String> rewriteGoals,
            String talkTypeContext,
            String requestedModel,
            List<String> excludeContents) {
        try {
            String prompt = "rewrite".equalsIgnoreCase(mode) && draftReply != null && !draftReply.isBlank()
                    ? buildContinueRewritePrompt(roleBackground, sessionSummary, recentMessages, opponentMessage,
                    draftReply, rewriteGoals, userIntent, talkTypeContext, excludeContents)
                    : buildContinueChatPrompt(roleBackground, initialChatContent, initialUserIntent,
                    sessionSummary, recentMessages, opponentMessage, userIntent, talkTypeContext, excludeContents);
            return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT);
        } catch (Exception e) {
            log.error("Failed to generate continue chat replies", e);
            throw new RuntimeException("AI 服务调用失败: " + e.getMessage());
        }
    }

    public String refineSingleReply(
            String originalContent,
            String refineGoal,
            String opponentMessage,
            String roleBackground,
            String requestedModel) {
        String prompt = String.format(
                "# 任务\n" +
                "你是一位高情商沟通顾问。请根据用户的微调要求，原地改写下面这条回复。\n" +
                "保持可以直接发出去的微信/私聊口吻，自然、有分寸，不要说教、不要官方客服腔。\n\n" +
                "# 上下文\n" +
                "- 对方关系：%s\n" +
                "- 对方说的话：%s\n" +
                "- 当前原回复：%s\n" +
                "- 微调方向：%s\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或额外文字：\n" +
                "{\"styleLabel\":\"2-6字新风格标签\",\"content\":\"改写后的回复(15-90字)\",\"reason\":\"8-24字改写说明\"}",
                nullToFallback(roleBackground, "日常聊天对象"),
                nullToFallback(opponentMessage, "未提供"),
                originalContent,
                refineGoal
        );

        Map<String, Object> response = callDeepSeekApi(prompt, requestedModel == null || requestedModel.isBlank() ? model : requestedModel, REFINE_MAX_TOKENS);
        String raw = extractContent(response);
        String objJson = extractJsonObject(raw);
        if (objJson != null) {
            try {
                @SuppressWarnings("unchecked")
                Map<String, Object> obj = objectMapper.readValue(objJson, Map.class);
                String content = stringValue(obj.get("content"));
                if (!content.isBlank()) {
                    String reason = stringValue(obj.get("reason"));
                    String style = stringValue(obj.get("styleLabel"));
                    return content + "|||REASON|||" +
                            (reason.isBlank() ? "已按「" + refineGoal + "」方向微调" : reason) +
                            "|||STYLE|||" +
                            (style.isBlank() ? "微调润色" : style);
                }
            } catch (Exception e) {
                log.warn("Failed to parse refine JSON object: {}", e.getMessage());
            }
        }
        String fallback = raw == null ? originalContent : raw.replaceAll("```(?:json)?", "").trim();
        return fallback + "|||REASON|||已按「" + refineGoal + "」微调|||STYLE|||微调润色";
    }

    private String buildReplyWithInsightPrompt(
            String chatContent,
            String roleBackground,
            String userIntent,
            String talkTypeContext,
            int replyCount) {
        String resolvedIntent = nullToFallback(userIntent, "用户未指定具体意图，请结合对方消息和关系自动给出 5 种最自然得体的高情商应对策略");
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n请在保留用户表达底色的同时，至少有 1~2 条专门帮用户补足其沟通盲区。\n"
                : "";

        return String.format(
                "# 角色设定\n" +
                "你是一位高情商沟通副驾，擅长先帮用户看懂对方潜台词与情绪，再给出可直接发出的微信/私聊回复。\n" +
                "回复要有生活感和人情味，避免官方、客服式、说教式或像 AI 总结的表达。\n\n" +
                "# 场景信息\n" +
                "- 对方信息：%s\n" +
                "- 对方消息：\"%s\"\n" +
                "- 用户的真实意图：%s\n" +
                "%s\n" +
                "# 输出要求\n" +
                "1. 先给出精炼的潜台词诊断 insight：\n" +
                "   - emotion：4-10字概括对方当下情绪状态（如“略带委屈与试探”“焦虑催进度”）\n" +
                "   - subtext：15-40字点破对方没直说的真实诉求或心理\n" +
                "   - warning：12-32字一句具体避坑提醒（不要怎么回）\n" +
                "   - memoryCategory / memoryContent（可选）：仅当本轮聊天透露了值得长期记住的新信息（且不在已有记忆中）时填写，分类限定为 preference(喜好偏好)/taboo(雷区忌讳)/promise(约定待办)/fact(重要事实)，内容 12-55 字客观陈述；普通寒暄或无新信息时均留空 \"\"\n" +
                "2. 再严格生成 %d 条风格迥异的回复建议 suggestions：\n" +
                "   - 数量必须严格等于 %d 条\n" +
                "   - 每条 20-80 字，直接可复制发送\n" +
                "   - 每条 styleLabel 为 2-6 个中文字，且 5 条风格标签必须互不重复\n" +
                "   - 每条 reason 控制在 8-24 个中文字\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或任何额外文字：\n" +
                "{\n" +
                "  \"insight\": {\"emotion\":\"\",\"subtext\":\"\",\"warning\":\"\",\"memoryCategory\":\"\",\"memoryContent\":\"\"},\n" +
                "  \"suggestions\": [\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"}\n" +
                "  ]\n" +
                "}",
                nullToFallback(roleBackground, "日常聊天对象"),
                nullToFallback(chatContent, "（见聊天上下文）"),
                resolvedIntent,
                talkTypeSection,
                replyCount,
                replyCount
        );
    }

    private String buildRewritePrompt(
            String draftReply,
            String chatContent,
            String roleBackground,
            List<String> rewriteGoals,
            String talkTypeContext,
            int replyCount) {
        String goals = (rewriteGoals == null || rewriteGoals.isEmpty())
                ? "保留原意，但改得更自然、得体、有分寸"
                : String.join("、", rewriteGoals);
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n"
                : "";

        return String.format(
                "# 角色设定\n" +
                "你是一位高情商沟通润色顾问。用户已经写好了一句草稿，但担心说重了、太卑微或不够得体，请你帮 TA 润色改写。\n" +
                "必须保留用户核心立场，改写成可以直接发出去的自然微信/私聊消息。\n\n" +
                "# 润色信息\n" +
                "- 对方关系：%s\n" +
                "- 对方之前说的话（参考）：%s\n" +
                "- 用户原本想发的草稿：\"%s\"\n" +
                "- 期望改写方向：%s\n" +
                "%s\n" +
                "# 输出要求\n" +
                "1. 先给出对用户原草稿的简短诊断 insight：\n" +
                "   - emotion：4-10字概括原草稿容易传达出的语气风险（如“略显生硬对抗”“过于委屈退让”）\n" +
                "   - subtext：15-40字提炼用户真正想守住的核心立场\n" +
                "   - warning：12-32字提醒原句里容易引发误解的表达点\n" +
                "   - memoryCategory / memoryContent（可选）：仅当对话中出现值得长期记住的新偏好/雷区/约定/事实时填写（分类 preference/taboo/promise/fact，12-55字），无新信息留空 \"\"\n" +
                "2. 再严格生成 %d 条不同分寸的润色版本 suggestions（数量必须等于 %d，每条 18-85 字，styleLabel 2-6字且互不重复，reason 8-24字）。\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或任何额外文字：\n" +
                "{\n" +
                "  \"insight\": {\"emotion\":\"\",\"subtext\":\"\",\"warning\":\"\",\"memoryCategory\":\"\",\"memoryContent\":\"\"},\n" +
                "  \"suggestions\": [\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"}\n" +
                "  ]\n" +
                "}",
                nullToFallback(roleBackground, "日常聊天对象"),
                nullToFallback(chatContent, "未提供"),
                draftReply,
                goals,
                talkTypeSection,
                replyCount,
                replyCount
        );
    }

    private String buildContinueChatPrompt(String roleBackground, String initialChatContent, String initialUserIntent,
                                           String sessionSummary, List<String> recentMessages, String opponentMessage,
                                           String userIntent, String talkTypeContext, List<String> excludeContents) {
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n"
                : "";

        return String.format(
                "# 角色设定\n" +
                "你是一位高情商沟通副驾。请结合已发生的真实对话脉络，先判断对方最新这句话背后的情绪和潜台词，再生成 5 条可以直接发出的微信/私聊回复。\n" +
                "回复要自然、有生活感和人情味，避免官方、客服式、说教式或 AI 总结腔。\n\n" +
                "# 关系背景\n" +
                "对方信息：%s\n" +
                "会话最初对方说：\"%s\"\n" +
                "用户最初意图：%s\n" +
                "%s\n" +
                "# 会话摘要\n%s\n\n" +
                "# 最近对话\n%s\n\n" +
                "# 对方最新消息\n\"%s\"\n\n" +
                "# 用户这次真实想法\n%s\n\n" +
                "# 已生成过的候选（不要重复这些表达和角度）\n%s\n\n" +
                "# 输出要求\n" +
                "1. insight：emotion(4-10字对方当下情绪)、subtext(15-40字对方最新潜台词)、warning(12-32字避坑提醒)；若本轮出现值得长期记住且未记录的新偏好/雷区/约定/事实，补充 memoryCategory(preference/taboo/promise/fact) 与 memoryContent(12-55字)，否则留空 \"\"。\n" +
                "2. suggestions：严格 5 条，优先回应最新消息，不重复用户已说过的话，不推翻已发送的内容；每条 20-80 字，5 个 styleLabel 互不重复，reason 8-24字。\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 或额外文字：\n" +
                "{\n" +
                "  \"insight\": {\"emotion\":\"\",\"subtext\":\"\",\"warning\":\"\",\"memoryCategory\":\"\",\"memoryContent\":\"\"},\n" +
                "  \"suggestions\": [\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"}\n" +
                "  ]\n" +
                "}\n",
                nullToFallback(roleBackground, "未提供"),
                nullToFallback(initialChatContent, "未提供"),
                nullToFallback(initialUserIntent, "未提供"),
                talkTypeSection,
                nullToFallback(sessionSummary, "暂无"),
                recentMessages == null || recentMessages.isEmpty() ? "暂无" : String.join("\n", recentMessages),
                nullToFallback(opponentMessage, ""),
                nullToFallback(userIntent, "未补充，以自然高情商回应对方最新消息为准"),
                formatExcludedContents(excludeContents)
        );
    }

    private String buildContinueRewritePrompt(String roleBackground, String sessionSummary, List<String> recentMessages,
                                              String opponentMessage, String draftReply, List<String> rewriteGoals,
                                              String userIntent, String talkTypeContext, List<String> excludeContents) {
        String goals = (rewriteGoals == null || rewriteGoals.isEmpty())
                ? "保留原意，更自然得体有分寸"
                : String.join("、", rewriteGoals);
        String supplementSection = (userIntent != null && !userIntent.isBlank())
                ? "# 用户补充想法与调整要求（务必重点满足）：" + userIntent.trim() + "\n"
                : "";
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n"
                : "";

        return String.format(
                "# 角色设定\n" +
                "你是一位高情商沟通副驾。请结合前面聊天上下文，把用户准备发出的草稿润色成 5 条更得体的微信/私聊消息。\n\n" +
                "# 关系与上下文\n" +
                "- 对方信息：%s\n" +
                "- 会话摘要：%s\n" +
                "- 最近对话：\n%s\n" +
                "- 对方最新一句：%s\n" +
                "%s\n" +
                "# 待润色草稿\n\"%s\"\n" +
                "# 期望润色方向：%s\n" +
                "%s" +
                "# 避免重复：\n%s\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 或额外文字：\n" +
                "{\n" +
                "  \"insight\": {\"emotion\":\"原草稿语气风险(4-10字)\",\"subtext\":\"需保留的核心立场(15-40字)\",\"warning\":\"容易误解的点(12-32字)\",\"memoryCategory\":\"可选preference/taboo/promise/fact或空\",\"memoryContent\":\"可选12-55字新关系记忆或空\"},\n" +
                "  \"suggestions\": [\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"}\n" +
                "  ]\n" +
                "}\n",
                nullToFallback(roleBackground, "未提供"),
                nullToFallback(sessionSummary, "暂无"),
                recentMessages == null || recentMessages.isEmpty() ? "暂无" : String.join("\n", recentMessages),
                nullToFallback(opponentMessage, "见上方对话"),
                talkTypeSection,
                draftReply,
                goals,
                supplementSection,
                formatExcludedContents(excludeContents)
        );
    }

    private AiGenerationResult callAndParseStructured(String prompt, String requestedModel, int expectedCount) {
        String effectiveModel = (requestedModel == null || requestedModel.isBlank()) ? model : requestedModel;
        Map<String, Object> response = callDeepSeekApi(prompt, effectiveModel, REPLY_MAX_TOKENS);
        AiGenerationResult parsed = parseStructuredResponse(response);
        List<String> replies = parsed.suggestions();
        if (replies.isEmpty()) throw new IllegalStateException("未获得可用回复，请重试");
        if (replies.size() > expectedCount) {
            replies = replies.subList(0, expectedCount);
        } else if (replies.size() < expectedCount) {
            log.warn("AI returned {} replies, expected {}.", replies.size(), expectedCount);
        }
        return new AiGenerationResult(parsed.insight(), replies);
    }

    @SuppressWarnings("unchecked")
    AiGenerationResult parseStructuredResponse(Map<String, Object> response) {
        SubtextInsightDTO insight = null;
        List<String> replies = new ArrayList<>();

        try {
            String content = extractContent(response);

            // 1. 优先尝试解析 v2.0 结构化对象 { insight, suggestions }
            String objJson = extractJsonObject(content);
            if (objJson != null && objJson.contains("\"suggestions\"")) {
                try {
                    Map<String, Object> root = objectMapper.readValue(objJson, Map.class);
                    Object insightObj = root.get("insight");
                    if (insightObj instanceof Map<?, ?> insightMap) {
                        String emotion = stringValue(insightMap.get("emotion"));
                        String subtext = stringValue(insightMap.get("subtext"));
                        String warning = stringValue(insightMap.get("warning"));
                        String memoryContent = cleanMemoryCandidate(stringValue(insightMap.get("memoryContent")));
                        String memoryCategory = memoryContent.isBlank()
                                ? null
                                : normalizeMemoryCategory(stringValue(insightMap.get("memoryCategory")));
                        if (!emotion.isBlank() || !subtext.isBlank() || !warning.isBlank() || !memoryContent.isBlank()) {
                            insight = SubtextInsightDTO.builder()
                                    .emotion(emotion)
                                    .subtext(subtext)
                                    .warning(warning)
                                    .memoryCategory(memoryCategory)
                                    .memoryContent(memoryContent.isBlank() ? null : memoryContent)
                                    .build();
                        }
                    }
                    Object suggestionsObj = root.get("suggestions");
                    if (suggestionsObj instanceof List<?> list) {
                        for (Object item : list) {
                            if (item instanceof Map<?, ?> map) {
                                String formatted = formatSuggestionMap(map);
                                if (formatted != null) {
                                    replies.add(formatted);
                                }
                            }
                        }
                    }
                    if (!replies.isEmpty()) {
                        return new AiGenerationResult(insight, replies);
                    }
                } catch (Exception e) {
                    log.warn("Failed to parse v2 structured JSON object, falling back to array parser: {}", e.getMessage());
                }
            }

            // 2. 回退到纯 JSON 数组解析
            List<String> jsonReplies = parseJsonSuggestions(content);
            if (!jsonReplies.isEmpty()) {
                return new AiGenerationResult(insight, jsonReplies);
            }

            // 3. 回退到文本区块解析
            for (String suggestion : splitSuggestionBlocks(content)) {
                String contentPart = extractSection(suggestion, "【回复内容】", "【推荐理由】");
                String reasonPart = extractSection(suggestion, "【推荐理由】", "【风格标签】");
                if (reasonPart == null) {
                    reasonPart = extractSection(suggestion, "【推荐理由】", null);
                }
                String stylePart = extractSection(suggestion, "【风格标签】", null);

                if (contentPart != null && !contentPart.trim().isEmpty()) {
                    String combined = contentPart.trim() + "|||REASON|||" +
                            (reasonPart != null ? reasonPart.trim() : ReplyStyleLabelParser.DEFAULT_REASON) +
                            "|||STYLE|||" +
                            (stylePart != null ? stylePart.trim() : ReplyStyleLabelParser.DEFAULT_STYLE_LABEL);
                    replies.add(combined);
                }
            }
        } catch (Exception e) {
            log.error("Failed to parse AI response", e);
            if (response.containsKey("choices")) {
                replies.add(response.toString());
            }
        }

        return new AiGenerationResult(insight, replies);
    }

    private String formatSuggestionMap(Map<?, ?> suggestion) {
        String contentPart = stringValue(suggestion.get("content"));
        if (contentPart.isBlank()) {
            return null;
        }
        String reasonPart = stringValue(suggestion.get("reason"));
        String stylePart = stringValue(suggestion.get("styleLabel"));
        return contentPart + "|||REASON|||" +
                (reasonPart.isBlank() ? ReplyStyleLabelParser.DEFAULT_REASON : reasonPart) +
                "|||STYLE|||" +
                (stylePart.isBlank() ? ReplyStyleLabelParser.DEFAULT_STYLE_LABEL : stylePart);
    }

    private String formatExcludedContents(List<String> excludeContents) {
        if (excludeContents == null || excludeContents.isEmpty()) {
            return "暂无";
        }
        StringBuilder builder = new StringBuilder();
        for (String content : excludeContents) {
            if (content != null && !content.isBlank()) {
                builder.append("- ").append(content.trim()).append('\n');
            }
        }
        return builder.length() == 0 ? "暂无" : builder.toString();
    }

    private String nullToFallback(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> callDeepSeekApi(String prompt, String requestedModel, Integer maxTokensOverride) {
        if (com.highiq.enums.AiModel.QWEN3_VL_PLUS.getId().equals(requestedModel)) return qwen.callImages(prompt,List.of());
        if (com.highiq.enums.AiModel.DOUBAO_SEED_2_PRO.getId().equals(requestedModel)) return doubao.callImages(prompt,List.of());
        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("model", requestedModel);
        requestBody.put("temperature", temperature);
        requestBody.put("max_tokens", maxTokensOverride == null ? maxTokens : maxTokensOverride);

        List<Map<String, String>> messages = new ArrayList<>();
        Map<String, String> message = new HashMap<>();
        message.put("role", "user");
        message.put("content", prompt);
        messages.add(message);
        requestBody.put("messages", messages);

        try {
            String response = webClient.post()
                    .uri(apiUrl + "/chat/completions")
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .bodyValue(requestBody)
                    .retrieve()
                    .bodyToMono(String.class)
                    .block();

            return objectMapper.readValue(response, Map.class);
        } catch (Exception e) {
            log.error("DeepSeek API call failed", e);
            throw new RuntimeException("调用 DeepSeek API 失败: " + e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    private List<String> parseJsonSuggestions(String content) {
        List<String> replies = new ArrayList<>();
        String json = extractJsonArray(content);
        if (json == null) {
            return replies;
        }

        try {
            List<Map<String, Object>> suggestions = objectMapper.readValue(json, List.class);
            for (Map<String, Object> suggestion : suggestions) {
                String formatted = formatSuggestionMap(suggestion);
                if (formatted != null) {
                    replies.add(formatted);
                }
            }
        } catch (Exception e) {
            log.warn("Failed to parse AI JSON suggestions, fallback to section parser: {}", e.getMessage());
        }
        return replies;
    }

    private String extractJsonObject(String content) {
        String trimmed = stripMarkdownFence(content);
        int start = trimmed.indexOf('{');
        int end = trimmed.lastIndexOf('}');
        if (start < 0 || end <= start) {
            return null;
        }
        return trimmed.substring(start, end + 1);
    }

    private String extractJsonArray(String content) {
        String trimmed = stripMarkdownFence(content);
        int start = trimmed.indexOf('[');
        int end = trimmed.lastIndexOf(']');
        if (start < 0 || end <= start) {
            return null;
        }
        return trimmed.substring(start, end + 1);
    }

    private String stripMarkdownFence(String content) {
        String trimmed = content == null ? "" : content.trim();
        if (trimmed.startsWith("```")) {
            trimmed = trimmed.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "").trim();
        }
        return trimmed;
    }

    private String stringValue(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }

    private List<String> splitSuggestionBlocks(String content) {
        List<String> blocks = new ArrayList<>();
        String marker = "【回复内容】";
        int firstMarkerIndex = content.indexOf(marker);
        if (firstMarkerIndex >= 0) {
            int start = firstMarkerIndex;
            while (start >= 0) {
                int next = content.indexOf(marker, start + marker.length());
                String block = next >= 0 ? content.substring(start, next) : content.substring(start);
                if (!block.isBlank()) {
                    blocks.add(block);
                }
                start = next;
            }
            return blocks;
        }

        String[] suggestions = content.split("===");
        for (String suggestion : suggestions) {
            if (!suggestion.isBlank()) {
                blocks.add(suggestion);
            }
        }
        return blocks;
    }

    @SuppressWarnings("unchecked")
    private String extractContent(Map<String, Object> response) {
        List<Map<String, Object>> choices = (List<Map<String, Object>>) response.get("choices");
        if (choices == null || choices.isEmpty()) {
            throw new IllegalArgumentException("AI 响应中没有 choices");
        }

        Map<String, Object> choice = choices.get(0);
        Map<String, Object> message = (Map<String, Object>) choice.get("message");
        if (message == null || message.get("content") == null) {
            throw new IllegalArgumentException("AI 响应中没有 message.content");
        }

        return (String) message.get("content");
    }

    private String extractSection(String text, String startTag, String endTag) {
        int startIndex = text.indexOf(startTag);
        if (startIndex == -1) return null;

        startIndex += startTag.length();

        if (endTag != null) {
            int endIndex = text.indexOf(endTag, startIndex);
            if (endIndex == -1) return null;
            return text.substring(startIndex, endIndex).trim();
        } else {
            return text.substring(startIndex).trim();
        }
    }

    private String cleanMemoryCandidate(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        if (trimmed.length() < 4) return "";
        if (trimmed.equals("无") || trimmed.equals("暂无") || trimmed.equals("无新信息")
                || trimmed.equalsIgnoreCase("none") || trimmed.equalsIgnoreCase("null")
                || trimmed.startsWith("暂无") || trimmed.startsWith("无明显")) {
            return "";
        }
        return trimmed.length() > 200 ? trimmed.substring(0, 200) : trimmed;
    }

    private String normalizeMemoryCategory(String raw) {
        if (raw == null) return "fact";
        return switch (raw.trim().toLowerCase()) {
            case "preference", "喜好偏好", "偏好" -> "preference";
            case "taboo", "雷区忌讳", "雷区", "忌讳" -> "taboo";
            case "promise", "约定待办", "约定", "待办" -> "promise";
            default -> "fact";
        };
    }
}
