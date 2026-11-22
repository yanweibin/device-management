package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 锅炉外部检验记录（特种设备管理 - 锅炉外检模块）。
 * 一条记录 = 一次外部检验：锅炉运行状态下进行，每年一次。
 * 法规依据 TSG 11-2020 / TSG G7002-2015。
 * 独立于内部检验：各自到期、各自回写台账对应到期日字段。
 */
@Data
@TableName("boiler_external_inspection")
public class BoilerExternalInspection {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 锅炉ID */
    private Long boilerId;

    /** 检验日期（运行状态下） */
    private LocalDate inspectionDate;

    /** 检验结论（引用 special_equipment.calibration_result） */
    private String conclusion;

    /** 检验机构 */
    private String agency;

    /** 检验报告编号 */
    private String reportNo;

    /** 检验报告附件URL */
    private String reportUrl;

    /** 检验周期(月)，法规默认12 */
    private Integer inspectionCycleMonths;

    /** 下次外检日期（检验日期 + 周期） */
    private LocalDate nextInspectionDate;

    /** 缺陷与整改情况 */
    private String defect;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
