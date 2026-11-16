package com.device.controller;

import com.device.common.Result;
import com.device.entity.InspectionCycleConfig;
import com.device.service.InspectionCycleConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/inspection-cycle-config")
@RequiredArgsConstructor
public class InspectionCycleConfigController {

    private final InspectionCycleConfigService inspectionCycleConfigService;

    @GetMapping
    public Result<List<InspectionCycleConfig>> list() {
        return Result.ok(inspectionCycleConfigService.listAll());
    }

    @PostMapping
    public Result<InspectionCycleConfig> save(@RequestBody InspectionCycleConfig config) {
        return Result.ok(inspectionCycleConfigService.saveByCategory(config.getCategory(), config.getCycleYears()));
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        inspectionCycleConfigService.deleteById(id);
        return Result.ok();
    }
}
