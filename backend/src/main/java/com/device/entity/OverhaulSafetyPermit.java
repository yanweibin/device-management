package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("overhaul_safety_permit")
public class OverhaulSafetyPermit {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long planId;
    private Long itemId;
    /** 关联施工通知单（严格一对一，主从同步的"主"） */
    private Long noticeId;
    private String permitNo;
    private String fileNo;
    private String projectName;
    private String workTime;
    private String workContent;
    private String workUnit;
    private Integer workersCount;
    private String risks;
    private String measures;
    private String siteLeader;
    private String safetyLeader;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
