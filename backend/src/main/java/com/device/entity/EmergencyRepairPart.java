package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("emergency_repair_part")
public class EmergencyRepairPart {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long repairId;
    private Long sparePartId;
    private Long subEquipmentId;
    private String partSourceType;
    private String partName;
    private String partModel;
    private String partSpec;
    private Integer quantity;
    private String unit;
    private String partSource;
    private String oldPartCondition;
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
