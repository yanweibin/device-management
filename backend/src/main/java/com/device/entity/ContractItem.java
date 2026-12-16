package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("contract_item")
public class ContractItem {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long contractId;
    private String projectName;
    private String unit;
    private BigDecimal quantity;
    private BigDecimal unitPrice;
    private String projectContent;
    private String remark;
    private BigDecimal amount;
    private Integer sortOrder;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
