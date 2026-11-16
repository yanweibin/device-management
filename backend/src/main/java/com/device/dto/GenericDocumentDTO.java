package com.device.dto;

import lombok.Data;
import java.time.LocalDateTime;

/**
 * 通用文档 DTO（用于设备/型号文档统一返回）
 */
@Data
public class GenericDocumentDTO {
    private Long id;
    private String ownerType;
    private Long ownerId;
    private Long tagId;
    private String tagName;
    private String tagColor;
    private String fileName;
    private String displayName;
    private String fileUrl;
    private Long fileSize;
    private String mimeType;
    private String fileHash;
    private String permission;
    private Integer currentVersion;
    private String remark;
    private String createdBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
