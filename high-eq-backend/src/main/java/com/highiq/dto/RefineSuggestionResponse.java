package com.highiq.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefineSuggestionResponse {
    private String content;
    private String reason;
    private String styleLabel;
    private String modelUsed;
}
