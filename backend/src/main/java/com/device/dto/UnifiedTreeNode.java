package com.device.dto;

import com.device.entity.EquipmentArchiveFolder;
import lombok.Data;
import java.util.ArrayList;
import java.util.List;

/**
 * 统一树节点DTO
 * 支持归档文件夹节点和设备节点的混合树
 */
@Data
public class UnifiedTreeNode {

    /** 节点类型: "folder" | "device" */
    private String nodeType;

    // ── 文件夹节点字段 ──
    private Long id;
    private String name;

    // ── 设备节点字段（复用 EquipmentTreeNode 的字段） ──
    private String code;
    private String aliases;
    private String processLocation;
    private String model;
    private String category;
    private Integer status;
    private String location;
    private String manufacturerName;
    private String partType;

    /** 子节点列表 */
    private List<UnifiedTreeNode> children;

    /** 层级深度 */
    private Integer levelDepth;

    /** 是否有子节点 */
    private Boolean hasChildren;

    // ── 工厂方法 ──

    public static UnifiedTreeNode folder(EquipmentArchiveFolder folder) {
        UnifiedTreeNode node = new UnifiedTreeNode();
        node.setNodeType("folder");
        node.setId(folder.getId());
        node.setName(folder.getName());
        node.setChildren(new ArrayList<>());
        node.setHasChildren(false);
        return node;
    }

    public static UnifiedTreeNode device(EquipmentTreeNode device) {
        UnifiedTreeNode node = new UnifiedTreeNode();
        node.setNodeType("device");
        node.setId(device.getId());
        node.setName(device.getName());
        node.setCode(device.getCode());
        node.setAliases(device.getAliases());
        node.setProcessLocation(device.getProcessLocation());
        node.setModel(device.getModel());
        node.setCategory(device.getCategory());
        node.setStatus(device.getStatus());
        node.setLocation(device.getLocation());
        node.setManufacturerName(device.getManufacturerName());
        node.setPartType(device.getPartType());
        node.setLevelDepth(device.getLevelDepth());
        node.setHasChildren(device.getHasChildren());

        // 递归转换子设备
        List<UnifiedTreeNode> deviceChildren = new ArrayList<>();
        if (device.getChildren() != null) {
            for (EquipmentTreeNode child : device.getChildren()) {
                deviceChildren.add(UnifiedTreeNode.device(child));
            }
        }
        node.setChildren(deviceChildren);
        return node;
    }
}
