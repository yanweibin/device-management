package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("operation_log")
public class OperationLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String username;
    private String operationType;
    private String targetType;
    private Long targetId;
    private String targetName;
    private String details;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
