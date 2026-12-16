package com.device.dto;

import lombok.Data;

import java.time.LocalDateTime;

/** 账号列表/详情输出（不含密码散列） */
@Data
public class AccountDTO {
    private Long id;
    private String username;
    private String displayName;
    private Long groupId;
    private String groupName;
    private Boolean isAdmin;
    private Integer status;
    private String remark;
    private LocalDateTime lastLoginAt;
    private LocalDateTime createdAt;
}
