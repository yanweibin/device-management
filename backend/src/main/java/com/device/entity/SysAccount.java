package com.device.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 系统账号 */
@Data
@TableName("sys_account")
public class SysAccount {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 登录账号（唯一） */
    private String username;

    /** 密码散列（PBKDF2-HMAC-SHA256） */
    private String passwordHash;

    /** 姓名/显示名 */
    private String displayName;

    /** 所属账号分组ID */
    private Long groupId;

    /** 是否超级管理员：1 是，0 否 */
    private Integer isAdmin;

    /** 状态：1 启用，0 禁用 */
    private Integer status;

    private String remark;

    private LocalDateTime lastLoginAt;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;
}
