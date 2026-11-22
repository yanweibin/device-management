package com.device.controller;

import com.device.common.Result;
import com.device.entity.BoilerInternalInspection;
import com.device.service.BoilerInternalInspectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 锅炉内部检验 REST 接口（独立模块）。
 * 检验性质含「内部检验」「水压试验」。
 * 基础路径：/special-equipment/boiler-internal-inspections
 */
@RestController
@RequestMapping("/special-equipment/boiler-internal-inspections")
@RequiredArgsConstructor
public class BoilerInternalInspectionController {

    private final BoilerInternalInspectionService service;

    /** 按锅炉查询内检记录 */
    @GetMapping
    public Result<List<BoilerInternalInspection>> list(@RequestParam Long boilerId) {
        return Result.ok(service.listByBoiler(boilerId));
    }

    @GetMapping("/{id}")
    public Result<BoilerInternalInspection> get(@PathVariable Long id) {
        BoilerInternalInspection record = service.get(id);
        if (record == null) return Result.fail(404, "内检记录不存在");
        return Result.ok(record);
    }

    @PostMapping
    public Result<Map<String, Long>> add(@RequestParam Long boilerId,
                                         @RequestBody BoilerInternalInspection record) {
        return Result.ok(Map.of("id", service.add(boilerId, record)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody BoilerInternalInspection record) {
        service.update(id, record);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return Result.ok();
    }
}
