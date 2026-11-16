package com.device.controller;

import com.device.common.Result;
import com.device.dto.CraneUsageDTO;
import com.device.service.CraneUsageExportService;
import com.device.service.CraneUsageService;
import com.device.service.CraneUsageSettlementPeriodService;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 吊车使用记录 REST 接口
 * 基础路径：/crane-usage（配合后端 context-path /api → 前端 /api/crane-usage/...）
 */
@RestController
@RequestMapping("/crane-usage")
@RequiredArgsConstructor
public class CraneUsageController {

    private final CraneUsageService craneUsageService;
    private final CraneUsageSettlementPeriodService settlementPeriodService;
    private final CraneUsageExportService craneUsageExportService;

    // ===== 分组树（年→月→日→车牌 四级嵌套） =====

    @GetMapping("/grouped")
    public Result<List<CraneUsageDTO.GroupNode>> getGrouped(
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String workshop) {
        return Result.ok(craneUsageService.getGroupedTree(year, month, keyword, workshop));
    }

    // ===== 记录 CRUD =====

    @GetMapping("/records/{id}")
    public Result<CraneUsageDTO.RecordDTO> getRecord(@PathVariable Long id) {
        CraneUsageDTO.RecordDTO record = craneUsageService.getRecordDetail(id);
        if (record == null) return Result.fail(404, "吊车使用记录不存在");
        return Result.ok(record);
    }

    @PostMapping("/records")
    public Result<Map<String, Long>> createRecord(@RequestBody CraneUsageDTO.CreateRequest req) {
        Long id = craneUsageService.createRecord(req);
        return Result.ok(Map.of("id", id));
    }

    @PutMapping("/records/{id}")
    public Result<Void> updateRecord(@PathVariable Long id,
                                     @RequestBody CraneUsageDTO.CreateRequest req) {
        if (craneUsageService.getRecordDetail(id) == null) {
            return Result.fail(404, "吊车使用记录不存在");
        }
        craneUsageService.updateRecord(id, req);
        return Result.ok();
    }

    @DeleteMapping("/records/{id}")
    public Result<Void> deleteRecord(@PathVariable Long id) {
        if (craneUsageService.getRecordDetail(id) == null) {
            return Result.fail(404, "吊车使用记录不存在");
        }
        craneUsageService.deleteRecord(id);
        return Result.ok();
    }

    @GetMapping("/records/{id}/settlement-periods")
    public Result<List<CraneUsageDTO.SettlementPeriodDTO>> getSettlementPeriods(@PathVariable Long id) {
        if (craneUsageService.getRecordDetail(id) == null) {
            return Result.fail(404, "吊车使用记录不存在");
        }
        return Result.ok(craneUsageService.getSettlementPeriods(id));
    }

    /**
     * 批量查询结算时段
     */
    @PostMapping("/settlement-periods/batch")
    public Result<Map<Long, List<CraneUsageDTO.SettlementPeriodDTO>>> getSettlementPeriodsBatch(
            @RequestBody List<Long> recordIds) {
        return Result.ok(settlementPeriodService.getByRecordIds(recordIds));
    }

    // ===== 常用车牌（历史去重） =====

    @GetMapping("/common-licenses")
    public Result<List<String>> getCommonLicenses(
            @RequestParam(required = false, defaultValue = "50") Integer limit) {
        return Result.ok(craneUsageService.getCommonLicenses(limit));
    }

    // ===== 导出Excel =====

    @GetMapping("/records/{id}/export")
    public void exportRecord(@PathVariable Long id, HttpServletResponse response) {
        CraneUsageDTO.RecordDTO record = craneUsageService.getRecordDetail(id);
        if (record == null) {
            response.setStatus(404);
            return;
        }
        try {
            byte[] data = craneUsageExportService.exportRecord(record);
            response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            response.setHeader("Content-Disposition", "attachment; filename=\"crane_usage_" + id + ".xlsx\"");
            response.getOutputStream().write(data);
            response.getOutputStream().flush();
        } catch (Exception e) {
            response.setStatus(500);
        }
    }

    /**
     * 批量导出全部记录（按年份/月份筛选）
     */
    @GetMapping("/records/export")
    public void exportAllRecords(
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Integer month,
            HttpServletResponse response) {
        try {
            byte[] data = craneUsageExportService.exportAllRecords(year, month);
            response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            response.setHeader("Content-Disposition", "attachment; filename=\"crane_usage_records.xlsx\"");
            response.getOutputStream().write(data);
            response.getOutputStream().flush();
        } catch (Exception e) {
            response.setStatus(500);
        }
    }
}
