package com.device.controller;

import com.device.common.Result;
import com.device.dto.OverhaulDTO;
import com.device.service.OverhaulService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import jakarta.validation.Valid;

/** 检修日报 */
@Tag(name = "大检修-日报")
@RestController
@RequestMapping("/overhaul")
@RequiredArgsConstructor
public class OverhaulDailyLogController {

    private final OverhaulService overhaulService;

    @PostMapping("/daily-log")
    public Result<Map<String, Long>> saveDailyLog(@Valid @RequestBody OverhaulDTO.SaveDailyLogRequest req) {
        Long id = overhaulService.saveDailyLog(req);
        return Result.ok(Map.of("id", id));
    }

    @DeleteMapping("/daily-log/{logId}")
    public Result<Void> deleteDailyLog(@PathVariable Long logId) {
        overhaulService.deleteDailyLog(logId);
        return Result.ok();
    }

    @GetMapping("/plans/{planId}/daily-overview")
    public Result<List<OverhaulDTO.DailyLogDTO>> dailyOverview(
            @PathVariable Long planId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return Result.ok(overhaulService.getDailyLogsByPlanAndDate(planId, date));
    }

    @GetMapping("/plans/{planId}/today-log-status")
    public Result<Map<String, Object>> todayLogStatus(@PathVariable Long planId) {
        Map<Long, Boolean> filled = overhaulService.getTodayLogStatusByPlan(planId);
        return Result.ok(Map.of("filled", filled, "date", LocalDate.now().toString()));
    }

    @GetMapping("/items/{itemId}/daily-logs")
    public Result<List<OverhaulDTO.DailyLogDTO>> getDailyLogsByItem(@PathVariable Long itemId) {
        return Result.ok(overhaulService.getDailyLogsByItemId(itemId));
    }

    @GetMapping("/plans/{planId}/export-daily-report")
    public ResponseEntity<byte[]> exportDailyReport(@PathVariable Long planId) {
        byte[] data = overhaulService.exportDailyReport(planId);
        String planName = overhaulService.getPlanName(planId);
        String day = String.valueOf(java.time.LocalDate.now().getDayOfMonth());
        String filename = URLEncoder.encode("兴业红狮" + planName + day + "日进度汇报.xlsx", StandardCharsets.UTF_8)
                .replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }
}
