package com.device.dto;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;

public class EmergencyRepairDTO {

    @Data
    public static class RecordDTO {
        private Long id;
        private Long equipmentId;
        private String equipmentName;
        private String equipmentNo;
        private String recordNo;
        private String faultDescription;
        private String faultCause;
        private LocalDateTime repairStartTime;
        private LocalDateTime repairEndTime;
        private String handlingResult;
        private String status;
        private String repairMethod;
        private Long externalContractorId;
        private String externalContractorName;
        private String acceptance;
        private String workshop;
        private String remark;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
        private List<PartDTO> parts;
        private List<SubEquipmentDTO> subEquipmentList;
        private Integer partCount;
    }

    @Data
    public static class SubEquipmentDTO {
        private Long id;
        private Long repairId;
        private Long equipmentId;
        private String equipmentName;
        private String equipmentNo;
        private LocalDateTime createdAt;
    }

    @Data
    public static class PartDTO {
        private Long id;
        private Long repairId;
        private Long subEquipmentId;
        private String subEquipmentName;
        private String partSourceType;
        private String partName;
        private String partModel;
        private String partSpec;
        private Integer quantity;
        private String unit;
        private String partSource;
        private String oldPartCondition;
        private String remark;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Data
    public static class PartSourceDTO {
        private Long equipmentId;
        private String equipmentName;
        private String equipmentNo;
        private Long modelId;
        private String modelName;
        private String modelSpec;
        private String modelUnit;
    }

    @Data
    public static class CreateRequest {
        private Long equipmentId;
        private String faultDescription;
        private String faultCause;
        private LocalDateTime repairStartTime;
        private LocalDateTime repairEndTime;
        private String handlingResult;
        private String status;
        private String repairMethod;
        private Long externalContractorId;
        private String acceptance;
        private String workshop;
        private String remark;
        private List<Long> subEquipmentIds;
        private List<PartDTO> parts;
    }

    @Data
    public static class StatsDTO {
        private Long totalCount;
        private java.util.Map<String, Long> byStatus;
        private java.util.Map<String, Long> byWorkshop;
        private List<java.util.Map<String, Object>> byMonth;
        private List<PartFrequency> topParts;
        private Double avgRepairDuration;
    }

    @Data
    public static class PartFrequency {
        private String partName;
        private Long count;
    }
}
