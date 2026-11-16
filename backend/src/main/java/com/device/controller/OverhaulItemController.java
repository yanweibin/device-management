package com.device.controller;

import com.device.common.Result;
import com.device.dto.OverhaulDTO;
import com.device.entity.AcceptanceAttachment;
import com.device.entity.OverhaulItem;
import com.device.mapper.AcceptanceAttachmentMapper;
import com.device.service.AcceptanceExportService;
import com.device.service.OverhaulService;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import jakarta.validation.Valid;

/** 检修项目 + 阶段 + 验收 + 附件 + 备品备件 */
@Tag(name = "大检修-项目与备件")
@RestController
@RequestMapping("/overhaul")
@RequiredArgsConstructor
public class OverhaulItemController {

    private final OverhaulService overhaulService;
    private final AcceptanceExportService acceptanceExportService;
    private final AcceptanceAttachmentMapper acceptanceAttachmentMapper;
    @Value("${file.upload-dir}")
    private String uploadBaseDir;

    // ==================== 检修项目 CRUD ====================

    @GetMapping("/plans/{planId}/items")
    public Result<List<OverhaulDTO.ItemDTO>> listItems(@PathVariable Long planId) {
        return Result.ok(overhaulService.listItems(planId));
    }

    @GetMapping("/items/{itemId}")
    public Result<OverhaulDTO.ItemDTO> getItem(@PathVariable Long itemId) {
        OverhaulDTO.ItemDTO item = overhaulService.getItemDetail(itemId);
        if (item == null) return Result.fail(404, "项目不存在");
        return Result.ok(item);
    }

    @PostMapping("/items")
    public Result<Map<String, Long>> createItem(@Valid @RequestBody OverhaulItem item) {
        item.setId(null);
        Long id = overhaulService.saveItem(item);
        return Result.ok(Map.of("id", id));
    }

    @PutMapping("/items/{id}")
    public Result<Void> updateItem(@PathVariable Long id, @Valid @RequestBody OverhaulItem item) {
        item.setId(id);
        overhaulService.saveItem(item);
        return Result.ok();
    }

    @DeleteMapping("/items/{id}")
    public Result<Void> deleteItem(@PathVariable Long id) {
        overhaulService.deleteItem(id);
        return Result.ok();
    }

    // ==================== 项目阶段 ====================

    @PutMapping("/items/{id}/phase")
    public Result<?> updatePhase(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String phase = body.get("phase");
        if (phase == null || !Set.of("prepare", "working", "acceptance", "done").contains(phase)) {
            return Result.fail(400, "无效的阶段值，允许值：prepare/working/acceptance/done");
        }
        overhaulService.updateItemPhase(id, phase);
        return Result.ok();
    }

    // ==================== 验收结论 ====================

    @PutMapping("/items/{id}/acceptance")
    public Result<?> saveAcceptance(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String acceptance = body.get("acceptance");
        overhaulService.saveItemAcceptance(id, acceptance);
        return Result.ok();
    }

    @PostMapping("/items/{id}/acceptance/export")
    public ResponseEntity<byte[]> exportAcceptance(@PathVariable Long id, @RequestBody Map<String, Object> data,
            @RequestParam(defaultValue = "attachment") String mode) throws Exception {
        byte[] result = acceptanceExportService.export(data);
        Object rawCn = data.get("合同编号");
        Object rawCt = data.get("施工单位");
        String contractNo = (rawCn instanceof String) ? ((String) rawCn).trim() : "";
        String contractor = (rawCt instanceof String) ? ((String) rawCt).trim() : "";
        String fname = (contractNo.isEmpty() ? "验收单" : contractNo)
                + (contractor.isEmpty() ? "" : "_" + contractor) + "_验收单.docx";
        String filename = URLEncoder.encode(fname, "UTF-8").replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, mode + "; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(result);
    }

    // ==================== 验收单附件 ====================

    @PostMapping("/items/{id}/acceptance/upload")
    public Result<?> uploadAcceptancePdf(@PathVariable Long id, @RequestParam("file") MultipartFile file) throws Exception {
        OverhaulItem item = overhaulService.getItem(id);
        if (item == null) return Result.fail("检修项目不存在");
        String uploadDir = uploadBaseDir + "/acceptance/";
        java.io.File dir = new java.io.File(uploadDir);
        if (!dir.exists()) dir.mkdirs();
        String fileName = System.currentTimeMillis() + "_" + file.getOriginalFilename();
        file.transferTo(new java.io.File(uploadDir + fileName));
        String filePath = "uploads/acceptance/" + fileName;

        AcceptanceAttachment att = new AcceptanceAttachment();
        att.setItemId(id);
        att.setPlanId(item.getPlanId());
        att.setFileName(file.getOriginalFilename());
        att.setFilePath(filePath);
        att.setFileSize(file.getSize());
        acceptanceAttachmentMapper.insert(att);
        return Result.ok(att);
    }

    @GetMapping("/items/{id}/acceptance/attachments")
    public Result<List<AcceptanceAttachment>> getAttachments(@PathVariable Long id) {
        List<AcceptanceAttachment> list = acceptanceAttachmentMapper.selectList(
            new LambdaQueryWrapper<AcceptanceAttachment>()
                .eq(AcceptanceAttachment::getItemId, id)
                .likeRight(AcceptanceAttachment::getFilePath, "uploads/acceptance/")
                .orderByDesc(AcceptanceAttachment::getId));
        return Result.ok(list);
    }

    @DeleteMapping("/acceptance/attachments/{attachmentId}")
    public Result<?> deleteAttachment(@PathVariable Long attachmentId) {
        AcceptanceAttachment att = acceptanceAttachmentMapper.selectById(attachmentId);
        if (att != null) {
            new java.io.File(uploadBaseDir + att.getFilePath().substring("uploads".length())).delete();
            acceptanceAttachmentMapper.deleteById(attachmentId);
        }
        return Result.ok();
    }

    @GetMapping("/acceptance/attachments/{attachmentId}/download")
    public ResponseEntity<byte[]> downloadAttachment(@PathVariable Long attachmentId) throws Exception {
        AcceptanceAttachment att = acceptanceAttachmentMapper.selectById(attachmentId);
        if (att == null) return ResponseEntity.notFound().build();
        byte[] data = java.nio.file.Files.readAllBytes(
            java.nio.file.Paths.get(uploadBaseDir + att.getFilePath().substring("uploads".length())));
        String filename = URLEncoder.encode(att.getFileName(), "UTF-8").replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_PDF)
                .body(data);
    }

    // ==================== 已完成阶段附件 ====================

    private static final Set<String> DONE_BLOCKED_EXTS =
            Set.of("exe", "bat", "sh", "ps1", "cmd", "com", "scr", "vbs", "js");
    private static final long DONE_MAX_FILE_SIZE = 50L * 1024 * 1024;

    @PostMapping("/items/{id}/done/upload")
    public Result<?> uploadDoneFile(@PathVariable Long id, @RequestParam("file") MultipartFile file) throws Exception {
        OverhaulItem item = overhaulService.getItem(id);
        if (item == null) return Result.fail("检修项目不存在");
        if (file == null || file.isEmpty()) return Result.fail("文件为空");
        if (file.getSize() > DONE_MAX_FILE_SIZE) return Result.fail(400, "文件大小超过 50MB 限制");

        String originalName = file.getOriginalFilename() == null ? "unnamed" : file.getOriginalFilename();
        String ext = "";
        int dotIdx = originalName.lastIndexOf('.');
        if (dotIdx >= 0) ext = originalName.substring(dotIdx + 1).toLowerCase();
        if (DONE_BLOCKED_EXTS.contains(ext)) return Result.fail(400, "不允许上传 ." + ext + " 格式文件");

        String uploadDir = uploadBaseDir + "/done/";
        java.io.File dir = new java.io.File(uploadDir);
        if (!dir.exists()) dir.mkdirs();
        String fileName = System.currentTimeMillis() + "_" + originalName;
        file.transferTo(new java.io.File(uploadDir + fileName));
        String filePath = "uploads/done/" + fileName;

        AcceptanceAttachment att = new AcceptanceAttachment();
        att.setItemId(id);
        att.setPlanId(item.getPlanId());
        att.setFileName(originalName);
        att.setFilePath(filePath);
        att.setFileSize(file.getSize());
        acceptanceAttachmentMapper.insert(att);
        return Result.ok(att);
    }

    @GetMapping("/items/{id}/done/attachments")
    public Result<List<AcceptanceAttachment>> getDoneAttachments(@PathVariable Long id) {
        List<AcceptanceAttachment> list = acceptanceAttachmentMapper.selectList(
            new LambdaQueryWrapper<AcceptanceAttachment>()
                .eq(AcceptanceAttachment::getItemId, id)
                .likeRight(AcceptanceAttachment::getFilePath, "uploads/done/")
                .orderByDesc(AcceptanceAttachment::getId));
        return Result.ok(list);
    }

    @DeleteMapping("/done/attachments/{attachmentId}")
    public Result<?> deleteDoneAttachment(@PathVariable Long attachmentId) {
        AcceptanceAttachment att = acceptanceAttachmentMapper.selectById(attachmentId);
        if (att != null && att.getFilePath() != null && att.getFilePath().startsWith("uploads/done/")) {
            new java.io.File(uploadBaseDir + att.getFilePath().substring("uploads".length())).delete();
            acceptanceAttachmentMapper.deleteById(attachmentId);
        }
        return Result.ok();
    }

    @GetMapping("/done/attachments/{attachmentId}/download")
    public ResponseEntity<byte[]> downloadDoneAttachment(@PathVariable Long attachmentId,
            @RequestParam(defaultValue = "attachment") String mode) throws Exception {
        AcceptanceAttachment att = acceptanceAttachmentMapper.selectById(attachmentId);
        if (att == null) return ResponseEntity.notFound().build();
        byte[] data = java.nio.file.Files.readAllBytes(
            java.nio.file.Paths.get(uploadBaseDir + att.getFilePath().substring("uploads".length())));
        String filename = URLEncoder.encode(att.getFileName(), "UTF-8").replace("+", "%20");
        boolean inline = "inline".equals(mode);
        MediaType contentType = inline ? resolveDoneMediaType(att.getFileName()) : MediaType.APPLICATION_OCTET_STREAM;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + filename)
                .contentType(contentType)
                .body(data);
    }

    private MediaType resolveDoneMediaType(String fileName) {
        String ext = "";
        int dotIdx = fileName == null ? -1 : fileName.lastIndexOf('.');
        if (dotIdx >= 0) ext = fileName.substring(dotIdx + 1).toLowerCase();
        switch (ext) {
            case "pdf": return MediaType.APPLICATION_PDF;
            case "jpg":
            case "jpeg": return MediaType.IMAGE_JPEG;
            case "png": return MediaType.IMAGE_PNG;
            case "gif": return MediaType.IMAGE_GIF;
            case "txt": return MediaType.TEXT_PLAIN;
            default: return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    // ==================== 备品备件 ====================

    @GetMapping("/items/{itemId}/spare-parts")
    public Result<List<OverhaulDTO.SparePartDTO>> getSpareParts(@PathVariable Long itemId) {
        return Result.ok(overhaulService.getSparePartsByItem(itemId));
    }

    @PutMapping("/items/{itemId}/spare-parts")
    public Result<Void> saveSpareParts(@PathVariable Long itemId,
                                       @RequestBody List<OverhaulDTO.SparePartDTO> parts) {
        overhaulService.batchSaveSpareParts(itemId, parts);
        return Result.ok();
    }

    @PutMapping("/spare-parts/{id}")
    public Result<Void> updateSparePart(@PathVariable Long id,
                                        @RequestBody OverhaulDTO.SparePartDTO dto) {
        overhaulService.updateSparePart(id, dto);
        return Result.ok();
    }

    @DeleteMapping("/spare-parts/{id}")
    public Result<Void> deleteSparePart(@PathVariable Long id) {
        overhaulService.deleteSparePart(id);
        return Result.ok();
    }

    @GetMapping("/plans/{planId}/spare-parts")
    public Result<List<OverhaulDTO.SparePartDTO>> getPlanSpareParts(@PathVariable Long planId) {
        return Result.ok(overhaulService.getSparePartsByPlan(planId));
    }

    @GetMapping("/plans/{planId}/export-spare-parts")
    public ResponseEntity<byte[]> exportSpareParts(@PathVariable Long planId) {
        byte[] data = overhaulService.exportSpareParts(planId);
        String filename = URLEncoder.encode("备品备件清单.xlsx", StandardCharsets.UTF_8)
                .replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }
}
