package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("partner_contact")
public class PartnerContact {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long partnerId;
    private String name;
    private String phone;
    private String idCard;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
