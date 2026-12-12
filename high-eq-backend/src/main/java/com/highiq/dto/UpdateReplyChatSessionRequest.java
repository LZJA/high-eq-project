package com.highiq.dto;

import lombok.Data;

@Data
public class UpdateReplyChatSessionRequest {
    private String title;
    private String roleBackground;
    private String personProfileId;
    private String mode;
}
