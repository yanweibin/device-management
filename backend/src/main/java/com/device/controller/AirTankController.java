package com.device.controller;

import com.device.common.Result;
import com.device.dto.AirTankDTO;
import com.device.entity.AirTank;
import com.device.service.AirTankService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/**
 * 储气罐管理（特种设备管理）REST 接口。
 * 基础路径：/special-equipment/air-tanks（配合 context-path /api → 前端 /api/special-equipment/air-tanks/...）
 */
@RestController
@RequestMapping("/special-equipment/air-tanks")
@RequiredArgsConstructor
public class AirTankController {

    private final AirTankService airTankService;

    // ===== 台账 =====

    @GetMapping
    public Result<List<AirTankDTO>> list() {
        return Result.ok(airTankService.listWithAttachments());
    }

    @GetMapping("/{id}")
    public Result<AirTankDTO> get(@PathVariable Long id) {
        AirTankDTO dto = airTankService.getDetail(id);
        if (dto == null) return Result.fail(404, "储气罐不存在");
        return Result.ok(dto);
    }

    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody AirTank tank) {
        return Result.ok(Map.of("id", airTankService.createTank(tank)));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody AirTank tank) {
        airTankService.updateTank(id, tank);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        airTankService.deleteTank(id);
        return Result.ok();
    }

    // ===== 安全阀 / 压力表 绑定与解绑 =====

    @PostMapping("/{id}/bind-valves")
    public Result<Void> bindValves(@PathVariable Long id, @RequestBody List<Long> valveIds) {
        airTankService.bindValves(id, valveIds);
        return Result.ok();
    }

    @PostMapping("/{id}/bind-gauges")
    public Result<Void> bindGauges(@PathVariable Long id, @RequestBody List<Long> gaugeIds) {
        airTankService.bindGauges(id, gaugeIds);
        return Result.ok();
    }

    @DeleteMapping("/{id}/valves/{valveId}")
    public Result<Void> unbindValve(@PathVariable Long id, @PathVariable Long valveId) {
        airTankService.unbindValve(id, valveId);
        return Result.ok();
    }

    @DeleteMapping("/{id}/gauges/{gaugeId}")
    public Result<Void> unbindGauge(@PathVariable Long id, @PathVariable Long gaugeId) {
        airTankService.unbindGauge(id, gaugeId);
        return Result.ok();
    }

    // ===== 常用制造单位（历史去重） =====

    @GetMapping("/common-manufacturers")
    public Result<List<String>> getCommonManufacturers(
            @RequestParam(required = false, defaultValue = "50") Integer limit) {
        return Result.ok(airTankService.getCommonManufacturers(limit));
    }

    @GetMapping("/common-inspection-dates")
    public Result<List<String>> getCommonInspectionDates(
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return Result.ok(airTankService.getCommonInspectionDates(limit));
    }

    @GetMapping("/common-values")
    public Result<Map<String, List<String>>> getCommonValues() {
        return Result.ok(airTankService.getCommonValues());
    }

    // ===== Excel 导入 =====

    @GetMapping("/import-template")
    public ResponseEntity<byte[]> downloadTemplate() {
        try {
            byte[] data = airTankService.exportTemplate();
            String filename = "储气罐导入模板.xlsx";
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
    public Result<AirTankService.ImportPreviewResult> previewImport(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) return Result.fail(400, "请选择要上传的文件");
        String filename = file.getOriginalFilename();
        if (filename == null || (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))) {
            return Result.fail(400, "仅支持 .xlsx 或 .xls 格式的 Excel 文件");
        }
        try {
            return Result.ok(airTankService.previewImport(file));
        } catch (Exception e) {
            return Result.fail("解析文件失败: " + e.getMessage());
        }
    }

    @PostMapping("/import/execute")
    public Result<Map<String, Object>> executeImport(@RequestBody List<AirTankService.ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) return Result.fail(400, "导入数据不能为空");
        try {
            int imported = airTankService.executeImport(rows);
            Map<String, Object> data = Map.of("importedCount", imported, "totalCount", rows.size());
            return Result.ok(data);
        } catch (Exception e) {
            return Result.fail("导入失败: " + e.getMessage());
        }
    }

    // ===== 预设数据导入 =====

    @PostMapping("/preset/import")
    public Result<Map<String, Object>> importPreset() {
        return Result.ok(airTankService.importPreset());
    }
}
