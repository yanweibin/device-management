package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 结算时段与原使用时段关联表
 */
@Data
@TableName("crane_usage_settlement_period_session")
public class CraneUsageSettlementPeriodSession {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联 crane_usage_settlement_period.id */
    private Long periodId;

    /** 关联 crane_usage_session.id */
    private Long sessionId;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
