package com.highiq.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("saved_phrase")
public class SavedPhrase {

    @TableId(type = IdType.ASSIGN_UUID)
    private String id;

    private String userId;
    private String sourceSuggestionId;
    private String content;
    private String reason;
    private String styleLabel;
    private String folder;
    private String tags;
    private String sceneTag;
    private String roleBackground;
    private Integer isPinned;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}
