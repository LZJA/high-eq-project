package com.highiq.dto;

import lombok.Data;

import java.util.List;

@Data
public class GenerateChatSuggestionsRequest {
    private String opponentMessage;
    private String chatImage;

    /** reply（回消息）或 rewrite（润色草稿） */
    private String mode;
    private String draftReply;
    private List<String> rewriteGoals;
    private String talkTypeContext;

    private String userIntent;
    private String roleBackground;
    private String modelPreference;
    private List<String> excludeSuggestionIds;
}
