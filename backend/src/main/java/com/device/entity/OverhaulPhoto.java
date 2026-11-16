package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@TableName("overhaul_photo")
public class OverhaulPhoto {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long logId;
    private Long itemId;
    private Long planId;
    private LocalDate logDate;
    private String photoUrl;
    private String photoName;
    private Long photoSize;
    private Integer sortOrder;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
