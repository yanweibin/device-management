package com.device.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.device.common.Result;
import com.device.dto.GenericDocumentPageQuery;
import com.device.entity.*;
import com.device.service.GenericDocumentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriUtils;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;

/**
 * 设备技术文档管理（复用通用文档服务）。
 * 所有端点前缀: /api/equipment
 */
@Slf4j
@RestController
@RequestMapping("/equipment")
@RequiredArgsConstructor
public class EquipmentDocumentController {

    private final GenericDocumentService documentService;

    @Value("${file.upload-dir:uploads}")
    private String uploadDir;

    @Value("${file.access-prefix:/api/files}")
    private String accessPrefix;

    private static final String OWNER_TYPE = "EQUIPMENT";

    // ==================== 文档 CRUD ====================

    @GetMapping("/{equipmentId}/documents")
    public Result<IPage<EquipmentDocumentGeneric>> listDocuments(
            @PathVariable Long equipmentId,
            @ModelAttribute GenericDocumentPageQuery query) {
        if (query.getPage() <= 0) query.setPage(1);
        if (query.getPageSize() <= 0 || query.getPageSize() > 100) query.setPageSize(20);
        query.setOwnerType(OWNER_TYPE);
        query.setOwnerId(equipmentId);
        return Result.ok(documentService.pageList(query));
    }

    @PostMapping("/{equipmentId}/documents")
    public Result<EquipmentDocumentGeneric> uploadDocument(
            @PathVariable Long equipmentId,
            @RequestBody EquipmentDocumentGeneric document) {
        if (document.getFileName() == null || document.getFileName().isBlank()) {
            return Result.fail("文件名不能为空");
        }
        if (document.getFileUrl() == null || document.getFileUrl().isBlank()) {
            return Result.fail("文件URL不能为空");
        }
        EquipmentDocumentGeneric saved = documentService.upload(OWNER_TYPE, equipmentId, document);
        return Result.ok(saved);
    }

    @GetMapping("/documents/{documentId}")
    public Result<EquipmentDocumentGeneric> getDocument(@PathVariable Long documentId) {
        EquipmentDocumentGeneric doc = documentService.getDetail(documentId);
        if (doc == null) return Result.fail("文档不存在");
        return Result.ok(doc);
    }

    @GetMapping("/documents/{documentId}/versions")
    public Result<List<EquipmentDocumentGenericVersion>> getVersions(@PathVariable Long documentId) {
        return Result.ok(documentService.getVersions(documentId));
    }

    @PutMapping("/documents/{documentId}")
    public Result<EquipmentDocumentGeneric> updateDocument(
            @PathVariable Long documentId,
            @RequestBody EquipmentDocumentGeneric update) {
        documentService.updateDocument(documentId, update);
        EquipmentDocumentGeneric doc = documentService.getDetail(documentId);
        return Result.ok(doc);
    }

    @DeleteMapping("/documents/{documentId}")
    public Result<?> deleteDocument(
            @PathVariable Long documentId,
            @RequestParam(defaultValue = "system") String operator) {
        documentService.deleteDocument(documentId, operator);
        return Result.ok();
    }

    // ==================== 版本管理 ====================

    @PostMapping("/documents/{documentId}/versions")
    public Result<EquipmentDocumentGeneric> uploadVersion(
            @PathVariable Long documentId,
            @RequestBody Map<String, Object> body) {
        String fileName = (String) body.get("fileName");
        String fileUrl = (String) body.get("fileUrl");
        Long fileSize = body.get("fileSize") instanceof Number
                ? ((Number) body.get("fileSize")).longValue() : null;
        String fileHash = (String) body.get("fileHash");
        String changeNote = (String) body.get("changeNote");
        String operator = (String) body.getOrDefault("operator", "system");

        if (fileName == null || fileName.isBlank()) return Result.fail("文件名不能为空");
        if (fileUrl == null || fileUrl.isBlank()) return Result.fail("文件URL不能为空");

        EquipmentDocumentGeneric doc = documentService.uploadVersion(
                documentId, fileName, fileUrl, fileSize, fileHash, changeNote, operator);
        if (doc == null) return Result.fail("文档不存在");
        return Result.ok(doc);
    }

    // ==================== 权限 ====================

    @PutMapping("/documents/{documentId}/permission")
    public Result<?> updatePermission(
            @PathVariable Long documentId,
            @RequestBody Map<String, String> body) {
        String permission = body.get("permission");
        if (permission == null || (!"VIEW_ONLY".equals(permission) && !"DOWNLOADABLE".equals(permission))) {
            return Result.fail("权限值必须为 VIEW_ONLY 或 DOWNLOADABLE");
        }
        String operator = body.getOrDefault("operator", "system");
        documentService.updatePermission(documentId, permission, operator);
        return Result.ok();
    }

    // ==================== 操作日志 ====================

    @GetMapping("/documents/{documentId}/preview-file")
    public void previewFile(@PathVariable Long documentId, HttpServletResponse response) throws IOException {
        EquipmentDocumentGeneric doc = documentService.getDetail(documentId);
        if (doc == null) { response.sendError(404, "文档不存在"); return; }

        String prefix = accessPrefix + "/";
        String fileUrl = doc.getFileUrl();
        if (fileUrl == null || !fileUrl.startsWith(prefix)) { response.sendError(404, "文件路径无效"); return; }
        String relativePath = fileUrl.substring(prefix.length());
        File file = Paths.get(uploadDir, relativePath).toAbsolutePath().toFile();
        if (!file.exists() || !file.isFile()) { response.sendError(404, "文件不存在"); return; }

        MediaType mediaType = MediaTypeFactory.getMediaType(file.getName())
                .orElse(MediaType.APPLICATION_OCTET_STREAM);
        response.setContentType(mediaType.toString());
        response.setHeader("Content-Disposition",
                "inline; filename*=UTF-8''" + UriUtils.encode(doc.getFileName(), StandardCharsets.UTF_8));
        response.setHeader("X-Frame-Options", "SAMEORIGIN");
        response.setContentLengthLong(file.length());

        try (InputStream in = new BufferedInputStream(Files.newInputStream(file.toPath()));
             OutputStream out = response.getOutputStream()) {
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
            out.flush();
        }
    }

    @GetMapping("/documents/{documentId}/logs")
    public Result<List<EquipmentDocumentGenericLog>> getLogs(@PathVariable Long documentId) {
        return Result.ok(documentService.getLogs(documentId));
    }

    @PostMapping("/documents/{documentId}/download-log")
    public Result<?> logDownload(
            @PathVariable Long documentId,
            @RequestParam(defaultValue = "system") String operator,
            HttpServletRequest request) {
        String ip = getClientIp(request);
        documentService.logDownload(documentId, operator, ip);
        return Result.ok();
    }

    @PostMapping("/documents/{documentId}/preview-log")
    public Result<?> logPreview(
            @PathVariable Long documentId,
            @RequestParam(defaultValue = "system") String operator,
            HttpServletRequest request) {
        String ip = getClientIp(request);
        documentService.logPreview(documentId, operator, ip);
        return Result.ok();
    }

    // ==================== 标签 ====================

    @GetMapping("/document-tags")
    public Result<List<EquipmentDocumentTag>> getTags() {
        return Result.ok(documentService.getTags());
    }

    @PostMapping("/document-tags")
    public Result<EquipmentDocumentTag> createTag(@RequestBody Map<String, String> body) {
        return Result.ok(documentService.createTag(body.get("tagName"), body.get("tagColor")));
    }

    @DeleteMapping("/document-tags/{id}")
    public Result<Void> deleteTag(@PathVariable Long id) {
        documentService.deleteTag(id);
        return Result.ok();
    }

    // ==================== 全文搜索 ====================

    @GetMapping("/documents/search")
    public Result<IPage<EquipmentDocumentGeneric>> searchDocuments(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        if (page <= 0) page = 1;
        if (pageSize <= 0 || pageSize > 100) pageSize = 20;
        return Result.ok(documentService.fulltextSearch(OWNER_TYPE, keyword, page, pageSize));
    }

    // ==================== 辅助 ====================

    private String getClientIp(HttpServletRequest request) {
        String ip = request.getHeader("X-Forwarded-For");
        if (ip == null || ip.isBlank() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("X-Real-IP");
        }
        if (ip == null || ip.isBlank() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getRemoteAddr();
        }
        return ip;
    }
}
