package com.device.dto;

import com.baomidou.mybatisplus.annotation.TableField;
import com.device.entity.EquipmentParam;
import com.device.entity.GenericEquipment;
import lombok.Data;
import java.util.List;

@Data
public class GenericEquipmentDTO extends GenericEquipment {
    /** 技术参数列表 */
    @TableField(exist = false)
    private List<EquipmentParam> params;

    /** 子设备数量 */
    @TableField(exist = false)
    private Integer childCount;

    /** 被引用数量 */
    @TableField(exist = false)
    private Integer referenceCount;

    /** 制造厂家名称 */
    @TableField(exist = false)
    private String manufacturerName;

    /** 被引用的产线设备列表 */
    @TableField(exist = false)
    private List<ReferencedEquipment> referencedEquipments;

    /** 子通用设备列表（树结构用） */
    @TableField(exist = false)
    private List<GenericEquipmentDTO> children;

    /**
     * 被引用的产线设备摘要信息
     */
    @Data
    public static class ReferencedEquipment {
        private Long equipmentId;
        private String equipmentName;
        private String equipmentCode;
        private String workshopName;
        private String location;
    }
}
