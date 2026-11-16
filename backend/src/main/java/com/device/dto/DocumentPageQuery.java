package com.device.dto;

import lombok.Data;

/**
 * 技术文档分页查询参数
 */
@Data
public class DocumentPageQuery {
    /** 页码 */
    private int page = 1;

    /** 每页条数 */
    private int pageSize = 20;

    /** 设备ID */
    private Long equipmentId;

    /** 分类标签ID */
    private Long tagId;

    /** 搜索关键词 */
    private String keyword;

    /** 权限筛选 */
    private String permission;
}
