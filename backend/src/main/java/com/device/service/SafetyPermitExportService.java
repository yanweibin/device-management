package com.device.service;

import com.device.entity.OverhaulSafetyPermit;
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
public class SafetyPermitExportService {

    private final OverhaulService overhaulService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public byte[] export(Long permitId) throws Exception {
        OverhaulSafetyPermit p = overhaulService.getPermitById(permitId);
        if (p == null) throw new RuntimeException("许可单不存在");

        Map<String, String> data = new LinkedHashMap<>();
        data.put("编号", nvl(p.getPermitNo()));
        data.put("项目名称", nvl(p.getProjectName()));
        data.put("作业时间", nvl(p.getWorkTime()));
        data.put("作业内容", nvl(p.getWorkContent()));
        data.put("作业单位", nvl(p.getWorkUnit()));
        data.put("作业人数", p.getWorkersCount() != null ? String.valueOf(p.getWorkersCount()) + "人" : "");
        data.put("现场负责人", nvl(p.getSiteLeader()));
        data.put("安全负责人", nvl(p.getSafetyLeader()));

        // 风险等级（默认"高"）
        data.put("风险等级", "高");

        // 风险与安全措施（从 JSON 中解析）
        List<String> risks = parseJsonArray(p.getRisks());
        List<String> measures = parseJsonArray(p.getMeasures());

        // 填充最多 5 组
        String[] riskLabels = {"工作主要风险", "施工用电触电", "高处坠落", "高空抛物",
                "电焊切割烧伤烫伤", "机械绞伤重物砸伤", "吊具老化吊装物砸伤",
                "班前未安全交底", "吊装作业", "禁火区动火", "有毒气体氧气含量低", "密闭空间"};
        String[] measureLabels = {"采取的安全措施", "严禁私拉乱接电源线", "规范穿戴五点式双扣安全带",
                "严禁高空抛物", "规范穿戴劳保防护用品", "注意规避危险源",
                "严禁进入正在吊装的区域", "班前进行安全教育", "拉警戒线、做好安全监护",
                "开审批单，做好防火防爆", "做好气体通风及检测", "做好气体通风及检测"};

        // 风险-措施 key→中文 映射表（与前端 RISK_MEASURE_PAIRS 一致）
        Map<String, String> keyToRisk = new LinkedHashMap<>();
        Map<String, String> keyToMeasure = new LinkedHashMap<>();
        String[] keys = {"mainRisk", "electricity", "height", "throwing", "welding",
                "crush", "hoisting", "briefing", "liftOp", "fire", "toxic", "confined"};
        for (int i = 0; i < keys.length; i++) {
            keyToRisk.put(keys[i], riskLabels[i]);
            keyToMeasure.put(keys[i], measureLabels[i]);
        }

        for (int i = 0; i < 5; i++) {
            String ri = i < risks.size() ? risks.get(i) : "";
            String mi = i < measures.size() ? measures.get(i) : "";
            // 将 key 映射为中文
            String riskText = keyToRisk.getOrDefault(ri, ri);
            String measureText = keyToMeasure.getOrDefault(ri, mi); // 用同一个 key 查 measure
            data.put("风险" + (i + 1), riskText);
            data.put("安全措施" + (i + 1), measureText.isEmpty() ? keyToMeasure.getOrDefault(ri, "") : measureText);
        }

        String json = objectMapper.writeValueAsString(data);
        log.info("导出许可单 id={}, json={}", permitId, json);

        String script = "H:/设备管理/backend/scripts/fill_permit_template.py";
        String templatePath = "E:/文案处理-韦来/1、施工通知单文件夹/外包单位作业安全许可单-模板.docx";
        Path outPath = Files.createTempFile("permit_", ".docx");
        Path jsonPath = Files.createTempFile("permit_data_", ".json");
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

    private String nvl(String s) { return s != null ? s : ""; }

    private List<String> parseJsonArray(String json) {
        if (json == null || json.isEmpty()) return Collections.emptyList();
        try {
            return objectMapper.readValue(json, List.class);
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }
}
