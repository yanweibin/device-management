package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 设备引用关系实体
 * 记录产线设备(equipment)引用了哪个通用设备(generic_equipment)
 */
@Data
@TableName("equipment_reference")
public class EquipmentReference {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 通用设备ID */
    private Long genericEquipmentId;

    /** 产线设备ID */
    private Long equipmentId;

    /** 引用类型（默认 sub_component） */
    private String referenceType;

    /** 是否主引用：1=是 0=否 */
    private Integer isPrimary;

    /** 配件备注（用途/使用位置，如：用于活动端），可空 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
