package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("equipment_param")
public class EquipmentParam {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long equipmentId;
    private String ownerType;       // 所属类型: equipment/generic_equipment
    private Long ownerId;           // 所属ID
    private Integer isInherited;    // 是否继承自通用设备: 0/1
    private Long sourceGenericId;   // 来源通用设备ID
    private String paramKey;
    private String paramValue;
    private String paramGroup;      // 参数分组（电气/机械/热工/工艺/安全/环境/其他）
    private String paramType;       // 参数类型：number/text/enum/boolean
    private String enumFieldCode;   // 枚举值来源字段库字段编码
    private String unit;            // 单位
    private Boolean isCritical;     // 是否关键参数
    private String designValue;     // 设计值/额定值
    private BigDecimal upperLimit;  // 报警上限
    private BigDecimal lowerLimit;  // 报警下限
    private Long templateId;        // 关联模板ID
    private String templateSnapshot; // 保存时模板快照（JSON）
    private Integer sortOrder;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
