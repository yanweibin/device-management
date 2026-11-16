package com.device.controller;

import com.device.common.Result;
import com.device.entity.EquipmentParamHistory;
import com.device.service.EquipmentParamHistoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/equipment")
@RequiredArgsConstructor
public class EquipmentParamHistoryController {

    private final EquipmentParamHistoryService historyService;

    @GetMapping("/{equipmentId}/param-history")
    public Result<List<EquipmentParamHistory>> getHistory(@PathVariable Long equipmentId) {
        return Result.ok(historyService.getHistoryByEquipment(equipmentId));
    }
}
