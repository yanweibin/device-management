package com.device.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class SparePartDTO {

    private Long id;

    @NotBlank(message = "备件名称不能为空")
    @Size(max = 200, message = "备件名称不能超过200个字符")
    private String name;

    private String category;

    @Size(max = 200, message = "规格型号不能超过200个字符")
    private String spec;

    @Size(max = 100, message = "型号不能超过100个字符")
    private String model;

    @Size(max = 20, message = "单位不能超过20个字符")
    private String unit;

    @Size(max = 50, message = "图号不能超过50个字符")
    private String drawingNo;

    @Size(max = 50, message = "材质不能超过50个字符")
    private String material;

    @Size(max = 200, message = "适用设备不能超过200个字符")
    private String applicableEquipment;

    @Size(max = 500, message = "备注不能超过500个字符")
    private String remark;
}
