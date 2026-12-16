package com.device.dto;

import lombok.Data;

/** 密码修改/重置请求：本人改密需 oldPassword，管理员重置只需 newPassword */
@Data
public class PasswordUpdateRequest {
    private String oldPassword;
    private String newPassword;
}
