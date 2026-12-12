package com.highiq.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.util.List;

/**
 * AI 回复生成请求 DTO（支持回消息 & 润色草稿双模式，意图允许选填）
 */
@Data
public class GenerateReplyRequest {

    private String chatContent;

    private String chatImage;  // 聊天截图 URL

    @NotBlank(message = "角色背景不能为空")
    private String roleBackground;

    /** 可选；为空时 AI 自动结合语境与关系推断高情商回应策略 */
    private String userIntent;

    /** reply（默认）或 rewrite（帮我润色草稿） */
    private String mode;

    /** 润色模式下的用户原始草稿 */
    private String draftReply;

    /** 润色目标，如：更温柔、更有边界、更简短 */
    private List<String> rewriteGoals;

    /** TalkType 个人沟通人格上下文（可选） */
    private String talkTypeContext;

    private String modelPreference;  // 可选，默认使用 deepseek-v4-flash

    private Integer replyCount;  // 兼容旧客户端；新版本固定生成 5 条

    private String personProfileId;  // 人物档案ID（可选）
}
