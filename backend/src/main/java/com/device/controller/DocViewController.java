package com.device.controller;

import com.device.service.GenericDocumentService;
import com.device.service.LibreOfficeConverterService;
import com.device.service.OfficeToHtmlService;
import com.device.entity.ContractAttachment;
import com.device.entity.EquipmentDocumentGeneric;
import com.device.mapper.ContractAttachmentMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.web.bind.annotation.*;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * 文档预览控制器（兼容设备/型号通用文档）。
 */
@Slf4j
@RestController
@RequestMapping("/doc-view")
@RequiredArgsConstructor
public class DocViewController {

    private final GenericDocumentService documentService;
    private final ContractAttachmentMapper contractAttachmentMapper;
    private final OfficeToHtmlService officeToHtmlService;
    private final LibreOfficeConverterService libreOfficeConverterService;

    @Value("${file.upload-dir:uploads}")
    private String uploadDir;

    @Value("${file.access-prefix:/api/files}")
    private String accessPrefix;

    @GetMapping("/{documentId}")
    public void view(@PathVariable Long documentId, HttpServletResponse response) throws IOException {
        EquipmentDocumentGeneric doc = documentService.getDetail(documentId);
        if (doc == null) { response.sendError(404, "Not found"); return; }
        render(doc.getFileUrl(), doc.getFileName(), response);
    }

    @GetMapping("/model/{documentId}")
    public void viewModelDocument(@PathVariable Long documentId, HttpServletResponse response) throws IOException {
        EquipmentDocumentGeneric doc = documentService.getDetail(documentId);
        if (doc == null) { response.sendError(404, "Not found"); return; }
        render(doc.getFileUrl(), doc.getFileName(), response);
    }

    @GetMapping("/contract/{attachmentId}")
    public void viewContractAttachment(@PathVariable Long attachmentId, HttpServletResponse response) throws IOException {
        ContractAttachment attachment = contractAttachmentMapper.selectById(attachmentId);
        if (attachment == null) { response.sendError(404, "Not found"); return; }
        render(attachment.getFileUrl(), attachment.getFileName(), response);
    }

    private void render(String fileUrl, String fileName, HttpServletResponse response) throws IOException {
        String prefix = accessPrefix + "/";
        if (fileUrl == null || !fileUrl.startsWith(prefix)) { response.sendError(404, "Invalid path"); return; }

        Path filePath = Paths.get(uploadDir, fileUrl.substring(prefix.length())).toAbsolutePath();
        File file = filePath.toFile();
        if (!file.exists()) { response.sendError(404, "File missing"); return; }

        String lowerName = fileName != null ? fileName.toLowerCase() : "";
        try {
            String html = null;

            if (libreOfficeConverterService.isAvailable() && (lowerName.endsWith(".docx") || lowerName.endsWith(".xlsx") || lowerName.endsWith(".pptx"))) {
                Path loOutputDir = Paths.get(uploadDir, "lo-html-tmp");
                try {
                    Path htmlPath = libreOfficeConverterService.convertToHtml(file.toPath(), loOutputDir);
                    if (htmlPath != null) {
                        html = Files.readString(htmlPath, StandardCharsets.UTF_8);
                        try { Files.deleteIfExists(htmlPath); } catch (Exception ignored) {}
                    }
                } catch (Exception loe) {
                    log.warn("LibreOffice 转换失败，回退到 POI: {}", loe.getMessage());
                }
            }

            if (html == null) {
                if (lowerName.endsWith(".docx")) {
                    html = officeToHtmlService.docxToHtml(file.toPath());
                } else if (lowerName.endsWith(".xlsx")) {
                    html = officeToHtmlService.excelToHtml(file.toPath());
                } else if (lowerName.endsWith(".pptx")) {
                    html = officeToHtmlService.pptxToHtml(file.toPath());
                } else {
                    outputRawFile(file, response);
                    return;
                }
            }

            response.setContentType("text/html;charset=UTF-8");
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write(html);

        } catch (Exception e) {
            log.warn("Office 转换全部失败，返回原始文件: {}", e.getMessage());
            outputRawFile(file, response);
        }
    }

    private void outputRawFile(File file, HttpServletResponse response) throws IOException {
        MediaType mt = MediaTypeFactory.getMediaType(file.getName())
                .orElse(MediaType.APPLICATION_OCTET_STREAM);
        response.setContentType(mt.toString());
        response.setHeader("Content-Disposition", "inline");
        response.setHeader("X-Frame-Options", "SAMEORIGIN");
        response.setContentLengthLong(file.length());
        try (InputStream in = new BufferedInputStream(Files.newInputStream(file.toPath()));
             OutputStream out = response.getOutputStream()) {
            in.transferTo(out);
        }
    }
}
