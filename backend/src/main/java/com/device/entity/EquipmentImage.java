package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("equipment_image")
public class EquipmentImage {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 所属设备ID */
    private Long equipmentId;

    /** 图片类型：appearance=外观照片，nameplate=铭牌照片 */
    private String imageType;

    /** 原始文件名 */
    private String fileName;

    /** 显示名称（可自定义命名） */
    private String displayName;

    /** 可访问URL */
    private String fileUrl;

    /** 文件大小(字节) */
    private Long fileSize;

    /** 是否封面图（仅外观照片有效）：1=是，0=否 */
    private Integer isCover;

    /** 排序 */
    private Integer sortOrder;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
