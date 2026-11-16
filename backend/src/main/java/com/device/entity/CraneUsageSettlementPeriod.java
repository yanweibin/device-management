package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;

/**
 * 吊车使用记录结算时段
 * 同一记录（record_id）内按开始时间升序生成序号 sequence_no
 */
@Data
@TableName("crane_usage_settlement_period")
public class CraneUsageSettlementPeriod {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联 crane_usage_record.id */
    private Long recordId;

    /** 同一记录内序号，从 1 开始 */
    private Integer sequenceNo;

    /** 合并后最早开始时间 */
    private LocalTime startTime;

    /** 合并后最晚结束时间 */
    private LocalTime endTime;

    /** 累计时长（小时），保留 2 位小数 */
    private BigDecimal totalDurationHours;

    /** 最早开始时段的开始照片 URL */
    private String startPhotoUrl;

    /** 最晚结束时段的结束照片 URL */
    private String endPhotoUrl;

    /** 包含原时段数 */
    private Integer includedSessionCount;

    /** 作业单图片URL列表（JSON数组） */
    private String workOrderUrls;

    /** 部门使用时间占比JSON：[{"workshop":"部门","durationHours":2.5,"proportion":0.625}] */
    private String workshopUsage;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
