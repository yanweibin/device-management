package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.device.entity.AirTank;
import com.device.entity.SafetyValve;
import com.device.mapper.AirTankMapper;
import com.device.mapper.SafetyValveMapper;
import com.device.util.ExcelUtil;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 安全阀台账业务层。
 * - CRUD + 查询（关键词/状态）
 * - 下次校验日期 = 本次校验日期 + 校验周期（后端自动算，可手动覆盖）
 * - 列表填充所属储气罐名称（tankName）
 */
@Service
@RequiredArgsConstructor
public class SafetyValveService {

    private final SafetyValveMapper safetyValveMapper;
    private final AirTankMapper airTankMapper;

    public List<SafetyValve> list(String keyword, String status) {
        LambdaQueryWrapper<SafetyValve> w = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            w.and(x -> x.like(SafetyValve::getFactoryNo, keyword)
                    .or().like(SafetyValve::getSpec, keyword)
                    .or().like(SafetyValve::getManufacturer, keyword)
                    .or().like(SafetyValve::getCalibrationUnit, keyword));
        }
        if (StringUtils.hasText(status)) {
            w.eq(SafetyValve::getStatus, status);
        }
        w.orderByAsc(SafetyValve::getFactoryNo);
        List<SafetyValve> list = safetyValveMapper.selectList(w);
        fillTankName(list);
        return list;
    }

    public SafetyValve get(Long id) {
        SafetyValve v = safetyValveMapper.selectById(id);
        if (v != null) fillTankName(Collections.singletonList(v));
        return v;
    }

    @Transactional
    public Long create(SafetyValve valve) {
        validate(valve);
        ensureUniqueFactoryNo(valve.getFactoryNo(), null);
        if (!StringUtils.hasText(valve.getStatus())) valve.setStatus("在用");
        normalize(valve);
        safetyValveMapper.insert(valve);
        return valve.getId();
    }

    @Transactional
    public void update(Long id, SafetyValve valve) {
        if (safetyValveMapper.selectById(id) == null) throw new IllegalArgumentException("安全阀不存在");
        validate(valve);
        ensureUniqueFactoryNo(valve.getFactoryNo(), id);
        valve.setId(id);
        normalize(valve);
        safetyValveMapper.updateById(valve);
    }

    @Transactional
    public void delete(Long id) {
        if (safetyValveMapper.selectById(id) == null) throw new IllegalArgumentException("安全阀不存在");
        safetyValveMapper.deleteById(id);
    }

    private void validate(SafetyValve valve) {
        if (!StringUtils.hasText(valve.getFactoryNo())) {
            throw new IllegalArgumentException("出厂编号不能为空");
        }
    }

    private void ensureUniqueFactoryNo(String factoryNo, Long excludeId) {
        LambdaQueryWrapper<SafetyValve> w = new LambdaQueryWrapper<SafetyValve>().eq(SafetyValve::getFactoryNo, factoryNo);
        if (excludeId != null) w.ne(SafetyValve::getId, excludeId);
        if (safetyValveMapper.selectCount(w) > 0) {
            throw new IllegalArgumentException("出厂编号 " + factoryNo + " 已存在");
        }
    }

    private void normalize(SafetyValve v) {
        if (v.getCalibrationDate() != null
                && v.getCalibrationCycleMonths() != null
                && v.getCalibrationCycleMonths() > 0) {
            v.setNextCalibrationDate(v.getCalibrationDate().plusMonths(v.getCalibrationCycleMonths()));
        } else {
            v.setNextCalibrationDate(null);
        }
    }

    private void fillTankName(List<SafetyValve> list) {
        List<Long> tankIds = list.stream()
                .map(SafetyValve::getTankId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        if (tankIds.isEmpty()) return;
        Map<Long, String> nameMap = airTankMapper.selectBatchIds(tankIds).stream()
                .collect(Collectors.toMap(AirTank::getId, AirTank::getName, (a, b) -> a));
        for (SafetyValve v : list) {
            if (v.getTankId() != null) v.setTankName(nameMap.get(v.getTankId()));
        }
    }

    /** 常用制造单位（历史去重，最近填录在前） */
    public List<String> getCommonManufacturers(Integer limit) {
        List<SafetyValve> recs = safetyValveMapper.selectList(
                new LambdaQueryWrapper<SafetyValve>()
                        .select(SafetyValve::getManufacturer, SafetyValve::getUpdatedAt)
                        .isNotNull(SafetyValve::getManufacturer)
                        .ne(SafetyValve::getManufacturer, "")
                        .orderByDesc(SafetyValve::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (SafetyValve r : recs) {
            if (StringUtils.hasText(r.getManufacturer())) seen.add(r.getManufacturer());
        }
        List<String> result = new ArrayList<>(seen);
        if (limit != null && limit > 0 && result.size() > limit) {
            result = result.subList(0, limit);
        }
        return result;
    }

    /** 常用本次校验日期（历史去重，最近填录在前） */
    public List<String> getCommonCalibrationDates(Integer limit) {
        List<SafetyValve> recs = safetyValveMapper.selectList(
                new LambdaQueryWrapper<SafetyValve>()
                        .select(SafetyValve::getCalibrationDate, SafetyValve::getUpdatedAt)
                        .isNotNull(SafetyValve::getCalibrationDate)
                        .orderByDesc(SafetyValve::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (SafetyValve r : recs) {
            if (r.getCalibrationDate() != null) seen.add(r.getCalibrationDate().toString());
        }
        List<String> result = new ArrayList<>(seen);
        if (limit != null && limit > 0 && result.size() > limit) {
            result = result.subList(0, limit);
        }
        return result;
    }

    /** 表单各可填字段的常用值（历史去重，供「最近填写」记忆），返回 field → 历史值列表 */
    public Map<String, List<String>> getCommonValues() {
        List<SafetyValve> all = safetyValveMapper.selectList(
                new LambdaQueryWrapper<SafetyValve>().orderByDesc(SafetyValve::getUpdatedAt));
        Map<String, LinkedHashSet<String>> sets = new LinkedHashMap<>();
        for (SafetyValve t : all) {
            add(sets, "factoryNo", t.getFactoryNo());
            add(sets, "spec", t.getSpec());
            add(sets, "nominalDiameter", t.getNominalDiameter());
            add(sets, "setPressure", t.getSetPressure());
            add(sets, "calibrationUnit", t.getCalibrationUnit());
            add(sets, "calibrationCycleMonths", t.getCalibrationCycleMonths());
            add(sets, "reportNo", t.getReportNo());
            add(sets, "certificateUrl", t.getCertificateUrl());
        }
        Map<String, List<String>> result = new LinkedHashMap<>();
        for (Map.Entry<String, LinkedHashSet<String>> e : sets.entrySet()) {
            List<String> list = new ArrayList<>(e.getValue());
            if (list.size() > 10) list = list.subList(0, 10);
            result.put(e.getKey(), list);
        }
        return result;
    }

    private void add(Map<String, LinkedHashSet<String>> sets, String key, Object val) {
        if (val == null) return;
        String s = val.toString().trim();
        if (s.isEmpty()) return;
        sets.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(s);
    }

    // ======================== Excel 导入 ========================

    private static final String[] IMPORT_HEADERS = {
            "出厂编号*", "规格型号", "公称通径 DN", "整定压力(MPa)", "制造单位", "校验/检定单位",
            "本次校验日期", "校验周期(月)", "校验结论", "使用状态", "报告编号", "证书附件URL", "备注"
    };

    public byte[] exportTemplate() throws IOException {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("安全阀导入模板");
            CellStyle headerStyle = ExcelUtil.createHeaderStyle(wb);
            CellStyle requiredStyle = ExcelUtil.createRequiredHeaderStyle(wb);

            Row headerRow = sheet.createRow(0);
            for (int i = 0; i < IMPORT_HEADERS.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(IMPORT_HEADERS[i]);
                cell.setCellStyle(IMPORT_HEADERS[i].endsWith("*") ? requiredStyle : headerStyle);
                sheet.setColumnWidth(i, 16 * 256);
            }

            Row ex = sheet.createRow(1);
            String[] example = {"FD/K-2026-00838001", "A42Y-16C", "DN50", "0.8", "某阀门厂", "某特检院",
                    "2026-03-15", "12", "合格", "在用", "ZJ-2026-001", "", ""};
            for (int i = 0; i < example.length; i++) ex.createCell(i).setCellValue(example[i]);

            Row note = sheet.createRow(3);
            note.createCell(0).setCellValue("说明：带*列为必填项。日期格式为 yyyy-MM-dd。示例行供参考，导入时可删除。下次校验日期由系统自动计算，无需填写。");
            sheet.createFreezePane(0, 1);

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        }
    }

    public ImportPreviewResult previewImport(MultipartFile file) throws IOException {
        ImportPreviewResult result = new ImportPreviewResult();
        List<ImportRowData> rows = new ArrayList<>();
        int totalRows = 0, validRows = 0, errorRows = 0;

        try (InputStream is = file.getInputStream(); Workbook wb = new XSSFWorkbook(is)) {
            Sheet sheet = wb.getSheetAt(0);
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null || ExcelUtil.isRowEmpty(row)) continue;
                totalRows++;

                ImportRowData d = new ImportRowData();
                d.setRowNum(i + 1);
                d.setFactoryNo(ExcelUtil.getCellString(row, 0));
                d.setSpec(ExcelUtil.getCellString(row, 1));
                d.setNominalDiameter(ExcelUtil.getCellString(row, 2));
                d.setSetPressure(ExcelUtil.getCellString(row, 3));
                d.setManufacturer(ExcelUtil.getCellString(row, 4));
                d.setCalibrationUnit(ExcelUtil.getCellString(row, 5));
                d.setCalibrationDate(ExcelUtil.getCellLocalDate(row, 6));
                String cycleMonths = ExcelUtil.getCellString(row, 7);
                d.setCalibrationCycleMonths(StringUtils.hasText(cycleMonths) ? Integer.valueOf(cycleMonths) : null);
                d.setCalibrationResult(ExcelUtil.getCellString(row, 8));
                d.setStatus(ExcelUtil.getCellString(row, 9));
                d.setReportNo(ExcelUtil.getCellString(row, 10));
                d.setCertificateUrl(ExcelUtil.getCellString(row, 11));
                d.setRemark(ExcelUtil.getCellString(row, 12));

                List<String> errors = new ArrayList<>();
                if (!StringUtils.hasText(d.getFactoryNo())) errors.add("出厂编号为必填项");

                if (errors.isEmpty()) { d.setValid(true); validRows++; }
                else { d.setValid(false); d.setErrors(errors); errorRows++; }
                rows.add(d);
            }
        }
        result.setTotalRows(totalRows);
        result.setValidRows(validRows);
        result.setErrorRows(errorRows);
        result.setRows(rows);
        return result;
    }

    /** 确认导入：批量写入。编号已存在则更新其他信息，不存在则新增。 */
    @Transactional
    public int executeImport(List<ImportRowData> rows) {
        int imported = 0;
        for (ImportRowData row : rows) {
            if (row == null || !row.isValid()) continue;
            try {
                SafetyValve v = new SafetyValve();
                v.setFactoryNo(row.getFactoryNo());
                v.setSpec(row.getSpec());
                v.setNominalDiameter(row.getNominalDiameter());
                v.setSetPressure(row.getSetPressure());
                v.setManufacturer(row.getManufacturer());
                v.setCalibrationUnit(row.getCalibrationUnit());
                v.setCalibrationDate(row.getCalibrationDate());
                v.setCalibrationCycleMonths(row.getCalibrationCycleMonths());
                v.setCalibrationResult(row.getCalibrationResult());
                v.setStatus(StringUtils.hasText(row.getStatus()) ? row.getStatus() : "在用");
                v.setReportNo(row.getReportNo());
                v.setCertificateUrl(row.getCertificateUrl());
                v.setRemark(row.getRemark());
                SafetyValve existing = safetyValveMapper.selectOne(
                        new LambdaQueryWrapper<SafetyValve>().eq(SafetyValve::getFactoryNo, row.getFactoryNo()));
                if (existing != null) {
                    update(existing.getId(), v);
                } else {
                    create(v);
                }
                imported++;
            } catch (Exception ignored) {
                // 校验失败的行跳过
            }
        }
        return imported;
    }

    @lombok.Data
    public static class ImportRowData {
        private int rowNum;
        private String factoryNo;
        private String spec;
        private String nominalDiameter;
        private String setPressure;
        private String manufacturer;
        private String calibrationUnit;
        private LocalDate calibrationDate;
        private Integer calibrationCycleMonths;
        private String calibrationResult;
        private String status;
        private String reportNo;
        private String certificateUrl;
        private String remark;
        private boolean valid;
        private List<String> errors;
    }

    @lombok.Data
    public static class ImportPreviewResult {
        private int totalRows;
        private int validRows;
        private int errorRows;
        private List<ImportRowData> rows;
    }
}
