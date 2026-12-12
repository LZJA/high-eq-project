package com.highiq.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CreateSavedPhraseRequest {
    private String sourceSuggestionId;

    @NotBlank(message = "话术内容不能为空")
    private String content;

    private String reason;
    private String styleLabel;
    private String folder;
    private String tags;
    private String sceneTag;
    private String roleBackground;
}
