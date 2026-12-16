package com.device.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 账号分组 */
@Data
@TableName("sys_account_group")
public class SysAccountGroup {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 分组名称（唯一） */
    private String groupName;

    /** 分组说明 */
    private String description;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;
}
