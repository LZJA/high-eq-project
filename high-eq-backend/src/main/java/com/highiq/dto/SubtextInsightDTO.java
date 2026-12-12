package com.highiq.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 对方潜台词与情绪诊断卡片
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class SubtextInsightDTO {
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
}
