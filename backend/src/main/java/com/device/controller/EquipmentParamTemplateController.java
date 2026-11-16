package com.device.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.device.dto.EquipmentParamTemplateDTO;
import com.device.entity.EquipmentParamTemplate;
import com.device.service.EquipmentParamTemplateService;
import com.device.common.Result;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/param-templates")
@RequiredArgsConstructor
public class EquipmentParamTemplateController {

    private final EquipmentParamTemplateService templateService;

    @GetMapping("/page")
    public Result<IPage<EquipmentParamTemplateDTO>> page(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String paramGroup,
            @RequestParam(required = false) String keyword) {
        return Result.ok(templateService.pageList(page, pageSize, category, paramGroup, keyword));
    }

    @GetMapping("/by-category")
    public Result<List<EquipmentParamTemplateDTO>> getByCategory(@RequestParam String category) {
        return Result.ok(templateService.getByCategory(category));
    }

    @GetMapping("/categories")
    public Result<List<String>> getCategories() {
        return Result.ok(templateService.getCategories());
    }

    @GetMapping("/groups")
    public Result<List<String>> getGroups() {
        return Result.ok(templateService.getGroups());
    }

    @PostMapping
    public Result<Long> create(@RequestBody EquipmentParamTemplate template) {
        try {
            return Result.ok(templateService.create(template));
        } catch (Exception e) {
            return Result.fail(500, "创建失败: " + e.getMessage());
        }
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody EquipmentParamTemplate template) {
        template.setId(id);
        templateService.update(template);
        return Result.ok();
    }

    @GetMapping("/{id}/ref-count")
    public Result<Map<String, Object>> getRefCount(@PathVariable Long id) {
        long count = templateService.getRefCount(id);
        List<Map<String, Object>> details = templateService.getRefDetails(id);
        return Result.ok(Map.of("count", count, "details", details));
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id,
                               @RequestParam(defaultValue = "false") boolean force) {
        templateService.delete(id, force);
        return Result.ok();
    }

    /** 按分组批量删除 */
    @DeleteMapping("/by-group")
    public Result<Map<String, Object>> deleteByGroup(
            @RequestParam String standardCategoryCode,
            @RequestParam String paramGroup) {
        int count = templateService.deleteByGroup(standardCategoryCode, paramGroup);
        return Result.ok(Map.of("deletedCount", count));
    }

    @PostMapping("/batch")
    public Result<Map<String, Object>> batchCreate(
            @RequestParam String standardCategoryCode,
            @RequestBody List<EquipmentParamTemplate> templates) {
        int success = templateService.batchCreate(standardCategoryCode, templates);
        return Result.ok(Map.of("successCount", success, "totalCount", templates.size()));
    }

    /** 下载导入模板 */
    @GetMapping("/import-template")
    public void downloadTemplate(HttpServletResponse response) throws IOException {
        templateService.exportTemplate(response);
    }

    /** 批量导入模板（Excel） */
    @PostMapping("/import")
    public Result<Map<String, Object>> importFromExcel(@RequestParam("file") MultipartFile file) {
        Map<String, Object> result = templateService.importFromExcel(file);
        return Result.ok(result);
    }
}
