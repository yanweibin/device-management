package com.device.dto;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public class OverhaulDTO {

    @Data
    public static class PlanDTO {
        private Long id;
        private String planName;
        private LocalDate startDate;
        private LocalDate endDate;
        private LocalDate actualEndDate;
        private String status;
        private String remark;
        private LocalDateTime createdAt;
        // 关联统计
        private Integer itemCount;
        private Integer avgCompletion;
    }

    @Data
    public static class ItemDTO {
        private Long id;
        private Long planId;
        private Long equipmentId;
        private Integer seqNo;
        private String workshop;
        private String deviceName;
        private String workContent;
        private Boolean isOutsource;
        private String contractor;
        private Integer planWorkers;
        private LocalDate planStartDate;
        private LocalDate planEndDate;
        private Integer planDays;
        private Integer sortOrder;
        /** 阶段：prepare/working/acceptance/done */
        private String phase;
        /** 验收结论 JSON */
        private String acceptance;
        /** 问题记录 JSON */
        private String issues;
        /** 备件消耗 JSON */
        private String materials;
        // 最新进度
        private BigDecimal latestCompletion;
        private LocalDate latestLogDate;
        // 子设备/配件清单（JSON 字符串）
        private String subItems;
        // 每日日志列表（详情时使用）
        private List<DailyLogDTO> dailyLogs;
    }

    @Data
    public static class DailyLogDTO {
        private Long id;
        private Long itemId;
        private Long planId;
        private LocalDate logDate;
        private BigDecimal completionRate;
        private String progressDesc;
        private String remark;
        private LocalDateTime createdAt;
        // 照片列表
        private List<PhotoDTO> photos;
    }

    @Data
    public static class PhotoDTO {
        private Long id;
        private Long logId;
        private Long itemId;
        private Long planId;
        private LocalDate logDate;
        private String photoUrl;
        private String photoName;
        private Long photoSize;
        private Integer sortOrder;
        private LocalDateTime createdAt;
    }

    /** 备品备件 DTO */
    @Data
    public static class SparePartDTO {
        private Long id;
        private Long itemId;
        private Long planId;
        private String name;
        private Long equipmentId;
        private Long modelId;
        private String source;
        private Long sparePartId;
        private Integer qty;
        private String unit;
        private String type;
        private LocalDate scheduledDate;
        private LocalDate actualDate;
        private String status;
        private Integer sortOrder;
    }

    /** 保存/更新日报的请求体 */
    @Data
    public static class SaveDailyLogRequest {
        private Long itemId;
        private LocalDate logDate;
        private BigDecimal completionRate;
        private String progressDesc;
        private String remark;
        // 照片URL列表（已上传，传URL）
        private List<PhotoInput> photos;

        @Data
        public static class PhotoInput {
            private String photoUrl;
            private String photoName;
            private Long photoSize;
        }
    }
}
