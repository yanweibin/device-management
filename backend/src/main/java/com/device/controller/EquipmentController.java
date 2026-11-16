package com.device.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.device.common.Result;
import com.device.common.UserContextFilter;
import com.device.dto.EquipmentDTO;
import com.device.dto.EquipmentPageQuery;
import com.device.dto.EquipmentTreeNode;
import com.device.dto.UnifiedTreeNode;
import com.device.entity.Equipment;
import com.device.service.EquipmentService;
import com.device.service.OperationLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.util.StringUtils;
import jakarta.validation.Valid;

@Tag(name = "设备管理")
@RestController
@RequestMapping("/equipment")
@RequiredArgsConstructor
public class EquipmentController {

    private final EquipmentService equipmentService;
    private final OperationLogService operationLogService;

    @GetMapping("/page")
    public Result<IPage<EquipmentDTO>> page(@ModelAttribute EquipmentPageQuery query) {
        Map<String, String> fieldFilters = new HashMap<>();
        if (StringUtils.hasText(query.getCodeFilter())) fieldFilters.put("code", query.getCodeFilter());
        if (StringUtils.hasText(query.getNameFilter())) fieldFilters.put("name", query.getNameFilter());
        if (StringUtils.hasText(query.getAliasesFilter())) fieldFilters.put("aliases", query.getAliasesFilter());
        if (StringUtils.hasText(query.getLocationFilter())) fieldFilters.put("location", query.getLocationFilter());
        if (StringUtils.hasText(query.getModelFilter())) fieldFilters.put("model", query.getModelFilter());
        if (StringUtils.hasText(query.getCategoryFilter())) fieldFilters.put("category", query.getCategoryFilter());
        if (StringUtils.hasText(query.getStatusFilter())) fieldFilters.put("status", query.getStatusFilter());
        if (StringUtils.hasText(query.getProcessLocationFilter())) fieldFilters.put("processLocation", query.getProcessLocationFilter());
        if (StringUtils.hasText(query.getPartTypeFilter())) fieldFilters.put("partType", query.getPartTypeFilter());
        if (StringUtils.hasText(query.getManufacturerNameFilter())) fieldFilters.put("manufacturerName", query.getManufacturerNameFilter());
        return Result.ok(equipmentService.pageList(query.getPage(), query.getPageSize(), query.getParentId(),
                query.getKeyword(), query.getWorkshopId(), query.getSearchField(), fieldFilters, query.isIncludeAllLevels(), query.getUnarchivedOnly()));
    }

    @GetMapping("/{id}")
    public Result<EquipmentDTO> detail(@PathVariable Long id) {
        EquipmentDTO dto = equipmentService.getDetail(id);
        if (dto == null) return Result.fail(404, "\u8bbe\u5907\u4e0d\u5b58\u5728");
        return Result.ok(dto);
    }

    @GetMapping("/{id}/children")
    public Result<List<EquipmentDTO>> children(@PathVariable Long id) {
        return Result.ok(equipmentService.getChildren(id));
    }

    @GetMapping("/tree")
    public Result<List<UnifiedTreeNode>> tree(
            @RequestParam(required = false) Long workshopId) {
        return Result.ok(equipmentService.getTree(workshopId));
    }

    @GetMapping("/{id}/ancestors")
    public Result<List<EquipmentDTO>> ancestors(@PathVariable Long id) {
        return Result.ok(equipmentService.getAncestors(id));
    }

    @GetMapping("/{id}/descendants")
    public Result<List<EquipmentDTO>> descendants(@PathVariable Long id) {
        return Result.ok(equipmentService.getDescendants(id));
    }

    @GetMapping("/{id}/path")
    public Result<String> path(@PathVariable Long id) {
        return Result.ok(equipmentService.getPathString(id));
    }

    @PostMapping
    public Result<Void> create(@Valid @RequestBody EquipmentDTO dto) {
        dto.setId(null);
        equipmentService.saveWithParams(dto);
        String user = UserContextFilter.getCurrentUsername();
        operationLogService.log(user, "CREATE", "equipment", null, dto.getName(), "新增设备: " + dto.getName() + " (" + dto.getCode() + ")");
        return Result.ok();
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody EquipmentDTO dto) {
        dto.setId(id);
        equipmentService.saveWithParams(dto);
        String user = UserContextFilter.getCurrentUsername();
        operationLogService.log(user, "UPDATE", "equipment", id, dto.getName(), "修改设备: " + dto.getName());
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        Equipment eq = equipmentService.getById(id);
        String name = eq != null ? eq.getName() : null;
        equipmentService.deleteWithDescendants(id);
        String user = UserContextFilter.getCurrentUsername();
        operationLogService.log(user, "DELETE", "equipment", id, name, "删除设备: " + (name != null ? name : id));
        return Result.ok();
    }

    @GetMapping("/{id}/available-children")
    public Result<List<EquipmentDTO>> availableChildren(
            @PathVariable Long id,
            @RequestParam(required = false) String keyword) {
        return Result.ok(equipmentService.getAvailableChildren(id, keyword));
    }

    @PostMapping("/{id}/batch-set-parent")
    public Result<Map<String, Object>> batchSetParent(
            @PathVariable Long id,
            @RequestBody Map<String, List<Long>> body) {
        List<Long> childIds = body.get("childIds");
        List<Long> skipped = equipmentService.batchSetParent(id, childIds);
        int successCount = childIds != null ? childIds.size() - skipped.size() : 0;
        return Result.ok(Map.of("successCount", successCount, "skippedCount", skipped.size(), "skippedIds", skipped));
    }

    @GetMapping("/param-templates/{category}")
    public Result<List<com.device.dto.EquipmentParamTemplateDTO>> getParamTemplatesByCategory(
            @PathVariable String category) {
        return Result.ok(equipmentService.getParamTemplatesByCategory(category));
    }

    @GetMapping("/param-compare")
    public Result<Map<String, Object>> compareParams(
            @RequestParam Long equipmentId1,
            @RequestParam Long equipmentId2) {
        return Result.ok(equipmentService.compareParams(equipmentId1, equipmentId2));
    }

    @PutMapping("/{id}/archive-folder")
    public Result<Void> moveToFolder(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Long folderId = body.get("archiveFolderId") != null ? ((Number) body.get("archiveFolderId")).longValue() : null;
        equipmentService.moveToArchiveFolder(id, folderId);
        return Result.ok();
    }

    /** 批量移动设备到归档文件夹 */
    @PostMapping("/batch-move-to-folder")
    public Result<Map<String, Object>> batchMoveToFolder(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<Integer> rawIds = (List<Integer>) body.get("equipmentIds");
        List<Long> equipmentIds = rawIds.stream().map(Number::longValue).collect(Collectors.toList());
        Long folderId = body.get("archiveFolderId") != null ? ((Number) body.get("archiveFolderId")).longValue() : null;
        return Result.ok(equipmentService.batchMoveToArchiveFolder(equipmentIds, folderId));
    }

    /** 设备履历时间线 */
    @GetMapping("/{id}/timeline")
    public Result<Map<String, Object>> timeline(@PathVariable Long id,
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false, defaultValue = "all") String eventType) {
        return Result.ok(equipmentService.getTimeline(id, year, eventType));
    }

    /** 导出设备清单Excel */
    @GetMapping("/export")
    public ResponseEntity<byte[]> exportList(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String category) {
        byte[] data = equipmentService.exportEquipmentList(keyword, category);
        String filename = URLEncoder.encode("设备清单.xlsx", StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                    "attachment; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }

    /** 批量修改设备状态 */
    @PostMapping("/batch-status")
    public Result<?> batchUpdateStatus(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<Integer> rawIds = (List<Integer>) body.get("equipmentIds");
        List<Long> ids = rawIds.stream().map(Number::longValue).collect(Collectors.toList());
        Integer status = ((Number) body.get("status")).intValue();
        equipmentService.batchUpdateStatus(ids, status);
        return Result.ok();
    }
}
