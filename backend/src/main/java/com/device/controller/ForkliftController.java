package com.device.controller;

import com.device.common.Result;
import com.device.entity.Forklift;
import com.device.service.ForkliftService;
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
 * 叉车台账 REST 接口（特种设备管理）。
 * 基础路径：/special-equipment/forklifts
 */
@RestController
@RequestMapping("/special-equipment/forklifts")
@RequiredArgsConstructor
public class ForkliftController {

    private final ForkliftService forkliftService;

    @GetMapping
    public Result<List<Forklift>> list(@RequestParam(required = false) String keyword,
                                       @RequestParam(required = false) String status) {
        return Result.ok(forkliftService.list(keyword, status));
    }

    @GetMapping("/{id}")
    public Result<Forklift> get(@PathVariable Long id) {
        Forklift f = forkliftService.get(id);
        if (f == null) return Result.fail(404, "叉车台账不存在");
        return Result.ok(f);
    }

    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody Forklift forklift) {
        return Result.ok(Map.of("id", forkliftService.create(forklift)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody Forklift forklift) {
        forkliftService.update(id, forklift);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        forkliftService.delete(id);
        return Result.ok();
    }

    // ===== 历史填写记忆 =====

    @GetMapping("/common-manufacturers")
    public Result<List<String>> getCommonManufacturers(
            @RequestParam(required = false, defaultValue = "50") Integer limit) {
        return Result.ok(forkliftService.getCommonManufacturers(limit));
    }

    @GetMapping("/common-inspection-dates")
    public Result<List<String>> getCommonInspectionDates(
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return Result.ok(forkliftService.getCommonInspectionDates(limit));
    }

    @GetMapping("/common-values")
    public Result<Map<String, List<String>>> getCommonValues() {
        return Result.ok(forkliftService.getCommonValues());
    }

    // ===== Excel 导入 =====

    @GetMapping("/import-template")
    public ResponseEntity<byte[]> downloadTemplate() {
        try {
            byte[] data = forkliftService.exportTemplate();
            String filename = "叉车导入模板.xlsx";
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
    public Result<ForkliftService.ImportPreviewResult> previewImport(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) return Result.fail(400, "请选择要上传的文件");
        String filename = file.getOriginalFilename();
        if (filename == null || (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))) {
            return Result.fail(400, "仅支持 .xlsx 或 .xls 格式的 Excel 文件");
        }
        try {
            return Result.ok(forkliftService.previewImport(file));
        } catch (Exception e) {
            return Result.fail("解析文件失败: " + e.getMessage());
        }
    }

    @PostMapping("/import/execute")
    public Result<Map<String, Object>> executeImport(@RequestBody List<ForkliftService.ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) return Result.fail(400, "导入数据不能为空");
        try {
            int imported = forkliftService.executeImport(rows);
            return Result.ok(Map.of("importedCount", imported, "totalCount", rows.size()));
        } catch (Exception e) {
            return Result.fail("导入失败: " + e.getMessage());
        }
    }
}
