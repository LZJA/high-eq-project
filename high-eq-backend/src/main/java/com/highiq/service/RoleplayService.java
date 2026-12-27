package com.highiq.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.entity.PersonProfile;
import com.highiq.entity.User;
import com.highiq.enums.AiModel;
import com.highiq.enums.SubscriptionTier;
import com.highiq.mapper.PersonProfileMapper;
import com.highiq.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * PRO 专属「重要谈判 / 难聊场景」模拟对练服务：
 * AI 扮演高压对象（不爽的领导、挑剔的客户、敏感的伴侣等）真实演练 3-5 轮，
 * 过程中给出实时教练小抄与情绪张力条，结束后生成可分享的《情商实战复盘报告》。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RoleplayService {

    private static final int DEFAULT_MAX_TURNS = 5;
    private static final String ROLEPLAY_MODEL = AiModel.DEEPSEEK_V4_PRO.getId();
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final JdbcTemplate jdbc;
    private final UserMapper userMapper;
    private final PersonProfileMapper profileMapper;
    private final QuotaService quotaService;
    private final CopilotTools copilotTools;
    private final AiService aiService;
    private final ObjectMapper objectMapper;

    public record ScenarioPreset(
            String id,
            String badge,
            String title,
            String opponentRole,
            String opponentPersona,
            String userGoal,
            String difficulty,
            String openingHint
    ) {}

    public record StartRequest(
            String scenarioTitle,
            String opponentRole,
            String opponentPersona,
            String userGoal,
            String difficulty,
            String personProfileId,
            Integer maxTurns
    ) {}

    public record TurnMessage(
            String role,        // opponent | user
            String content,
            String mood,
            Integer tension,    // 1-100
            String coachTip,
            String suggestedAngle,
            String createdAt
    ) {}

    public record HighlightMove(String quote, String why, String betterVersion) {}

    public record CoachHintOption(String label, String content, String tip) {}

    public record RoleplayReview(
            int score,
            String grade,
            String headline,
            String summary,
            HighlightMove bestMove,
            HighlightMove riskyMove,
            List<String> keyTakeaways
    ) {}

    public List<ScenarioPreset> getPresets() {
        return List.of(
                new ScenarioPreset(
                        "raise",
                        "职场博弈",
                        "找领导谈涨薪 / 升职",
                        "精明且预算吃紧的直属领导",
                        "看重产出与ROI，习惯先画大饼、提今年大环境不好来压价，但认可真正有不可替代性的核心骨干",
                        "不卑不亢讲清业绩价值，争取明确的调薪窗口或具体晋升标准",
                        "hard",
                        "领导刚听完你的年度总结，轻描淡写地说今年团队预算很紧"
                ),
                new ScenarioPreset(
                        "delay",
                        "职场救火",
                        "向领导汇报项目延期",
                        "节奏紧凑、最近被上层施压的项目总监",
                        "讨厌临近死线才爆雷和找借口甩锅，更看重担当、替代方案和新的确定性节点",
                        "第一时间坦诚延期原因，稳住领导情绪并拿下新排期认可",
                        "hard",
                        "距离原定上线只剩 2 天，核心接口因为联调问题需要推迟 3 天"
                ),
                new ScenarioPreset(
                        "client-scope",
                        "客户谈判",
                        "拒绝客户免费加需求",
                        "强势且喜欢顺手提额外要求的甲方负责人",
                        "习惯用“这点小改动很快吧”“以后还有合作”施压白嫖，但也在意交付质量与上线节奏",
                        "保住合作关系的同时守住边界，把额外需求转为二期排期或增项报价",
                        "normal",
                        "客户在群里和私聊同时找你，要求免费顺手加一个全新报表模块"
                ),
                new ScenarioPreset(
                        "partner-conflict",
                        "亲密关系",
                        "和伴侣冷静化解冷战矛盾",
                        "心里委屈但嘴硬说「没事」的伴侣",
                        "其实在意你的态度和是否真的懂 TA 的感受，最反感讲大道理、敷衍认错或逃避话题",
                        "先接住对方真实委屈，既表达爱意又把自己的真实难处温和讲清楚",
                        "normal",
                        "因为你临时爽约，伴侣回了一句「不用解释了，你忙你的吧」"
                ),
                new ScenarioPreset(
                        "boundary-loan",
                        "人情边界",
                        "婉拒亲戚 / 朋友借钱或越界请求",
                        "爱打感情牌、觉得你混得不错的熟人",
                        "擅长用“咱们什么关系”“周转几天就还”道德绑架，容易把拒绝上升到不讲情面",
                        "坚决守住钱包与底线，同时不撕破脸、尽量体面收场",
                        "normal",
                        "很久不联系的表哥突然私聊铺垫了两句，开口想借 2 万周转"
                ),
                new ScenarioPreset(
                        "crush-advance",
                        "关系升温",
                        "暧昧期试探推进约会",
                        "有好感但偏慢热、容易害羞退缩的暧昧对象",
                        "喜欢松弛幽默、不给压力的聊天氛围，一旦觉得对方太急切或套路就会下意识回避",
                        "自然拉近距离，发出低压力的周末邀约并试探对方心意",
                        "normal",
                        "你们连续聊了一周，对方刚发来一张下班路上拍的晚霞照片"
                )
        );
    }

    public RoleplayReview getSampleReview() {
        return new RoleplayReview(
                88,
                "A",
                "稳住了底线，没被对方的「大环境不好」带偏节奏",
                "你在面对领导压缩预算时没有陷入情绪化自证，而是迅速用可量化结果把话题拉回价值交换，同时给出了分阶段考核的台阶，让对方更容易点头。",
                new HighlightMove(
                        "我理解今年整体预算紧，所以没打算只靠资历聊；过去两季度核心转化提升了 28%，如果这个季度能再稳住新项目，我想对齐下 6 月调薪的明确标准。",
                        "先共情对方难处解除防备，再用数据立住筹码，最后把抽象诉求落成具体时间点。",
                        null
                ),
                new HighlightMove(
                        "反正我最近加班这么多，您看着给点就行。",
                        "把主动权完全交出去，且容易显得像情绪抱怨而非职业谈判。",
                        "最近这波冲刺确实投入很大，我也希望后续能把精力更聚焦在高产出板块，咱们一起看看回报怎么匹配更合理。"
                ),
                List.of(
                        "谈核心诉求前先替对方说一句顾虑，能立刻降低 50% 的防御心",
                        "拒绝「看着给 / 随便吧」这类模糊表态，给出清晰选项或时间节点",
                        "对方施压时停顿一拍，复述事实而非反驳态度，掌控力会强很多"
                )
        );
    }

    public List<Map<String, Object>> listSessions(String userId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, person_profile_id AS personProfileId, scenario_title AS scenarioTitle, " +
                "opponent_role AS opponentRole, difficulty, turn_count AS turnCount, max_turns AS maxTurns, " +
                "status, review_json AS reviewJson, create_time AS createTime, update_time AS updateTime " +
                "FROM roleplay_session WHERE user_id=? ORDER BY update_time DESC LIMIT 30",
                userId
        );
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.get("id"));
            item.put("personProfileId", row.get("personProfileId"));
            item.put("scenarioTitle", row.get("scenarioTitle"));
            item.put("opponentRole", row.get("opponentRole"));
            item.put("difficulty", row.get("difficulty"));
            item.put("turnCount", row.get("turnCount"));
            item.put("maxTurns", row.get("maxTurns"));
            item.put("status", row.get("status"));
            item.put("createTime", formatDateTime(row.get("createTime")));
            item.put("updateTime", formatDateTime(row.get("updateTime")));
            RoleplayReview review = parseReview(row.get("reviewJson") == null ? null : row.get("reviewJson").toString());
            if (review != null) {
                item.put("score", review.score());
                item.put("grade", review.grade());
                item.put("headline", review.headline());
            }
            result.add(item);
        }
        return result;
    }

    public Map<String, Object> getSession(String userId, String sessionId) {
        Map<String, Object> row = requireSessionRow(userId, sessionId);
        return toSessionDetail(row);
    }

    @Transactional
    public Map<String, Object> startSession(String userId, StartRequest req) {
        requireProTier(userId);
        if (req == null || isBlank(req.scenarioTitle()) || isBlank(req.opponentRole()) || isBlank(req.userGoal())) {
            throw new IllegalArgumentException("请填写完整的对练场景、对手角色与你的目标");
        }

        String scenarioTitle = trimMax(req.scenarioTitle(), 100);
        String opponentRole = trimMax(req.opponentRole(), 80);
        String difficulty = "hard".equalsIgnoreCase(req.difficulty()) ? "hard" : "normal";
        String userGoal = trimMax(req.userGoal(), 220);
        int maxTurns = req.maxTurns() == null ? DEFAULT_MAX_TURNS : Math.max(3, Math.min(6, req.maxTurns()));

        StringBuilder personaBuilder = new StringBuilder();
        if (!isBlank(req.opponentPersona())) {
            personaBuilder.append(req.opponentPersona().trim());
        }

        String profileId = trimMax(req.personProfileId(), 36);
        if (profileId != null) {
            PersonProfile profile = profileMapper.selectById(profileId);
            if (profile != null && userId.equals(profile.getUserId()) && !Integer.valueOf(0).equals(profile.getStatus())) {
                if (!personaBuilder.isEmpty()) personaBuilder.append("；");
                personaBuilder.append("真实人物档案参考：").append(profile.getName());
                if (!isBlank(profile.getRelationship())) personaBuilder.append("（").append(profile.getRelationship()).append("）");
                if (!isBlank(profile.getPersonality())) personaBuilder.append("，性格：").append(profile.getPersonality());
                List<Map<String, Object>> mems = copilotTools.memories(userId, profileId);
                if (mems != null && !mems.isEmpty()) {
                    personaBuilder.append("；雷区与特点：");
                    int cnt = 0;
                    for (Map<String, Object> m : mems) {
                        if ("done".equals(String.valueOf(m.get("status")))) continue;
                        if (cnt > 0) personaBuilder.append(" / ");
                        personaBuilder.append(m.get("content"));
                        if (++cnt >= 4) break;
                    }
                }
            } else {
                profileId = null;
            }
        }
        String opponentPersona = trimMax(personaBuilder.toString(), 600);
        if (opponentPersona == null) {
            opponentPersona = "真实自然、有自己的立场与情绪顾虑";
        }

        String difficultyDesc = "hard".equals(difficulty)
                ? "高压难缠模式：对方一开始就带着明显防备、施压或挑剔情绪，不会轻易松口，会考验用户的定力和逻辑。"
                : "真实温和模式：对方有自己的立场和顾虑，表达自然像真实微信聊天，不会无理取闹但也不会白白让步。";

        String prompt = """
                你现在正在进行一场高情商沟通「模拟对练」。请完全代入对方角色，先发出第一句非常像真实微信聊天的开场白。
                【场景】%s
                【你扮演的角色】%s
                【角色性格与特点】%s
                【难度设定】%s
                【用户本场目标（仅供教练提示参考，你扮演角色时不要直接点破）】%s

                严格只输出一个合法 JSON 对象，不要 markdown 代码块：
                {
                  "opponentReply": "你作为对方发出的第 1 句真实微信消息（18-70字，口语自然，无AI腔，可带真实情绪或试探）",
                  "mood": "当前对方情绪标签（2-6字，如：略显不耐、谨慎观望、心里委屈）",
                  "tension": 65,
                  "coachTip": "给用户的开局军师提醒（18-50字，点出对方这句话背后的心理和开局怎么接最稳）",
                  "suggestedAngle": "一句话切入角度建议（12-35字）"
                }
                """.formatted(scenarioTitle, opponentRole, opponentPersona, difficultyDesc, userGoal);

        String raw = aiService.generateText(prompt, ROLEPLAY_MODEL, 800);
        TurnMessage opening = parseOpponentTurn(raw, "咱们先聊聊这个事吧，你这边具体怎么想的？", "观望中", "hard".equals(difficulty) ? 72 : 55);

        List<TurnMessage> messages = new ArrayList<>();
        messages.add(opening);

        String id = UUID.randomUUID().toString();
        String messagesJson = writeJson(messages);
        jdbc.update(
                "INSERT INTO roleplay_session(id, user_id, person_profile_id, scenario_title, opponent_role, opponent_persona, user_goal, difficulty, messages_json, turn_count, max_turns, status) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'active')",
                id, userId, profileId, scenarioTitle, opponentRole, opponentPersona, userGoal, difficulty, messagesJson, maxTurns
        );
        // PRO 专属模拟对练 0 点无限畅练，仅记一条 0 点流水供统计
        jdbc.update(
                "INSERT INTO point_usage(user_id,operation,model,points) VALUES(?,?,?,0)",
                userId, "PRO模拟对练开局", ROLEPLAY_MODEL
        );

        return getSession(userId, id);
    }

    @Transactional
    public Map<String, Object> sendTurn(String userId, String sessionId, String rawUserMessage) {
        requireProTier(userId);
        Map<String, Object> row = requireSessionRow(userId, sessionId);
        if (!"active".equals(String.valueOf(row.get("status")))) {
            throw new IllegalArgumentException("本场对练已结束，你可以查看复盘报告或开启新一局");
        }
        String userMessage = trimMax(rawUserMessage, 600);
        if (userMessage == null) {
            throw new IllegalArgumentException("请输入你想回复的话");
        }

        int turnCount = ((Number) row.get("turnCount")).intValue();
        int maxTurns = ((Number) row.get("maxTurns")).intValue();
        if (turnCount >= maxTurns) {
            throw new IllegalArgumentException("已达到本场对练轮次上限，请生成复盘报告");
        }

        List<TurnMessage> messages = parseMessages(row.get("messagesJson") == null ? null : row.get("messagesJson").toString());
        messages.add(new TurnMessage("user", userMessage, null, null, null, null, LocalDateTime.now().format(TIME_FMT)));
        int nextTurnCount = turnCount + 1;

        String difficulty = String.valueOf(row.get("difficulty"));
        String historyBlock = formatTranscript(messages);
        String prompt = """
                你在高情商沟通「模拟对练」中继续扮演对方角色，对用户的最新回复做出最真实的微信反应。
                【场景】%s
                【你扮演的角色】%s
                【角色性格】%s
                【难度】%s
                【用户本场目标】%s
                【当前轮次】第 %d / %d 轮

                【截至目前的对话】
                %s

                要求：
                1. 如果用户回复很稳、踩中了你的顾虑，你可以态度明显缓和或松口；如果用户踩雷、太怂、太冲或答非所问，请真实追问、施压或变冷。
                2. 回复像真实微信聊天（15-75字），绝不说教、绝不跳戏。
                3. 严格只输出一个合法 JSON 对象，不要 markdown 代码块：
                {
                  "opponentReply": "对方最新回复",
                  "mood": "对方此刻情绪标签（2-6字）",
                  "tension": 50,
                  "coachTip": "对用户刚才那一句的即时点评（20-55字：哪点好或哪点冒了风险）",
                  "suggestedAngle": "下一句可以怎么顺势推进或补救（12-35字）"
                }
                """.formatted(
                row.get("scenarioTitle"),
                row.get("opponentRole"),
                row.get("opponentPersona"),
                "hard".equals(difficulty) ? "高压难缠" : "真实自然",
                row.get("userGoal"),
                nextTurnCount,
                maxTurns,
                historyBlock
        );

        String raw = aiService.generateText(prompt, ROLEPLAY_MODEL, 900);
        TurnMessage opponentTurn = parseOpponentTurn(raw, "行，那你具体打算怎么处理？", "思考中", 55);
        messages.add(opponentTurn);

        String status = "active";
        String reviewJson = null;
        if (nextTurnCount >= maxTurns) {
            RoleplayReview review = buildReview(row, messages);
            reviewJson = writeJson(review);
            status = "completed";
        }

        jdbc.update(
                "UPDATE roleplay_session SET messages_json=?, review_json=COALESCE(?, review_json), turn_count=?, status=?, update_time=CURRENT_TIMESTAMP WHERE id=? AND user_id=?",
                writeJson(messages), reviewJson, nextTurnCount, status, sessionId, userId
        );

        return getSession(userId, sessionId);
    }

    @Transactional
    public Map<String, Object> finishSession(String userId, String sessionId) {
        requireProTier(userId);
        Map<String, Object> row = requireSessionRow(userId, sessionId);
        if ("completed".equals(String.valueOf(row.get("status"))) && row.get("reviewJson") != null) {
            return toSessionDetail(row);
        }
        List<TurnMessage> messages = parseMessages(row.get("messagesJson") == null ? null : row.get("messagesJson").toString());
        long userTurns = messages.stream().filter(m -> "user".equals(m.role())).count();
        if (userTurns < 1) {
            throw new IllegalArgumentException("请至少回复 1 轮再生成情商复盘报告");
        }

        RoleplayReview review = buildReview(row, messages);
        jdbc.update(
                "UPDATE roleplay_session SET review_json=?, status='completed', update_time=CURRENT_TIMESTAMP WHERE id=? AND user_id=?",
                writeJson(review), sessionId, userId
        );
        return getSession(userId, sessionId);
    }

    @Transactional
    public List<CoachHintOption> getCoachHints(String userId, String sessionId) {
        requireProTier(userId);
        Map<String, Object> row = requireSessionRow(userId, sessionId);
        if (!"active".equals(String.valueOf(row.get("status")))) {
            throw new IllegalArgumentException("本场对练已结束，无需救急灵感");
        }
        List<TurnMessage> messages = parseMessages(row.get("messagesJson") == null ? null : row.get("messagesJson").toString());
        String prompt = """
                你是高情商实战军师。用户正在「模拟对练」中被对方卡住了，请结合当前局势给出 2 条不同策略、可直接发出去的微信口语参考回复。
                【场景】%s
                【对手角色】%s（%s）
                【用户目标】%s
                【当前对话】
                %s

                严格只输出一个合法 JSON 对象，不要 markdown 代码块：
                {
                  "options": [
                    { "label": "稳妥控场（4-6字风格标签）", "content": "可直接发送的真实微信短句（18-65字，无AI腔）", "tip": "为什么这样回有效（10-28字）" },
                    { "label": "柔和立界（4-6字风格标签）", "content": "另一种思路的真实微信短句（18-65字，无AI腔）", "tip": "为什么这样回有效（10-28字）" }
                  ]
                }
                """.formatted(
                row.get("scenarioTitle"),
                row.get("opponentRole"),
                row.get("opponentPersona"),
                row.get("userGoal"),
                formatTranscript(messages)
        );
        String raw = aiService.generateText(prompt, ROLEPLAY_MODEL, 700);
        String json = extractJsonObject(raw);
        List<CoachHintOption> options = new ArrayList<>();
        if (json != null) {
            try {
                JsonNode root = objectMapper.readTree(json);
                JsonNode arr = root.path("options");
                if (arr.isArray()) {
                    for (JsonNode item : arr) {
                        String content = textOr(item, "content", "");
                        if (content.isBlank()) continue;
                        options.add(new CoachHintOption(
                                textOr(item, "label", "稳妥回复"),
                                content,
                                textOr(item, "tip", "先接住情绪再推进核心目标")
                        ));
                        if (options.size() >= 2) break;
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to parse roleplay hint JSON: {}", e.getMessage());
            }
        }
        if (options.isEmpty()) {
            options.add(new CoachHintOption(
                    "稳妥控场",
                    "理解你这边的顾虑，我先把核心情况和备选方案整理出来，咱们挑个双方都稳妥的节奏推进你看行吗？",
                    "先共情对方立场再把主动权拉回方案本身"
            ));
            options.add(new CoachHintOption(
                    "柔和立界",
                    "这件事我也特别重视，不过按目前情况确实没法硬扛，你看我们把重点先对齐一下怎么样？",
                    "温和表态同时清晰划出边界"
            ));
        }
        return options;
    }

    @Transactional
    public void deleteSession(String userId, String sessionId) {
        jdbc.update("DELETE FROM roleplay_session WHERE id=? AND user_id=?", sessionId, userId);
    }

    private RoleplayReview buildReview(Map<String, Object> row, List<TurnMessage> messages) {
        String prompt = """
                请作为顶级高情商沟通教练，对刚才这场「模拟对练」给出犀利、具体、令人拍案叫绝的实战复盘报告。
                【场景】%s
                【对手角色】%s（%s）
                【用户目标】%s

                【完整对练记录】
                %s

                严格只输出一个合法 JSON 对象，不要 markdown 代码块：
                {
                  "score": 82,
                  "grade": "S / A / B / C 之一（90+为S，80-89为A，65-79为B，65以下为C）",
                  "headline": "一句很有传播感和画面感的总评标题（12-26字）",
                  "summary": "整体表现复盘（50-120字，既有肯定也直指关键博弈点）",
                  "bestMove": {
                    "quote": "摘录用户说得最加分的一句原话",
                    "why": "为什么这句最有效（20-55字）"
                  },
                  "riskyMove": {
                    "quote": "摘录用户最容易踩坑或可提升的一句原话（若表现都很稳，则摘录最可再拔高的一句）",
                    "why": "潜在风险或丢分点（20-55字）",
                    "betterVersion": "同一句话更高情商、更稳的改写示范（15-60字）"
                  },
                  "keyTakeaways": [
                    "实战可复用的沟通心法1（18-45字）",
                    "实战可复用的沟通心法2（18-45字）",
                    "实战可复用的沟通心法3（18-45字）"
                  ]
                }
                """.formatted(
                row.get("scenarioTitle"),
                row.get("opponentRole"),
                row.get("opponentPersona"),
                row.get("userGoal"),
                formatTranscript(messages)
        );

        String raw = aiService.generateText(prompt, ROLEPLAY_MODEL, 1500);
        String json = extractJsonObject(raw);
        if (json == null) {
            return fallbackReview(messages);
        }
        try {
            JsonNode root = objectMapper.readTree(json);
            int score = Math.max(40, Math.min(99, root.path("score").asInt(80)));
            String grade = textOr(root, "grade", score >= 90 ? "S" : score >= 80 ? "A" : score >= 65 ? "B" : "C");
            String headline = textOr(root, "headline", "整体稳住节奏，沟通分寸拿捏得当");
            String summary = textOr(root, "summary", "本轮演练已基本达成沟通目标，注意在关键博弈点把诉求落得更具体。");

            JsonNode bestNode = root.path("bestMove");
            HighlightMove best = new HighlightMove(
                    textOr(bestNode, "quote", firstUserQuote(messages)),
                    textOr(bestNode, "why", "表达清晰克制，避免了正面情绪对抗。"),
                    null
            );

            JsonNode riskyNode = root.path("riskyMove");
            HighlightMove risky = new HighlightMove(
                    textOr(riskyNode, "quote", lastUserQuote(messages)),
                    textOr(riskyNode, "why", "表达可以更有掌控感，避免给对方留下推诿空间。"),
                    textOr(riskyNode, "betterVersion", "把顾虑先说在前头，再给对方两个具体可选方案。")
            );

            List<String> takeaways = new ArrayList<>();
            JsonNode tNode = root.path("keyTakeaways");
            if (tNode.isArray()) {
                for (JsonNode n : tNode) {
                    String s = n.asText("").trim();
                    if (!s.isBlank()) takeaways.add(s);
                    if (takeaways.size() >= 4) break;
                }
            }
            if (takeaways.isEmpty()) {
                takeaways.add("先接情绪再谈条件，能显著降低对方的防御反应");
                takeaways.add("重要节点用具体事实和时间表收口，减少模糊拉扯");
            }

            return new RoleplayReview(score, grade, headline, summary, best, risky, takeaways);
        } catch (Exception e) {
            log.warn("Failed to parse roleplay review JSON: {}", e.getMessage());
            return fallbackReview(messages);
        }
    }

    private RoleplayReview fallbackReview(List<TurnMessage> messages) {
        return new RoleplayReview(
                78,
                "B",
                "核心立场已表达清楚，收口还可以更利落",
                "你在对练中基本保持了冷静与礼貌，没有被对方牵着情绪走；如果在关键诉求处补充更明确的时间点或替代方案，说服力会进一步提升。",
                new HighlightMove(firstUserQuote(messages), "开场语气平和，先稳住了对话氛围。", null),
                new HighlightMove(lastUserQuote(messages), "可以更直接地把球温和踢回给对方确认。", "我这边已经把方案理顺了，你看周四前我们对齐下这个版本方便吗？"),
                List.of("先肯定对方关切再亮出自己的边界", "重要诉求尽量附带具体时间节点或备选方案")
        );
    }

    private TurnMessage parseOpponentTurn(String raw, String fallbackReply, String fallbackMood, int fallbackTension) {
        String json = extractJsonObject(raw);
        String nowStr = LocalDateTime.now().format(TIME_FMT);
        if (json == null) {
            return new TurnMessage("opponent", fallbackReply, fallbackMood, fallbackTension,
                    "保持冷静节奏，先回应对方最在意的点再亮明诉求。", "先共情对方顾虑，再提具体方案", nowStr);
        }
        try {
            JsonNode root = objectMapper.readTree(json);
            String reply = textOr(root, "opponentReply", fallbackReply);
            String mood = textOr(root, "mood", fallbackMood);
            int tension = Math.max(5, Math.min(100, root.path("tension").asInt(fallbackTension)));
            String coachTip = textOr(root, "coachTip", "注意观察对方的情绪变化，稳住自己的边界与节奏。");
            String angle = textOr(root, "suggestedAngle", "先简短认同合理部分，再自然引出你的核心诉求");
            return new TurnMessage("opponent", reply, mood, tension, coachTip, angle, nowStr);
        } catch (Exception e) {
            return new TurnMessage("opponent", fallbackReply, fallbackMood, fallbackTension,
                    "保持冷静节奏，先回应对方最在意的点再亮明诉求。", "先共情对方顾虑，再提具体方案", nowStr);
        }
    }

    private Map<String, Object> toSessionDetail(Map<String, Object> row) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", row.get("id"));
        result.put("personProfileId", row.get("personProfileId"));
        result.put("scenarioTitle", row.get("scenarioTitle"));
        result.put("opponentRole", row.get("opponentRole"));
        result.put("opponentPersona", row.get("opponentPersona"));
        result.put("userGoal", row.get("userGoal"));
        result.put("difficulty", row.get("difficulty"));
        result.put("turnCount", row.get("turnCount"));
        result.put("maxTurns", row.get("maxTurns"));
        result.put("status", row.get("status"));
        result.put("messages", parseMessages(row.get("messagesJson") == null ? null : row.get("messagesJson").toString()));
        result.put("review", parseReview(row.get("reviewJson") == null ? null : row.get("reviewJson").toString()));
        result.put("createTime", formatDateTime(row.get("createTime")));
        result.put("updateTime", formatDateTime(row.get("updateTime")));
        return result;
    }

    private Map<String, Object> requireSessionRow(String userId, String sessionId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, user_id AS userId, person_profile_id AS personProfileId, scenario_title AS scenarioTitle, " +
                "opponent_role AS opponentRole, opponent_persona AS opponentPersona, user_goal AS userGoal, " +
                "difficulty, messages_json AS messagesJson, review_json AS reviewJson, turn_count AS turnCount, " +
                "max_turns AS maxTurns, status, create_time AS createTime, update_time AS updateTime " +
                "FROM roleplay_session WHERE id=? AND user_id=?",
                sessionId, userId
        );
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("对练记录不存在或无权访问");
        }
        return rows.get(0);
    }

    private void requireProTier(String userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new IllegalArgumentException("用户不存在");
        }
        user = quotaService.ensureSubscriptionValid(user);
        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());
        if (tier != SubscriptionTier.PRO) {
            throw new SecurityException("「重要场景模拟对练」为 PRO 专业会员专属权益，升级 PRO 即可无限次实战演练并获取情商复盘报告");
        }
    }

    private String formatTranscript(List<TurnMessage> messages) {
        StringBuilder sb = new StringBuilder();
        for (TurnMessage m : messages) {
            sb.append("user".equals(m.role()) ? "用户：" : "对方：").append(m.content()).append("\n");
        }
        return sb.toString().trim();
    }

    private String firstUserQuote(List<TurnMessage> messages) {
        return messages.stream().filter(m -> "user".equals(m.role())).map(TurnMessage::content).findFirst().orElse("（已参与演练）");
    }

    private String lastUserQuote(List<TurnMessage> messages) {
        String last = "（已参与演练）";
        for (TurnMessage m : messages) {
            if ("user".equals(m.role())) last = m.content();
        }
        return last;
    }

    private List<TurnMessage> parseMessages(String json) {
        if (json == null || json.isBlank()) return new ArrayList<>();
        try {
            return objectMapper.readValue(json, new TypeReference<List<TurnMessage>>() {});
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    private RoleplayReview parseReview(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, RoleplayReview.class);
        } catch (Exception e) {
            return null;
        }
    }

    private String writeJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            throw new RuntimeException("序列化失败", e);
        }
    }

    private String extractJsonObject(String text) {
        if (text == null || text.isBlank()) return null;
        int start = text.indexOf('{');
        int end = text.lastIndexOf('}');
        return (start >= 0 && end > start) ? text.substring(start, end + 1) : null;
    }

    private String textOr(JsonNode node, String field, String fallback) {
        if (node == null || !node.has(field) || node.get(field).isNull()) return fallback;
        String s = node.get(field).asText("").trim();
        return s.isBlank() ? fallback : s;
    }

    private String formatDateTime(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDateTime ldt) return ldt.format(TIME_FMT);
        String s = value.toString().replace("T", " ");
        return s.length() >= 16 ? s.substring(0, 16) : s;
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private String trimMax(String value, int maxLen) {
        if (value == null) return null;
        String trimmed = value.trim();
        if (trimmed.isBlank()) return null;
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }
}
