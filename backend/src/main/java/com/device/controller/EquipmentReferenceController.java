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
     * 新格式：items: [{genericId, remark?}]；兼容旧格式：genericIds: [id, ...]
     */
    @PostMapping("/batch-create")
    public Result<Void> batchCreate(@RequestBody Map<String, Object> body) {
        Long equipmentId = body.get("equipmentId") != null
                ? ((Number) body.get("equipmentId")).longValue() : null;

        List<EquipmentReferenceService.ReferenceItem> items = new java.util.ArrayList<>();
        Object rawItems = body.get("items");
        if (rawItems instanceof List<?> itemList) {
            for (Object o : itemList) {
                if (o instanceof Map<?, ?> m && m.get("genericId") instanceof Number gid) {
                    EquipmentReferenceService.ReferenceItem item = new EquipmentReferenceService.ReferenceItem();
                    item.setGenericId(gid.longValue());
                    Object remark = m.get("remark");
                    item.setRemark(remark != null ? remark.toString() : null);
                    items.add(item);
                }
            }
        } else {
            // 旧格式兼容：仅通用设备ID列表，无备注
            @SuppressWarnings("unchecked")
            List<Number> rawIds = (List<Number>) body.get("genericIds");
            if (rawIds != null) {
                for (Number id : rawIds) {
                    EquipmentReferenceService.ReferenceItem item = new EquipmentReferenceService.ReferenceItem();
                    item.setGenericId(id.longValue());
                    items.add(item);
                }
            }
        }

        if (equipmentId == null || items.isEmpty()) {
            return Result.fail(400, "equipmentId 和 items（或 genericIds）不能为空");
        }

        equipmentReferenceService.batchCreate(equipmentId, items);
        return Result.ok();
    }

    /**
     * 更新引用关系的配件备注（传空字符串或 null 即清空）
     */
    @PutMapping("/{id}/remark")
    public Result<Void> updateRemark(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Object remark = body.get("remark");
        equipmentReferenceService.updateRemark(id, remark != null ? remark.toString() : null);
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
