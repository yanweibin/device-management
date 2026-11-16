package com.device.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 窑筒体厚度测量 台账 DTO
 */
public class KilnShellMeasureDTO {

    /** 一组测点（录入表格的一行，4 个测量点） */
    @Data
    public static class GroupDTO {
        private BigDecimal p1;
        private BigDecimal p2;
        private BigDecimal p3;
        private BigDecimal p4;
        /** 以下两个由服务端计算回填，前端提交时可不传 */
        private BigDecimal avgValue;
        private BigDecimal wearPercent;
    }

    /** 一个节段（含若干组测点） */
    @Data
    public static class SectionDTO {
        /** 节段序号，从 1 起（窑尾 → 窑头） */
        private Integer seq;
        private String name;
        private BigDecimal originalThickness;
        private BigDecimal expectedThickness;
        private List<GroupDTO> groups;
    }

    /** 台账列表行（轻量，不含节段明细） */
    @Data
    public static class RecordDTO {
        private Long id;
        private LocalDate measureDate;
        private String drafter;
        private Integer sectionCount;
        private Integer groupCount;
        private Integer filledGroupCount;
        private Integer warnGroupCount;
        private Integer negativeGroupCount;
        /** 现场检测图片张数（列表页只显示数量，不返回 URL 列表） */
        private Integer photoCount;
        private String notes;
        private String remark;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    /** 记录详情（列表行 + 节段明细 + 图片） */
    @Data
    @EqualsAndHashCode(callSuper = true)
    public static class DetailDTO extends RecordDTO {
        private List<SectionDTO> sections;
        /** 现场检测图片 URL 列表 */
        private List<String> photos;
    }

    /** 新增 / 更新请求 */
    @Data
    public static class SaveRequest {
        private LocalDate measureDate;
        private String drafter;
        private String notes;
        private String remark;
        /** 现场检测图片 URL 列表（由前端先调 /api/upload 拿到 url 后回填） */
        private List<String> photos;
        private List<SectionDTO> sections;
    }
}
