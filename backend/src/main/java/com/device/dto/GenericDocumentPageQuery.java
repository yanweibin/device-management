package com.device.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;

/**
 * 通用文档分页查询参数
 */
@Data
@EqualsAndHashCode(callSuper = false)
public class GenericDocumentPageQuery {

    private int page = 1;
    private int pageSize = 20;

    /** 所有者类型：EQUIPMENT / MODEL */
    private String ownerType;

    /** 所有者ID */
    private Long ownerId;

    /** 标签ID */
    private Long tagId;

    /** 关键词：搜索文件名/显示名/备注 */
    private String keyword;

    /** 权限：VIEW_ONLY / DOWNLOADABLE */
    private String permission;
}
