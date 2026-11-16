package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 设备检查测量记录（主表）
 * 一条记录 = 同一检修批次 + 同一风机名称；测点见 {@link InspectionRecordPoint}
 */
@Data
@TableName("inspection_record")
public class InspectionRecord {
    @TableId(type = IdType.AUTO)
    private Long id;

    private String checkItemType;
    private String batchName;
    private String equipmentName;
    private LocalDate inspectDate;
    private String inspector;
    private String reviewer;
    private String remark;
    private String measurePoints;
    private String photos;
    private String layoutMode;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
