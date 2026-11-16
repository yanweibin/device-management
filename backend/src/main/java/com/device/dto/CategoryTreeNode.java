package com.device.dto;

import lombok.Data;
import java.util.List;

@Data
public class CategoryTreeNode {
    /** antd Tree 需要的 key（String 类型） */
    private String key;
    /** antd Tree 需要的 title */
    private String title;
    private Long id;
    private String code;
    private String name;
    private Long parentId;
    private Integer sortOrder;
    private Boolean isActive;
    private List<CategoryTreeNode> children;
}
