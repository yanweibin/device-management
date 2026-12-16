package com.device.controller;

import com.device.common.Result;
import com.device.entity.AcceptanceAttachment;
import com.device.entity.AcceptanceRecord;
import com.device.mapper.AcceptanceAttachmentMapper;
import com.device.service.AcceptanceExportService;
import com.device.service.AcceptanceRecordService;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.net.URLEncoder;
import java.util.LinkedHashMap;
import java.util.List;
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
    private final AcceptanceAttachmentMapper acceptanceAttachmentMapper;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${file.upload-dir}")
    private String uploadBaseDir;

    /** 独立验收单附件目录（与检修项目的 uploads/acceptance/ 区分，避免串数据） */
    private static final String ATTACH_DIR = "uploads/acceptance-record/";
    private static final long ATTACH_MAX_SIZE = 20L * 1024 * 1024;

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
        // 一并清理该验收单的附件（文件 + 记录）
        List<AcceptanceAttachment> atts = acceptanceAttachmentMapper.selectList(
                new LambdaQueryWrapper<AcceptanceAttachment>().eq(AcceptanceAttachment::getRecordId, id));
        for (AcceptanceAttachment att : atts) {
            deleteAttachmentFile(att);
            acceptanceAttachmentMapper.deleteById(att.getId());
        }
        acceptanceRecordService.removeById(id);
        return Result.ok();
    }

    // ==================== 验收附件（PDF） ====================

    @PostMapping("/{id}/attachments")
    public Result<AcceptanceAttachment> uploadAttachment(@PathVariable Long id,
            @RequestParam("file") MultipartFile file) throws Exception {
        AcceptanceRecord record = acceptanceRecordService.getById(id);
        if (record == null) return Result.fail("验收单不存在");

        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "验收单附件.pdf";
        String ext = "";
        int dotIdx = originalName.lastIndexOf('.');
        if (dotIdx >= 0) ext = originalName.substring(dotIdx + 1).toLowerCase();
        if (!"pdf".equals(ext)) return Result.fail("仅支持 PDF 文件");
        if (file.getSize() > ATTACH_MAX_SIZE) return Result.fail("文件不能超过 20MB");

        String dirPath = uploadBaseDir + "/acceptance-record/";
        java.io.File dir = new java.io.File(dirPath);
        if (!dir.exists()) dir.mkdirs();
        String storedName = System.currentTimeMillis() + "_" + originalName;
        file.transferTo(new java.io.File(dirPath + storedName));

        AcceptanceAttachment att = new AcceptanceAttachment();
        att.setRecordId(id);
        att.setPlanId(record.getPlanId());
        att.setFileName(originalName);
        att.setFilePath(ATTACH_DIR + storedName);
        att.setFileSize(file.getSize());
        acceptanceAttachmentMapper.insert(att);
        return Result.ok(att);
    }

    @GetMapping("/{id}/attachments")
    public Result<List<AcceptanceAttachment>> listAttachments(@PathVariable Long id) {
        List<AcceptanceAttachment> list = acceptanceAttachmentMapper.selectList(
                new LambdaQueryWrapper<AcceptanceAttachment>()
                        .eq(AcceptanceAttachment::getRecordId, id)
                        .likeRight(AcceptanceAttachment::getFilePath, ATTACH_DIR)
                        .orderByDesc(AcceptanceAttachment::getId));
        return Result.ok(list);
    }

    /** 删除物理文件，忽略失败（记录删除优先） */
    private void deleteAttachmentFile(AcceptanceAttachment att) {
        try {
            if (att.getFilePath() != null && att.getFilePath().startsWith("uploads/")) {
                new java.io.File(uploadBaseDir + att.getFilePath().substring("uploads".length())).delete();
            }
        } catch (Exception ignored) {}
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
