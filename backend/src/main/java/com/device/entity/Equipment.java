package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@TableName("equipment")
public class Equipment {
    @TableId(type = IdType.AUTO)
    private Long id;

    /** 设备编号（唯一） */
    @NotBlank(message = "设备编号不能为空")
    private String code;

    /** 设备名称 */
    @NotBlank(message = "设备名称不能为空")
    private String name;

    /** 设备别名，多个用顿号/逗号分隔 */
    private String aliases;

    /** 设备类别（如：主机、传动部件、阀门等） */
    private String category;

    /** 所属归档文件夹ID */
    private Long archiveFolderId;

    /** 设备层级路径（如：主机A>传动系统>齿轮箱） */
    private String path;

    /** 父设备 ID（顶级设备为 null） */
    @TableField(updateStrategy = FieldStrategy.IGNORED)
    private Long parentId;

    /** 所属车间 ID */
    private Long workshopId;

    /** 设备物理位置描述 */
    private String location;

    /** 工艺位置（级联路径，如：烧成区域/窑头） */
    private String processLocation;

    /** 制造厂家 ID（关联 partner 表） */
    private Long manufacturerId;

    /** 制造厂家（旧字段，保留用于兼容） */
    @TableField(exist = false)
    private String manufacturer;

    private String model;

    /** 规格 */
    private String spec;

    /** 数量（数字） */
    private java.math.BigDecimal quantityNum;

    /** 数量单位（如：台、套、个等） */
    private String quantityUnit;

    /** 数量（旧字段，保留用于兼容） */
    @TableField(exist = false)
    private String quantity;
    private LocalDate useDate;

    /** 合同 ID（关联 contract 表） */
    private Long contractId;

    /** 合同号（旧字段，保留用于兼容） */
    @TableField(exist = false)
    private String contractNo;

    /** 厂家电话（旧字段，保留用于兼容） */
    @TableField(exist = false)
    private String manufacturerPhone;

    /** 厂址（旧字段，保留用于兼容） */
    @TableField(exist = false)
    private String manufacturerAddr;

    /** 状态：1=在用 0=停用 */
    private Integer status;

    /** 添加来源：equipment_list=从设备清单选择, manual=手动创建 */
    private String addSource;

    /** 是否易损件：1=是 0=否 */
    private Integer isVulnerable;

    /** 件型：0=标准件 1=易损件 2=关键件 */
    private String partType;

    /** ABC分类: A/B/C */
    private String abcClass;

    /** 资产编号 */
    private String assetCode;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    /** 子设备数量（查询时动态计算，非数据库字段） */
    @TableField(exist = false)
    private Integer childCount;
}
