package com.device.dto;

import lombok.Data;
import java.time.LocalDateTime;

/**
 * 字段选项值 DTO
 */
@Data
public class FieldOptionDTO {
    
    private Long id;
    
    /** 所属字段编码 */
    private String fieldCode;

    /** 父选项ID */
    private Long parentId;

    /** 层级深度（0=根） */
    private Integer depth;

    /** 子选项列表（树形结构用） */
    private java.util.List<FieldOptionDTO> children;

    /** 选项显示标签 */
    private String label;
    
    /** 选项值（存储值） */
    private String value;
    
    /** 排序号 */
    private Integer sortOrder;
    
    /** 是否启用 */
    private Boolean isEnabled;
    
    /** 是否默认选中 */
    private Boolean isDefault;
    
    /** 备注说明 */
    private String remark;
    
    /** 引用计数（用于删除检查） */
    private Long refCount;
    
    private LocalDateTime createdAt;
    
    private LocalDateTime updatedAt;
}
