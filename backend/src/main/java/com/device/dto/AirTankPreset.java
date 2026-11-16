package com.device.dto;

import com.device.entity.AirTank;
import com.device.entity.SafetyValve;
import com.device.entity.PressureGauge;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.ArrayList;
import java.util.List;

/**
 * 储气罐预设数据（classpath:preset/air-tank-preset.json 的反序列化结构）。
 * 三个列表：tanks（储气罐）、safetyValves（安全阀）、pressureGauges（压力表）。
 * 阀/表通过 tankDeviceNo 指定绑定到哪台储气罐（按设备编号匹配）。
 */
@Data
public class AirTankPreset {

    private List<AirTank> tanks = new ArrayList<>();
    private List<ValveItem> safetyValves = new ArrayList<>();
    private List<GaugeItem> pressureGauges = new ArrayList<>();

    @Data
    @EqualsAndHashCode(callSuper = true)
    public static class ValveItem extends SafetyValve {
        /** 绑定到哪台储气罐（设备编号，导入时解析为 tank_id） */
        private String tankDeviceNo;
    }

    @Data
    @EqualsAndHashCode(callSuper = true)
    public static class GaugeItem extends PressureGauge {
        /** 绑定到哪台储气罐（设备编号，导入时解析为 tank_id） */
        private String tankDeviceNo;
    }
}
