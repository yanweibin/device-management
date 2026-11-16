package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import java.time.LocalDateTime;

/**
 * 字段管理 - 选项值
 */
@Data
@EqualsAndHashCode(callSuper = false)
@TableName("field_option")
public class FieldOption {
    
    @TableId(type = IdType.AUTO)
    private Long id;
    
    /** 所属字段编码 */
    private String fieldCode;

    /** 父选项ID */
    private Long parentId;

    /** 层级深度（0=根） */
    private Integer depth;

    /** 选项显示标签 */
    private String label;
    
    /** 选项值（存储值） */
    private String value;
    
    /** 排序号 */
    private Integer sortOrder;
    
    /** 是否启用: 1=启用 0=禁用 */
    @TableField("is_enabled")
    private Boolean enabled;
    
    /** 是否默认选中: 1=是 0=否 */
    @TableField("is_default")
    private Boolean defaultOption;
    
    /** 备注说明 */
    private String remark;
    
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
