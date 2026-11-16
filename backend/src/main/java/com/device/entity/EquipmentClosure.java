package com.device.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 设备层级闭包表实体
 * 用于高效查询设备的祖先和子孙关系
 */
@Data
@TableName("equipment_closure")
public class EquipmentClosure {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 祖先设备ID */
    private Long ancestorId;

    /** 后代设备ID */
    private Long descendantId;

    /** 深度（0=自身） */
    private Integer depth;

    private LocalDateTime createdAt;
}
