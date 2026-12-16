package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 锅炉定期检验记录（复用历史表 boiler_inspection_record）。
 * inspection_type：外部检验 / 内部检验 / 水压试验；
 * 下次检验日期 = 检验日期 + inspection_cycle_months（周期按现场台账原值保留）。
 */
@Data
@TableName("boiler_inspection_record")
public class BoilerInspectionRecord {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 所属锅炉 boiler.id */
    private Long boilerId;

    /** 检验日期 */
    private LocalDate inspectionDate;

    /** 检验类型：外部检验/内部检验/水压试验 */
    private String inspectionType;

    /** 检验结论 */
    private String conclusion;

    /** 检验机构 */
    private String agency;

    /** 检验报告编号 */
    private String reportNo;

    /** 检验报告附件URL */
    private String reportUrl;

    /** 检验周期(月) */
    private Integer inspectionCycleMonths;

    /** 下次检验日期（系统自动计算） */
    private LocalDate nextInspectionDate;

    /** 备注（含缺陷与整改） */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
