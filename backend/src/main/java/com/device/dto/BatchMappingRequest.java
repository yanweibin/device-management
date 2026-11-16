package com.device.dto;

import lombok.Data;
import java.util.List;

/**
 * 批量映射请求 DTO。
 * 前端发送 { items: [{sourceType, sourceCategory}], standardCategoryId }。
 */
@Data
public class BatchMappingRequest {
    private List<BatchMappingItem> items;
    private Long standardCategoryId;
}
