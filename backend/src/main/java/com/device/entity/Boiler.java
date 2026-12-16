package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 锅炉台账（特种设备管理，单页模块）。
 * 复用历史表 boiler；检验明细在 boiler_inspection_record。
 * 下次外检/内检日期由检验记录自动回写，不在表单手工维护。
 */
@Data
@TableName("boiler")
public class Boiler {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 设备编号 */
    private String deviceNo;

    /** 设备代码（锅炉注册代码，文本存储） */
    private String deviceCode;

    /** 设备名称 */
    private String name;

    /** 锅炉类型/设备品种 */
    private String boilerType;

    /** 产品编号 */
    private String productNo;

    /** 产品型号规格 */
    private String model;

    /** 制造单位 */
    private String manufacturer;

    /** 制造日期 */
    private LocalDate manufactureDate;

    /** 投产日期 */
    private LocalDate putIntoUseDate;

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

    /** 安装/使用位置 */
    private String installLocation;

    /** 使用状态 */
    private String status;

    /** 责任人 */
    private String responsiblePerson;

    /** 上次定期检验日期（历史通用字段） */
    private LocalDate lastInspectionDate;

    /** 下次定期检验日期（历史通用字段） */
    private LocalDate nextInspectionDate;

    /** 上次外部检验日期 */
    private LocalDate lastExternalInspectionDate;

    /** 下次外部检验日期 */
    private LocalDate nextExternalInspectionDate;

    /** 上次内部检验日期（含水压试验） */
    private LocalDate lastInternalInspectionDate;

    /** 下次内部检验日期（含水压试验） */
    private LocalDate nextInternalInspectionDate;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
