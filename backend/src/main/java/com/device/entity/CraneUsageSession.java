package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;

/**
 * 吊车使用时段明细（一对多，依附于 crane_usage_record）
 * 照片以 URL 字符串直接存储于本表，不另建照片表。
 */
@Data
@TableName("crane_usage_session")
public class CraneUsageSession {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联 crane_usage_record.id */
    private Long recordId;

    /** 使用内容 */
    private String content;

    /** 负责人 */
    private String operator;

    /** 开始时间（当日时刻 HH:mm） */
    private LocalTime startTime;

    /** 结束时间（当日时刻 HH:mm） */
    private LocalTime endTime;

    /** 使用时长(小时)，由后端按 end-start 重算，保留 1 位小数 */
    private BigDecimal durationHours;

    /** 开始照片 URL */
    private String startPhotoUrl;

    /** 结束照片 URL */
    private String endPhotoUrl;

    /** 作业单照片 URL */
    private String workOrderUrl;

    /** 使用部门 */
    private String workshop;

    /** 时段排序 */
    private Integer sortOrder;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
