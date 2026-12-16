package com.device.dto;

import lombok.Data;

import java.time.LocalDateTime;

/** 账号分组输出 */
@Data
public class GroupDTO {
    private Long id;
    private String groupName;
    private String description;
    private Long accountCount;
    private Integer permissionCount;
    private LocalDateTime createdAt;
}
