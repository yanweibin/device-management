package com.device.service;

import com.device.entity.ConstructionNotice;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class ConstructionNoticeExportService {

    private final ConstructionNoticeService constructionNoticeService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public byte[] export(Long noticeId) throws Exception {
        ConstructionNotice n = constructionNoticeService.getById(noticeId);
        if (n == null) throw new RuntimeException("通知单不存在");

        Map<String, String> data = new LinkedHashMap<>();
        data.put("文件号", nvl(n.getFileNo()));
        data.put("车间", nvl(n.getWorkshop()));
        data.put("工程名称", nvl(n.getProjectName()));
        data.put("工程范围", nvl(n.getWorkshop()));
        data.put("施工单位", nvl(n.getContractorName()));
        data.put("安装单位负责人", nvl(n.getSupervisorInstall()));
        data.put("施工单位安全员", nvl(n.getSupervisorSafety()));
        data.put("现场项目负责人", nvl(n.getSupervisorSite()));
        data.put("质量监督负责人", nvl(n.getSupervisorQuality()));
        data.put("安全监督负责人", nvl(n.getSupervisorSafetyAdmin()));
        data.put("施工内容", nvl(n.getConstructionContent()));
        data.put("施工期限", formatPeriod(n));
        data.put("派送", nvl(n.getDispatch()));
        data.put("送报", nvl(n.getReportTo()));
        data.put("末尾日期", formatDate(n.getCreatedDate()));

        String json = objectMapper.writeValueAsString(data);
        log.info("导出通知单 id={}, json={}", noticeId, json);

        String script = "H:/设备管理/backend/scripts/fill_template.py";
        String templatePath = "E:/文案处理-韦来/1、施工通知单文件夹/恒庆建材施工作业通知单模板.docx";
        Path outPath = Files.createTempFile("notice_", ".docx");
        Path jsonPath = Files.createTempFile("notice_data_", ".json");
        Files.writeString(jsonPath, json);

        try {
            ProcessBuilder pb = new ProcessBuilder(
                "C:/Users/admin/.workbuddy/binaries/python/envs/default/Scripts/python.exe",
                script, templatePath, outPath.toString(), jsonPath.toString()
            );
            pb.redirectErrorStream(true);
            Process p = pb.start();

            String output = new String(p.getInputStream().readAllBytes(), "UTF-8");
            int exitCode = p.waitFor();
            log.info("Python exitCode={}, output={}", exitCode, output);

            if (exitCode != 0) {
                throw new RuntimeException("模板填充失败: " + output);
            }

            byte[] result = Files.readAllBytes(outPath);
            Files.deleteIfExists(outPath);
            return result;
        } finally {
            Files.deleteIfExists(jsonPath);
        }
    }

    private String nvl(String s) { return s != null ? s : ""; }

    private String formatDate(LocalDate date) {
        return date != null ? date.format(DateTimeFormatter.ofPattern("yyyy年M月d日")) : "";
    }

    private String formatPeriod(ConstructionNotice n) {
        if (n.getPeriodStart() == null && n.getPeriodEnd() == null) return "";
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("yyyy年M月d日");
        String start = n.getPeriodStart() != null ? n.getPeriodStart().format(fmt) : "";
        String end = n.getPeriodEnd() != null ? n.getPeriodEnd().format(fmt) : "";
        if (!start.isEmpty() && !end.isEmpty()) return start + "-" + end;
        return start + end;
    }
}
