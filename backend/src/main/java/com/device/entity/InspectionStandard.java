package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("inspection_standard")
public class InspectionStandard {
    @TableId(type = IdType.AUTO)
    private Long id;

    private String checkItemType;
    private String equipmentName;
    private String part;
    private String positionNo;
    private String material;
    private BigDecimal standardValue;
    private BigDecimal qualifiedThreshold;
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
