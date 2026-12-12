package com.highiq.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class RefineSuggestionRequest {
    @NotBlank(message = "原始回复内容不能为空")
    private String originalContent;

    @NotBlank(message = "微调目标不能为空")
    private String refineGoal;

    private String opponentMessage;
    private String roleBackground;
    private String modelPreference;
}
