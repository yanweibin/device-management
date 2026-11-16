package com.device.controller;

import com.device.common.Result;
import com.device.dto.EmergencyRepairDTO;
import com.device.entity.EmergencyRepairPart;
import com.device.service.EmergencyRepairService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/emergency-repair")
@RequiredArgsConstructor
public class EmergencyRepairController {

    private final EmergencyRepairService repairService;

    // ===== 编号 =====

    @GetMapping("/next-no")
    public Result<String> getNextNo() {
        return Result.ok(repairService.generateRecordNo());
    }

    // ===== 记录 CRUD =====

    @GetMapping("/records")
    public Result<List<EmergencyRepairDTO.RecordDTO>> listRecords(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long equipmentId,
            @RequestParam(required = false) String workshop,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        return repairService.listRecords(page, pageSize, keyword, status,
                equipmentId, workshop, startDate, endDate);
    }

    @GetMapping("/records/{id}")
    public Result<EmergencyRepairDTO.RecordDTO> getRecord(@PathVariable Long id) {
        EmergencyRepairDTO.RecordDTO record = repairService.getRecordDetail(id);
        if (record == null) return Result.fail(404, "抢修记录不存在");
        return Result.ok(record);
    }

    @PostMapping("/records")
    public Result<Map<String, Long>> createRecord(@RequestBody EmergencyRepairDTO.CreateRequest req) {
        Long id = repairService.createRecord(req);
        return Result.ok(Map.of("id", id));
    }

    @PutMapping("/records/{id}")
    public Result<Void> updateRecord(@PathVariable Long id,
                                     @RequestBody EmergencyRepairDTO.CreateRequest req) {
        repairService.updateRecord(id, req);
        return Result.ok();
    }

    @DeleteMapping("/records/{id}")
    public Result<Void> deleteRecord(@PathVariable Long id) {
        repairService.deleteRecord(id);
        return Result.ok();
    }

    // ===== 按设备查询 =====

    @GetMapping("/by-equipment/{equipmentId}")
    public Result<List<EmergencyRepairDTO.RecordDTO>> getByEquipment(@PathVariable Long equipmentId) {
        return Result.ok(repairService.getByEquipmentId(equipmentId));
    }

    // ===== 配件管理 =====

    @GetMapping("/records/{id}/parts")
    public Result<List<EmergencyRepairPart>> getParts(@PathVariable Long id) {
        return Result.ok(repairService.getPartsByRepairId(id));
    }

    @PutMapping("/records/{id}/parts")
    public Result<Void> saveParts(@PathVariable Long id,
                                  @RequestBody List<EmergencyRepairDTO.PartDTO> parts) {
        repairService.batchSaveParts(id, parts);
        return Result.ok();
    }

    @DeleteMapping("/parts/{partId}")
    public Result<Void> deletePart(@PathVariable Long partId) {
        repairService.deletePart(partId);
        return Result.ok();
    }

    @GetMapping("/parts-sources")
    public Result<List<EmergencyRepairDTO.PartSourceDTO>> getPartSources(
            @RequestParam List<Long> equipmentIds) {
        return Result.ok(repairService.getPartSources(equipmentIds));
    }

    // ===== 统计 =====

    @GetMapping("/stats")
    public Result<EmergencyRepairDTO.StatsDTO> getStats(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) String workshop) {
        return Result.ok(repairService.getStats(startDate, endDate, workshop));
    }

    // ===== 验收 =====

    @PutMapping("/records/{id}/acceptance")
    public Result<Void> saveAcceptance(@PathVariable Long id,
                                       @RequestBody Map<String, Object> body) {
        repairService.saveAcceptance(id, body);
        return Result.ok();
    }

    @GetMapping("/records/{id}/acceptance")
    public Result<Map<String, Object>> getAcceptance(@PathVariable Long id) {
        return Result.ok(repairService.getAcceptance(id));
    }
}
