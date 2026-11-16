package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 设备技术文档
 */
@Data
@TableName("equipment_document")
public class EquipmentDocument {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 所属设备ID */
    private Long equipmentId;

    /** 分类标签ID */
    private Long tagId;

    /** 原始文件名 */
    private String fileName;

    /** 显示名称(可重命名) */
    private String displayName;

    /** 文件访问URL */
    private String fileUrl;

    /** 文件大小(字节) */
    private Long fileSize;

    /** MIME类型 */
    private String mimeType;

    /** 文件SHA-256哈希 */
    private String fileHash;

    /** 权限: VIEW_ONLY / DOWNLOADABLE */
    private String permission;

    /** 当前版本号 */
    private Integer currentVersion;

    /** 备注说明 */
    private String remark;

    /** 排序 */
    private Integer sortOrder;

    /** 逻辑删除: 0=正常, 1=已删除 */
    @TableLogic
    private Integer isDeleted;

    /** 上传人 */
    private String createdBy;

    /** 上传时间 */
    private LocalDateTime createdAt;

    /** 更新时间 */
    private LocalDateTime updatedAt;

    // ---- 非数据库字段 ----

    /** 分类标签名称(JOIN查询) */
    @TableField(exist = false)
    private String tagName;

    /** 分类标签颜色 */
    @TableField(exist = false)
    private String tagColor;
}
