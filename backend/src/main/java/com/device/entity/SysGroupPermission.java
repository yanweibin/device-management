package com.device.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 账号分组权限（一个分组可拥有多个模块/功能权限） */
@Data
@TableName("sys_group_permission")
public class SysGroupPermission {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long groupId;

    /** 权限编码：模块:功能，例如 equipment:create */
    private String permissionCode;

    private LocalDateTime createdAt;
}
