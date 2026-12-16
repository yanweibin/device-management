package com.device.dto;

import com.device.entity.Boiler;
import com.device.entity.BoilerInspectionRecord;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.ArrayList;
import java.util.List;

/** 锅炉台账 + 检验记录一体返回，避免前端 N+1 请求 */
@Data
@EqualsAndHashCode(callSuper = true)
public class BoilerDTO extends Boiler {

    private List<BoilerInspectionRecord> inspections = new ArrayList<>();
}
