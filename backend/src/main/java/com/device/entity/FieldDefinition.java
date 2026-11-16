package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import java.time.LocalDateTime;

/**
 * 字段管理 - 字段定义
 */
@Data
@EqualsAndHashCode(callSuper = false)
@TableName("field_definition")
public class FieldDefinition {
    
    @TableId(type = IdType.AUTO)
    private Long id;
    
    /** 所属模块编码 */
    private String moduleCode;
    
    /** 字段编码（唯一，格式: module_code.field_code） */
    private String code;
    
    /** 字段名称 */
    private String name;
    
    /** 字段描述 */
    private String description;
    
    /** 控件类型: select=下拉选择 radio=单选 checkbox=多选 */
    private String controlType;
    
    /** 排序号 */
    private Integer sortOrder;
    
    /** 是否启用: 1=启用 0=禁用 */
    @TableField("is_enabled")
    private Boolean enabled;
    
    /** 是否系统内置: 1=是 0=否 */
    @TableField("is_system")
    private Boolean isSystem;
    
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
