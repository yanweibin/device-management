package com.device.dto;

import lombok.Data;
import java.util.List;

@Data
public class UnmappedItemDTO {
    private String sourceType;
    private String sourceCategory;
    private Long frequency;
    /** 源数据引用列表（设备或型号的 id/name/code，最多5条，用于前端展示及跳转详情页） */
    private List<SourceRef> sourceRefs;

    @Data
    public static class SourceRef {
        private Long id;
        private String name;
        private String code;
        /** 设备型号名称（仅 EQUIPMENT 类型有值） */
        private String model;
        /** 设备分类路径（仅 EQUIPMENT 类型有值） */
        private String category;
    }
}
