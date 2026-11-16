package com.device.dto;

import lombok.Data;
import java.util.List;

@Data
public class ResolveTemplateDTO {
    private Long standardCategoryId;
    private String standardCategoryName;
    private String standardCategoryCode;
    private Boolean matched;
    private List<EquipmentParamTemplateDTO> templates;
    private List<CategorySuggestDTO> suggestions;
}
