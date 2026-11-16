package com.device.controller;

import com.device.common.Result;
import com.device.service.GenericEquipmentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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

/**
 * 通用设备 Excel 导入导出 Controller。
 * Phase 4 进阶功能：支持导出全量数据、下载空模板、预览导入和确认导入。
 */
@Slf4j
@RestController
@RequestMapping("/generic-equipment")
@RequiredArgsConstructor
public class GenericEquipmentExportController {

    private final GenericEquipmentService genericEquipmentService;

    /**
     * 导出所有通用设备到 Excel 文件。
     * GET /api/generic-equipment/export
     */
    @GetMapping("/export")
    public ResponseEntity<byte[]> exportExcel() {
        try {
            byte[] data = genericEquipmentService.exportExcel();
            String filename = "通用设备_" + LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd")) + ".xlsx";
            String encodedFilename = URLEncoder.encode(filename, StandardCharsets.UTF_8)
                    .replaceAll("\\+", "%20");

            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION,
                            "attachment; filename*=UTF-8''" + encodedFilename)
                    .contentType(MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(data);
        } catch (Exception e) {
            log.error("导出通用设备 Excel 失败", e);
            throw new RuntimeException("导出失败: " + e.getMessage());
        }
    }

    /**
     * 下载空的导入模板。
     * GET /api/generic-equipment/import-template
     */
    @GetMapping("/import-template")
    public ResponseEntity<byte[]> downloadTemplate() {
        try {
            byte[] data = genericEquipmentService.exportTemplate();
            String filename = "通用设备导入模板.xlsx";
            String encodedFilename = URLEncoder.encode(filename, StandardCharsets.UTF_8)
                    .replaceAll("\\+", "%20");

            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION,
                            "attachment; filename*=UTF-8''" + encodedFilename)
                    .contentType(MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(data);
        } catch (Exception e) {
            log.error("生成导入模板失败", e);
            throw new RuntimeException("生成模板失败: " + e.getMessage());
        }
    }

    /**
     * 预览导入：上传 Excel 文件，返回解析和校验结果（不实际写入）。
     * POST /api/generic-equipment/import/preview
     */
    @PostMapping("/import/preview")
    public Result<GenericEquipmentService.ImportPreviewResult> previewImport(
            @RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            return Result.fail(400, "请选择要上传的文件");
        }

        String filename = file.getOriginalFilename();
        if (filename == null || (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))) {
            return Result.fail(400, "仅支持 .xlsx 或 .xls 格式的 Excel 文件");
        }

        try {
            GenericEquipmentService.ImportPreviewResult result =
                    genericEquipmentService.previewImport(file);
            return Result.ok(result);
        } catch (Exception e) {
            log.error("预览导入失败", e);
            return Result.fail("解析文件失败: " + e.getMessage());
        }
    }

    /**
     * 确认导入：将预览通过的数据批量写入数据库。
     * POST /api/generic-equipment/import/execute
     */
    @PostMapping("/import/execute")
    public Result<java.util.Map<String, Object>> executeImport(
            @RequestBody List<GenericEquipmentService.ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) {
            return Result.fail(400, "导入数据不能为空");
        }

        try {
            int imported = genericEquipmentService.executeImport(rows);
            java.util.Map<String, Object> data = new java.util.HashMap<>();
            data.put("importedCount", imported);
            data.put("totalCount", rows.size());
            return Result.ok(data);
        } catch (Exception e) {
            log.error("执行导入失败", e);
            return Result.fail("导入失败: " + e.getMessage());
        }
    }
}
