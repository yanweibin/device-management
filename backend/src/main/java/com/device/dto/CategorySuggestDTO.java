package com.device.dto;

import lombok.Data;

@Data
public class CategorySuggestDTO {
    private Long id;
    private String code;
    private String name;
    private Double similarity;
}
