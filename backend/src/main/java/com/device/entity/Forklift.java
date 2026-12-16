package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 叉车台账（特种设备管理，场（厂）内专用机动车辆）。
 * 下次检验日期由系统按「上次检验日期 + 类别定检周期」自动计算，不落库编辑。
 */
@Data
@TableName("forklift")
public class Forklift {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 设备代码（特种设备代码，文本存储） */
    private String deviceCode;

    /** 设备名称 */
    private String name;

    /** 设备品种 */
    private String deviceType;

    /** 制造单位 */
    private String manufacturer;

    /** 产品编号 */
    private String productNo;

    /** 产品型号规格 */
    private String model;

    /** 使用登记证编号（可空：新购设备待登记） */
    private String registerNo;

    /** 车牌号（场内/厂内，可空） */
    private String plateNo;

    /** 制造日期 */
    private LocalDate manufactureDate;

    /** 投用日期 */
    private LocalDate putIntoUseDate;

    /** 使用登记日期 */
    private LocalDate registerDate;

    /** 额定起重量(t) */
    private BigDecimal ratedLoad;

    /** 上次检验日期 */
    private LocalDate lastInspectionDate;

    /** 下次检验日期（系统自动计算） */
    private LocalDate nextInspectionDate;

    /** 检验结论 */
    private String inspectionResult;

    /** 检验报告编号 */
    private String reportNo;

    /** 使用状态 */
    private String status;

    /** 使用地点 */
    private String location;

    /** 责任人/安全管理人员 */
    private String responsiblePerson;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    /** 类别继承的定检周期（年，非数据库字段，查询时填充） */
    @TableField(exist = false)
    private BigDecimal inspectionCycleYears;
}
