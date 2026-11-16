package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 文档版本历史
 */
@Data
@TableName("equipment_document_version")
public class EquipmentDocumentVersion {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联文档ID */
    private Long documentId;

    /** 版本号(从1开始递增) */
    private Integer versionNum;

    /** 文件名 */
    private String fileName;

    /** 文件URL */
    private String fileUrl;

    /** 文件大小(字节) */
    private Long fileSize;

    /** 文件SHA-256 */
    private String fileHash;

    /** 变更说明 */
    private String changeNote;

    /** 上传人 */
    private String createdBy;

    /** 创建时间 */
    private LocalDateTime createdAt;
}
