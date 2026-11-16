package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@TableName("equipment_param_template")
public class EquipmentParamTemplate {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String category;        // 设备类别
    private String standardCategoryCode; // 标准类型编码（关联 device_category.code）
    private String paramKey;        // 参数名称
    private String paramType;       // 参数类型：number/text/enum/boolean
    private String unit;            // 单位
    private Boolean isCritical;     // 是否关键参数
    private String designValue;     // 设计值/额定值
    private BigDecimal upperLimit;  // 报警上限
    private BigDecimal lowerLimit;  // 报警下限
    private String paramGroup;      // 参数分组
    private String enumFieldCode;   // 枚举值来源字段库字段编码（如 equipment.enum_cooling_method）
    private Integer sortOrder;      // 排序号
    private String remark;          // 备注
    @TableField("is_enabled")
    private Boolean enabled;        // 是否启用
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    /** 枚举值列表（仅前端传参用，不持久化到数据库） */
    @TableField(exist = false)
    private List<String> enumValues;
}
