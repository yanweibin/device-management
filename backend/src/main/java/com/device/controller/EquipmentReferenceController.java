package com.device.controller;

import com.device.common.Result;
import com.device.service.EquipmentReferenceService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 设备引用关系 Controller
 * 管理产线设备与通用设备之间的引用关系
 */
@RestController
@RequestMapping("/equipment-references")
@RequiredArgsConstructor
public class EquipmentReferenceController {

    private final EquipmentReferenceService equipmentReferenceService;

    /**
     * 批量创建引用关系
     * 将选中的通用设备批量创建为产线设备的子设备
     */
    @PostMapping("/batch-create")
    public Result<Void> batchCreate(@RequestBody Map<String, Object> body) {
        Long equipmentId = body.get("equipmentId") != null
                ? ((Number) body.get("equipmentId")).longValue() : null;
        @SuppressWarnings("unchecked")
        List<Number> rawIds = (List<Number>) body.get("genericIds");
        List<Long> genericIds = rawIds != null
                ? rawIds.stream().map(Number::longValue).collect(java.util.stream.Collectors.toList())
                : null;

        if (equipmentId == null || genericIds == null || genericIds.isEmpty()) {
            return Result.fail(400, "equipmentId 和 genericIds 不能为空");
        }

        equipmentReferenceService.batchCreate(equipmentId, genericIds);
        return Result.ok();
    }

    /**
     * 查询某通用设备被哪些产线设备引用
     */
    @GetMapping("/by-generic/{id}")
    public Result<List<Map<String, Object>>> getByGenericEquipmentId(@PathVariable Long id) {
        return Result.ok(equipmentReferenceService.getByGenericEquipmentId(id));
    }

    /**
     * 查询某产线设备引用了哪些通用设备
     */
    @GetMapping("/by-equipment/{id}")
    public Result<List<Map<String, Object>>> getByEquipmentId(@PathVariable Long id) {
        return Result.ok(equipmentReferenceService.getByEquipmentId(id));
    }

    /**
     * 删除引用关系
     */
    @DeleteMapping("/{id}")
    public Result<Void> removeReference(@PathVariable Long id) {
        equipmentReferenceService.removeReference(id);
        return Result.ok();
    }
}
