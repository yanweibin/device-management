package com.device.controller;

import com.device.common.Result;
import com.device.dto.OverhaulDTO;
import com.device.entity.ConstructionNotice;
import com.device.entity.OverhaulPlan;
import com.device.entity.OverhaulSafetyPermit;
import com.device.service.ConstructionNoticeExportService;
import com.device.service.ConstructionNoticeService;
import com.device.service.SafetyPermitExportService;
import com.device.service.OverhaulService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.net.URLEncoder;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import jakarta.validation.Valid;

/** 检修计划 + 施工通知单 + 安全许可单 + 验收列表 */
@Tag(name = "大检修-计划")
@RestController
@RequestMapping("/overhaul")
@RequiredArgsConstructor
public class OverhaulController {

    private final OverhaulService overhaulService;
    private final ConstructionNoticeService constructionNoticeService;
    private final ConstructionNoticeExportService constructionNoticeExportService;
    private final SafetyPermitExportService safetyPermitExportService;

    // ==================== 检修计划 ====================

    @GetMapping("/plans")
    public Result<List<OverhaulDTO.PlanDTO>> listPlans(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDateTo) {
        return overhaulService.listPlans(page, pageSize, keyword, status, startDateFrom, startDateTo);
    }

    @GetMapping("/plans/{id}")
    public Result<OverhaulDTO.PlanDTO> getPlan(@PathVariable Long id) {
        OverhaulDTO.PlanDTO plan = overhaulService.getPlanDetail(id);
        if (plan == null) return Result.fail(404, "计划不存在");
        return Result.ok(plan);
    }

    @PostMapping("/plans")
    public Result<Void> createPlan(@Valid @RequestBody OverhaulPlan plan) {
        plan.setId(null);
        overhaulService.savePlan(plan);
        return Result.ok();
    }

    @PutMapping("/plans/{id}")
    public Result<Void> updatePlan(@PathVariable Long id, @Valid @RequestBody OverhaulPlan plan) {
        plan.setId(id);
        overhaulService.savePlan(plan);
        return Result.ok();
    }

    @DeleteMapping("/plans/{id}")
    public Result<Void> deletePlan(@PathVariable Long id) {
        overhaulService.deletePlan(id);
        return Result.ok();
    }

    // ==================== 验收单列表 ====================

    @GetMapping("/acceptance-list")
    public Result<List<Map<String, Object>>> acceptanceList(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long planId,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate,
            @RequestParam(required = false) String contractor) {
        return Result.ok(overhaulService.getAcceptanceList(keyword, status, planId, startDate, endDate, contractor));
    }

    // ==================== 全局列表 ====================

    @GetMapping("/notices/list")
    public Result<List<Map<String, Object>>> listAllNotices() {
        return Result.ok(overhaulService.getAllNotices());
    }

    @GetMapping("/spare-parts-overview")
    public Result<List<Map<String, Object>>> sparePartsOverview() {
        return Result.ok(overhaulService.getSparePartsOverview());
    }

    // ==================== 施工通知单 ====================

    @PostMapping("/plans/{planId}/construction-notice")
    public Result<ConstructionNotice> saveNotice(@PathVariable Long planId, @RequestBody ConstructionNotice notice) {
        notice.setPlanId(planId);
        constructionNoticeService.saveOrUpdate(notice);
        return Result.ok(notice);
    }

    /** 独立创建施工通知单（不依赖检修计划，planId/itemId 可选挂靠） */
    @PostMapping("/construction-notice")
    public Result<ConstructionNotice> saveNoticeStandalone(@RequestBody ConstructionNotice notice) {
        notice.setId(null);
        constructionNoticeService.saveOrUpdate(notice);
        return Result.ok(notice);
    }

    /** 编辑施工通知单（保存后自动同步共用字段到关联许可单） */
    @PutMapping("/construction-notice/{id}")
    public Result<ConstructionNotice> updateNotice(@PathVariable Long id, @RequestBody ConstructionNotice notice) {
        notice.setId(id);
        constructionNoticeService.saveOrUpdate(notice);
        return Result.ok(notice);
    }

    /** 计划下拉选项（可选挂靠用） */
    @GetMapping("/plans/options")
    public Result<List<Map<String, Object>>> planOptions() {
        return Result.ok(overhaulService.getPlanOptions());
    }

    /** 项目下拉选项（可选挂靠用，可选按计划过滤） */
    @GetMapping("/items/options")
    public Result<List<Map<String, Object>>> itemOptions(@RequestParam(required = false) Long planId) {
        return Result.ok(overhaulService.getItemOptions(planId));
    }

    @GetMapping("/plans/{planId}/construction-notice")
    public Result<List<ConstructionNotice>> getNotices(@PathVariable Long planId) {
        return Result.ok(constructionNoticeService.getByPlanId(planId));
    }

    @GetMapping("/items/{itemId}/construction-notice")
    public Result<List<ConstructionNotice>> getItemNotices(@PathVariable Long itemId) {
        return Result.ok(constructionNoticeService.getByItemId(itemId));
    }

    /** 施工通知单下拉选项（许可单可选挂靠） */
    @GetMapping("/notices/options")
    public Result<List<Map<String, Object>>> noticeOptions() {
        return Result.ok(overhaulService.getNoticeOptions());
    }

    /** 查询施工通知单关联的安全许可单（严格一对一，null 表示未关联） */
    @GetMapping("/notices/{noticeId}/permit")
    public Result<OverhaulSafetyPermit> getNoticePermit(@PathVariable Long noticeId) {
        return Result.ok(overhaulService.getPermitByNotice(noticeId));
    }

    @GetMapping("/construction-notice/{id}/export")
    public ResponseEntity<byte[]> exportNotice(@PathVariable Long id,
            @RequestParam(defaultValue = "attachment") String mode) throws Exception {
        byte[] data = constructionNoticeExportService.export(id);
        ConstructionNotice notice = constructionNoticeService.getById(id);
        String company = notice != null && notice.getContractorName() != null ? notice.getContractorName().trim() : "";
        String project = notice != null && notice.getProjectName() != null ? notice.getProjectName().trim() : "";
        String dateVal = notice != null && notice.getCreatedDate() != null ? notice.getCreatedDate().toString() : "";
        String fname = (company.isEmpty() ? "施工通知单" : company)
                + (project.isEmpty() ? "" : "_" + project)
                + (dateVal.isEmpty() ? "" : "_" + dateVal) + "_施工通知单.docx";
        String filename = URLEncoder.encode(fname, "UTF-8").replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, mode + "; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }

    @DeleteMapping("/construction-notice/{id}")
    public Result<Void> deleteNotice(@PathVariable Long id) {
        constructionNoticeService.removeById(id);
        return Result.ok();
    }

    // ==================== 安全许可单 ====================

    /** 全局安全许可单列表 */
    @GetMapping("/permits/list")
    public Result<List<Map<String, Object>>> listAllPermits() {
        return Result.ok(overhaulService.getAllPermits());
    }

    @GetMapping("/permits/next-no")
    public Result<String> getNextPermitNo() {
        return Result.ok(overhaulService.getNextPermitNo());
    }

    @PostMapping("/permits")
    public Result<Long> createPermit(@RequestBody OverhaulSafetyPermit permit) {
        return Result.ok(overhaulService.createPermit(permit));
    }

    @GetMapping("/items/{itemId}/permit")
    public Result<OverhaulSafetyPermit> getItemPermit(@PathVariable Long itemId) {
        return Result.ok(overhaulService.getPermitByItem(itemId));
    }

    @PutMapping("/permits/{id}")
    public Result<Void> updatePermit(@PathVariable Long id, @RequestBody OverhaulSafetyPermit permit) {
        overhaulService.updatePermit(id, permit);
        return Result.ok();
    }

    @DeleteMapping("/permits/{id}")
    public Result<Void> deletePermit(@PathVariable Long id) {
        overhaulService.deletePermit(id);
        return Result.ok();
    }

    @GetMapping("/permits/{id}/export")
    public ResponseEntity<byte[]> exportPermit(@PathVariable Long id,
            @RequestParam(defaultValue = "attachment") String mode) throws Exception {
        byte[] data = safetyPermitExportService.export(id);
        OverhaulSafetyPermit permit = overhaulService.getPermitById(id);
        String unit = permit != null && permit.getWorkUnit() != null ? permit.getWorkUnit().trim() : "";
        String project = permit != null && permit.getProjectName() != null ? permit.getProjectName().trim() : "";
        String no = permit != null && permit.getPermitNo() != null ? permit.getPermitNo().trim() : "";
        String fname = (unit.isEmpty() ? "外包作业安全许可单" : unit)
                + (project.isEmpty() ? "" : "_" + project)
                + (no.isEmpty() ? "" : "_" + no) + "_外包作业安全许可单.docx";
        String filename = URLEncoder.encode(fname, "UTF-8").replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, mode + "; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }

    // ==================== 设备检修记录 ====================

    @GetMapping("/by-equipment/{equipmentId}")
    public Result<List<Map<String, Object>>> getItemsByEquipment(@PathVariable Long equipmentId) {
        return Result.ok(overhaulService.getItemsByEquipment(equipmentId));
    }
}
