package com.device.controller;

import com.device.common.Result;
import com.device.entity.AcceptanceRecord;
import com.device.service.AcceptanceExportService;
import com.device.service.AcceptanceRecordService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.net.URLEncoder;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 独立验收单（脱离检修项目直接创建）
 */
@Tag(name = "大检修-独立验收单")
@RestController
@RequestMapping("/overhaul/acceptance-records")
@RequiredArgsConstructor
public class AcceptanceRecordController {

    private final AcceptanceRecordService acceptanceRecordService;
    private final AcceptanceExportService acceptanceExportService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @GetMapping("/{id}")
    public Result<AcceptanceRecord> getById(@PathVariable Long id) {
        AcceptanceRecord r = acceptanceRecordService.getById(id);
        if (r == null) return Result.fail(404, "验收单不存在");
        return Result.ok(r);
    }

    @PostMapping
    public Result<Map<String, Long>> create(@RequestBody AcceptanceRecord record) {
        record.setId(null);
        acceptanceRecordService.save(record);
        return Result.ok(Map.of("id", record.getId()));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @RequestBody AcceptanceRecord record) {
        record.setId(id);
        acceptanceRecordService.updateById(record);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        acceptanceRecordService.removeById(id);
        return Result.ok();
    }

    /**
     * 导出独立验收单 Word。
     * 将 acceptance_json（英文 key）转换为模板所需的中文 key 后交给 AcceptanceExportService 填充。
     */
    @PostMapping("/{id}/export")
    public ResponseEntity<byte[]> export(@PathVariable Long id,
            @RequestParam(defaultValue = "attachment") String mode) throws Exception {
        AcceptanceRecord r = acceptanceRecordService.getById(id);
        if (r == null) throw new RuntimeException("验收单不存在");

        Map<String, Object> data = buildExportData(r.getAcceptanceJson());
        byte[] result = acceptanceExportService.export(data);

        String contractNo = r.getContractNo() != null ? r.getContractNo().trim() : "";
        String contractor = r.getContractor() != null ? r.getContractor().trim() : "";
        String fname = (contractNo.isEmpty() ? "验收单" : contractNo)
                + (contractor.isEmpty() ? "" : "_" + contractor) + "_验收单.docx";
        String filename = URLEncoder.encode(fname, "UTF-8").replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, mode + "; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(result);
    }

    /**
     * 将独立验收单存储的 JSON（英文 key，与前端 AcceptanceModal 保存结构一致）
     * 转换为验收模板所需的中文 key Map。
     */
    private Map<String, Object> buildExportData(String acceptanceJson) {
        Map<String, Object> data = new LinkedHashMap<>();
        if (acceptanceJson == null || acceptanceJson.isEmpty()) return data;
        try {
            JsonNode j = objectMapper.readTree(acceptanceJson);
            data.put("施工单位", text(j, "contractor"));
            data.put("负责人", text(j, "leader"));
            data.put("工程名称", text(j, "projectName"));
            data.put("合同编号", text(j, "contractNo"));
            data.put("工程详细地址", text(j, "address"));
            data.put("验收范围", text(j, "quantity"));
            data.put("工程量", text(j, "quantity"));
            data.put("开工日期", dotDate(text(j, "startDate")));
            data.put("竣工日期", dotDate(text(j, "endDate")));
            data.put("验收日期", dotDate(text(j, "date")));
            JsonNode photos = j.get("photos");
            if (photos != null && photos.isArray()) {
                int idx = 1;
                for (JsonNode p : photos) {
                    if (idx > 6) break;
                    String src = p.has("dataUrl") ? p.get("dataUrl").asText() : "";
                    data.put("照片" + idx, src);
                    idx++;
                }
            }
        } catch (Exception ignored) {}
        return data;
    }

    private String text(JsonNode j, String key) {
        JsonNode n = j.get(key);
        return n == null || n.isNull() ? "" : n.asText();
    }

    /** 日期 2026-06-01 → 2026.06.01 */
    private String dotDate(String d) {
        return d == null ? "" : d.replace("-", ".");
    }
}
