package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 测点模板（设备 → 部位 → 位置列表）
 * 一行一条，part 分组、position_no 为位置名
 * layout = row-position：行=部位-位置，列=测点（默认矩阵）
 * layout = col-part   ：行=位置，列=部位（如窑头排风机，部位即检测项，单值录入）
 */
@Data
@TableName("inspection_template")
public class InspectionTemplate {
    @TableId(type = IdType.AUTO)
    private Long id;

    private String checkItemType;
    private String equipmentName;
    /** 矩阵布局: row-position / col-part */
    private String layout;
    private String measurePoints;
    /** 区块名（col-part 下分区，如 主体 / 蜗壳Q345） */
    private String blockName;
    /** 顶部材质说明（跨所有数据列的横条） */
    private String materialNote;
    private String part;
    private String positionNo;
    private BigDecimal standardValue;
    private Integer sortNo;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
