package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 文档操作日志
 */
@Data
@TableName("equipment_document_log")
public class EquipmentDocumentLog {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联文档ID */
    private Long documentId;

    /** 操作类型: UPLOAD/DOWNLOAD/PREVIEW/DELETE/RENAME/PERMISSION_CHANGE/VERSION_UPLOAD */
    private String action;

    /** 操作详情 */
    private String detail;

    /** 操作人 */
    private String operator;

    /** IP地址 */
    private String ipAddress;

    /** 操作时间 */
    private LocalDateTime createdAt;
}
