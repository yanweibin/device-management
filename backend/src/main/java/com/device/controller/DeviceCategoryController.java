package com.device.controller;

import com.device.common.Result;
import com.device.entity.DeviceCategory;
import com.device.service.DeviceCategoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/device-category")
@RequiredArgsConstructor
public class DeviceCategoryController {

    private final DeviceCategoryService deviceCategoryService;

    @GetMapping("/tree")
    public Result<List<DeviceCategory>> getTree() {
        return Result.ok(deviceCategoryService.getTree());
    }

    @PostMapping("/category")
    public Result<DeviceCategory> addCategory(@RequestBody DeviceCategory category) {
        return Result.ok(deviceCategoryService.addCategory(category));
    }

    @PutMapping("/category/{id}")
    public Result<DeviceCategory> updateCategory(@PathVariable Long id, @RequestBody DeviceCategory category) {
        category.setId(id);
        return Result.ok(deviceCategoryService.updateCategory(category));
    }

    @DeleteMapping("/category/{id}")
    public Result<Void> deleteCategory(@PathVariable Long id) {
        deviceCategoryService.deleteCategory(id);
        return Result.ok();
    }
}
