package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("acceptance_attachment")
public class AcceptanceAttachment {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long itemId;
    private Long planId;
    private String fileName;
    private String filePath;
    private Long fileSize;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime uploadedAt;
}
