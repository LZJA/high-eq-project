package com.highiq.dto;

import lombok.Data;

@Data
public class UpdateSavedPhraseRequest {
    private String content;
    private String roleBackground;
    private String reason;
    private String folder;
    private String tags;
    private String sceneTag;
    private String styleLabel;
    private Boolean isPinned;
}
