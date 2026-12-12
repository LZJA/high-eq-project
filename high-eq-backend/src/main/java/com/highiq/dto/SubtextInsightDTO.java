package com.highiq.dto;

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
public class SubtextInsightDTO {
    /** 对方情绪温度，如：略带委屈与试探 */
    private String emotion;
    /** 没说出口的真实诉求 / 潜台词 */
    private String subtext;
    /** 一句避坑提醒 */
    private String warning;
}
