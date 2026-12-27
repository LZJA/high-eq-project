package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.SubtextInsightDTO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * AI 服务类 - 调用 DeepSeek API（支持潜台词诊断、草稿润色、多轮继续聊、单条原地微调）
 */
@Slf4j
@Service
public class AiService {
    public static final int DEFAULT_REPLY_COUNT = 5;
    private static final int REPLY_MAX_TOKENS = 2600;
    private static final int ADVANCED_REPLY_MAX_TOKENS = 3200;
    private static final int PRO_REPLY_MAX_TOKENS = 3800;
    private static final int REFINE_MAX_TOKENS = 600;

    public static String resolveAnalysisTier(String requestedModel) {
        com.highiq.enums.AiModel resolved = com.highiq.enums.AiModel.fromId(requestedModel);
        if (resolved == com.highiq.enums.AiModel.DOUBAO_SEED_2_PRO) {
            return "pro";
        }
        if (resolved == com.highiq.enums.AiModel.DEEPSEEK_V4_PRO
                || resolved == com.highiq.enums.AiModel.QWEN3_VL_PLUS) {
            return "advanced";
        }
        return "basic";
    }

    private int maxTokensForTier(String analysisTier) {
        if ("pro".equals(analysisTier)) return PRO_REPLY_MAX_TOKENS;
        if ("advanced".equals(analysisTier)) return ADVANCED_REPLY_MAX_TOKENS;
        return REPLY_MAX_TOKENS;
    }

    private String tierInsightRequirements(String analysisTier) {
        if ("pro".equals(analysisTier)) {
            return "   - 【PRO 专家军师专属字段（务必深入犀利、拒绝空泛套话）】：\n" +
                    "     * powerDynamic：20-52字「局势与博弈拆解」，点破对方真实筹码、当前谁在主导节奏、以及怎么回能不掉价或拉近距离\n" +
                    "     * strategySteps：严格 3 条字符串的 JSON 数组（每条 14-34 字），依次以「看破意图：」「定出招：」「压像真人：」开头，给出军师 3 步推演\n" +
                    "     * timingAdvice：14-35字具体发送时机与节奏建议（如「建议隔 3-5 分钟再回，别秒回显太急，发完别再补解释」）\n" +
                    "     * topPickIndex：整数 0-4，指出 5 条中最稳妥、最推荐先发的那一条下标\n" +
                    "     * topPickReason：14-34字说明为什么这一条是本轮最稳首选\n" +
                    "     * nextMoveIfCold：22-65字「下一步预演（若对方冷淡/施压/反问）」，直接给出下一句能发的高情商接话\n" +
                    "     * nextMoveIfWarm：22-65字「下一步预演（若对方松口/顺着聊）」，直接给出顺势推进关系的下一句接话\n";
        }
        if ("advanced".equals(analysisTier)) {
            return "   - 【高级诊断专属字段（务必给出具体可落地的操作建议）】：\n" +
                    "     * timingAdvice：14-35字具体发送时机与节奏建议（如「隔 3-5 分钟再回更从容，发完别急着二次解释」）\n" +
                    "     * topPickIndex：整数 0-4，指出 5 条中最稳妥、最推荐先发的那一条下标\n" +
                    "     * topPickReason：14-32字说明为什么这一条最稳妥\n" +
                    "     * nextMoveIfCold：22-60字「兜底预案（若对方冷淡/追问/反驳）」，直接给出下一句能发的高情商接话\n";
        }
        return "";
    }

    private String insightJsonTemplate(String analysisTier) {
        if ("pro".equals(analysisTier)) {
            return "{\"emotion\":\"\",\"subtext\":\"\",\"warning\":\"\",\"powerDynamic\":\"\",\"strategySteps\":[\"看破意图：\",\"定出招：\",\"压像真人：\"],\"timingAdvice\":\"\",\"topPickIndex\":0,\"topPickReason\":\"\",\"nextMoveIfCold\":\"\",\"nextMoveIfWarm\":\"\",\"memoryCategory\":\"\",\"memoryContent\":\"\"}";
        }
        if ("advanced".equals(analysisTier)) {
            return "{\"emotion\":\"\",\"subtext\":\"\",\"warning\":\"\",\"timingAdvice\":\"\",\"topPickIndex\":0,\"topPickReason\":\"\",\"nextMoveIfCold\":\"\",\"memoryCategory\":\"\",\"memoryContent\":\"\"}";
        }
        return "{\"emotion\":\"\",\"subtext\":\"\",\"warning\":\"\",\"memoryCategory\":\"\",\"memoryContent\":\"\"}";
    }

    private static final String HUMAN_WECHAT_WRITING_RULES =
            "# 真实微信聊天去 AI 味规范（最高优先级）\n" +
            "- 必须像真人在手机微信里随手打出来的字，严禁客服腔、说教腔、心理咨询师腔、鸡汤升华与翻译腔。\n" +
            "- 严禁出现：“收到，感谢理解”“我能理解你的感受”“给你带来不便”“如果你愿意的话可以随时告诉我”“既……又……”“不仅……而且……”以及破折号“——”和排比句。\n" +
            "- 标点与口吻：亲密/朋友/平级日常聊天，句尾尽量不加书面句号“。”（用自然停顿、逗号或问号即可），不复述对方原话凑字数，不替对方贴情绪标签（少说“你是不是委屈/失落了”），不强行堆砌“呀/啦/呢/哦”或 emoji；仅职场正式/长辈沟通保留克制标点。\n" +
            "- 长度呼应：对方只发了很短的词（如“好”“嗯”“行”“没事”）时，绝不写小作文，整体更克制简短。\n" +
            "- 5 条候选必须在内部拉开篇幅与节奏梯度（均直接可复制发送）：\n" +
            "  * 第 1 条：最贴合用户意图的自然口语（15-35 字），稳妥顺口；\n" +
            "  * 第 2 条：极简短句（6-18 字），越短越像真人，不显得刻意或讨好；\n" +
            "  * 第 3 条：两句连发节奏（用 1 个换行符 \\n 拆成两句短消息，总计 16-42 字，如第一行轻接态度、第二行抛动作或话题）；\n" +
            "  * 第 4 条：轻松松弛 / 轻幽默或恰当留白（14-36 字），化解紧绷但不油腻；\n" +
            "  * 第 5 条：更有温度或更有边界的完整表达（32-65 字），适合需要认真交代或讲清立场的场合。\n" +
            "- 每条 styleLabel 为 2-6 个中文字、5 条互不重复，必须紧扣当前聊天语境提炼「具体情绪或沟通策略」（如“稳住期待”“温柔接住”“轻松逗乐”“干脆利落”“温和立边界”“顺台阶翻篇”），严禁照抄上面的结构说明词（绝对不要出现“主推自然”“极简秒回”“极简短句”“分段连发”“完整表达”等固定模板词）。\n" +
            "- 每条 reason（12-28 字）写成具体的「发完效果预判」：直接告诉用户发出去后对方大概率会怎么反应、适合什么心态（如“极简不显讨好，对方大概率顺着接话”“先给台阶再转话题，能自然把冷场翻篇”），不要写空泛夸奖。\n";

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
            String analysisTier = resolveAnalysisTier(requestedModel);
            String prompt = buildReplyWithInsightPrompt(chatContent, roleBackground, userIntent, talkTypeContext, DEFAULT_REPLY_COUNT, analysisTier);
            return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT);
        } catch (Exception e) {
            log.error("Failed to generate replies with insight", e);
            throw new RuntimeException("AI 服务调用失败: " + e.getMessage());
        }
    }

    public AiGenerationResult generateRepliesWithInsightStream(
            String chatContent,
            String roleBackground,
            String userIntent,
            String talkTypeContext,
            String requestedModel,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        try {
            String analysisTier = resolveAnalysisTier(requestedModel);
            String prompt = buildReplyWithInsightPrompt(chatContent, roleBackground, userIntent, talkTypeContext, DEFAULT_REPLY_COUNT, analysisTier);
            return callAndParseStructuredStream(prompt, requestedModel, DEFAULT_REPLY_COUNT, onInsight, onSuggestion);
        } catch (Exception e) {
            log.error("Failed to stream replies with insight", e);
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
            String analysisTier = resolveAnalysisTier(requestedModel);
            String prompt = buildRewritePrompt(draftReply, chatContent, roleBackground, rewriteGoals, talkTypeContext, DEFAULT_REPLY_COUNT, analysisTier);
            return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT);
        } catch (Exception e) {
            log.error("Failed to rewrite draft replies", e);
            throw new RuntimeException("草稿润色失败: " + e.getMessage());
        }
    }

    public AiGenerationResult generateRewriteRepliesStream(
            String draftReply,
            String chatContent,
            String roleBackground,
            List<String> rewriteGoals,
            String talkTypeContext,
            String requestedModel,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        try {
            String analysisTier = resolveAnalysisTier(requestedModel);
            String prompt = buildRewritePrompt(draftReply, chatContent, roleBackground, rewriteGoals, talkTypeContext, DEFAULT_REPLY_COUNT, analysisTier);
            return callAndParseStructuredStream(prompt, requestedModel, DEFAULT_REPLY_COUNT, onInsight, onSuggestion);
        } catch (Exception e) {
            log.error("Failed to stream rewrite draft replies", e);
            throw new RuntimeException("草稿润色失败: " + e.getMessage());
        }
    }

    public List<String> generateRegeneratedReplies(String chatContent, String roleBackground, String userIntent,
                                                   String requestedModel, List<String> excludeContents) {
        String analysisTier = resolveAnalysisTier(requestedModel);
        String prompt = buildReplyWithInsightPrompt(chatContent, roleBackground, userIntent, null, DEFAULT_REPLY_COUNT, analysisTier) +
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
            String analysisTier = resolveAnalysisTier(requestedModel);
            String prompt = "rewrite".equalsIgnoreCase(mode) && draftReply != null && !draftReply.isBlank()
                    ? buildContinueRewritePrompt(roleBackground, sessionSummary, recentMessages, opponentMessage,
                    draftReply, rewriteGoals, userIntent, talkTypeContext, excludeContents, analysisTier)
                    : buildContinueChatPrompt(roleBackground, initialChatContent, initialUserIntent,
                    sessionSummary, recentMessages, opponentMessage, userIntent, talkTypeContext, excludeContents, analysisTier);
            return callAndParseStructured(prompt, requestedModel, DEFAULT_REPLY_COUNT);
        } catch (Exception e) {
            log.error("Failed to generate continue chat replies", e);
            throw new RuntimeException("AI 服务调用失败: " + e.getMessage());
        }
    }

    public AiGenerationResult generateContinueChatWithInsightStream(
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
            List<String> excludeContents,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        try {
            String analysisTier = resolveAnalysisTier(requestedModel);
            String prompt = "rewrite".equalsIgnoreCase(mode) && draftReply != null && !draftReply.isBlank()
                    ? buildContinueRewritePrompt(roleBackground, sessionSummary, recentMessages, opponentMessage,
                    draftReply, rewriteGoals, userIntent, talkTypeContext, excludeContents, analysisTier)
                    : buildContinueChatPrompt(roleBackground, initialChatContent, initialUserIntent,
                    sessionSummary, recentMessages, opponentMessage, userIntent, talkTypeContext, excludeContents, analysisTier);
            return callAndParseStructuredStream(prompt, requestedModel, DEFAULT_REPLY_COUNT, onInsight, onSuggestion);
        } catch (Exception e) {
            log.error("Failed to stream continue chat replies", e);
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
                "你是一位高情商微信沟通顾问。请根据用户的微调要求，原地改写下面这条回复。\n" +
                "必须像真人在微信里随手打出的话：去 AI 味、去书面句号和客服腔、严禁破折号和鸡汤说教；如需极简可直接 6-18 字，如需分段连发可用 1 个 \\n 换行。\n\n" +
                "# 上下文\n" +
                "- 对方关系：%s\n" +
                "- 对方说的话：%s\n" +
                "- 当前原回复：%s\n" +
                "- 微调方向：%s\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或额外文字：\n" +
                "{\"styleLabel\":\"2-6字新风格标签\",\"content\":\"改写后的自然微信回复(6-75字)\",\"reason\":\"12-28字发完效果预判（说明发出去对方大概率怎么反应）\"}",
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
            int replyCount,
            String analysisTier) {
        String resolvedIntent = nullToFallback(userIntent, "用户未指定具体意图，请结合对方消息和关系自动给出 5 种最自然得体的高情商应对策略");
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n请在保留用户表达底色的同时，至少有 1~2 条专门帮用户补足其沟通盲区。\n"
                : "";
        String roleIntro = "pro".equals(analysisTier)
                ? "你是一位顶级高情商私人沟通军师，不仅能一眼看穿对方潜台词、局势筹码与主动权归属，还能提前预判对方的下一步反应，写出真正像本人在微信里随手发出的高水准回复。"
                : "你是一位极懂人情世故的高情商回复顾问，擅长先一眼看穿对方潜台词与情绪，再写出像真人随手发出的微信/私聊回复。";

        return String.format(
                "# 角色设定\n" +
                "%s\n\n" +
                "# 场景信息\n" +
                "- 对方信息：%s\n" +
                "- 对方消息：\"%s\"\n" +
                "- 用户的真实意图：%s\n" +
                "%s\n" +
                HUMAN_WECHAT_WRITING_RULES + "\n" +
                "# 输出要求\n" +
                "1. 先给出精炼的潜台词诊断 insight：\n" +
                "   - emotion：4-10字概括对方当下情绪状态（如“略带委屈与试探”“焦虑催进度”）\n" +
                "   - subtext：15-40字直白点破对方没直说的真实诉求或心理\n" +
                "   - warning：12-32字一句具体避坑提醒（不要怎么回）\n" +
                "%s" +
                "   - memoryCategory / memoryContent（可选）：仅当本轮聊天透露了值得长期记住的新信息（且不在已有记忆中）时填写，分类限定为 preference(喜好偏好)/taboo(雷区忌讳)/promise(约定待办)/fact(重要事实)，内容 12-55 字客观陈述；普通寒暄或无新信息时均留空 \"\"\n" +
                "2. 再严格生成 %d 条风格与篇幅梯度迥异的回复建议 suggestions（数量必须严格等于 %d 条，严格遵守上述去 AI 味与节奏规范）。\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或任何额外文字：\n" +
                "{\n" +
                "  \"insight\": %s,\n" +
                "  \"suggestions\": [\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"}\n" +
                "  ]\n" +
                "}",
                roleIntro,
                nullToFallback(roleBackground, "日常聊天对象"),
                nullToFallback(chatContent, "（见聊天上下文）"),
                resolvedIntent,
                talkTypeSection,
                tierInsightRequirements(analysisTier),
                replyCount,
                replyCount,
                insightJsonTemplate(analysisTier)
        );
    }

    private String buildRewritePrompt(
            String draftReply,
            String chatContent,
            String roleBackground,
            List<String> rewriteGoals,
            String talkTypeContext,
            int replyCount,
            String analysisTier) {
        String goals = (rewriteGoals == null || rewriteGoals.isEmpty())
                ? "保留原意，但改得更自然、得体、有分寸"
                : String.join("、", rewriteGoals);
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n"
                : "";

        return String.format(
                "# 角色设定\n" +
                "你是一位高情商微信润色顾问。用户已经写好了一句草稿，但担心说重了、太卑微或不够自然，请你帮 TA 润色改写。\n" +
                "必须守住用户核心立场，改写成真正像本人在微信里随手发出的自然口语。\n\n" +
                "# 润色信息\n" +
                "- 对方关系：%s\n" +
                "- 对方之前说的话（参考）：%s\n" +
                "- 用户原本想发的草稿：\"%s\"\n" +
                "- 期望改写方向：%s\n" +
                "%s\n" +
                HUMAN_WECHAT_WRITING_RULES + "\n" +
                "# 输出要求\n" +
                "1. 先给出对用户原草稿的简短诊断 insight：\n" +
                "   - emotion：4-10字概括原草稿容易传达出的语气风险（如“略显生硬对抗”“过于委屈退让”）\n" +
                "   - subtext：15-40字提炼用户真正想守住的核心立场\n" +
                "   - warning：12-32字提醒原句里容易引发误解的表达点\n" +
                "%s" +
                "   - memoryCategory / memoryContent（可选）：仅当对话中出现值得长期记住的新偏好/雷区/约定/事实时填写（分类 preference/taboo/promise/fact，12-55字），无新信息留空 \"\"\n" +
                "2. 再严格生成 %d 条不同分寸与篇幅梯度的润色版本 suggestions（数量必须等于 %d，严格遵守上述去 AI 味、短句/分段梯度与发完效果预判规范）。\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或任何额外文字：\n" +
                "{\n" +
                "  \"insight\": %s,\n" +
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
                tierInsightRequirements(analysisTier),
                replyCount,
                replyCount,
                insightJsonTemplate(analysisTier)
        );
    }

    private String buildContinueChatPrompt(String roleBackground, String initialChatContent, String initialUserIntent,
                                           String sessionSummary, List<String> recentMessages, String opponentMessage,
                                           String userIntent, String talkTypeContext, List<String> excludeContents,
                                           String analysisTier) {
        String talkTypeSection = (talkTypeContext != null && !talkTypeContext.isBlank())
                ? "\n# 用户的表达偏好与已确认的关系信息（仅供参考，第一条给出最贴近意图的回复，勿泄露背景资料）\n" + talkTypeContext + "\n"
                : "";
        String roleIntro = "pro".equals(analysisTier)
                ? "你是一位顶级高情商私人沟通军师。请结合已发生的真实对话脉络，精准拆解对方最新消息背后的情绪转折、局势筹码与主动权变化，给出军师推演和下一步预案，再生成 5 条像真人随手发出的微信/私聊回复。"
                : "你是一位极懂人情世故的高情商回复顾问。请结合已发生的真实对话脉络，先判断对方最新这句话背后的情绪、潜台词以及多轮对话中的情绪转折点，再生成 5 条像真人随手发出的微信/私聊回复。";

        return String.format(
                "# 角色设定\n" +
                "%s\n\n" +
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
                HUMAN_WECHAT_WRITING_RULES + "\n" +
                "# 输出要求\n" +
                "1. insight：emotion(4-10字对方当下情绪)、subtext(15-40字对方最新潜台词；若上文对话出现明显降温/赌气/敷衍等情绪转折，直接点出转折原因)、warning(12-32字避坑提醒)；若本轮出现值得长期记住且未记录的新偏好/雷区/约定/事实，补充 memoryCategory(preference/taboo/promise/fact) 与 memoryContent(12-55字)，否则留空 \"\"。\n" +
                "%s" +
                "2. suggestions：严格 5 条，优先紧扣对方最新消息推进对话，绝不重复用户刚才已经发过的话、不推翻已发送内容；严格遵守上述去 AI 味、篇幅梯度与发完效果预判规范。\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 或额外文字：\n" +
                "{\n" +
                "  \"insight\": %s,\n" +
                "  \"suggestions\": [\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"},\n" +
                "    {\"styleLabel\":\"\",\"content\":\"\",\"reason\":\"\"}\n" +
                "  ]\n" +
                "}\n",
                roleIntro,
                nullToFallback(roleBackground, "未提供"),
                nullToFallback(initialChatContent, "未提供"),
                nullToFallback(initialUserIntent, "未提供"),
                talkTypeSection,
                nullToFallback(sessionSummary, "暂无"),
                recentMessages == null || recentMessages.isEmpty() ? "暂无" : String.join("\n", recentMessages),
                nullToFallback(opponentMessage, ""),
                nullToFallback(userIntent, "未补充，以自然高情商回应对方最新消息为准"),
                formatExcludedContents(excludeContents),
                tierInsightRequirements(analysisTier),
                insightJsonTemplate(analysisTier)
        );
    }

    private String buildContinueRewritePrompt(String roleBackground, String sessionSummary, List<String> recentMessages,
                                              String opponentMessage, String draftReply, List<String> rewriteGoals,
                                              String userIntent, String talkTypeContext, List<String> excludeContents,
                                              String analysisTier) {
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
                "你是一位高情商微信润色顾问。请结合前面聊天上下文，把用户准备发出的草稿润色成 5 条更自然、像本人随手发出的微信/私聊消息。\n\n" +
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
                HUMAN_WECHAT_WRITING_RULES + "\n" +
                "# 输出要求\n" +
                "1. insight：emotion(原草稿语气风险 4-10字)、subtext(需保留的核心立场 15-40字)、warning(容易误解的点 12-32字)、memoryCategory/memoryContent(可选新关系记忆或空)。\n" +
                "%s" +
                "2. suggestions：严格 5 条不同分寸与篇幅梯度的润色版本。\n\n" +
                "# 输出格式\n" +
                "只输出一个 JSON 对象，不要输出 Markdown 或额外文字：\n" +
                "{\n" +
                "  \"insight\": %s,\n" +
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
                formatExcludedContents(excludeContents),
                tierInsightRequirements(analysisTier),
                insightJsonTemplate(analysisTier)
        );
    }

    private AiGenerationResult callAndParseStructured(String prompt, String requestedModel, int expectedCount) {
        String effectiveModel = (requestedModel == null || requestedModel.isBlank()) ? model : requestedModel;
        String analysisTier = resolveAnalysisTier(effectiveModel);
        Map<String, Object> response = callDeepSeekApi(prompt, effectiveModel, maxTokensForTier(analysisTier));
        AiGenerationResult parsed = parseStructuredResponse(response, analysisTier);
        List<String> replies = parsed.suggestions();
        if (replies.isEmpty()) throw new IllegalStateException("未获得可用回复，请重试");
        if (replies.size() > expectedCount) {
            replies = replies.subList(0, expectedCount);
        } else if (replies.size() < expectedCount) {
            log.warn("AI returned {} replies, expected {}.", replies.size(), expectedCount);
        }
        return new AiGenerationResult(parsed.insight(), replies);
    }

    AiGenerationResult parseStructuredResponse(Map<String, Object> response) {
        return parseStructuredResponse(response, "basic");
    }

    @SuppressWarnings("unchecked")
    AiGenerationResult parseStructuredResponse(Map<String, Object> response, String analysisTier) {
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
                        String powerDynamic = stringValue(insightMap.get("powerDynamic"));
                        String timingAdvice = stringValue(insightMap.get("timingAdvice"));
                        Integer topPickIndex = parseTopPickIndex(insightMap.get("topPickIndex"));
                        String topPickReason = stringValue(insightMap.get("topPickReason"));
                        List<String> strategySteps = parseStringList(insightMap.get("strategySteps"));
                        String nextMoveIfCold = stringValue(insightMap.get("nextMoveIfCold"));
                        String nextMoveIfWarm = stringValue(insightMap.get("nextMoveIfWarm"));

                        if (!emotion.isBlank() || !subtext.isBlank() || !warning.isBlank()
                                || !memoryContent.isBlank() || !powerDynamic.isBlank()) {
                            insight = SubtextInsightDTO.builder()
                                    .analysisTier(analysisTier)
                                    .emotion(emotion)
                                    .subtext(subtext)
                                    .warning(warning)
                                    .memoryCategory(memoryCategory)
                                    .memoryContent(memoryContent.isBlank() ? null : memoryContent)
                                    .powerDynamic(powerDynamic.isBlank() ? null : powerDynamic)
                                    .timingAdvice(timingAdvice.isBlank() ? null : timingAdvice)
                                    .topPickIndex(topPickIndex)
                                    .topPickReason(topPickReason.isBlank() ? null : topPickReason)
                                    .strategySteps(strategySteps.isEmpty() ? null : strategySteps)
                                    .nextMoveIfCold(nextMoveIfCold.isBlank() ? null : nextMoveIfCold)
                                    .nextMoveIfWarm(nextMoveIfWarm.isBlank() ? null : nextMoveIfWarm)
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

    private AiGenerationResult callAndParseStructuredStream(
            String prompt,
            String requestedModel,
            int expectedCount,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        String resolvedModel = requestedModel == null || requestedModel.isBlank() ? model : requestedModel;
        String analysisTier = resolveAnalysisTier(resolvedModel);
        int tierMaxTokens = maxTokensForTier(analysisTier);
        IncrementalReplyStreamParser parser = new IncrementalReplyStreamParser(objectMapper, analysisTier, onInsight, onSuggestion);

        try {
            if (com.highiq.enums.AiModel.QWEN3_VL_PLUS.getId().equals(resolvedModel)) {
                qwen.streamText(prompt, tierMaxTokens, parser::append);
            } else if (com.highiq.enums.AiModel.DOUBAO_SEED_2_PRO.getId().equals(resolvedModel)) {
                doubao.streamText(prompt, tierMaxTokens, parser::append);
            } else {
                streamDeepSeekApi(prompt, resolvedModel, tierMaxTokens, parser::append);
            }

            String fullContent = parser.getFullText();
            if (fullContent != null && !fullContent.isBlank()) {
                Map<String, Object> synthetic = Map.of(
                        "choices", List.of(Map.of("message", Map.of("content", fullContent)))
                );
                AiGenerationResult parsed = parseStructuredResponse(synthetic, analysisTier);
                List<String> replies = new ArrayList<>(parsed.suggestions());
                if (!replies.isEmpty()) {
                    if (replies.size() > expectedCount) {
                        replies = replies.subList(0, expectedCount);
                    } else if (replies.size() < expectedCount) {
                        log.warn("Streamed AI ({}) returned {} replies, expected {}.", resolvedModel, replies.size(), expectedCount);
                    }
                    return new AiGenerationResult(parsed.insight(), replies);
                }
            }
            log.warn("Streamed AI ({}) returned empty or unparseable output, falling back to non-streaming call", resolvedModel);
        } catch (Exception e) {
            log.warn("Streamed AI ({}) failed ({}), falling back to non-streaming call", resolvedModel, e.getMessage());
        }

        // 后端兜底：任一模型上游流式失败或解析为空时，自动无缝回退到传统同步调用，不重复扣点
        AiGenerationResult fallbackResult = callAndParseStructured(prompt, resolvedModel, expectedCount);
        if (fallbackResult.insight() != null && onInsight != null) {
            onInsight.accept(fallbackResult.insight());
        }
        return fallbackResult;
    }

    @SuppressWarnings("unchecked")
    private void streamDeepSeekApi(String prompt, String requestedModel, Integer maxTokensOverride, Consumer<String> onDelta) {
        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("model", requestedModel);
        requestBody.put("temperature", temperature);
        requestBody.put("max_tokens", maxTokensOverride == null ? maxTokens : maxTokensOverride);
        requestBody.put("thinking", Map.of("type", "disabled"));
        requestBody.put("stream", true);

        List<Map<String, String>> messages = new ArrayList<>();
        Map<String, String> message = new HashMap<>();
        message.put("role", "user");
        message.put("content", prompt);
        messages.add(message);
        requestBody.put("messages", messages);

        try {
            ParameterizedTypeReference<ServerSentEvent<String>> sseType = new ParameterizedTypeReference<>() {};
            webClient.post()
                    .uri(apiUrl + "/chat/completions")
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .accept(MediaType.TEXT_EVENT_STREAM)
                    .bodyValue(requestBody)
                    .retrieve()
                    .bodyToFlux(sseType)
                    .doOnNext(event -> {
                        String data = event.data();
                        if (data == null || data.isBlank() || "[DONE]".equals(data.trim())) return;
                        try {
                            Map<String, Object> payload = objectMapper.readValue(data.trim(), Map.class);
                            Object choicesObj = payload.get("choices");
                            if (choicesObj instanceof List<?> choices && !choices.isEmpty()) {
                                Object first = choices.get(0);
                                if (first instanceof Map<?, ?> choiceMap) {
                                    Object deltaObj = choiceMap.get("delta");
                                    if (deltaObj instanceof Map<?, ?> deltaMap) {
                                        Object deltaContent = deltaMap.get("content");
                                        if (deltaContent instanceof String s && !s.isEmpty()) {
                                            onDelta.accept(s);
                                        }
                                    }
                                }
                            }
                        } catch (Exception ignored) {
                            // Ignore heartbeat/comment events
                        }
                    })
                    .blockLast();
        } catch (Exception e) {
            log.error("DeepSeek streaming API call failed", e);
            throw new RuntimeException("调用 DeepSeek 流式 API 失败: " + e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> callDeepSeekApi(String prompt, String requestedModel, Integer maxTokensOverride) {
        if (com.highiq.enums.AiModel.QWEN3_VL_PLUS.getId().equals(requestedModel)) return qwen.callImages(prompt,List.of());
        if (com.highiq.enums.AiModel.DOUBAO_SEED_2_PRO.getId().equals(requestedModel)) return doubao.callImages(prompt,List.of());
        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("model", requestedModel);
        requestBody.put("temperature", temperature);
        requestBody.put("max_tokens", maxTokensOverride == null ? maxTokens : maxTokensOverride);
        requestBody.put("thinking", Map.of("type", "disabled"));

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

    private Integer parseTopPickIndex(Object value) {
        if (value == null) return null;
        try {
            int parsed = value instanceof Number n ? n.intValue() : Integer.parseInt(String.valueOf(value).trim());
            return (parsed >= 0 && parsed <= 4) ? parsed : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private List<String> parseStringList(Object value) {
        List<String> result = new ArrayList<>();
        if (value instanceof List<?> list) {
            for (Object item : list) {
                String text = stringValue(item);
                if (!text.isBlank()) {
                    result.add(text);
                }
            }
        }
        return result;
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
