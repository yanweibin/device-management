package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 设备归档文件夹（树形组织节点）
 * 纯结构节点，仅用于设备树的分类组织
 */
@Data
@TableName("equipment_archive_folder")
public class EquipmentArchiveFolder {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 文件夹名称 */
    private String name;

    /** 父文件夹ID（支持无限嵌套） */
    private Long parentId;

    /** 排序号 */
    private Integer sortOrder;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
