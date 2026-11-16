package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@TableName("contract_attachment")
public class ContractAttachment {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long contractId;
    private String fileName;
    private String fileUrl;
    private Long fileSize;
    // 附件类别：contract-合同, technical-技术文档
    private String category;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
}
