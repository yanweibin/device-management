package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 锅炉台账（特种设备管理）。
 * 锅炉类型：水泥窑AQC余热锅炉 / 水泥窑SP卧式余热锅炉。
 * 通过 boiler_inspection_record 建立一对多定期检验记录。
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

    /** 上次定期检验日期 */
    private LocalDate lastInspectionDate;

    /** 下次定期检验日期 */
    private LocalDate nextInspectionDate;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    /** 定期检验记录（非数据库字段，查询时填充） */
    @TableField(exist = false)
    private List<BoilerInspectionRecord> inspectionRecords;
}
