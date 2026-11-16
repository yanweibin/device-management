package com.device.common;

import lombok.Data;

@Data
public class PageQuery {
    private Integer page = 1;
    private Integer pageSize = 20;
    private String keyword;
    private String sortField;
    private String sortOrder;
}
