package com.device.dto;

import lombok.Data;

/**
 * 参数同步预览条目
 * 用于前端预览弹窗展示通用设备参数与继承设备参数的对比
 */
@Data
public class SyncPreviewItem {
    /** 继承设备ID */
    private Long equipmentId;
    /** 继承设备名称 */
    private String equipmentName;
    /** 参数记录ID */
    private Long paramId;
    /** 参数键名 */
    private String paramKey;
    /** 参数分组 */
    private String paramGroup;
    /** 通用设备当前值（新值） */
    private String currentValue;
    /** 继承设备当前保存的值 */
    private String inheritedValue;
    /** 是否有差异 */
    private Boolean isDifferent;
    /** 是否已被手动覆盖（is_inherited=0，不可同步） */
    private Boolean isManuallyOverridden;
}
