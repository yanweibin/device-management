package com.device.dto;

import lombok.Data;
import java.util.List;

/**
 * 设备树形节点DTO
 * 包含前端树组件必需的字段及筛选所需字段
 */
@Data
public class EquipmentTreeNode {

    /** 设备ID */
    private Long id;

    /** 设备编号 */
    private String code;

    /** 设备名称 */
    private String name;

    /** 设备别名 */
    private String aliases;

    /** 工艺位置 */
    private String processLocation;

    /** 设备型号 */
    private String model;

    /** 设备类别 */
    private String category;

    /** 状态：1=在用 0=停用 */
    private Integer status;

    /** 物理位置 */
    private String location;

    /** 制造厂家名称 */
    private String manufacturerName;

    /** 件型：0=标准件 1=易损件 2=关键件 */
    private String partType;

    /** 父设备ID（树构建用，不返回给前端） */
    private Long parentId;

    /** 子节点列表 */
    private List<EquipmentTreeNode> children;

    /** 层级深度（从1开始） */
    private Integer levelDepth;

    /** 是否有子节点 */
    private Boolean hasChildren;
}
