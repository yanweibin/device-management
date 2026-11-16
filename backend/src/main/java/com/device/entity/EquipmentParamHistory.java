package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 设备参数版本历史实体。
 * 每次参数变更时保存完整快照，支持按 ownerType + ownerId 追溯。
 */
@Data
@TableName("equipment_param_history")
public class EquipmentParamHistory {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 设备ID（旧字段，兼容已有数据） */
    private Long equipmentId;

    /** 所属类型: equipment / generic_equipment */
    private String ownerType;

    /** 所属ID */
    private Long ownerId;

    /** 参数键名 */
    private String paramKey;

    /** 旧值 */
    private String oldValue;

    /** 新值 */
    private String newValue;

    /** 参数值快照（当前完整值） */
    private String paramValue;

    /** 设计值快照 */
    private String designValue;

    /** 报警上限快照 */
    private BigDecimal upperLimit;

    /** 报警下限快照 */
    private BigDecimal lowerLimit;

    /** 单位快照 */
    private String unit;

    /** 参数类型快照 */
    private String paramType;

    /** 是否关键参数快照 */
    private Boolean isCritical;

    /** 变更人 */
    private String changedBy;

    /** 变更时间 */
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime changedAt;

    /** 备注 */
    private String remark;
}
