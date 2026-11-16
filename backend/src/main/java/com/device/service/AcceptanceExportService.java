package com.device.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class AcceptanceExportService {

    private final ObjectMapper objectMapper = new ObjectMapper();

    /** 导出验收单 Word (从 acceptance JSON 字符串) */
    public byte[] exportFromJson(String acceptanceJson) throws Exception {
        Map<String, Object> data = objectMapper.readValue(acceptanceJson, Map.class);
        return export(data);
    }

    /** 导出验收单 Word (传入已解析的 JSON) */
    public byte[] export(Map<String, Object> data) throws Exception {
        String json = objectMapper.writeValueAsString(data);
        log.info("导出验收单, data keys={}", data.keySet());

        String script = "H:/设备管理/backend/scripts/fill_acceptance_template.py";
        String templatePath = "E:/文案处理-韦来/1、施工通知单文件夹/验收模板.docx";
        Path outPath = Files.createTempFile("acceptance_", ".docx");
        Path jsonPath = Files.createTempFile("acceptance_data_", ".json");
        Files.writeString(jsonPath, json);

        try {
            ProcessBuilder pb = new ProcessBuilder(
                "C:/Users/admin/.workbuddy/binaries/python/envs/default/Scripts/python.exe",
                script, templatePath, outPath.toString(), jsonPath.toString()
            );
            pb.redirectErrorStream(true);
            Process proc = pb.start();

            String output = new String(proc.getInputStream().readAllBytes(), "UTF-8");
            int exitCode = proc.waitFor();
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
}
