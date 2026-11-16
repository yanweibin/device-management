package com.device.controller;

import com.device.common.Result;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * 通用文件上传接口
 * POST /api/upload  → 返回 { url, fileName, fileSize }
 */
@Slf4j
@RestController
@RequestMapping("/upload")
public class FileController {

    @Value("${file.upload-dir:uploads}")
    private String uploadDir;

    @Value("${file.access-prefix:/api/files}")
    private String accessPrefix;

    private static final long MAX_SIZE = 50 * 1024 * 1024L;  // 50MB（支持大型图纸/文档）

    private static final Set<String> ALLOWED_TYPES = new HashSet<>(Arrays.asList(
        // 图片
        "image/jpeg", "image/png", "image/gif", "image/bmp", "image/webp",
        // Word
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        // Excel
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        // PDF
        "application/pdf",
        // CAD / 蓝图
        "application/acad", "application/x-autocad", "image/vnd.dwg",
        "image/vnd.dxf", "image/x-dwg",
        // ZIP 归档
        "application/zip", "application/x-zip-compressed",
        // 文本文件
        "text/plain", "text/csv",
        // PPT
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ));

    // 文件后缀名白名单（MIME 可能不准确时的兜底校验）
    private static final Set<String> ALLOWED_EXTENSIONS = new HashSet<>(Arrays.asList(
        ".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp",
        ".doc", ".docx", ".xls", ".xlsx", ".pdf",
        ".dwg", ".dxf", ".zip", ".txt", ".csv",
        ".ppt", ".pptx"
    ));

    @PostMapping
    public Result<Map<String, Object>> upload(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            return Result.fail("文件不能为空");
        }
        if (file.getSize() > MAX_SIZE) {
            return Result.fail("文件大小不能超过 50MB");
        }
        String contentType = file.getContentType();
        String ext = getExtension(file.getOriginalFilename());
        if ((contentType == null || !ALLOWED_TYPES.contains(contentType))
                && (ext.isEmpty() || !ALLOWED_EXTENSIONS.contains(ext))) {
            return Result.fail("不支持的文件格式（支持：图片/Word/Excel/PDF/DWG/DXF/ZIP/TXT/CSV/PPT）");
        }

        // 按日期分目录存储
        String dateDir = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyy/MM/dd"));
        String suffix = getExtension(file.getOriginalFilename());
        String newFileName = UUID.randomUUID().toString().replace("-", "") + suffix;

        // 拼接物理存储路径
        String relativePath = dateDir + "/" + newFileName;
        File dest = new File(uploadDir, relativePath).getAbsoluteFile();
        //noinspection ResultOfMethodCallIgnored
        dest.getParentFile().mkdirs();

        try {
            file.transferTo(dest);
        } catch (IOException e) {
            log.error("文件保存失败", e);
            return Result.fail("文件保存失败：" + e.getMessage());
        }

        String url = accessPrefix + "/" + relativePath;
        Map<String, Object> data = new HashMap<>();
        data.put("url", url);
        data.put("fileName", file.getOriginalFilename());
        data.put("fileSize", file.getSize());
        log.info("文件上传成功: {}", url);
        return Result.ok(data);
    }

    private String getExtension(String originalName) {
        if (originalName == null || !originalName.contains(".")) return "";
        return originalName.substring(originalName.lastIndexOf(".")).toLowerCase();
    }
}
