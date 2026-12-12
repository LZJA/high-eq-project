package com.highiq.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SavedPhraseDTO {
    private String id;
    private String sourceSuggestionId;
    private String content;
    private String reason;
    private String styleLabel;
    private String folder;
    private String tags;
    private String sceneTag;
    private String roleBackground;
    private Boolean isPinned;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}
