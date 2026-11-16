package com.device.dto;

import lombok.Data;

/**
 * 批量映射请求中的单项，表示一个待映射的来源类型-类别组合。
 */
@Data
public class BatchMappingItem {
    private String sourceType;
    private String sourceCategory;
}
