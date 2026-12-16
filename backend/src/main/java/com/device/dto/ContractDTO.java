package com.device.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
public class ContractDTO {

    private Long id;

    @NotBlank(message = "合同编号不能为空")
    @Size(max = 50, message = "合同编号不能超过50个字符")
    private String contractNo;

    @NotBlank(message = "项目名称不能为空")
    @Size(max = 200, message = "项目名称不能超过200个字符")
    private String projectName;

    @Size(max = 500, message = "维修内容不能超过500个字符")
    private String repairContent;

    @NotBlank(message = "签约单位不能为空")
    @Size(max = 200, message = "签约单位不能超过200个字符")
    private String signUnit;

    @NotBlank(message = "合同类型不能为空")
    private String type;

    private String isCompleted;

    private LocalDate signDate;

    @Size(max = 500, message = "备注不能超过500个字符")
    private String remark;

    private BigDecimal totalAmount;

    @Size(max = 50, message = "联系人姓名不能超过50个字符")
    private String contactName;

    @Pattern(regexp = "^1[3-9]\\d{9}$", message = "手机号格式不正确")
    private String contactPhone;

    @Pattern(regexp = "^\\d{17}[\\dXx]$|^$", message = "身份证号格式不正确")
    private String contactIdCard;

    @Valid
    private List<ContractItemDTO> items;

    @Valid
    private List<ContractAttachmentDTO> attachments;

    @Data
    public static class ContractItemDTO {
        private Long id;

        @NotBlank(message = "明细项目名称不能为空")
        private String projectName;

        private String unit;

        @NotNull(message = "数量不能为空")
        @Positive(message = "数量必须大于0")
        private BigDecimal quantity;

        @NotNull(message = "单价不能为空")
        @Positive(message = "单价必须大于0")
        private BigDecimal unitPrice;

        private String projectContent;
        private String remark;
        private BigDecimal amount;
    }

    @Data
    public static class ContractAttachmentDTO {
        @NotBlank(message = "附件名称不能为空")
        private String name;

        private String url;
        private Long size;
        private String category;
    }
}
