package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 通用文档操作日志表。
 */
@Data
@TableName("equipment_document_generic_log")
public class EquipmentDocumentGenericLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 文档ID */
    private Long documentId;

    /** 操作类型：UPLOAD/DOWNLOAD/PREVIEW/DELETE/RENAME/PERMISSION_CHANGE/VERSION_UPLOAD */
    private String action;

    /** 操作详情 */
    private String detail;

    /** 操作人 */
    private String operator;

    /** 操作IP */
    private String ipAddress;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
