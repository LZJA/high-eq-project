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
@TableName("email_verification_code")
public class EmailVerificationCode {
    @TableId(type = IdType.ASSIGN_UUID)
    private String id;
    private String userId;
    private String email;
    private String emailNormalized;
    private String code;
    private String purpose;
    private String source;
    private String deviceId;
    private String clientIp;
    private LocalDateTime expiresAt;
    private LocalDateTime usedAt;
    private Integer attemptCount;
    private LocalDateTime createTime;
}
