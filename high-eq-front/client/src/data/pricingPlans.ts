export interface PricingPlan {
  id: string;
  name: string;
  priceLabel: string;
  description: string;
  badge?: string;
  features: string[];
  ctaLabel: string;
  emphasis?: boolean;
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "free",
    name: "免费版",
    priceLabel: "注册即享",
    description: "适合日常轻度体验的用户",
    features: [
      "每日 5 点，基础回复约 5 次",
      "赠送 2 次聊天截图识别体验",
      "支持单条微调与个人话术收藏",
      "最多 3 个人物档案与记忆",
      "基础文字模型可用",
    ],
    ctaLabel: "免费注册",
  },
  {
    id: "lite",
    name: "Lite 版",
    priceLabel: "4.99 元/月",
    description: "高性价比日常沟通与截图识图首选",
    badge: "超值",
    features: [
      "每日 60 点，基础回复约 60 次",
      "支持上传聊天截图，约 20 次/天",
      "解锁高级文字/截图模型（3 点/次）",
      "最多 10 个人物档案与长期记忆",
      "扫码付款核账后直接自动开通",
    ],
    ctaLabel: "升级 Lite",
  },
  {
    id: "pro",
    name: "Pro 版",
    priceLabel: "9.99 元/月",
    description: "面向高频沟通与重要关系，全量专业模型",
    badge: "推荐",
    features: [
      "每日 150 点，基础回复约 150 次",
      "无限人物档案与关系记忆",
      "全部模型可用（含专业深度共情模型）",
      "支持聊天截图识别，高精准上下文理解",
      "扫码付款核账后直接自动开通",
    ],
    ctaLabel: "升级 Pro",
    emphasis: true,
  },
];
