package com.device.dto;

import lombok.Data;

/**
 * 设备分页查询参数 DTO
 * <p>
 * 将 EquipmentController.page() 的 15 个 @RequestParam 封装为单一对象，
 * 方便扩展和维护。
 */
@Data
public class EquipmentPageQuery {

    /** 页码（从 1 开始） */
    private int page = 1;

    /** 每页条数 */
    private int pageSize = 20;

    /** 父设备 ID（层级钻取） */
    private Long parentId;

    /** 全局搜索关键词 */
    private String keyword;

    /** 车间 ID 筛选 */
    private Long workshopId;

    /** 搜索字段（限定搜索范围） */
    private String searchField;

    /** 高级筛选：设备编码 */
    private String codeFilter;

    /** 高级筛选：设备名称 */
    private String nameFilter;

    /** 高级筛选：别名 */
    private String aliasesFilter;

    /** 高级筛选：安装位置 */
    private String locationFilter;

    /** 高级筛选：型号 */
    private String modelFilter;

    /** 高级筛选：设备类别 */
    private String categoryFilter;

    /** 高级筛选：设备状态 */
    private String statusFilter;

    /** 高级筛选：工艺位置 */
    private String processLocationFilter;

    /** 高级筛选：件型 */
    private String partTypeFilter;

    /** 高级筛选：制造商 */
    private String manufacturerNameFilter;

    /** 是否搜索所有层级（true = 全局搜索） */
    private boolean includeAllLevels = false;

    /** 仅查询未归档设备（archive_folder_id IS NULL） */
    private Boolean unarchivedOnly;
}
