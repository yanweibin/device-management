package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@TableName("overhaul_item")
public class OverhaulItem {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long planId;
    private Long equipmentId;

    private Integer seqNo;
    private String workshop;
    private String deviceName;
    private String workContent;
    private Boolean isOutsource;
    private String contractor;
    private Integer planWorkers;
    private LocalDate planStartDate;
    private LocalDate planEndDate;
    private Integer planDays;
    private Integer sortOrder;

    /** 子设备/配件清单 JSON：[{"equipmentId":1,"name":"电机","type":"replace"},...] */
    private String subItems;

    /** 阶段：prepare/working/acceptance/done */
    private String phase;

    /** 验收结论 JSON：{"conclusion":"","acceptor":"","date":""} */
    private String acceptance;

    /** 问题记录 JSON：[{"desc":"","solution":"","createdAt":""}] */
    private String issues;

    /** 备件消耗 JSON：[{"name":"","qty":0,"unit":""}] */
    private String materials;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
