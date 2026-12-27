package com.highiq.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * 对方潜台词与情绪诊断卡片（支持 basic / advanced / pro 分级专家诊断）
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class SubtextInsightDTO {
    /** 诊断档位：basic（基础）/ advanced（Lite高级）/ pro（PRO专家军师） */
    private String analysisTier;
    /** 对方情绪温度，如：略带委屈与试探 */
    private String emotion;
    /** 没说出口的真实诉求 / 潜台词 */
    private String subtext;
    /** 一句避坑提醒 */
    private String warning;
    /** 顺带识别出的待确认关系记忆分类：preference/taboo/promise/fact */
    private String memoryCategory;
    /** 顺带识别出的待确认关系记忆内容（无新信息时为空） */
    private String memoryContent;

    /** 高级/PRO：发送时机与节奏建议，如「隔 3-5 分钟再回，别急着解释」 */
    private String timingAdvice;
    /** 高级/PRO：5 条候选中的最稳首选下标（0-4） */
    private Integer topPickIndex;
    /** 高级/PRO：为什么选这一条为本轮最稳首选 */
    private String topPickReason;

    /** PRO 专属：局势与关系博弈拆解（对方筹码、谁掌握节奏、发出去会拉近还是掉价） */
    private String powerDynamic;
    /** PRO 专属：军师 3 步推演（看破意图 / 定出招 / 压像真人） */
    private List<String> strategySteps;
    /** PRO 专属：下一步预演（若对方冷淡、施压或反问时怎么接） */
    private String nextMoveIfCold;
    /** PRO 专属：下一步预演（若对方松口、顺着聊时怎么接） */
    private String nextMoveIfWarm;

    /** 本轮已结合的专属上下文徽标（如：人物档案、关系记忆、多轮脉络、沟通人格） */
    private List<String> contextBadges;
}
