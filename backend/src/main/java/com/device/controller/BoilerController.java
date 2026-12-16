package com.device.controller;

import com.device.common.Result;
import com.device.dto.BoilerDTO;
import com.device.entity.Boiler;
import com.device.entity.BoilerInspectionRecord;
import com.device.service.BoilerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * 锅炉管理 REST 接口（单页台账 + 检验记录）。
 * 基础路径：/special-equipment/boilers
 */
@RestController
@RequestMapping("/special-equipment/boilers")
@RequiredArgsConstructor
public class BoilerController {

    private final BoilerService boilerService;

    @GetMapping
    public Result<List<BoilerDTO>> list(@RequestParam(required = false) String keyword,
                                        @RequestParam(required = false) String status) {
        return Result.ok(boilerService.list(keyword, status));
    }

    @GetMapping("/{id}")
    public Result<BoilerDTO> get(@PathVariable Long id) {
        BoilerDTO b = boilerService.get(id);
        if (b == null) return Result.fail(404, "锅炉台账不存在");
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

    // ===== 检验记录子表 =====

    @PostMapping("/{boilerId}/inspections")
    public Result<Map<String, Long>> createInspection(@PathVariable Long boilerId,
                                                      @RequestBody BoilerInspectionRecord record) {
        return Result.ok(Map.of("id", boilerService.createInspection(boilerId, record)));
    }

    @PutMapping("/inspections/{id}")
    public Result<Void> updateInspection(@PathVariable Long id, @RequestBody BoilerInspectionRecord record) {
        boilerService.updateInspection(id, record);
        return Result.ok();
    }

    @DeleteMapping("/inspections/{id}")
    public Result<Void> deleteInspection(@PathVariable Long id) {
        boilerService.deleteInspection(id);
        return Result.ok();
    }

    // ===== 历史填写记忆 =====

    @GetMapping("/common-manufacturers")
    public Result<List<String>> getCommonManufacturers(
            @RequestParam(required = false, defaultValue = "50") Integer limit) {
        return Result.ok(boilerService.getCommonManufacturers(limit));
    }

    @GetMapping("/common-inspection-dates")
    public Result<List<String>> getCommonInspectionDates(
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return Result.ok(boilerService.getCommonInspectionDates(limit));
    }

    @GetMapping("/common-values")
    public Result<Map<String, List<String>>> getCommonValues() {
        return Result.ok(boilerService.getCommonValues());
    }

    // ===== Excel 导入 =====

    @GetMapping("/import-template")
    public ResponseEntity<byte[]> downloadTemplate() {
        try {
            byte[] data = boilerService.exportTemplate();
            String filename = "锅炉导入模板.xlsx";
            String encoded = URLEncoder.encode(filename, StandardCharsets.UTF_8).replaceAll("\\+", "%20");
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + encoded)
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(data);
        } catch (Exception e) {
            throw new RuntimeException("生成模板失败: " + e.getMessage());
        }
    }

    @PostMapping("/import/preview")
    public Result<BoilerService.ImportPreviewResult> previewImport(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) return Result.fail(400, "请选择要上传的文件");
        String filename = file.getOriginalFilename();
        if (filename == null || (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))) {
            return Result.fail(400, "仅支持 .xlsx 或 .xls 格式的 Excel 文件");
        }
        try {
            return Result.ok(boilerService.previewImport(file));
        } catch (Exception e) {
            return Result.fail("解析文件失败: " + e.getMessage());
        }
    }

    @PostMapping("/import/execute")
    public Result<Map<String, Object>> executeImport(@RequestBody List<BoilerService.ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) return Result.fail(400, "导入数据不能为空");
        try {
            int imported = boilerService.executeImport(rows);
            return Result.ok(Map.of("importedCount", imported, "totalCount", rows.size()));
        } catch (Exception e) {
            return Result.fail("导入失败: " + e.getMessage());
        }
    }
}
