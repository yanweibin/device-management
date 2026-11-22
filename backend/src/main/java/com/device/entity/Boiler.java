package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 锅炉台账（特种设备管理）。
 * 锅炉类型：水泥窑AQC余热锅炉 / 水泥窑SP卧式余热锅炉。
 * 检验记录已拆分为两个独立模块：外部检验(boiler_external_inspection)、
 * 内部检验(boiler_internal_inspection)，各自回写本台账对应的到期日字段。
 */
@Data
@TableName("boiler")
public class Boiler {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 设备编号 */
    private String deviceNo;

    /** 设备代码 */
    private String deviceCode;

    /** 设备名称 */
    private String name;

    /** 锅炉类型（引用 special_equipment.boiler_type） */
    private String boilerType;

    /** 产品编号 */
    private String productNo;

    /** 规格型号 */
    private String model;

    /** 制造单位 */
    private String manufacturer;

    /** 制造日期 */
    private LocalDate manufactureDate;

    /** 额定蒸发量(t/h) */
    private String ratedEvaporation;

    /** 额定蒸汽压力(MPa) */
    private String ratedPressure;

    /** 额定蒸汽温度(℃) */
    private String ratedTemperature;

    /** 使用登记证编号 */
    private String registerNo;

    /** 登记日期 */
    private LocalDate registerDate;

    /** 安装位置 */
    private String installLocation;

    /** 使用状态（引用 special_equipment.tank_status） */
    private String status;

    /** 责任人 */
    private String responsiblePerson;

    /** 上次外部检验日期（由外检模块回写） */
    private LocalDate lastExternalInspectionDate;

    /** 下次外部检验日期（由外检模块回写，每年） */
    private LocalDate nextExternalInspectionDate;

    /** 上次内部检验日期（由内检模块回写） */
    private LocalDate lastInternalInspectionDate;

    /** 下次内部检验日期（由内检模块回写，一般每2年） */
    private LocalDate nextInternalInspectionDate;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
