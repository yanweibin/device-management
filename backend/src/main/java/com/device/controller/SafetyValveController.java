package com.device.controller;

import com.device.common.Result;
import com.device.entity.SafetyValve;
import com.device.service.SafetyValveService;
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
 * 安全阀台账 REST 接口。
 * 基础路径：/special-equipment/safety-valves
 */
@RestController
@RequestMapping("/special-equipment/safety-valves")
@RequiredArgsConstructor
public class SafetyValveController {

    private final SafetyValveService safetyValveService;

    @GetMapping
    public Result<List<SafetyValve>> list(@RequestParam(required = false) String keyword,
                                          @RequestParam(required = false) String status) {
        return Result.ok(safetyValveService.list(keyword, status));
    }

    @GetMapping("/{id}")
    public Result<SafetyValve> get(@PathVariable Long id) {
        SafetyValve v = safetyValveService.get(id);
        if (v == null) return Result.fail(404, "安全阀不存在");
        return Result.ok(v);
    }

    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody SafetyValve valve) {
        return Result.ok(Map.of("id", safetyValveService.create(valve)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody SafetyValve valve) {
        safetyValveService.update(id, valve);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        safetyValveService.delete(id);
        return Result.ok();
    }

    // ===== 常用制造单位（历史去重） =====

    @GetMapping("/common-manufacturers")
    public Result<List<String>> getCommonManufacturers(
            @RequestParam(required = false, defaultValue = "50") Integer limit) {
        return Result.ok(safetyValveService.getCommonManufacturers(limit));
    }

    @GetMapping("/common-calibration-dates")
    public Result<List<String>> getCommonCalibrationDates(
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return Result.ok(safetyValveService.getCommonCalibrationDates(limit));
    }

    @GetMapping("/common-values")
    public Result<Map<String, List<String>>> getCommonValues() {
        return Result.ok(safetyValveService.getCommonValues());
    }

    // ===== Excel 导入 =====

    @GetMapping("/import-template")
    public ResponseEntity<byte[]> downloadTemplate() {
        try {
            byte[] data = safetyValveService.exportTemplate();
            String filename = "安全阀导入模板.xlsx";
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
    public Result<SafetyValveService.ImportPreviewResult> previewImport(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) return Result.fail(400, "请选择要上传的文件");
        String filename = file.getOriginalFilename();
        if (filename == null || (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))) {
            return Result.fail(400, "仅支持 .xlsx 或 .xls 格式的 Excel 文件");
        }
        try {
            return Result.ok(safetyValveService.previewImport(file));
        } catch (Exception e) {
            return Result.fail("解析文件失败: " + e.getMessage());
        }
    }

    @PostMapping("/import/execute")
    public Result<Map<String, Object>> executeImport(@RequestBody List<SafetyValveService.ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) return Result.fail(400, "导入数据不能为空");
        try {
            int imported = safetyValveService.executeImport(rows);
            return Result.ok(Map.of("importedCount", imported, "totalCount", rows.size()));
        } catch (Exception e) {
            return Result.fail("导入失败: " + e.getMessage());
        }
    }
}
