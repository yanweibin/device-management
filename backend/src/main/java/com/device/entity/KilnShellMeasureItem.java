package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 窑筒体测点明细（子表）
 * 一行 = 一个节段的一组测点（4 个测量点，对应圆周 0°/90°/180°/270°）
 * 属于某条测量记录 {@link KilnShellMeasure}
 */
@Data
@TableName("kiln_shell_measure_item")
public class KilnShellMeasureItem {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long measureId;
    private Integer sectionSeq;
    private String sectionName;
    private BigDecimal originalThickness;
    private BigDecimal expectedThickness;
    private Integer groupIndex;

    private BigDecimal p1;
    private BigDecimal p2;
    private BigDecimal p3;
    private BigDecimal p4;
    private BigDecimal avgValue;
    private BigDecimal wearPercent;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
