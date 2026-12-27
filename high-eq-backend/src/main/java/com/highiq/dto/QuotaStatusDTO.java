package com.highiq.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 配额状态 DTO
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QuotaStatusDTO {

    /**
     * 订阅级别
     */
    private String tier;

    /**
     * 每日配额总数
     */
    private Integer dailyQuota;

    /**
     * 今日已使用配额
     */
    private Integer dailyQuotaUsed;

    /**
     * 剩余配额
     */
    private Integer remainingQuota;

    /**
     * 是否无限制
     */
    private Boolean isUnlimited;

    /**
     * 配额重置日期
     */
    private LocalDate resetDate;

    /**
     * 可用的模型列表
     */
    private String[] availableModels;

    /**
     * 订阅到期时间（免费版为 null）
     */
    private LocalDateTime subscriptionEndTime;

    /**
     * 订阅剩余秒数（免费版为 null）
     */
    private Long subscriptionRemainingSeconds;

    /**
     * 当前订阅是否已过期
     */
    private Boolean subscriptionExpired;

    /**
     * 免费聊天截图识别体验总次数（付费会员为 -1 表示不限体验次数）
     */
    private Integer freeVisionTrialTotal;

    /**
     * 免费聊天截图识别剩余体验次数（付费会员为 -1）
     */
    private Integer freeVisionTrialRemaining;

    /**
     * PRO 专家军师免费体验总次数（PRO 会员为 -1 表示不限）
     */
    private Integer freeProTrialTotal;

    /**
     * PRO 专家军师剩余免费体验次数（PRO 会员为 -1）
     */
    private Integer freeProTrialRemaining;

    /**
     * 当前绑定邮箱（可能为空）
     */
    private String email;

    /**
     * 是否已通过邮箱验证码验证（解锁免费 PRO / 截图体验）
     */
    private Boolean emailVerified;
}
