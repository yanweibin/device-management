package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 设备检查测点明细（子表）
 * 属于某条测量记录 {@link InspectionRecord}，一行一个测点
 */
@Data
@TableName("inspection_record_point")
public class InspectionRecordPoint {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long recordId;
    private String part;
    private String positionNo;
    private String measurePoint;
    private String material;
    private BigDecimal standardValue;
    private BigDecimal actualValue;
    private BigDecimal wearValue;
    private Integer isQualified;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
