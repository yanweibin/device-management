package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@TableName("overhaul_spare_part")
public class OverhaulSparePart {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long itemId;
    private Long sparePartId;
    private Long planId;
    private String name;
    private Long equipmentId;
    private Long modelId;
    private String source;       // equipment | model | manual
    private Integer qty;
    private String unit;
    private String type;         // replace | repair
    private LocalDate scheduledDate;
    private LocalDate actualDate;
    private String status;       // pending(未到货) | delivered(已到货)
    private Integer sortOrder;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
