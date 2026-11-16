package com.device.dto;

import lombok.Data;

@Data
public class CategoryMappingDTO {
    private Long id;
    private String sourceType;
    private String sourceCategory;
    private Long standardCategoryId;
    private String standardCategoryName;
    private String standardCategoryCode;
    private String matchRule;
}
