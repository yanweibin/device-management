package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("generic_equipment")
public class GenericEquipment {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String code;
    @NotBlank(message = "名称不能为空")
    private String name;
    @NotBlank(message = "类别不能为空")
    private String category;
    private String model;
    private String spec;
    private String partType;
    private String abcClass;
    private String quantityUnit;
    private Long manufacturerId;
    private Long parentId;
    private String path;
    private String description;
    private String imageUrl;
    private String status;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
