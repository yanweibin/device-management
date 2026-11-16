package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 压力表台账（特种设备管理）。
 * 通过 tank_id 与储气罐建立一对多绑定（null = 备用/未绑定）。
 */
@Data
@TableName("pressure_gauge")
public class PressureGauge {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 编号/位号 */
    private String gaugeNo;

    /** 量程/规格型号 */
    private String spec;

    /** 精度等级 */
    private String accuracy;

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

    /** 证书编号 */
    private String certificateNo;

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
