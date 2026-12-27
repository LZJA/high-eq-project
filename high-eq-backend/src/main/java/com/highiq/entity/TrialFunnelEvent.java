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
@TableName("trial_funnel_event")
public class TrialFunnelEvent {
    @TableId(type = IdType.ASSIGN_UUID)
    private String id;
    private String userId;
    private String eventType;
    private String triggerSource;
    private String detail;
    private String deviceId;
    private String clientIp;
    private LocalDateTime createTime;
}
