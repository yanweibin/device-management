package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

/**
 * 通用文档版本历史表。
 */
@Data
@TableName("equipment_document_generic_version")
public class EquipmentDocumentGenericVersion {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 文档ID */
    private Long documentId;

    /** 版本号 */
    private Integer versionNum;

    /** 文件名 */
    private String fileName;

    /** 文件访问URL */
    private String fileUrl;

    /** 文件大小 */
    private Long fileSize;

    /** 文件哈希 */
    private String fileHash;

    /** 变更说明 */
    private String changeNote;

    /** 创建人 */
    private String createdBy;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
