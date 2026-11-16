package com.device.controller;

import com.device.common.Result;
import com.device.dto.InspectionDTO;
import com.device.service.InspectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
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

@RestController
@RequestMapping("/inspection")
@RequiredArgsConstructor
public class InspectionController {

    private final InspectionService inspectionService;

    // ===== 测量记录 CRUD（一条记录 = 批次 + 风机，测点为其明细）=====

    @GetMapping("/records")
    public Result<List<InspectionDTO.RecordDTO>> listRecords(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String checkItemType,
            @RequestParam(required = false) String batchName,
            @RequestParam(required = false) String equipmentName,
            @RequestParam(required = false) String part,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) Integer qualified) {
        return inspectionService.listRecords(page, pageSize, checkItemType, batchName, equipmentName, part,
                startDate, endDate, qualified);
    }

    @PostMapping("/records")
    public Result<Map<String, Long>> createRecord(@RequestBody InspectionDTO.CreateRequest req) {
        Long id = inspectionService.createRecord(req);
        return Result.ok(Map.of("id", id));
    }

    @PutMapping("/records/{id}")
    public Result<Void> updateRecord(@PathVariable Long id, @RequestBody InspectionDTO.CreateRequest req) {
        inspectionService.updateRecord(id, req);
        return Result.ok();
    }

    @DeleteMapping("/records/{id}")
    public Result<Void> deleteRecord(@PathVariable Long id) {
        inspectionService.deleteRecord(id);
        return Result.ok();
    }

    @DeleteMapping("/records")
    public Result<Map<String, Integer>> deleteRecords(@RequestBody Map<String, List<Long>> body) {
        int count = inspectionService.deleteByIds(body.get("ids"));
        return Result.ok(Map.of("count", count));
    }

    // ===== 标准值配置 =====

    @GetMapping("/standards")
    public Result<List<InspectionDTO.StandardDTO>> listStandards(
            @RequestParam(required = false) String checkItemType) {
        return Result.ok(inspectionService.listStandards(checkItemType));
    }

    @GetMapping("/equipment-names")
    public Result<List<String>> listEquipmentNames(
            @RequestParam(required = false) String checkItemType) {
        return Result.ok(inspectionService.listEquipmentNames(checkItemType));
    }

    // ===== 测点模板 =====

    @GetMapping("/templates")
    public Result<InspectionDTO.TemplateDTO> getTemplate(
            @RequestParam(required = false) String checkItemType,
            @RequestParam String equipmentName) {
        return Result.ok(inspectionService.getTemplate(checkItemType, equipmentName));
    }

    @GetMapping("/template-equipment-names")
    public Result<List<String>> listTemplateEquipmentNames(
            @RequestParam(required = false) String checkItemType) {
        return Result.ok(inspectionService.listTemplateEquipmentNames(checkItemType));
    }

    @PostMapping("/standards")
    public Result<Map<String, Long>> createStandard(@RequestBody InspectionDTO.StandardDTO dto) {
        Long id = inspectionService.createStandard(dto);
        return Result.ok(Map.of("id", id));
    }

    @PutMapping("/standards/{id}")
    public Result<Void> updateStandard(@PathVariable Long id, @RequestBody InspectionDTO.StandardDTO dto) {
        inspectionService.updateStandard(id, dto);
        return Result.ok();
    }

    @DeleteMapping("/standards/{id}")
    public Result<Void> deleteStandard(@PathVariable Long id) {
        inspectionService.deleteStandard(id);
        return Result.ok();
    }

    // ===== 看板 =====

    @GetMapping("/dashboard")
    public Result<InspectionDTO.DashboardDTO> dashboard(
            @RequestParam(required = false) String checkItemType) {
        return Result.ok(inspectionService.getDashboard(checkItemType));
    }

    // ===== 烟囱磨损看板 =====

    @GetMapping("/chimney-compare")
    public Result<InspectionDTO.ChimneyCompareDTO> chimneyCompare(
            @RequestParam(required = false) String checkItemType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate aStart,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate aEnd,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate bStart,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate bEnd) {
        return Result.ok(inspectionService.getChimneyCompare(checkItemType, aStart, aEnd, bStart, bEnd));
    }

    @GetMapping("/chimney-trend")
    public Result<InspectionDTO.ChimneyTrendDTO> chimneyTrend(
            @RequestParam(required = false) String checkItemType) {
        return Result.ok(inspectionService.getChimneyTrend(checkItemType));
    }

    // ===== 导入 =====

    @PostMapping("/import")
    public Result<InspectionDTO.ImportResultDTO> importExcel(@RequestParam("file") MultipartFile file) {
        return Result.ok(inspectionService.importExcel(file));
    }

    // ===== 导出 =====

    @GetMapping("/records/{id}/export")
    public ResponseEntity<byte[]> exportExcel(@PathVariable Long id) {
        byte[] data = inspectionService.exportExcel(id);
        String filename = "叶轮厚度测量台账_" + LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd")) + ".xlsx";
        String encodedFilename;
        try {
            encodedFilename = URLEncoder.encode(filename, StandardCharsets.UTF_8).replaceAll("\\+", "%20");
        } catch (Exception e) {
            encodedFilename = "inspection_export.xlsx";
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + encodedFilename)
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(data);
    }
}
