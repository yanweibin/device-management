package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 独立验收单实体（脱离检修项目 1:1 绑定）
 * 对应 acceptance_record 表
 */
@Data
@TableName("acceptance_record")
public class AcceptanceRecord {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联检修计划（可选挂靠） */
    private Long planId;

    /** 关联检修项目（可选挂靠） */
    private Long itemId;

    /** 关联合同ID（可选） */
    private Long contractId;

    /** 合同编号 */
    private String contractNo;

    /** 工程名称 */
    private String projectName;

    /** 施工单位 */
    private String contractor;

    /** 负责人 */
    private String leader;

    /** 工程详细地址 */
    private String address;

    /** 开工日期 */
    private LocalDate startDate;

    /** 竣工日期 */
    private LocalDate endDate;

    /** 验收日期 */
    private LocalDate acceptanceDate;

    /** 工程量/验收范围 */
    private String quantity;

    /** 完整验收单 JSON（含照片 base64） */
    private String acceptanceJson;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
