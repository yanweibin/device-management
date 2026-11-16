package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 通用文档表（设备/型号共用）。
 */
@Data
@TableName("equipment_document_generic")
public class EquipmentDocumentGeneric {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 所有者类型：EQUIPMENT / MODEL */
    private String ownerType;

    /** 所有者ID */
    private Long ownerId;

    /** 标签ID */
    private Long tagId;

    /** 文件名 */
    private String fileName;

    /** 显示名称 */
    private String displayName;

    /** 文件访问URL */
    private String fileUrl;

    /** 文件大小（字节） */
    private Long fileSize;

    /** MIME 类型 */
    private String mimeType;

    /** 文件哈希 */
    private String fileHash;

    /** 权限：VIEW_ONLY / DOWNLOADABLE */
    private String permission;

    /** 当前版本号 */
    private Integer currentVersion;

    /** 是否已删除（逻辑删除） */
    private Integer isDeleted;

    /** 备注 */
    private String remark;

    /** 创建人 */
    private String createdBy;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    /** 标签名称（非持久化，查询返回用） */
    @TableField(exist = false)
    private String tagName;

    /** 标签颜色（非持久化，查询返回用） */
    @TableField(exist = false)
    private String tagColor;
}
