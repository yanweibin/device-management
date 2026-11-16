package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("inspection_cycle_config")
public class InspectionCycleConfig {
    @TableId(type = IdType.AUTO)
    private Long id;
    /** 设备类别（= equipment.category 值） */
    private String category;
    /** 定检周期（年，保留1位小数） */
    private BigDecimal cycleYears;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
