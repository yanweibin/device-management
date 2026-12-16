package com.device.dto;

import lombok.Data;

/** 新增/编辑账号请求 */
@Data
public class AccountSaveRequest {
    private String username;
    private String password;
    private String displayName;
    private Long groupId;
    private Integer status;
    private String remark;
}
