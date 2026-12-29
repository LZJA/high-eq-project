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
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * 「重要场景模拟对练」服务（分层额度 + 动态场景库 + AI 现编场景）：
 * - 免费注册用户（验证邮箱防刷）：每周 2 局（满 5 轮 + 实时小抄 + 完整复盘），仅真实自然模式与内置题库
 * - Lite 会员（¥4.99/月）：每天 3 局（0 点不扣日常点数）+ 每天 10 次「AI 现编新场景」
 * - PRO 会员（¥9.99/月）：每天 9 局（0 点畅练）+ 无限 AI 现编场景 + 绑定人物档案真实雷区 + 高压难缠模式
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RoleplayService {

    public static final int DEFAULT_MAX_TURNS = 5;
    public static final int FREE_WEEKLY_SESSIONS = 2;
    public static final int LITE_DAILY_SESSIONS = 3;
    public static final int PRO_DAILY_SESSIONS = 9;
    public static final int LITE_DAILY_AI_SCENARIOS = 10;
    public static final int PRO_DAILY_AI_SCENARIOS = 50;

    public static final String OP_ROLEPLAY_START = "模拟对练开局";
    public static final String OP_ROLEPLAY_START_LEGACY = "PRO模拟对练开局";
    public static final String OP_ROLEPLAY_AI_GEN = "模拟对练AI编场景";

    public static final String REASON_EMAIL_VERIFY_REQUIRED = "EMAIL_VERIFY_REQUIRED";
    public static final String REASON_SESSION_QUOTA_EXCEEDED = "SESSION_QUOTA_EXCEEDED";
    public static final String REASON_AI_SCENARIO_UPGRADE_REQUIRED = "AI_SCENARIO_UPGRADE_REQUIRED";
    public static final String REASON_AI_SCENARIO_QUOTA_EXCEEDED = "AI_SCENARIO_QUOTA_EXCEEDED";
    public static final String REASON_PRO_FEATURE_REQUIRED = "PRO_FEATURE_REQUIRED";

    public static final List<String> SCENARIO_CATEGORIES = List.of(
            "职场沟通",
            "亲密情侣",
            "朋友社交",
            "客户商务",
            "家庭亲戚",
            "暧昧相亲"
    );

    private static final ZoneId CN_ZONE = ZoneId.of("Asia/Shanghai");
    private static final String ROLEPLAY_MODEL = AiModel.DEEPSEEK_V4_PRO.getId();
    private static final String SCENARIO_GEN_MODEL = AiModel.DEEPSEEK_V4_FLASH.getId();
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final JdbcTemplate jdbc;
    private final UserMapper userMapper;
    private final PersonProfileMapper profileMapper;
    private final QuotaService quotaService;
    private final CopilotTools copilotTools;
    private final AiService aiService;
    private final ObjectMapper objectMapper;

    @Getter
    public static class RoleplayAccessException extends SecurityException {
        private final String reasonCode;
        private final String requiredTier;

        public RoleplayAccessException(String reasonCode, String requiredTier, String message) {
            super(message);
            this.reasonCode = reasonCode;
            this.requiredTier = requiredTier;
        }
    }

    public record ScenarioPreset(
            String id,
            String badge,
            String title,
            String opponentRole,
            String opponentPersona,
            String userGoal,
            String difficulty,
            String openingHint,
            boolean aiGenerated
    ) {
        public ScenarioPreset(
                String id,
                String badge,
                String title,
                String opponentRole,
                String opponentPersona,
                String userGoal,
                String difficulty,
                String openingHint
        ) {
            this(id, badge, title, opponentRole, opponentPersona, userGoal, difficulty, openingHint, false);
        }
    }

    public record RoleplayEntitlement(
            String tier,
            boolean emailVerified,
            boolean requiresEmailVerification,
            String periodType,
            int sessionLimit,
            int sessionsUsed,
            int sessionsRemaining,
            boolean canStartSession,
            boolean canUseAiGenerate,
            int aiGenerateLimit,
            int aiGenerateUsed,
            int aiGenerateRemaining,
            boolean canUseHardDifficulty,
            boolean canBindProfile
    ) {}

    public record GenerateScenariosRequest(
            String category,
            List<String> excludeTitles,
            String keyword,
            String personProfileId,
            Integer count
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

    private static final List<ScenarioPreset> CURATED_PRESETS = List.of(
            // ==================== 1. 职场沟通 (6) ====================
            new ScenarioPreset(
                    "work-raise",
                    "职场沟通",
                    "找领导谈涨薪 / 升职",
                    "精明且预算吃紧的直属领导",
                    "看重产出与ROI，习惯先画大饼、提今年大环境不好来压价，但认可真正有不可替代性的核心骨干",
                    "不卑不亢讲清业绩价值，争取明确的调薪窗口或具体晋升标准",
                    "hard",
                    "领导刚听完你的年度总结，轻描淡写地说今年团队预算很紧"
            ),
            new ScenarioPreset(
                    "work-delay",
                    "职场沟通",
                    "向领导汇报项目延期",
                    "节奏紧凑、最近被上层施压的项目总监",
                    "讨厌临近死线才爆雷和找借口甩锅，更看重担当、替代方案和新的确定性节点",
                    "第一时间坦诚延期原因，稳住领导情绪并拿下新排期认可",
                    "hard",
                    "距离原定上线只剩 2 天，核心接口因为联调问题需要推迟 3 天"
            ),
            new ScenarioPreset(
                    "work-blame",
                    "职场沟通",
                    "跨部门甩锅，群里体面反击",
                    "爱抢功劳且擅长在领导面前撇清责任的邻组对接人",
                    "习惯用模糊措辞把延误归咎于你这边配合慢，实际上是他们自己没按期交付上游文档",
                    "不情绪化吵架，用客观时间线和证据在群里温和而清晰地划清责任边界",
                    "hard",
                    "对方在大群里 @你 说「卡在你们这好几天了，再不给方案项目要延期」"
            ),
            new ScenarioPreset(
                    "work-overtime",
                    "职场沟通",
                    "婉拒领导周五临时塞的周末加班",
                    "习惯随时安排任务、默认大家周末有空的直属主管",
                    "本身并不恶意，但觉得你是靠谱老实人，容易把不紧急的活顺手丢给你周末赶出来",
                    "不显得消极怠工，同时守住周末休息边界，把任务对齐到周一优先处理或明确优先级",
                    "normal",
                    "周五下午 5:45，领导突然发来一份非紧急调研让你周末抽空整一下"
            ),
            new ScenarioPreset(
                    "work-leave",
                    "职场沟通",
                    "向不好说话的老板提离职",
                    "控制欲较强、喜欢打感情牌留人的公司老板",
                    "一听到员工提离职就容易先指责忘恩负义、再画升职大饼或试图拖延交接周期",
                    "坚定表达离职决定，不被情绪绑架，体面谈妥交接清单和最后工作日",
                    "hard",
                    "你发消息约谈后，老板冷着脸回「项目正忙呢，你想聊什么现在直接说」"
            ),
            new ScenarioPreset(
                    "work-credit",
                    "职场沟通",
                    "核心方案被同事抢功，如何拿回话语权",
                    "很会向上汇报、顺手把你的成果包装成共同产出的资深同事",
                    "表面客客气气叫你一声辛苦了，实则在领导面前淡化你的主导贡献，吃准你不好意思当面戳破",
                    "不撕破脸变成办公室宫斗，同时让领导和对方都清楚你在方案里的核心主导作用",
                    "normal",
                    "刚开完复盘会，同事私聊笑着说「今天领导对咱们那个方案挺满意哈」"
            ),

            // ==================== 2. 亲密情侣 (6) ====================
            new ScenarioPreset(
                    "partner-conflict",
                    "亲密情侣",
                    "和伴侣冷静化解冷战矛盾",
                    "心里委屈但嘴硬说「没事」的伴侣",
                    "其实在意你的态度和是否真的懂 TA 的感受，最反感讲大道理、敷衍认错或逃避话题",
                    "先接住对方真实委屈，既表达爱意又把自己的真实难处温和讲清楚",
                    "normal",
                    "因为你临时爽约，伴侣回了一句「不用解释了，你忙你的吧」"
            ),
            new ScenarioPreset(
                    "partner-boundary",
                    "亲密情侣",
                    "伴侣缺乏安全感、突然要求看手机",
                    "最近有些敏感多疑、害怕被敷衍的伴侣",
                    "心里并不是真怀疑你出轨，而是最近细节没给足安全感，如果你一上来就硬刚隐私会瞬间点燃情绪",
                    "既给足情绪安抚和坦荡感，又温和建立彼此尊重的健康信任边界",
                    "normal",
                    "伴侣半开玩笑又带刺地说「你最近回手机怎么老侧着身，要不给我看看呗」"
            ),
            new ScenarioPreset(
                    "partner-money",
                    "亲密情侣",
                    "和伴侣聊消费观分歧 / 共同攒钱计划",
                    "注重当下生活品质、一提预算就觉得你在算计的伴侣",
                    "把「省钱」潜意识等同于「不爱我、抠门」，需要感受到你是在规划两人的未来而非指责 TA 乱花钱",
                    "不伤感情地对齐双方消费底线与共同储蓄目标，达成舒服的财务分工",
                    "hard",
                    "你刚提了一句下个月想开始记账存钱，对方回「你是嫌我平时花太多了吗」"
            ),
            new ScenarioPreset(
                    "partner-ex",
                    "亲密情侣",
                    "被伴侣追问前任或异性同事边界",
                    "醋意上头、嘴上说只是随便问问的伴侣",
                    "对细节特别敏感，越吞吞吐吐越容易脑补，最希望看到你主动、干脆地给足偏爱和边界感",
                    "坦诚不敷衍地解除误会，既不贬低过去也让对方确信现在的唯一偏爱",
                    "hard",
                    "伴侣发来一张截图问「这个女生怎么总在半夜给你朋友圈点赞呀」"
            ),
            new ScenarioPreset(
                    "partner-neglect",
                    "亲密情侣",
                    "伴侣抱怨你最近太忙、敷衍不关心",
                    "攒了好几天失落情绪、开始怀疑感情变淡的伴侣",
                    "其实能理解你工作累，只是受不了被排在最后且毫无预告，最怕你说「我这不是在忙嘛」",
                    "真诚看见对方被冷落的委屈，给出具体可落地的陪伴承诺而不是空口画饼",
                    "normal",
                    "伴侣发了一段长消息，最后一句说「算了，感觉现在我跟你说什么你都挺累的」"
            ),
            new ScenarioPreset(
                    "partner-apology",
                    "亲密情侣",
                    "吵架时说重话了，怎么真诚破冰道歉",
                    "被你气话刺痛、正在冷处理不想搭理你的伴侣",
                    "最反感「行行行都是我的错总行了吧」式敷衍，想看到你真的明白哪句话伤到了 TA",
                    "放下输赢心态，精准认错并重新拉近情绪距离，自然开启和好对话",
                    "normal",
                    "昨晚吵架你说了句很伤人的气话，今早发早安对方到现在已读不回"
            ),

            // ==================== 3. 朋友社交 (6) ====================
            new ScenarioPreset(
                    "friend-loan",
                    "朋友社交",
                    "婉拒朋友开口借钱或做担保",
                    "平时关系还行、最近手头紧爱打感情牌的朋友",
                    "觉得你收入稳定帮一把应该的，容易用「过两周发工资就还」来淡化风险",
                    "坚决守住钱包与原则，不借钱或不做担保，同时尽量保住体面不彻底闹僵",
                    "normal",
                    "好几个月没聊的老同学突然寒暄两句，紧接着问「手头方不方便周转一万」"
            ),
            new ScenarioPreset(
                    "friend-collect",
                    "朋友社交",
                    "催关系不错的朋友还拖了很久的钱",
                    "平时大方客气、但一提还钱就装忘或打哈哈的熟人朋友",
                    "并不想彻底赖账，但习惯拖延，最怕你在大家面前让 TA 丢面子",
                    "既不显得小气催命，又给出明确时间点让对方痛快把钱还回来",
                    "normal",
                    "对方借了你 3000 块说好月底还，如今过了俩月还在朋友圈晒新买的手表"
            ),
            new ScenarioPreset(
                    "friend-favor",
                    "朋友社交",
                    "拒绝熟人「顺手帮忙」白嫖专业技能",
                    "总觉得你的专业活就是动动手指、不值钱的半熟朋友",
                    "开口就是「你是专家这不几分钟的事嘛」「改天请你喝奶茶」，其实工作量很大",
                    "礼貌亮出时间与专业成本，要么合理报价要么体面拒绝白嫖",
                    "normal",
                    "朋友丢来一个复杂需求，说「顺手帮我做一个呗，对你来说分分钟的事」"
            ),
            new ScenarioPreset(
                    "friend-decline",
                    "朋友社交",
                    "婉拒不想去的饭局 / 消耗型聚会",
                    "热情爱攒局、喜欢追问你「有什么事不能推一下」的社交达人朋友",
                    "其实出于好意想凑热闹，但不太懂边界，一旦你找蹩脚借口就会一直追问劝你来",
                    "自然干脆地推掉聚会，不撒容易穿帮的谎，也不让对方觉得你在疏远 TA",
                    "normal",
                    "周六你想在家彻底放空，朋友发语音说「就差你了，不来不够意思啊」"
            ),
            new ScenarioPreset(
                    "friend-gossip",
                    "朋友社交",
                    "朋友爱开越界玩笑 / 当面阴阳贬低你",
                    "嘴快没分寸、每次说重了就说「开个玩笑嘛别这么玻璃心」的损友",
                    "习惯拿你的短处找存在感，你越笑哈哈忍着 TA 越得寸进尺",
                    "不翻脸发飙，用冷静有分量的一两句话立住底线，让对方以后不敢再越界",
                    "hard",
                    "聚会群里大家正聊着，对方突然当众拿你的感情或收入开了一个很不舒服的玩笑"
            ),
            new ScenarioPreset(
                    "friend-aa",
                    "朋友社交",
                    "聚餐帮垫付后，提醒装傻不转 AA 的人",
                    "每次结账都忙着去洗手间或聊电话、事后绝口不提 AA 的同事/朋友",
                    "装作忘记了其实心里门儿清，如果直接点名又容易尴尬冷场",
                    "用轻松自然的方式把账单发到位，体面收回垫付款还不显得斤斤计较",
                    "normal",
                    "昨晚聚餐你先垫付了 1200 块，群里别人都转完了，唯独 TA 在群里聊得热火朝天就是不提钱"
            ),

            // ==================== 4. 客户商务 (6) ====================
            new ScenarioPreset(
                    "client-scope",
                    "客户商务",
                    "拒绝客户免费加需求",
                    "强势且喜欢顺手提额外要求的甲方负责人",
                    "习惯用「这点小改动很快吧」「以后还有合作」施压白嫖，但也在意交付质量与上线节奏",
                    "保住合作关系的同时守住边界，把额外需求转为二期排期或增项报价",
                    "normal",
                    "客户在群里和私聊同时找你，要求免费顺手加一个全新报表模块"
            ),
            new ScenarioPreset(
                    "client-price",
                    "客户商务",
                    "客户疯狂砍价，怎么守住报价底线",
                    "预算审批严、擅长先压低你信心再砍半价的采购/甲方老板",
                    "一开口就说「太贵了别人家才报一半」，其实很看重你的方案靠谱度和售后保障",
                    "不陷入单纯比低价的泥潭，用价值拆解或阶梯配置稳住核心报价利润",
                    "hard",
                    "看完你的正式报价单后，客户直接回「太高了，砍掉 40% 今天就能签」"
            ),
            new ScenarioPreset(
                    "client-payment",
                    "客户商务",
                    "委婉但坚定地催甲方结清尾款",
                    "流程拖拉、每次问都说「财务正在走审批」的甲方对接人",
                    "对催款习惯性打太极，但如果感受到专业度和明确截止时间就会优先推动",
                    "既不破坏后续复购关系，又推动对方给出确切打款日期和对接节点",
                    "normal",
                    "项目验收已满一个月，尾款还没动静，对方还是回「领导出差了再等等」"
            ),
            new ScenarioPreset(
                    "client-angry",
                    "客户商务",
                    "交付出了小事故，安抚发火的甲方",
                    "正在被自己老板骂、把火气全撒在你头上的甲方项目经理",
                    "此刻最需要的是立刻止损和能拿去交差的交代，最反感你先甩锅解释技术原因",
                    "先快速降火并稳住信任，给出清晰止损时间表，把危机变成专业加分项",
                    "hard",
                    "线上刚出现一个小故障，甲方连发三条语音质问「你们怎么测试的，我怎么跟老板交代！」"
            ),
            new ScenarioPreset(
                    "client-competitor",
                    "客户商务",
                    "客户拿竞品低价逼你降价让利",
                    "货比三家、试图利用竞品报价撬动你额外折扣的精明客户",
                    "心里其实更倾向你的服务质量，但想借竞品筹码多榨出一点优惠或赠品",
                    "不贬低同行，把对比拉回隐性成本与交付风险，用增值权益而非裸降价促成成交",
                    "hard",
                    "客户发来竞品报价截图说「人家比你们便宜两万，你们能不能按这个价做」"
            ),
            new ScenarioPreset(
                    "client-referral",
                    "客户商务",
                    "交付满意后，自然请老客户转介绍",
                    "对你本次服务很满意、但平时较忙且在意个人信誉的老客户",
                    "愿意帮靠谱的人牵线，但反感生硬推销或让 TA 替你做强硬背书",
                    "顺着客户夸奖的窗口低压力开口，让对方舒舒服服愿意帮你引荐圈内资源",
                    "normal",
                    "项目刚圆满收官，客户在微信上夸了一句「这波效果真不错，比上一家省心太多」"
            ),

            // ==================== 5. 家庭亲戚 (6) ====================
            new ScenarioPreset(
                    "family-urge",
                    "家庭亲戚",
                    "应对父母 / 亲戚连环催婚催生",
                    "嘴上说为你好、聊两句就绕回结婚生娃的长辈",
                    "带着焦虑和传统观念，你越顶嘴争辩 TA 越觉得你不懂事，需要给足情绪面子再轻巧转场",
                    "不吵架伤和气，温和表明自己的节奏并顺滑把话题带出催婚死循环",
                    "normal",
                    "家族群或私聊里，阿姨发来一张相亲对象资料说「年纪不小了别挑了，周末见一面吧」"
            ),
            new ScenarioPreset(
                    "family-loan",
                    "家庭亲戚",
                    "婉拒亲戚开口借大额周转钱",
                    "爱打血缘感情牌、觉得你混得不错的熟人亲戚",
                    "擅长用「咱们自家人」「周转几个月就还」道德绑架，容易把拒绝上升到六亲不认",
                    "坚决守住积蓄与底线，找体面理由婉拒并尽量减少家族闲话",
                    "hard",
                    "很久不联系的表哥突然私聊铺垫了两句，开口想借 5 万周转做小生意"
            ),
            new ScenarioPreset(
                    "family-compare",
                    "家庭亲戚",
                    "亲戚当众拿你和「别人家孩子」对比",
                    "喜欢打听工资买房、借夸别人来暗搓搓踩一脚的亲戚",
                    "享受当长辈指点江山的优越感，你越急着自证 TA 越来劲，四两拨千斤反而是克星",
                    "保持松弛优雅，既不卑微内耗也不失礼数，轻松化解尴尬对比",
                    "normal",
                    "亲戚笑着问「听说你同学今年年薪都五十万了，你在大城市混得咋样呀」"
            ),
            new ScenarioPreset(
                    "family-control",
                    "家庭亲戚",
                    "父母强烈干涉你的职业选择或伴侣",
                    "关心则乱、习惯用「我吃过的盐比你吃过的米多」替你做决定的父母",
                    "底层其实是怕你吃苦受委屈，但表达方式像否定和控制，硬顶容易爆发冷战",
                    "先肯定父母的关心，再冷静展示你的规划与底气，把人生决定权稳稳拿回自己手里",
                    "hard",
                    "你刚告诉爸妈想换城市发展，妈妈发来一长串语音强烈反对说「太折腾了听我们的别去」"
            ),
            new ScenarioPreset(
                    "family-visit",
                    "家庭亲戚",
                    "婉拒亲戚带孩子来家里长住",
                    "觉得大家一家人不分彼此、没提前商量就准备拎包入住的远房亲戚",
                    "把你的客气当真，觉得借住一两周省酒店钱顺理成章，直接赶人又怕父母夹在中间难做",
                    "守住自己的居住空间与清静边界，给出体面替代建议（比如帮忙订附近酒店）",
                    "normal",
                    "亲戚发微信说「下周带娃去你那玩十天，住酒店太贵了就挤你家客厅行吧」"
            ),
            new ScenarioPreset(
                    "family-inlaw",
                    "家庭亲戚",
                    "温和化解婆媳 / 岳婿生活习惯分歧",
                    "热心帮忙但爱按老观念插手家里小事的伴侣长辈",
                    "出发点是替小家庭省心，最怕你嫌弃 TA 多管闲事，需要嘴甜给台阶的同时守住小家规矩",
                    "既尊重长辈付出不伤感情，又清晰温柔地把小家庭的生活方式对齐好",
                    "hard",
                    "长辈又按自己的习惯把你们刚收拾好的客厅和带娃作息全改了，发消息说「这样才科学」"
            ),

            // ==================== 6. 暧昧相亲 (6) ====================
            new ScenarioPreset(
                    "crush-advance",
                    "暧昧相亲",
                    "暧昧期试探推进周末约会",
                    "有好感但偏慢热、容易害羞退缩的暧昧对象",
                    "喜欢松弛幽默、不给压力的聊天氛围，一旦觉得对方太急切或套路就会下意识回避",
                    "自然拉近距离，发出低压力的周末邀约并试探对方心意",
                    "normal",
                    "你们连续聊了一周，对方刚发来一张下班路上拍的晚霞照片"
            ),
            new ScenarioPreset(
                    "crush-cold",
                    "暧昧相亲",
                    "对方突然变冷淡，如何不掉价地破冰",
                    "前几天还很热情、这两天回复突然变短变慢的暧昧对象",
                    "可能真在忙，也可能在观望退缩；如果你一上来就委屈质问「你是不是不想理我了」会直接劝退",
                    "保持从容松弛的姿态自然重启对话，同时悄悄测试对方的真实投入度",
                    "normal",
                    "平时都会秒回的 TA，隔了半天才冷淡回了一句「嗯嗯刚忙完」"
            ),
            new ScenarioPreset(
                    "crush-reject",
                    "暧昧相亲",
                    "体面拒绝不合适的相亲对象",
                    "对你颇有好感、但其实三观或眼缘不太合拍的相亲对象",
                    "对方本身人不错且有介绍人牵线，不想冷暴力拉黑伤人，也不想给错误希望拖着对方",
                    "真诚礼貌地表达不合适，给足对方尊重，同时不让中间介绍人难做",
                    "normal",
                    "第一次见面后你确定没感觉，对方发来消息问「今天挺开心的，下周有空再一起吃饭吗」"
            ),
            new ScenarioPreset(
                    "crush-define",
                    "暧昧相亲",
                    "暧昧很久不表白，优雅试探确认关系",
                    "享受暧昧互动、但对承诺有些犹豫慢热的暧昧对象",
                    "和你聊天约会都很开心，却始终不主动捅破窗户纸；逼太紧怕逃跑，不问又内耗",
                    "不卑微逼宫，用轻松真诚的方式亮明态度并推动对方给出清晰回应",
                    "hard",
                    "你们像情侣一样天天聊了两个月，对方刚又随口说「跟你聊天比跟别人舒服多了」"
            ),
            new ScenarioPreset(
                    "crush-firstdate",
                    "暧昧相亲",
                    "初次相亲见面后，自然邀约第二次",
                    "礼貌克制、初次见面后还在默默考察你的相亲对象",
                    "对你有基本好感但比较谨慎，最反感查户口式尬聊，喜欢被记住小细节的真诚感",
                    "借第一次见面里的共同话题自然延续热度，顺利约出更有氛围的第二次见面",
                    "normal",
                    "相亲吃完晚饭各自到家，对方礼貌发来一句「我到家啦，今天谢谢你」"
            ),
            new ScenarioPreset(
                    "crush-jealous",
                    "暧昧相亲",
                    "对方发朋友圈疑似有其他暧昧对象怎么接",
                    "社交圈较广、有点爱看你反应的高价值暧昧对象",
                    "发了一张双人晚餐照片没露脸，如果你直接吃醋发作显得太沉不住气，完全装没看见又错过推进窗口",
                    "用幽默松弛、带一点恰到好处在意感的话接住，既显格局又顺势试探对方心意",
                    "normal",
                    "对方发了张双人西餐朋友圈配文「今晚气氛不错」，下面还没人评论"
            )
    );

    public List<String> getCategories() {
        return SCENARIO_CATEGORIES;
    }

    public List<ScenarioPreset> getPresets() {
        return CURATED_PRESETS;
    }

    public RoleplayEntitlement getEntitlement(String userId) {
        User user = requireExistingUser(userId);
        return buildEntitlement(user);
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

    /**
     * AI 现编新场景（Lite 每天 10 次，PRO 每天 50 次）：
     * 根据当前分类、排除已看过标题、用户自定义关键词与（PRO 专属）人物档案动态编排 1~3 个高共鸣真实场景。
     */
    @Transactional
    public Map<String, Object> generateScenarios(String userId, GenerateScenariosRequest req) {
        User user = requireExistingUser(userId);
        RoleplayEntitlement entitlement = buildEntitlement(user);

        if (!entitlement.canUseAiGenerate()) {
            throw new RoleplayAccessException(
                    REASON_AI_SCENARIO_UPGRADE_REQUIRED,
                    "lite",
                    "「AI 现编新场景」为 Lite / PRO 会员专属能力，升级 Lite（¥4.99/月）即可每天 10 次按需现编场景 + 每天 3 局对练"
            );
        }
        if (entitlement.aiGenerateRemaining() <= 0) {
            if ("lite".equals(entitlement.tier())) {
                throw new RoleplayAccessException(
                        REASON_AI_SCENARIO_QUOTA_EXCEEDED,
                        "pro",
                        "今日 " + LITE_DAILY_AI_SCENARIOS + " 次 AI 现编场景额度已用完，升级 PRO（¥9.99/月）畅享每日无限现编与 9 局对练"
                );
            }
            throw new RoleplayAccessException(
                    REASON_AI_SCENARIO_QUOTA_EXCEEDED,
                    "none",
                    "今日 AI 现编场景已达安全上限，明天 00:00 自动重置"
            );
        }

        String requestedCategory = req == null ? null : trimMax(req.category(), 24);
        boolean hasSpecificCategory = requestedCategory != null
                && !"全部".equals(requestedCategory)
                && SCENARIO_CATEGORIES.contains(requestedCategory);
        String keyword = req == null ? null : trimMax(req.keyword(), 80);
        String profileId = req == null ? null : trimMax(req.personProfileId(), 36);
        int count = (req == null || req.count() == null) ? 3 : Math.max(1, Math.min(3, req.count()));

        if (profileId != null && !entitlement.canBindProfile()) {
            throw new RoleplayAccessException(
                    REASON_PRO_FEATURE_REQUIRED,
                    "pro",
                    "结合人物档案现编专属场景为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可解锁"
            );
        }

        String profileContext = "";
        if (profileId != null) {
            profileContext = buildProfilePersonaContext(userId, profileId);
        }

        List<String> excludes = new ArrayList<>();
        if (req != null && req.excludeTitles() != null) {
            for (String t : req.excludeTitles()) {
                String clean = trimMax(t, 60);
                if (clean != null) excludes.add(clean);
                if (excludes.size() >= 18) break;
            }
        }

        String categoryInstruction = hasSpecificCategory
                ? "固定归属分类：「" + requestedCategory + "」（badge 字段必须全部严格填写 \"" + requestedCategory + "\"）"
                : "可从以下 6 个分类中挑选不同方向（badge 必须严格取自这 6 个之一）：职场沟通、亲密情侣、朋友社交、客户商务、家庭亲戚、暧昧相亲";
        String keywordInstruction = keyword != null
                ? "用户特别想练的具体话题 / 情境关键词：「" + keyword + "」，请围绕该痛点设计 " + count + " 个角度不同、都很贴近真实生活的场景。"
                : "请构思 " + count + " 个普通人在微信/面对面沟通中最容易卡壳、有真实张力、一看就想练的新鲜高频场景。";
        String profileInstruction = !profileContext.isBlank()
                ? "【绑定人物档案参考（请将场景贴合 TA 的关系、性格与雷区）】" + profileContext
                : "";
        String excludeInstruction = excludes.isEmpty()
                ? "无"
                : String.join(" / ", excludes);
        String difficultyRule = entitlement.canUseHardDifficulty()
                ? "difficulty 可在 \"normal\"（真实自然）和 \"hard\"（高压难缠）间按场景张力搭配"
                : "difficulty 请全部填 \"normal\"";

        String prompt = """
                你是顶级高情商实战沟通教练，请为「重要场景模拟对练」现编 %d 个高度真实、有情绪张力、切中中国日常沟通痛点的全新对练场景。
                【分类要求】%s
                【话题要求】%s
                %s
                【禁止重复或雷同的已有标题】%s
                【难度规则】%s

                要求：
                1. 每个场景必须具体、生活化、有画面感，避免空泛套话；title 8-18 字，openingHint 16-42 字（像真实刚发生的微信导火索）。
                2. opponentRole 6-18 字，opponentPersona 20-55 字（写出对方的顾虑、软肋和口吻），userGoal 16-42 字（具体可衡量）。
                3. 严格只输出一个合法 JSON 对象，不要 markdown 代码块：
                {
                  "scenarios": [
                    {
                      "badge": "分类名",
                      "title": "场景标题",
                      "opponentRole": "对方角色定位",
                      "opponentPersona": "对方性格特点与真实顾虑",
                      "userGoal": "用户本场沟通目标",
                      "difficulty": "normal",
                      "openingHint": "开场情景一句话描述"
                    }
                  ]
                }
                """.formatted(
                count,
                categoryInstruction,
                keywordInstruction,
                profileInstruction,
                excludeInstruction,
                difficultyRule
        );

        String raw = aiService.generateText(prompt, SCENARIO_GEN_MODEL, 1200);
        List<ScenarioPreset> generated = parseGeneratedScenarios(
                raw,
                hasSpecificCategory ? requestedCategory : null,
                entitlement.canUseHardDifficulty(),
                excludes,
                count
        );

        // 若模型偶尔返回格式不完整，从未看过的内置场景补齐，保证体验不断层
        if (generated.size() < count) {
            Set<String> usedTitles = new HashSet<>(excludes);
            for (ScenarioPreset p : generated) usedTitles.add(p.title());
            for (ScenarioPreset preset : CURATED_PRESETS) {
                if (generated.size() >= count) break;
                if (hasSpecificCategory && !requestedCategory.equals(preset.badge())) continue;
                if (usedTitles.contains(preset.title())) continue;
                String safeDifficulty = entitlement.canUseHardDifficulty() ? preset.difficulty() : "normal";
                generated.add(new ScenarioPreset(
                        "ai-fb-" + preset.id(),
                        preset.badge(),
                        preset.title(),
                        preset.opponentRole(),
                        preset.opponentPersona(),
                        preset.userGoal(),
                        safeDifficulty,
                        preset.openingHint(),
                        true
                ));
                usedTitles.add(preset.title());
            }
        }

        jdbc.update(
                "INSERT INTO point_usage(user_id,operation,model,points) VALUES(?,?,?,0)",
                userId, OP_ROLEPLAY_AI_GEN, SCENARIO_GEN_MODEL
        );

        RoleplayEntitlement updatedEntitlement = buildEntitlement(user);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("scenarios", generated);
        result.put("entitlement", updatedEntitlement);
        return result;
    }

    @Transactional
    public Map<String, Object> startSession(String userId, StartRequest req) {
        User user = requireExistingUser(userId);
        RoleplayEntitlement entitlement = buildEntitlement(user);

        if (entitlement.requiresEmailVerification()) {
            throw new RoleplayAccessException(
                    REASON_EMAIL_VERIFY_REQUIRED,
                    "free",
                    "验证常用邮箱即可每周免费体验 " + FREE_WEEKLY_SESSIONS + " 局模拟对练（满 5 轮 + 实时小抄 + 情商复盘），防刷验证仅需 15 秒"
            );
        }
        if (entitlement.sessionsRemaining() <= 0) {
            if ("free".equals(entitlement.tier())) {
                throw new RoleplayAccessException(
                        REASON_SESSION_QUOTA_EXCEEDED,
                        "lite",
                        "本周 " + FREE_WEEKLY_SESSIONS + " 局免费模拟对练额度已用完，升级 Lite（¥4.99/月）享每天 " + LITE_DAILY_SESSIONS + " 局 + AI 现编场景，或 PRO 享每天 " + PRO_DAILY_SESSIONS + " 局"
                );
            }
            if ("lite".equals(entitlement.tier())) {
                throw new RoleplayAccessException(
                        REASON_SESSION_QUOTA_EXCEEDED,
                        "pro",
                        "今日 " + LITE_DAILY_SESSIONS + " 局 Lite 对练额度已用完，升级 PRO（¥9.99/月）享每天 " + PRO_DAILY_SESSIONS + " 局 + 绑定人物档案 + 高压模式"
                );
            }
            throw new RoleplayAccessException(
                    REASON_SESSION_QUOTA_EXCEEDED,
                    "none",
                    "今日 " + PRO_DAILY_SESSIONS + " 局对练额度已用完，明天 00:00 自动重置，先复盘消化今天的实战收获吧"
            );
        }

        if (req == null || isBlank(req.scenarioTitle()) || isBlank(req.opponentRole()) || isBlank(req.userGoal())) {
            throw new IllegalArgumentException("请填写完整的对练场景、对手角色与你的目标");
        }

        String difficulty = "hard".equalsIgnoreCase(req.difficulty()) ? "hard" : "normal";
        if ("hard".equals(difficulty) && !entitlement.canUseHardDifficulty()) {
            throw new RoleplayAccessException(
                    REASON_PRO_FEATURE_REQUIRED,
                    "pro",
                    "「高压难缠」模式为 PRO 专业会员专属，升级 PRO（¥9.99/月）即可体验高压实战并绑定人物档案"
            );
        }

        String profileId = trimMax(req.personProfileId(), 36);
        if (profileId != null && !entitlement.canBindProfile()) {
            throw new RoleplayAccessException(
                    REASON_PRO_FEATURE_REQUIRED,
                    "pro",
                    "「绑定人物档案」自动带入 TA 的真实性格与沟通雷区为 PRO 专业会员专属权益，升级 PRO（¥9.99/月）即可解锁"
            );
        }

        String scenarioTitle = trimMax(req.scenarioTitle(), 100);
        String opponentRole = trimMax(req.opponentRole(), 80);
        String userGoal = trimMax(req.userGoal(), 220);
        int maxTurns = req.maxTurns() == null ? DEFAULT_MAX_TURNS : Math.max(3, Math.min(6, req.maxTurns()));

        StringBuilder personaBuilder = new StringBuilder();
        if (!isBlank(req.opponentPersona())) {
            personaBuilder.append(req.opponentPersona().trim());
        }

        if (profileId != null) {
            String profileContext = buildProfilePersonaContext(userId, profileId);
            if (!profileContext.isBlank()) {
                if (!personaBuilder.isEmpty()) personaBuilder.append("；");
                personaBuilder.append(profileContext);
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
        // 记录 0 点流水（同时作为不可通过删除会话绕过的周期次数统计依据）
        jdbc.update(
                "INSERT INTO point_usage(user_id,operation,model,points) VALUES(?,?,?,0)",
                userId, OP_ROLEPLAY_START, ROLEPLAY_MODEL
        );

        Map<String, Object> detail = getSession(userId, id);
        detail.put("entitlement", buildEntitlement(user));
        return detail;
    }

    @Transactional
    public Map<String, Object> sendTurn(String userId, String sessionId, String rawUserMessage) {
        requireExistingUser(userId);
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
        requireExistingUser(userId);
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
        requireExistingUser(userId);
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

    private RoleplayEntitlement buildEntitlement(User user) {
        SubscriptionTier tier = SubscriptionTier.fromCode(user.getSubscriptionTier());
        boolean emailVerified = Boolean.TRUE.equals(user.getEmailVerified());
        LocalDate today = LocalDate.now(CN_ZONE);
        LocalDateTime dayStart = today.atStartOfDay();
        LocalDateTime weekStart = today.with(DayOfWeek.MONDAY).atStartOfDay();

        if (tier == SubscriptionTier.PRO) {
            int usedSessions = countRoleplayStartsSince(user.getId(), dayStart);
            int remainingSessions = Math.max(0, PRO_DAILY_SESSIONS - usedSessions);
            int usedAiGen = countAiScenarioGensSince(user.getId(), dayStart);
            int remainingAiGen = Math.max(0, PRO_DAILY_AI_SCENARIOS - usedAiGen);
            return new RoleplayEntitlement(
                    "pro",
                    emailVerified,
                    false,
                    "day",
                    PRO_DAILY_SESSIONS,
                    usedSessions,
                    remainingSessions,
                    remainingSessions > 0,
                    true,
                    PRO_DAILY_AI_SCENARIOS,
                    usedAiGen,
                    remainingAiGen,
                    true,
                    true
            );
        }

        if (tier == SubscriptionTier.LITE) {
            int usedSessions = countRoleplayStartsSince(user.getId(), dayStart);
            int remainingSessions = Math.max(0, LITE_DAILY_SESSIONS - usedSessions);
            int usedAiGen = countAiScenarioGensSince(user.getId(), dayStart);
            int remainingAiGen = Math.max(0, LITE_DAILY_AI_SCENARIOS - usedAiGen);
            return new RoleplayEntitlement(
                    "lite",
                    emailVerified,
                    false,
                    "day",
                    LITE_DAILY_SESSIONS,
                    usedSessions,
                    remainingSessions,
                    remainingSessions > 0,
                    true,
                    LITE_DAILY_AI_SCENARIOS,
                    usedAiGen,
                    remainingAiGen,
                    false,
                    false
            );
        }

        // FREE tier
        int usedSessions = countRoleplayStartsSince(user.getId(), weekStart);
        int remainingSessions = Math.max(0, FREE_WEEKLY_SESSIONS - usedSessions);
        boolean requiresEmail = !emailVerified;
        return new RoleplayEntitlement(
                "free",
                emailVerified,
                requiresEmail,
                "week",
                FREE_WEEKLY_SESSIONS,
                usedSessions,
                remainingSessions,
                emailVerified && remainingSessions > 0,
                false,
                0,
                0,
                0,
                false,
                false
        );
    }

    private int countRoleplayStartsSince(String userId, LocalDateTime since) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM point_usage WHERE user_id=? AND operation IN (?, ?) AND created_at >= ?",
                Integer.class,
                userId,
                OP_ROLEPLAY_START,
                OP_ROLEPLAY_START_LEGACY,
                Timestamp.valueOf(since)
        );
        return count == null ? 0 : count;
    }

    private int countAiScenarioGensSince(String userId, LocalDateTime since) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM point_usage WHERE user_id=? AND operation = ? AND created_at >= ?",
                Integer.class,
                userId,
                OP_ROLEPLAY_AI_GEN,
                Timestamp.valueOf(since)
        );
        return count == null ? 0 : count;
    }

    private String buildProfilePersonaContext(String userId, String profileId) {
        PersonProfile profile = profileMapper.selectById(profileId);
        if (profile == null || !userId.equals(profile.getUserId()) || Integer.valueOf(0).equals(profile.getStatus())) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        sb.append("真实人物档案参考：").append(profile.getName());
        if (!isBlank(profile.getRelationship())) sb.append("（").append(profile.getRelationship()).append("）");
        if (!isBlank(profile.getPersonality())) sb.append("，性格：").append(profile.getPersonality());
        List<Map<String, Object>> mems = copilotTools.memories(userId, profileId);
        if (mems != null && !mems.isEmpty()) {
            sb.append("；雷区与特点：");
            int cnt = 0;
            for (Map<String, Object> m : mems) {
                if ("done".equals(String.valueOf(m.get("status")))) continue;
                if (cnt > 0) sb.append(" / ");
                sb.append(m.get("content"));
                if (++cnt >= 4) break;
            }
        }
        return sb.toString();
    }

    private List<ScenarioPreset> parseGeneratedScenarios(
            String raw,
            String forcedCategory,
            boolean allowHard,
            List<String> excludes,
            int maxCount
    ) {
        List<ScenarioPreset> list = new ArrayList<>();
        String json = extractJsonObject(raw);
        if (json == null) return list;

        Set<String> seenLower = new HashSet<>();
        for (String ex : excludes) seenLower.add(ex.toLowerCase(Locale.ROOT));

        try {
            JsonNode root = objectMapper.readTree(json);
            JsonNode arr = root.path("scenarios");
            if (!arr.isArray()) return list;
            for (JsonNode item : arr) {
                String title = trimMax(textOr(item, "title", ""), 60);
                String opponentRole = trimMax(textOr(item, "opponentRole", ""), 60);
                String opponentPersona = trimMax(textOr(item, "opponentPersona", ""), 240);
                String userGoal = trimMax(textOr(item, "userGoal", ""), 180);
                String openingHint = trimMax(textOr(item, "openingHint", ""), 140);
                if (title == null || opponentRole == null || userGoal == null) continue;
                String lowerTitle = title.toLowerCase(Locale.ROOT);
                if (seenLower.contains(lowerTitle)) continue;

                String rawBadge = textOr(item, "badge", "");
                String badge = forcedCategory != null
                        ? forcedCategory
                        : (SCENARIO_CATEGORIES.contains(rawBadge) ? rawBadge : SCENARIO_CATEGORIES.get(0));
                String rawDiff = textOr(item, "difficulty", "normal");
                String difficulty = (allowHard && "hard".equalsIgnoreCase(rawDiff)) ? "hard" : "normal";

                list.add(new ScenarioPreset(
                        "ai-" + UUID.randomUUID().toString().substring(0, 8),
                        badge,
                        title,
                        opponentRole,
                        opponentPersona != null ? opponentPersona : "真实自然、有自己的立场与情绪顾虑",
                        userGoal,
                        difficulty,
                        openingHint != null ? openingHint : "对方刚发来一条让人有点犯难的消息，准备怎么接？",
                        true
                ));
                seenLower.add(lowerTitle);
                if (list.size() >= maxCount) break;
            }
        } catch (Exception e) {
            log.warn("Failed to parse AI generated roleplay scenarios: {}", e.getMessage());
        }
        return list;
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

    private User requireExistingUser(String userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new IllegalArgumentException("用户不存在");
        }
        return quotaService.ensureSubscriptionValid(user);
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
