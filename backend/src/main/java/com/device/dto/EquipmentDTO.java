package com.device.dto;

import com.baomidou.mybatisplus.annotation.TableField;
import com.device.entity.Equipment;
import com.device.entity.EquipmentParam;
import lombok.Data;
import java.util.List;

@Data
public class EquipmentDTO extends Equipment {
    /** 技术参数列表 */
    @TableField(exist = false)
    private List<EquipmentParam> params;
    /** 子设备数量（用于列表显示） */
    @TableField(exist = false)
    private Integer childCount;
    /** 车间名称（关联显示） */
    @TableField(exist = false)
    private String workshopName;
    /** 制造厂家名称（关联显示） */
    @TableField(exist = false)
    private String manufacturerName;
    /** 合同信息（关联显示：合同编号-项目名称） */
    @TableField(exist = false)
    private String contractInfo;
    /** 封面图URL（列表页展示用） */
    @TableField(exist = false)
    private String coverImageUrl;
    /** 层级深度（动态计算：顶级=1，子级=2，孙级=3…） */
    @TableField(exist = false)
    private Integer levelDepth;
    /** 当前所属父设备名称（选择子设备模态框显示用） */
    @TableField(exist = false)
    private String parentName;
    /** 溯源顶级设备ID（若无父级则为自身ID） */
    @TableField(exist = false)
    private Long rootEquipmentId;
    /** 通用设备库引用关系ID（仅 addSource=generic_library 的子设备有值） */
    @TableField(exist = false)
    private Long referenceId;
    /** 配件备注（引用关系上的备注，如：用于活动端），可空 */
    @TableField(exist = false)
    private String referenceRemark;
}
