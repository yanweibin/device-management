package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 安全阀台账（特种设备管理）。
 * 通过 tank_id 与储气罐建立一对多绑定（null = 备用/未绑定）。
 */
@Data
@TableName("safety_valve")
public class SafetyValve {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 出厂编号 */
    private String factoryNo;

    /** 规格型号 */
    private String spec;

    /** 公称通径 DN */
    private String nominalDiameter;

    /** 整定压力(MPa) */
    private String setPressure;

    /** 制造单位 */
    private String manufacturer;

    /** 校验/检定单位 */
    private String calibrationUnit;

    /** 本次校验日期 */
    private LocalDate calibrationDate;

    /** 校验周期（月） */
    private Integer calibrationCycleMonths;

    /** 下次校验日期 */
    private LocalDate nextCalibrationDate;

    /** 校验结论 */
    private String calibrationResult;

    /** 报告编号 */
    private String reportNo;

    /** 证书附件URL */
    private String certificateUrl;

    /** 使用状态 */
    private String status;

    /** 绑定储气罐 air_tank.id */
    private Long tankId;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    /** 所属储气罐名称（非数据库字段，查询时填充） */
    @TableField(exist = false)
    private String tankName;
}
