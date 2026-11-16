package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 施工通知单实体
 * 对应 construction_notice 表
 */
@Data
@TableName("construction_notice")
public class ConstructionNotice {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 关联大修计划 */
    private Long planId;

    /** 关联检修项目（可选） */
    private Long itemId;

    /** 文件号 如: 生产调度〔2026〕48号 */
    private String fileNo;

    /** 车间 */
    private String workshop;

    /** 施工单位ID */
    private Long contractorId;

    /** 施工单位名称 */
    private String contractorName;

    /** 安装单位负责人 姓名+电话 */
    private String supervisorInstall;

    /** 施工单位安全员 姓名+电话 */
    private String supervisorSafety;

    /** 现场项目负责人 姓名+电话 */
    private String supervisorSite;

    /** 质量监督负责人 默认: 宗 建 平 18057992768 */
    private String supervisorQuality;

    /** 安全监督负责人 默认: 阎 生 跃 15207856052 */
    private String supervisorSafetyAdmin;

    /** 施工期限-开始 */
    private LocalDate periodStart;

    /** 施工期限-结束 */
    private LocalDate periodEnd;

    /** 工程名称及检修内容 */
    private String projectName;

    /** 施工内容 */
    private String constructionContent;

    /** 派送 默认: 生产调度中心、设备保全科、安保科、烧成车间、施工单位 */
    private String dispatch;

    /** 末尾日期 如: 二〇二六年六月七日 */
    private String endDate;

    /** 送报 默认: 总经理、施工单位 */
    private String reportTo;

    /** 制作日期 */
    private LocalDate createdDate;

    /** 发送份数 */
    private Integer copies;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
