package com.device.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.device.common.Result;
import com.device.entity.Equipment;
import com.device.mapper.EquipmentMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final EquipmentMapper equipmentMapper;

    /** 统计概览数据 */
    @GetMapping("/stats")
    public Result<Map<String, Object>> stats() {
        Map<String, Object> data = new HashMap<>();

        // 设备总数
        data.put("totalEquipment", equipmentMapper.selectCount(null));
        // 在用设备数
        data.put("activeEquipment", equipmentMapper.selectCount(
                new LambdaQueryWrapper<Equipment>().eq(Equipment::getStatus, 1)));
        // 顶级设备数（主机）
        data.put("rootEquipment", equipmentMapper.selectCount(
                new LambdaQueryWrapper<Equipment>().isNull(Equipment::getParentId)));

        return Result.ok(data);
    }
}
