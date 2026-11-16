package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 吊车使用记录表头
 * 1 条记录 = 同一天（use_date）+ 同一车牌号（plate_no）
 */
@Data
@TableName("crane_usage_record")
public class CraneUsageRecord {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 使用日期 */
    private LocalDate useDate;

    /** 车牌号 */
    private String plateNo;

    /** 使用部门，引用 maintenance.workshop 的 code */
    private String workshop;

    /** 规格 */
    private String spec;

    /** 负责人 */
    private String operator;

    /** 使用内容 */
    private String content;

    /** 备注 */
    private String remark;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
