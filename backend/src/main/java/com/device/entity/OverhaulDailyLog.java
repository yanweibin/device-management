package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@TableName("overhaul_daily_log")
public class OverhaulDailyLog {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long itemId;
    private Long planId;
    private LocalDate logDate;
    private BigDecimal completionRate;
    private String progressDesc;
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
