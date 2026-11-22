package com.device.controller;

import com.device.common.Result;
import com.device.entity.BoilerExternalInspection;
import com.device.service.BoilerExternalInspectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 锅炉外部检验 REST 接口（独立模块）。
 * 基础路径：/special-equipment/boiler-external-inspections
 */
@RestController
@RequestMapping("/special-equipment/boiler-external-inspections")
@RequiredArgsConstructor
public class BoilerExternalInspectionController {

    private final BoilerExternalInspectionService service;

    /** 按锅炉查询外检记录 */
    @GetMapping
    public Result<List<BoilerExternalInspection>> list(@RequestParam Long boilerId) {
        return Result.ok(service.listByBoiler(boilerId));
    }

    @GetMapping("/{id}")
    public Result<BoilerExternalInspection> get(@PathVariable Long id) {
        BoilerExternalInspection record = service.get(id);
        if (record == null) return Result.fail(404, "外检记录不存在");
        return Result.ok(record);
    }

    @PostMapping
    public Result<Map<String, Long>> add(@RequestParam Long boilerId,
                                         @RequestBody BoilerExternalInspection record) {
        return Result.ok(Map.of("id", service.add(boilerId, record)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody BoilerExternalInspection record) {
        service.update(id, record);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return Result.ok();
    }
}
