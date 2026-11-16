package com.device.dto;

import com.device.entity.AirTank;
import com.device.entity.SafetyValve;
import com.device.entity.PressureGauge;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.ArrayList;
import java.util.List;

/**
 * 储气罐台账 + 其绑定的安全阀/压力表（列表/详情一体返回，避免 N+1）。
 * 到期状态由前端根据 next_calibration_date 实时计算。
 */
@Data
@EqualsAndHashCode(callSuper = true)
public class AirTankDTO extends AirTank {

    /** 已绑定的安全阀 */
    private List<SafetyValve> safetyValves = new ArrayList<>();

    /** 已绑定的压力表 */
    private List<PressureGauge> pressureGauges = new ArrayList<>();
}
