package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("workshop")
public class Workshop {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String code;
    @NotBlank(message = "车间名称不能为空")
    private String name;
    private String remark;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
