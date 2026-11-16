package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 储气罐设备台账（特种设备管理）
 */
@Data
@TableName("air_tank")
public class AirTank {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 设备编号 */
    private String deviceNo;

    /** 设备名称 */
    private String name;

    /** 设备类别（默认：储气罐） */
    private String category;

    /** 规格型号 */
    private String model;

    /** 设计压力 */
    private String designPressure;

    /** 工作压力 */
    private String workingPressure;

    /** 容积 */
    private String volume;

    /** 设计温度 */
    private String designTemperature;

    /** 介质（默认：空气） */
    private String medium;

    /** 制造单位 */
    private String manufacturer;

    /** 产品编号 */
    private String productNo;

    /** 制造日期 */
    private LocalDate manufactureDate;

    /** 投用日期 */
    private LocalDate putIntoUseDate;

    /** 使用登记证编号 */
    private String registerNo;

    /** 登记日期 */
    private LocalDate registerDate;

    /** 安装位置 */
    private String installLocation;

    /** 使用状态 */
    private String status;

    /** 责任人 */
    private String responsiblePerson;

    /** 上次定期检验日期（逐台录入） */
    private LocalDate lastInspectionDate;

    /** 下次定期检验日期（留空时由后端按 上次定期检验日期 + 定检周期 自动计算，可手动覆盖） */
    private LocalDate nextPeriodicInspectionDate;

    /** 定检周期（年，保留1位小数）——从设备类别统一配置自动继承，不落库 */
    @TableField(exist = false)
    private java.math.BigDecimal inspectionCycleYears;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
