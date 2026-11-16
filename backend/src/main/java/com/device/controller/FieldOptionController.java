package com.device.controller;

import com.device.common.Result;
import com.device.dto.FieldDefinitionDTO;
import com.device.dto.FieldOptionDTO;
import com.device.entity.FieldModule;
import com.device.entity.FieldOption;
import com.device.service.FieldOptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import jakarta.validation.Valid;

/**
 * 字段选项管理控制器
 */
@RestController
@RequestMapping("/field-options")
@RequiredArgsConstructor
public class FieldOptionController {
    
    private final FieldOptionService fieldOptionService;
    
    /**
     * 获取所有模块列表
     */
    @GetMapping("/modules")
    public Result<List<FieldModule>> getModules() {
        return Result.ok(fieldOptionService.getAllModules());
    }
    
    /**
     * 获取模块下的所有字段
     */
    @GetMapping("/modules/{moduleCode}/fields")
    public Result<List<FieldDefinitionDTO>> getFieldsByModule(@PathVariable String moduleCode) {
        return Result.ok(fieldOptionService.getFieldsByModule(moduleCode));
    }
    
    /**
     * 获取字段的所有选项值
     */
    @GetMapping("/fields/{fieldCode:.+}/options")
    public Result<List<FieldOptionDTO>> getOptionsByField(@PathVariable String fieldCode) {
        return Result.ok(fieldOptionService.getOptionsByFieldCode(fieldCode));
    }
    
    /**
     * 获取字段选项（含引用计数）
     */
    @GetMapping("/fields/{fieldCode:.+}/options/with-ref")
    public Result<List<FieldOptionDTO>> getOptionsWithRefCount(@PathVariable String fieldCode) {
        return Result.ok(fieldOptionService.getOptionsWithRefCount(fieldCode));
    }

    /**
     * 获取字段选项树（用于级联选择）
     */
    @GetMapping("/fields/{fieldCode:.+}/tree")
    public Result<List<FieldOptionDTO>> getOptionTree(@PathVariable String fieldCode) {
        return Result.ok(fieldOptionService.getOptionTree(fieldCode));
    }
    
    /**
     * 通用查询接口 - 根据模块和字段编码获取选项
     */
    @GetMapping
    public Result<List<FieldOptionDTO>> getOptions(
            @RequestParam String module,
            @RequestParam String field) {
        String fieldCode = module + "." + field;
        return Result.ok(fieldOptionService.getOptionsByFieldCode(fieldCode));
    }
    
    /**
     * 批量获取多个字段的选项值
     */
    @PostMapping("/batch")
    public Result<Map<String, List<FieldOptionDTO>>> getOptionsBatch(@RequestBody List<String> fieldCodes) {
        return Result.ok(fieldOptionService.getOptionsBatch(fieldCodes));
    }
    
    /**
     * 新增选项值
     */
    @PostMapping("/fields/{fieldCode:.+}/options")
    public Result<FieldOption> addOption(@PathVariable String fieldCode, @Valid @RequestBody FieldOption option) {
        option.setFieldCode(fieldCode);
        return Result.ok(fieldOptionService.addOption(option));
    }
    
    /**
     * 更新选项值
     */
    @PutMapping("/options/{id}")
    public Result<Void> updateOption(@PathVariable Long id, @Valid @RequestBody FieldOption option) {
        option.setId(id);
        fieldOptionService.updateOption(option);
        return Result.ok();
    }
    
    /**
     * 删除选项值（检查引用）
     */
    @DeleteMapping("/options/{id}")
    public Result<Map<String, Object>> deleteOption(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean force) {
        return Result.ok(fieldOptionService.deleteOption(id, force));
    }
    
    /**
     * 快捷新增选项
     */
    @PostMapping("/fields/{fieldCode:.+}/quick-add")
    public Result<FieldOption> quickAddOption(
            @PathVariable String fieldCode,
            @RequestParam String label) {
        return Result.ok(fieldOptionService.quickAddOption(fieldCode, label));
    }
}
