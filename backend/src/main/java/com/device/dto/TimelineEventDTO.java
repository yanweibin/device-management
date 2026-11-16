package com.device.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TimelineEventDTO {

    /** 事件类型：CREATE/PARAM_CHANGE/DOCUMENT/MAINTENANCE/EMERGENCY_REPAIR/SPARE_PART/STATUS_CHANGE */
    private String eventType;

    /** 事件发生时间 */
    private LocalDateTime eventTime;

    /** 事件标题 */
    private String title;

    /** 事件简要描述 */
    private String description;

    /** 关联记录ID */
    private Long relatedId;

    /** 关联类型（用于跳转） */
    private String relatedType;

    /** 前端颜色标识 */
    private String color;
}
