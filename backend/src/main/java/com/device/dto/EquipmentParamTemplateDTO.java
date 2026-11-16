package com.device.dto;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class EquipmentParamTemplateDTO {
    private Long id;
    private String category;
    private String standardCategoryCode;
    private String paramKey;
    private String paramType;
    private String unit;
    private Boolean isCritical;
    private String designValue;
    private BigDecimal upperLimit;
    private BigDecimal lowerLimit;
    private String paramGroup;
    private String enumFieldCode;
    private Integer sortOrder;
    private String remark;
    private Boolean enabled;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
