package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.device.entity.AirTank;
import com.device.entity.PressureGauge;
import com.device.mapper.AirTankMapper;
import com.device.mapper.PressureGaugeMapper;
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
 * 压力表台账业务层。
 * - CRUD + 查询（关键词/状态）
 * - 下次校验日期 = 本次校验日期 + 校验周期（后端自动算，可手动覆盖）
 * - 列表填充所属储气罐名称（tankName）
 */
@Service
@RequiredArgsConstructor
public class PressureGaugeService {

    private final PressureGaugeMapper pressureGaugeMapper;
    private final AirTankMapper airTankMapper;

    public List<PressureGauge> list(String keyword, String status) {
        LambdaQueryWrapper<PressureGauge> w = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            w.and(x -> x.like(PressureGauge::getGaugeNo, keyword)
                    .or().like(PressureGauge::getSpec, keyword)
                    .or().like(PressureGauge::getManufacturer, keyword)
                    .or().like(PressureGauge::getCalibrationUnit, keyword));
        }
        if (StringUtils.hasText(status)) {
            w.eq(PressureGauge::getStatus, status);
        }
        w.orderByAsc(PressureGauge::getGaugeNo);
        List<PressureGauge> list = pressureGaugeMapper.selectList(w);
        fillTankName(list);
        return list;
    }

    public PressureGauge get(Long id) {
        PressureGauge g = pressureGaugeMapper.selectById(id);
        if (g != null) fillTankName(Collections.singletonList(g));
        return g;
    }

    @Transactional
    public Long create(PressureGauge gauge) {
        validate(gauge);
        ensureUniqueGaugeNo(gauge.getGaugeNo(), null);
        if (!StringUtils.hasText(gauge.getStatus())) gauge.setStatus("在用");
        normalize(gauge);
        pressureGaugeMapper.insert(gauge);
        return gauge.getId();
    }

    @Transactional
    public void update(Long id, PressureGauge gauge) {
        if (pressureGaugeMapper.selectById(id) == null) throw new IllegalArgumentException("压力表不存在");
        validate(gauge);
        ensureUniqueGaugeNo(gauge.getGaugeNo(), id);
        gauge.setId(id);
        normalize(gauge);
        pressureGaugeMapper.updateById(gauge);
    }

    @Transactional
    public void delete(Long id) {
        if (pressureGaugeMapper.selectById(id) == null) throw new IllegalArgumentException("压力表不存在");
        pressureGaugeMapper.deleteById(id);
    }

    private void validate(PressureGauge gauge) {
        if (!StringUtils.hasText(gauge.getGaugeNo())) {
            throw new IllegalArgumentException("编号/位号不能为空");
        }
    }

    private void ensureUniqueGaugeNo(String gaugeNo, Long excludeId) {
        LambdaQueryWrapper<PressureGauge> w = new LambdaQueryWrapper<PressureGauge>().eq(PressureGauge::getGaugeNo, gaugeNo);
        if (excludeId != null) w.ne(PressureGauge::getId, excludeId);
        if (pressureGaugeMapper.selectCount(w) > 0) {
            throw new IllegalArgumentException("编号 " + gaugeNo + " 已存在");
        }
    }

    private void normalize(PressureGauge g) {
        if (g.getCalibrationDate() != null
                && g.getCalibrationCycleMonths() != null
                && g.getCalibrationCycleMonths() > 0) {
            g.setNextCalibrationDate(g.getCalibrationDate().plusMonths(g.getCalibrationCycleMonths()));
        } else {
            g.setNextCalibrationDate(null);
        }
    }

    private void fillTankName(List<PressureGauge> list) {
        List<Long> tankIds = list.stream()
                .map(PressureGauge::getTankId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        if (tankIds.isEmpty()) return;
        Map<Long, String> nameMap = airTankMapper.selectBatchIds(tankIds).stream()
                .collect(Collectors.toMap(AirTank::getId, AirTank::getName, (a, b) -> a));
        for (PressureGauge g : list) {
            if (g.getTankId() != null) g.setTankName(nameMap.get(g.getTankId()));
        }
    }

    /** 常用制造单位（历史去重，最近填录在前） */
    public List<String> getCommonManufacturers(Integer limit) {
        List<PressureGauge> recs = pressureGaugeMapper.selectList(
                new LambdaQueryWrapper<PressureGauge>()
                        .select(PressureGauge::getManufacturer, PressureGauge::getUpdatedAt)
                        .isNotNull(PressureGauge::getManufacturer)
                        .ne(PressureGauge::getManufacturer, "")
                        .orderByDesc(PressureGauge::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (PressureGauge r : recs) {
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
        List<PressureGauge> recs = pressureGaugeMapper.selectList(
                new LambdaQueryWrapper<PressureGauge>()
                        .select(PressureGauge::getCalibrationDate, PressureGauge::getUpdatedAt)
                        .isNotNull(PressureGauge::getCalibrationDate)
                        .orderByDesc(PressureGauge::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (PressureGauge r : recs) {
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
        List<PressureGauge> all = pressureGaugeMapper.selectList(
                new LambdaQueryWrapper<PressureGauge>().orderByDesc(PressureGauge::getUpdatedAt));
        Map<String, LinkedHashSet<String>> sets = new LinkedHashMap<>();
        for (PressureGauge t : all) {
            add(sets, "gaugeNo", t.getGaugeNo());
            add(sets, "spec", t.getSpec());
            add(sets, "accuracy", t.getAccuracy());
            add(sets, "calibrationUnit", t.getCalibrationUnit());
            add(sets, "calibrationCycleMonths", t.getCalibrationCycleMonths());
            add(sets, "certificateNo", t.getCertificateNo());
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
            "编号/位号*", "量程/规格型号", "精度等级", "制造单位", "校验/检定单位",
            "本次校验日期", "校验周期(月)", "校验结论", "使用状态", "证书编号", "证书附件URL", "备注"
    };

    public byte[] exportTemplate() throws IOException {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("压力表导入模板");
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
            String[] example = {"PG-001", "0-1.6MPa", "1.6级", "某仪表厂", "某计量院",
                    "2026-03-15", "6", "合格", "在用", "JL-2026-001", "", ""};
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
                d.setGaugeNo(ExcelUtil.getCellString(row, 0));
                d.setSpec(ExcelUtil.getCellString(row, 1));
                d.setAccuracy(ExcelUtil.getCellString(row, 2));
                d.setManufacturer(ExcelUtil.getCellString(row, 3));
                d.setCalibrationUnit(ExcelUtil.getCellString(row, 4));
                d.setCalibrationDate(ExcelUtil.getCellLocalDate(row, 5));
                String cycleMonths = ExcelUtil.getCellString(row, 6);
                d.setCalibrationCycleMonths(StringUtils.hasText(cycleMonths) ? Integer.valueOf(cycleMonths) : null);
                d.setCalibrationResult(ExcelUtil.getCellString(row, 7));
                d.setStatus(ExcelUtil.getCellString(row, 8));
                d.setCertificateNo(ExcelUtil.getCellString(row, 9));
                d.setCertificateUrl(ExcelUtil.getCellString(row, 10));
                d.setRemark(ExcelUtil.getCellString(row, 11));

                List<String> errors = new ArrayList<>();
                if (!StringUtils.hasText(d.getGaugeNo())) errors.add("编号/位号为必填项");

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
                PressureGauge g = new PressureGauge();
                g.setGaugeNo(row.getGaugeNo());
                g.setSpec(row.getSpec());
                g.setAccuracy(row.getAccuracy());
                g.setManufacturer(row.getManufacturer());
                g.setCalibrationUnit(row.getCalibrationUnit());
                g.setCalibrationDate(row.getCalibrationDate());
                g.setCalibrationCycleMonths(row.getCalibrationCycleMonths());
                g.setCalibrationResult(row.getCalibrationResult());
                g.setStatus(StringUtils.hasText(row.getStatus()) ? row.getStatus() : "在用");
                g.setCertificateNo(row.getCertificateNo());
                g.setCertificateUrl(row.getCertificateUrl());
                g.setRemark(row.getRemark());
                PressureGauge existing = pressureGaugeMapper.selectOne(
                        new LambdaQueryWrapper<PressureGauge>().eq(PressureGauge::getGaugeNo, row.getGaugeNo()));
                if (existing != null) {
                    update(existing.getId(), g);
                } else {
                    create(g);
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
        private String gaugeNo;
        private String spec;
        private String accuracy;
        private String manufacturer;
        private String calibrationUnit;
        private LocalDate calibrationDate;
        private Integer calibrationCycleMonths;
        private String calibrationResult;
        private String status;
        private String certificateNo;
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
