import type { ReactElement, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

/**
 * HighEQ 定制品牌徽标：双弧交织对话纹（象征情绪接住与自然回应）
 */
export function BrandMark({ className = "size-8", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="36" height="36" rx="10" fill="url(#higheq-brand-grad)" />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="9.25"
        stroke="white"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      {/* 左侧柔和对话气泡 */}
      <path
        d="M8.5 14.2C8.5 11.328 10.828 9 13.7 9H20.3C23.172 9 25.5 11.328 25.5 14.2C25.5 17.072 23.172 19.4 20.3 19.4H14.5L10.4 22.3C9.82 22.71 9.02 22.29 9.02 21.58V18.4C8.68 17.16 8.5 15.72 8.5 14.2Z"
        fill="white"
        fillOpacity="0.95"
      />
      {/* 右下方回应涟漪弧 */}
      <path
        d="M27.5 18.6C27.5 21.3 25.3 23.5 22.6 23.5H17.2L15.4 25.8C15.1 26.18 15.37 26.75 15.86 26.75H22.3L25.8 29.1C26.35 29.47 27.08 29.08 27.08 28.42V25.2C27.36 24.3 27.5 23.3 27.5 22.2V18.6Z"
        fill="#F6D5C9"
        fillOpacity="0.92"
      />
      {/* 气泡内三点对话节奏 */}
      <circle cx="14" cy="14.2" r="1.25" fill="#3B4CCA" />
      <circle cx="17.5" cy="14.2" r="1.25" fill="#3B4CCA" fillOpacity="0.7" />
      <circle cx="21" cy="14.2" r="1.25" fill="#D96B4F" />
      <defs>
        <linearGradient
          id="higheq-brand-grad"
          x1="2"
          y1="2"
          x2="34"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#3B4CCA" />
          <stop offset="1" stopColor="#5565DA" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** 执笔润色图标（替代通用魔法棒） */
export function IconCompose({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M4.5 6.8C4.5 5.254 5.754 4 7.3 4H16.7C18.246 4 19.5 5.254 19.5 6.8V13.6C19.5 15.146 18.246 16.4 16.7 16.4H11.2L7.2 19.4C6.65 19.81 5.88 19.42 5.88 18.73V16.3C5.06 15.85 4.5 14.99 4.5 13.98V6.8Z"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 9.3H15.5M8.5 12.6H12.8"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <circle cx="16.2" cy="12.6" r="1.2" fill="#D96B4F" />
    </svg>
  );
}

/** 继续聊双线延续图标 */
export function IconContinueChat({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M4 7.5C4 5.843 5.343 4.5 7 4.5H14.2C15.857 4.5 17.2 5.843 17.2 7.5V11.2C17.2 12.857 15.857 14.2 14.2 14.2H9.3L6.2 16.5C5.75 16.84 5.12 16.52 5.12 15.96V13.9C4.44 13.38 4 12.56 4 11.63V7.5Z"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M11.2 16.5H15.8L18.4 18.7C18.85 19.08 19.55 18.76 19.55 18.17V16.1C19.84 15.72 20 15.24 20 14.72V11.2C20 10.15 19.3 9.26 18.35 8.97"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 9.2H13.2"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 人物档案关系名片图标 */
export function IconProfileCard({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="3.5"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <circle cx="9.2" cy="10.2" r="2.1" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M6.4 15.8C6.95 14.2 8 13.5 9.2 13.5C10.4 13.5 11.45 14.2 12 15.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M14 9.5H17.4M14 13H16.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 记录与收藏书签册图标 */
export function IconRecords({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M6 4.5H16.5C17.88 4.5 19 5.62 19 7V18.2C19 19.03 18.33 19.7 17.5 19.7H6.8C5.8 19.7 5 18.9 5 17.9V5.5C5 4.95 5.45 4.5 6 4.5Z"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 4.5V11.2L14.2 9.7L16.2 11.2V4.5"
        fill="#D96B4F"
        fillOpacity="0.22"
        stroke="#D96B4F"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 15.2H15.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 聊天截图识别图标（取景框 + 对话条） */
export function IconScreenshot({ className = "size-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M3 6.2V4.8C3 3.806 3.806 3 4.8 3H6.2M13.8 3H15.2C16.194 3 17 3.806 17 4.8V6.2M17 13.8V15.2C17 16.194 16.194 17 15.2 17H13.8M6.2 17H4.8C3.806 17 3 16.194 3 15.2V13.8"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
      <rect x="6" y="6.3" width="5.5" height="2.6" rx="1.3" fill="currentColor" fillOpacity="0.28" />
      <rect x="8.5" y="10.8" width="5.5" height="2.6" rx="1.3" fill="#3B4CCA" fillOpacity="0.65" />
    </svg>
  );
}

/** 会员权益图标 */
export function IconMembership({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M4 9.2L7.6 12.2L12 6.5L16.4 12.2L20 9.2L18.4 17.5C18.25 18.25 17.6 18.8 16.83 18.8H7.17C6.4 18.8 5.75 18.25 5.6 17.5L4 9.2Z"
        fill="#D96B4F"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path d="M9 15.3H15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** 风格标签图标：柔软安抚 / 温柔共情 */
export function IconStyleSoft({ className = "size-3.5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M8 13.2C8 13.2 2.8 10.1 2.8 6.1C2.8 4.4 4.1 3.1 5.7 3.1C6.7 3.1 7.55 3.6 8 4.35C8.45 3.6 9.3 3.1 10.3 3.1C11.9 3.1 13.2 4.4 13.2 6.1C13.2 10.1 8 13.2 8 13.2Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 风格标签图标：边界清晰 / 稳重负责 */
export function IconStyleBoundary({ className = "size-3.5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true" {...props}>
      <circle
        cx="8"
        cy="8"
        r="5.6"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M10.4 5.6L8.9 8.9L5.6 10.4L7.1 7.1L10.4 5.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** 风格标签图标：轻松转场 / 舒缓自然 */
export function IconStyleLight({ className = "size-3.5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M3.2 12.6C3.5 7.4 6.7 3.7 12.6 3.4C12.3 9.1 8.8 12.2 3.2 12.6Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M3.2 12.6L8.6 7.3"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 风格标签图标：俏皮亲近 / 升温拉近 */
export function IconStylePlayful({ className = "size-3.5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true" {...props}>
      <circle
        cx="8"
        cy="8"
        r="5.6"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M5.6 9.1C6.2 10.2 7 10.7 8 10.7C9 10.7 9.8 10.2 10.4 9.1"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="6.2" cy="6.8" r="0.8" fill="currentColor" />
      <circle cx="9.8" cy="6.8" r="0.8" fill="currentColor" />
    </svg>
  );
}

/** 风格标签图标：默认自然得体 */
export function IconStyleDefault({ className = "size-3.5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M2.6 8.2C4.2 5.4 6.2 5.4 8 8C9.8 10.6 11.8 10.6 13.4 7.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="8" cy="8" r="1.3" fill="currentColor" />
    </svg>
  );
}

/** 定制线性空态插画：对话灵感卡片 */
export function IllustrationEmptyReplies({ className = "size-16", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="36" cy="36" r="30" fill="#F4F0E9" />
      <rect
        x="14"
        y="19"
        width="34"
        height="22"
        rx="7"
        fill="#FFFFFF"
        stroke="#D8CFC0"
        strokeWidth="1.6"
      />
      <path d="M21 27H39M21 33H32" stroke="#9B948B" strokeWidth="2" strokeLinecap="round" />
      <rect
        x="26"
        y="33"
        width="32"
        height="21"
        rx="7"
        fill="#EEF1FB"
        stroke="#3B4CCA"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />
      <path d="M33 41H50M33 47H44" stroke="#3B4CCA" strokeWidth="2" strokeLinecap="round" />
      <circle cx="53" cy="24" r="4" fill="#FDF2EE" stroke="#D96B4F" strokeWidth="1.5" />
    </svg>
  );
}

/** 定制线性空态插画：人物档案名片 */
export function IllustrationEmptyProfiles({ className = "size-16", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="36" cy="36" r="30" fill="#F4F0E9" />
      <rect
        x="15"
        y="21"
        width="42"
        height="30"
        rx="8"
        fill="#FFFFFF"
        stroke="#D8CFC0"
        strokeWidth="1.6"
      />
      <circle cx="28" cy="33" r="5" fill="#EEF1FB" stroke="#3B4CCA" strokeWidth="1.6" />
      <path
        d="M21.5 44.5C22.8 40.8 25.1 39.2 28 39.2C30.9 39.2 33.2 40.8 34.5 44.5"
        stroke="#3B4CCA"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M39 31H50M39 37H48M39 43H45" stroke="#9B948B" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="54" cy="21" r="4.5" fill="#FDF2EE" stroke="#D96B4F" strokeWidth="1.5" />
    </svg>
  );
}

/** 定制线性空态插画：收藏与记录 */
export function IllustrationEmptyRecords({ className = "size-16", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="36" cy="36" r="30" fill="#F4F0E9" />
      <rect
        x="20"
        y="16"
        width="32"
        height="40"
        rx="6"
        fill="#FFFFFF"
        stroke="#D8CFC0"
        strokeWidth="1.6"
      />
      <path
        d="M36 16V30L40.5 26.8L45 30V16"
        fill="#FDF2EE"
        stroke="#D96B4F"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M27 37H45M27 43H41M27 49H36" stroke="#9B948B" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export interface StyleToneMeta {
  badgeClass: string;
  icon: (props: IconProps) => ReactElement;
}

/**
 * 将动态生成的中文风格标签映射为温润克制的语义色系与定制 SVG 图标
 */
export function getStyleTone(styleLabel?: string): StyleToneMeta {
  const label = (styleLabel || "").trim();

  if (/柔|温|安抚|陪伴|体贴|共情|暖|包容|细腻|软/.test(label)) {
    return {
      badgeClass:
        "bg-tone-coral-soft text-tone-coral border-tone-coral-border dark:bg-[#3A221C] dark:text-[#F2A691] dark:border-[#5D3328]",
      icon: IconStyleSoft,
    };
  }

  if (/轻松|转场|自然|幽默|松弛|缓和|自在|淡定|舒缓/.test(label)) {
    return {
      badgeClass:
        "bg-tone-sage-soft text-tone-sage border-tone-sage-border dark:bg-[#192F24] dark:text-[#84D1AA] dark:border-[#284E3C]",
      icon: IconStyleLight,
    };
  }

  if (/俏皮|亲近|甜|撒娇|拉近|暧昧|调皮|活泼|好玩/.test(label)) {
    return {
      badgeClass:
        "bg-tone-amber-soft text-tone-amber border-tone-amber-border dark:bg-[#352814] dark:text-[#F0C173] dark:border-[#57411E]",
      icon: IconStylePlayful,
    };
  }

  if (/边界|清晰|负责|认真|推进|理性|稳重|专业|礼貌|得体|克制|坦诚|直接/.test(label)) {
    return {
      badgeClass:
        "bg-tone-indigo-soft text-tone-indigo border-tone-indigo-border dark:bg-[#22274A] dark:text-[#A9B5F8] dark:border-[#353D73]",
      icon: IconStyleBoundary,
    };
  }

  return {
    badgeClass:
      "bg-tone-neutral-soft text-tone-neutral border-tone-neutral-border dark:bg-[#2C2824] dark:text-[#D1C9BE] dark:border-[#423C35]",
    icon: IconStyleDefault,
  };
}

/** 温润双色语音麦克风图标（主色轮廓 + 柔光内填 + 暖珊瑚声波微光弧） */
export function IconVoiceMic({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect
        x="8.25"
        y="3.5"
        width="7.5"
        height="11"
        rx="3.75"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M10.5 7.5H13.5M10.5 10H12.6"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <path
        d="M5.75 11.4C5.75 14.85 8.55 17.65 12 17.65C15.45 17.65 18.25 14.85 18.25 11.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M12 17.65V20.5M9.2 20.5H14.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M18.1 5.4C19.15 6.3 19.75 7.6 19.75 9"
        stroke="#D96B4F"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <circle cx="19.6" cy="4.2" r="1.1" fill="#D96B4F" />
    </svg>
  );
}

/** 录音中动态声波 SVG（4 柱错峰呼吸） */
export function IconVoiceWave({ className = "size-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" {...props}>
      <rect
        x="2.5"
        y="7"
        width="2.4"
        height="6"
        rx="1.2"
        fill="currentColor"
        className="animate-pulse"
      />
      <rect
        x="6.7"
        y="3.5"
        width="2.4"
        height="13"
        rx="1.2"
        fill="currentColor"
        className="animate-pulse [animation-delay:140ms]"
      />
      <rect
        x="10.9"
        y="5.5"
        width="2.4"
        height="9"
        rx="1.2"
        fill="currentColor"
        className="animate-pulse [animation-delay:280ms]"
      />
      <rect
        x="15.1"
        y="7.5"
        width="2.4"
        height="5"
        rx="1.2"
        fill="currentColor"
        className="animate-pulse [animation-delay:420ms]"
      />
    </svg>
  );
}

/** 补充想法与重写双色图标（对话气泡 + 暖珊瑚星芒笔触） */
export function IconSupplement({ className = "size-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M4.5 7.2C4.5 5.43 5.93 4 7.7 4H15.3C17.07 4 18.5 5.43 18.5 7.2V12.4C18.5 14.17 17.07 15.6 15.3 15.6H10.4L6.9 18.4C6.38 18.82 5.6 18.45 5.6 17.78V15.35C4.92 14.84 4.5 14.03 4.5 13.12V7.2Z"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 8.8H14.5M8.5 11.8H12.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M19.2 14.2L19.85 16.15L21.8 16.8L19.85 17.45L19.2 19.4L18.55 17.45L16.6 16.8L18.55 16.15L19.2 14.2Z"
        fill="#D96B4F"
      />
    </svg>
  );
}

/**
 * 为关系类型分配柔和头像色，用于人物档案名片
 */
export function getRelationshipPalette(relationship?: string): {
  avatarBg: string;
  avatarText: string;
  badgeClass: string;
} {
  const rel = (relationship || "").trim();
  if (/伴侣|恋人|暧昧|对象/.test(rel)) {
    return {
      avatarBg: "bg-tone-coral-soft border-tone-coral-border",
      avatarText: "text-tone-coral",
      badgeClass: "bg-tone-coral-soft text-tone-coral border-tone-coral-border",
    };
  }
  if (/领导|客户|老师/.test(rel)) {
    return {
      avatarBg: "bg-tone-indigo-soft border-tone-indigo-border",
      avatarText: "text-tone-indigo",
      badgeClass: "bg-tone-indigo-soft text-tone-indigo border-tone-indigo-border",
    };
  }
  if (/朋友|同学/.test(rel)) {
    return {
      avatarBg: "bg-tone-sage-soft border-tone-sage-border",
      avatarText: "text-tone-sage",
      badgeClass: "bg-tone-sage-soft text-tone-sage border-tone-sage-border",
    };
  }
  if (/家人/.test(rel)) {
    return {
      avatarBg: "bg-tone-amber-soft border-tone-amber-border",
      avatarText: "text-tone-amber",
      badgeClass: "bg-tone-amber-soft text-tone-amber border-tone-amber-border",
    };
  }
  return {
    avatarBg: "bg-tone-neutral-soft border-input",
    avatarText: "text-tone-neutral",
    badgeClass: "bg-tone-neutral-soft text-tone-neutral border-input",
  };
}
