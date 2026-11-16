package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("emergency_repair_sub_equipment")
public class EmergencyRepairSubEquipment {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long repairId;
    private Long equipmentId;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
