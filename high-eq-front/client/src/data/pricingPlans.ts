export interface PricingPlan {
  id: string;
  name: string;
  priceLabel: string;
  description: string;
  badge?: string;
  highlights?: string[];
  features: string[];
  ctaLabel: string;
  emphasis?: boolean;
}

export interface FeaturedMembershipPerk {
  id: string;
  tierLabel: string;
  title: string;
  description: string;
  tone: "purple" | "indigo" | "coral" | "sage";
}

export const MEMBERSHIP_FEATURED_PERKS: FeaturedMembershipPerk[] = [
  {
    id: "roleplay",
    tierLabel: "免费2局/周 · 会员3~9局/天",
    title: "重要场景模拟对练",
    description:
      "6 大关系 36+ 精选场景与 AI 按需现编新场景，5 轮实战演练 + 军师救急与逐句复盘；PRO 专属支持绑定人物档案雷区与高压难缠模式",
    tone: "purple",
  },
  {
    id: "pro-strategist",
    tierLabel: "PRO 专家军师",
    title: "局势博弈拆局 + 冷/暖双分支预演",
    description:
      "看破对方潜台词与筹码、展示 3 步推演与最稳首选，并提前给出对方冷淡或缓和时的下一步接话剧本，一键续聊",
    tone: "indigo",
  },
  {
    id: "playbook",
    tierLabel: "Lite / PRO 专属",
    title: "《和 TA 相处说明书》攻略卡",
    description:
      "自动汇总人物档案、关系记忆与全部历史聊天，提炼关系温度、TA 最吃哪一套、沟通死穴与现阶段推进策略",
    tone: "coral",
  },
  {
    id: "screenshot",
    tierLabel: "Lite / PRO 提速",
    title: "聊天截图一键遮昵称 + 识别直出",
    description:
      "微信截图直接粘贴或上传，一键遮挡顶部昵称隐私，自动拆解多轮上下文并直出高情商回复（识别完即刻销毁原图）",
    tone: "sage",
  },
];

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "free",
    name: "免费版",
    priceLabel: "注册即享",
    description: "适合日常轻度体验的用户",
    highlights: ["每日 5 点", "绑邮箱每周 2 局对练"],
    features: [
      "每日 5 点，基础回复约 5 次",
      "验证邮箱即领每周 2 局模拟对练（满 5 轮 + 复盘）+ 2 次 PRO 军师 + 2 次识图",
      "支持单条微调、个人话术库自动召回（0 点复用）",
      "最多 3 个人物档案，支持多轮对话 AI 一键建档",
      "支持语音输入与隐式改写习惯学习",
    ],
    ctaLabel: "免费注册",
  },
  {
    id: "lite",
    name: "Lite 版",
    priceLabel: "4.99 元/月",
    description: "高性价比日常沟通、模拟对练与人物攻略首选",
    badge: "超值",
    highlights: ["每天 3 局对练 + AI现编", "高级模型 + 截图直出", "《和TA相处说明书》"],
    features: [
      "每日 60 点，畅享高级文字模型与深度局势诊断",
      "模拟对练每天 3 局（0 点不扣日常）+ 每天 10 次 AI 现编新场景",
      "每天约 20 次聊天截图识图（一键遮昵称 + 识别直出）",
      "解锁人物《和 TA 相处说明书》沟通攻略卡",
      "输出发送时机建议、最稳首选高亮与冷场兜底接话",
      "最多 10 个人物档案与长期关系记忆沉淀",
      "扫码付款核账后直接自动开通生效",
    ],
    ctaLabel: "升级 Lite",
  },
  {
    id: "pro",
    name: "Pro 版",
    priceLabel: "9.99 元/月",
    description: "面向高频沟通、重要谈判与深度关系经营",
    badge: "推荐",
    highlights: ["每天 9 局对练 + 档案雷区", "PRO 专家军师拆局", "相处说明书·0点免费"],
    features: [
      "每日 150 点，解锁全部模型含 PRO 专家深度共情模型",
      "模拟对练每天 9 局 0 点畅练 + 无限 AI 现编 + 绑定人物档案与高压模式",
      "PRO 专家军师拆局：局势博弈 + 3 步推演 + 冷/暖双分支续聊",
      "无限人物档案，生成《和 TA 相处说明书》0 点免费",
      "支持高精准聊天截图识别与跨会话隐式改写习惯学习",
      "扫码付款核账后直接自动开通生效",
    ],
    ctaLabel: "升级 Pro",
    emphasis: true,
  },
];
