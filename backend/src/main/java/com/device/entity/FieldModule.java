package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import java.time.LocalDateTime;

/**
 * 字段管理 - 模块定义
 */
@Data
@EqualsAndHashCode(callSuper = false)
@TableName("field_module")
public class FieldModule {
    
    @TableId(type = IdType.AUTO)
    private Long id;
    
    /** 模块编码（唯一） */
    private String code;
    
    /** 模块名称 */
    private String name;
    
    /** 模块描述 */
    private String description;
    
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
