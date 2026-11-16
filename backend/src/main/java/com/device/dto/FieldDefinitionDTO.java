package com.device.dto;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 字段定义 DTO
 */
@Data
public class FieldDefinitionDTO {
    
    private Long id;
    
    /** 所属模块编码 */
    private String moduleCode;
    
    /** 模块名称 */
    private String moduleName;
    
    /** 字段编码 */
    private String code;
    
    /** 字段名称 */
    private String name;
    
    /** 字段描述 */
    private String description;
    
    /** 控件类型 */
    private String controlType;
    
    /** 排序号 */
    private Integer sortOrder;
    
    /** 是否启用 */
    private Boolean isEnabled;
    
    /** 是否系统内置 */
    private Boolean isSystem;
    
    /** 选项值列表 */
    private List<FieldOptionDTO> options;
    
    private LocalDateTime createdAt;
    
    private LocalDateTime updatedAt;
}
