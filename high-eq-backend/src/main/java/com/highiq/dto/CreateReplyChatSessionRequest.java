package com.highiq.dto;

import lombok.Data;

@Data
public class CreateReplyChatSessionRequest {
    /** 兼容从历史记录开启继续聊 */
    private String historyId;
    private String suggestionId;
    private String sentReply;

    /** v2.0 直接开启新副驾会话 */
    private String personProfileId;
    private String roleBackground;
    private String title;
    private String mode;
    private String modelPreference;
}
