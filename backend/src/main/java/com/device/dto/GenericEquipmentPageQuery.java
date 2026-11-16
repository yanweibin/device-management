package com.device.dto;

import lombok.Data;

@Data
public class GenericEquipmentPageQuery {
    private Integer page = 1;
    private Integer pageSize = 20;
    private String category;
    private String keyword;
    private String status;
}
