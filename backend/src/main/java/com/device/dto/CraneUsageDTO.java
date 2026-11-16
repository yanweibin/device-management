package com.device.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

/**
 * 吊车使用记录相关 DTO
 *
 * 嵌套静态类：
 * - RecordDTO      记录表头 + sessions 明细
 * - SessionDTO     单个时段（含照片 URL）
 * - CreateRequest  新增/更新请求（表头字段 + sessions）
 * - GroupNode      分组树节点（年→月→日→车牌 四级嵌套）
 */
public class CraneUsageDTO {

    /** 记录表头 + 明细 */
    @Data
    public static class RecordDTO {
        private Long id;
        private LocalDate useDate;
        private String plateNo;
        private String workshop;
        private String spec;
        private String remark;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
        private List<SessionDTO> sessions;
        private List<SettlementPeriodDTO> settlementPeriods;
    }

    /** 单个使用时段 */
    @Data
    public static class SessionDTO {
        private Long id;
        private Long recordId;
        private String content;
        private String operator;
        private LocalTime startTime;
        private LocalTime endTime;
        private BigDecimal durationHours;
        private String startPhotoUrl;
        private String endPhotoUrl;
        private String workOrderUrl;
        private String workshop;
        private Integer sortOrder;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    /** 结算时段 */
    @Data
    public static class SettlementPeriodDTO {
        private Long id;
        private Long recordId;
        private Integer sequenceNo;
        private LocalTime startTime;
        private LocalTime endTime;
        private BigDecimal totalDurationHours;
        private String startPhotoUrl;
        private String endPhotoUrl;
        private Integer includedSessionCount;
        private List<String> workOrderUrls;
        private List<SessionDTO> includedSessions;
        private List<WorkshopUsageDTO> workshopUsage;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    /** 部门使用时间占比 */
    @Data
    public static class WorkshopUsageDTO {
        private String workshop;
        private BigDecimal durationHours;
        private BigDecimal proportion;
    }

    /** 新增/更新请求：表头字段 + sessions（前端不传 id / durationHours） */
    @Data
    public static class CreateRequest {
        private LocalDate useDate;
        private String plateNo;
        private String workshop;
        private String spec;
        private String remark;
        private List<SessionDTO> sessions;
        private Map<String, List<String>> settlementWorkOrders;
    }

    /**
     * 分组树节点（递归）
     * level ∈ {year, month, day, plate}
     * 仅最末级 plate 节点携带 records（List<RecordDTO>）
     */
    @Data
    public static class GroupNode {
        private String level;
        private String key;
        private String label;
        private Long count;
        private List<GroupNode> children;
        private List<RecordDTO> records;
    }
}
