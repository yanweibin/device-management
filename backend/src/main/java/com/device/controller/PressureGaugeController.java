package com.device.controller;

import com.device.common.Result;
import com.device.entity.PressureGauge;
import com.device.service.PressureGaugeService;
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
 * 压力表台账 REST 接口。
 * 基础路径：/special-equipment/pressure-gauges
 */
@RestController
@RequestMapping("/special-equipment/pressure-gauges")
@RequiredArgsConstructor
public class PressureGaugeController {

    private final PressureGaugeService pressureGaugeService;

    @GetMapping
    public Result<List<PressureGauge>> list(@RequestParam(required = false) String keyword,
                                            @RequestParam(required = false) String status) {
        return Result.ok(pressureGaugeService.list(keyword, status));
    }

    @GetMapping("/{id}")
    public Result<PressureGauge> get(@PathVariable Long id) {
        PressureGauge g = pressureGaugeService.get(id);
        if (g == null) return Result.fail(404, "压力表不存在");
        return Result.ok(g);
    }

    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody PressureGauge gauge) {
        return Result.ok(Map.of("id", pressureGaugeService.create(gauge)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody PressureGauge gauge) {
        pressureGaugeService.update(id, gauge);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        pressureGaugeService.delete(id);
        return Result.ok();
    }

    // ===== 常用制造单位（历史去重） =====

    @GetMapping("/common-manufacturers")
    public Result<List<String>> getCommonManufacturers(
            @RequestParam(required = false, defaultValue = "50") Integer limit) {
        return Result.ok(pressureGaugeService.getCommonManufacturers(limit));
    }

    @GetMapping("/common-calibration-dates")
    public Result<List<String>> getCommonCalibrationDates(
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return Result.ok(pressureGaugeService.getCommonCalibrationDates(limit));
    }

    @GetMapping("/common-values")
    public Result<Map<String, List<String>>> getCommonValues() {
        return Result.ok(pressureGaugeService.getCommonValues());
    }

    // ===== Excel 导入 =====

    @GetMapping("/import-template")
    public ResponseEntity<byte[]> downloadTemplate() {
        try {
            byte[] data = pressureGaugeService.exportTemplate();
            String filename = "压力表导入模板.xlsx";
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
    public Result<PressureGaugeService.ImportPreviewResult> previewImport(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) return Result.fail(400, "请选择要上传的文件");
        String filename = file.getOriginalFilename();
        if (filename == null || (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))) {
            return Result.fail(400, "仅支持 .xlsx 或 .xls 格式的 Excel 文件");
        }
        try {
            return Result.ok(pressureGaugeService.previewImport(file));
        } catch (Exception e) {
            return Result.fail("解析文件失败: " + e.getMessage());
        }
    }

    @PostMapping("/import/execute")
    public Result<Map<String, Object>> executeImport(@RequestBody List<PressureGaugeService.ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) return Result.fail(400, "导入数据不能为空");
        try {
            int imported = pressureGaugeService.executeImport(rows);
            return Result.ok(Map.of("importedCount", imported, "totalCount", rows.size()));
        } catch (Exception e) {
            return Result.fail("导入失败: " + e.getMessage());
        }
    }
}
