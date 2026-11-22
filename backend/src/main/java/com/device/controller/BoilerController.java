package com.device.controller;

import com.device.common.Result;
import com.device.entity.Boiler;
import com.device.service.BoilerService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 锅炉管理 REST 接口。
 * 基础路径：/special-equipment/boilers
 */
@RestController
@RequestMapping("/special-equipment/boilers")
@RequiredArgsConstructor
public class BoilerController {

    private final BoilerService boilerService;

    @GetMapping
    public Result<List<Boiler>> list(@RequestParam(required = false) String keyword,
                                     @RequestParam(required = false) String boilerType,
                                     @RequestParam(required = false) String status) {
        return Result.ok(boilerService.list(keyword, boilerType, status));
    }

    @GetMapping("/{id}")
    public Result<Boiler> get(@PathVariable Long id) {
        Boiler b = boilerService.get(id);
        if (b == null) return Result.fail(404, "锅炉不存在");
        return Result.ok(b);
    }

    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody Boiler boiler) {
        return Result.ok(Map.of("id", boilerService.create(boiler)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody Boiler boiler) {
        boilerService.update(id, boiler);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        boilerService.delete(id);
        return Result.ok();
    }
}
