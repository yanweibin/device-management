package com.device.dto;

import lombok.Data;
import java.util.List;

@Data
public class PartnerDTO {
    private Long id;
    private String name;
    private String remark;
    private List<PartnerContactDTO> contacts;
}
