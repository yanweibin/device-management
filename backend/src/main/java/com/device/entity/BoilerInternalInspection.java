package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 锅炉内部检验记录（特种设备管理 - 锅炉内检模块）。
 * 一条记录 = 一次停炉状态下的检验：一般为内部检验（每2年），
 * 水压试验作为「检验性质」并入本表（特殊/替代检验，无法内检时每3年）。
 * 法规依据 TSG 11-2020 / TSG G7002-2015。
 * 独立于外部检验：各自到期、各自回写台账对应到期日字段。
 */
@Data
@TableName("boiler_internal_inspection")
public class BoilerInternalInspection {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 锅炉ID */
    private Long boilerId;

    /** 检验性质（引用 special_equipment.boiler_internal_nature：内部检验/水压试验） */
    private String inspectionNature;

    /** 检验日期（停炉状态下） */
    private LocalDate inspectionDate;

    /** 检验结论（引用 special_equipment.calibration_result） */
    private String conclusion;

    /** 检验机构 */
    private String agency;

    /** 检验报告编号 */
    private String reportNo;

    /** 检验报告附件URL */
    private String reportUrl;

    /** 检验周期(月)，内部检验默认24、水压试验默认36 */
    private Integer inspectionCycleMonths;

    /** 下次内检日期（检验日期 + 周期） */
    private LocalDate nextInspectionDate;

    /** 停炉开始日期 */
    private LocalDate outageStart;

    /** 停炉结束日期 */
    private LocalDate outageEnd;

    /** 缺陷与整改情况 */
    private String defect;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
