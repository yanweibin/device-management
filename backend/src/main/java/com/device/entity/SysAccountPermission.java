package com.device.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 账号独立权限（在所属分组权限之外，单独为账号追加授权） */
@Data
@TableName("sys_account_permission")
public class SysAccountPermission {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long accountId;

    /** 权限编码：模块:功能 */
    private String permissionCode;

    private LocalDateTime createdAt;
}
