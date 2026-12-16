package com.device.dto;

import lombok.Data;

import java.util.List;

/** 权限分配请求（分组或账号独立权限） */
@Data
public class PermissionUpdateRequest {
    private List<String> permissions;
}
