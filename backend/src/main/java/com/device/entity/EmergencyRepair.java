package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("emergency_repair")
public class EmergencyRepair {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long equipmentId;
    private String recordNo;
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

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
