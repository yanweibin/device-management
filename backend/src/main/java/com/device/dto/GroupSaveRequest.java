package com.device.dto;

import lombok.Data;

/** 新增/编辑账号分组请求 */
@Data
public class GroupSaveRequest {
    private String groupName;
    private String description;
}
