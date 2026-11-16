package com.device.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.device.common.Result;
import com.device.dto.GenericEquipmentDTO;
import com.device.dto.GenericEquipmentPageQuery;
import com.device.dto.SyncExecuteRequest;
import com.device.dto.SyncExecuteResult;
import com.device.dto.SyncPreviewItem;
import com.device.entity.EquipmentParamHistory;
import com.device.service.GenericEquipmentService;
import com.device.service.EquipmentParamHistoryService;
import lombok.RequiredArgsConstructor;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/generic-equipment")
@RequiredArgsConstructor
public class GenericEquipmentController {

    private final GenericEquipmentService genericEquipmentService;
    private final EquipmentParamHistoryService paramHistoryService;

    /** 分页查询通用设备列表 */
    @GetMapping
    public Result<IPage<GenericEquipmentDTO>> page(@ModelAttribute GenericEquipmentPageQuery query) {
        return Result.ok(genericEquipmentService.pageList(query));
    }

    /** 获取通用设备详情 */
    @GetMapping("/{id}")
    public Result<GenericEquipmentDTO> detail(@PathVariable Long id) {
        GenericEquipmentDTO dto = genericEquipmentService.getDetail(id);
        if (dto == null) return Result.fail(404, "通用设备不存在");
        return Result.ok(dto);
    }

    /** 新增通用设备 */
    @PostMapping
    public Result<Void> create(@Valid @RequestBody GenericEquipmentDTO dto) {
        dto.setId(null);
        genericEquipmentService.saveWithParams(dto);
        return Result.ok();
    }

    /** 修改通用设备 */
    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody GenericEquipmentDTO dto) {
        dto.setId(id);
        genericEquipmentService.saveWithParams(dto);
        return Result.ok();
    }

    /** 删除通用设备 */
    @DeleteMapping("/{id}")
    public Result<?> delete(@PathVariable Long id) {
        try {
            genericEquipmentService.deleteWithCheck(id);
            return Result.ok();
        } catch (GenericEquipmentService.ReferenceExistsException e) {
            Map<String, Object> data = new HashMap<>();
            data.put("referenceCount", e.getReferenceCount());
            Result<Map<String, Object>> result = Result.fail(409, e.getMessage());
            result.setData(data);
            return result;
        }
    }

    /** 获取通用设备层级树 */
    @GetMapping("/tree")
    public Result<List<GenericEquipmentDTO>> tree() {
        return Result.ok(genericEquipmentService.getTree());
    }

    /** 参数同步预览 */
    @GetMapping("/{id}/sync-preview")
    public Result<List<SyncPreviewItem>> syncPreview(@PathVariable Long id) {
        return Result.ok(genericEquipmentService.syncPreview(id));
    }

    /** 执行参数同步 */
    @PostMapping("/{id}/sync-execute")
    public Result<SyncExecuteResult> syncExecute(@PathVariable Long id,
                                                  @RequestBody SyncExecuteRequest request) {
        if (request.getEquipmentIds() == null || request.getEquipmentIds().isEmpty()) {
            return Result.fail(400, "equipmentIds 不能为空");
        }
        return Result.ok(genericEquipmentService.syncExecute(id, request.getEquipmentIds()));
    }

    // ==================== Phase 4 新增接口 ====================

    /**
     * 智能推荐：按类别返回最常被引用的通用设备 Top N。
     * GET /api/generic-equipment/recommend?category=轴承&limit=5
     */
    @GetMapping("/recommend")
    public Result<List<GenericEquipmentDTO>> recommend(
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "5") int limit) {
        return Result.ok(genericEquipmentService.recommendByCategory(category, limit));
    }

    /**
     * 冗余检测：检测名称/型号/规格相似的重复记录。
     * GET /api/generic-equipment/duplicates?threshold=0.8
     */
    @GetMapping("/duplicates")
    public Result<List<GenericEquipmentService.DuplicatePair>> duplicates(
            @RequestParam(defaultValue = "0.8") double threshold) {
        return Result.ok(genericEquipmentService.detectDuplicates(threshold));
    }

    /**
     * 获取通用设备的参数版本历史。
     * GET /api/generic-equipment/{id}/param-history
     */
    @GetMapping("/{id}/param-history")
    public Result<List<EquipmentParamHistory>> paramHistory(@PathVariable Long id) {
        return Result.ok(paramHistoryService.getHistoryByOwner("generic_equipment", id));
    }
}
