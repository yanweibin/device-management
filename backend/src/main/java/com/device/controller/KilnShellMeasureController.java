package com.device.controller;

import com.device.common.Result;
import com.device.dto.KilnShellMeasureDTO;
import com.device.service.KilnShellMeasureService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * 窑筒体厚度测量台账
 */
@RestController
@RequestMapping("/kiln-shell-measures")
@RequiredArgsConstructor
public class KilnShellMeasureController {

    private final KilnShellMeasureService kilnShellMeasureService;

    /** 台账列表（分页） */
    @GetMapping
    public Result<List<KilnShellMeasureDTO.RecordDTO>> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String drafter,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        return kilnShellMeasureService.list(page, pageSize, drafter, startDate, endDate);
    }

    /** 记录详情（含节段与测点明细） */
    @GetMapping("/{id}")
    public Result<KilnShellMeasureDTO.DetailDTO> detail(@PathVariable Long id) {
        return Result.ok(kilnShellMeasureService.detail(id));
    }

    /** 新增测量记录 */
    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody KilnShellMeasureDTO.SaveRequest req) {
        Long id = kilnShellMeasureService.create(req);
        return Result.ok(Map.of("id", id));
    }

    /** 更新测量记录 */
    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody KilnShellMeasureDTO.SaveRequest req) {
        kilnShellMeasureService.update(id, req);
        return Result.ok();
    }

    /** 删除单条 */
    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        kilnShellMeasureService.delete(id);
        return Result.ok();
    }

    /** 批量删除 */
    @DeleteMapping
    public Result<Map<String, Integer>> deleteBatch(@RequestBody Map<String, List<Long>> body) {
        int count = kilnShellMeasureService.deleteByIds(body.get("ids"));
        return Result.ok(Map.of("count", count));
    }
}
