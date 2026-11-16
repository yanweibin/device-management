package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 锅炉定期检验记录（特种设备管理）。
 * 一条记录 = 一次定期检验（外部检验/内部检验/水压试验），含检验报告归档信息。
 */
@Data
@TableName("boiler_inspection_record")
public class BoilerInspectionRecord {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 锅炉ID */
    private Long boilerId;

    /** 检验日期 */
    private LocalDate inspectionDate;

    /** 检验类型（引用 special_equipment.boiler_inspection_type） */
    private String inspectionType;

    /** 检验结论（引用 special_equipment.calibration_result） */
    private String conclusion;

    /** 检验机构 */
    private String agency;

    /** 检验报告编号 */
    private String reportNo;

    /** 检验报告附件URL */
    private String reportUrl;

    /** 下次检验周期(月) */
    private Integer inspectionCycleMonths;

    /** 下次检验日期 */
    private LocalDate nextInspectionDate;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
