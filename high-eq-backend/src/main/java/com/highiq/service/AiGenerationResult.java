package com.highiq.service;

import com.highiq.dto.SubtextInsightDTO;

import java.util.List;

/**
 * AI 单次生成的结构化结果：潜台词诊断 + 回复候选列表
 */
public record AiGenerationResult(SubtextInsightDTO insight, List<String> suggestions) {
}
