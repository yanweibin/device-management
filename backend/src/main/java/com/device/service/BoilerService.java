package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.dto.BoilerDTO;
import com.device.entity.Boiler;
import com.device.entity.BoilerInspectionRecord;
import com.device.mapper.BoilerInspectionRecordMapper;
import com.device.mapper.BoilerMapper;
import com.device.util.ExcelUtil;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 锅炉台账业务层（单页模块：台账 + 检验记录）。
 * - 复用历史表 boiler / boiler_inspection_record，原数据不迁移
 * - 检验周期按每条记录的现场台账原值（月）保留，到期日自动计算
 * - 下次外检/内检日期回写台账，列表直接展示
 * - Excel 导入按设备代码合并，4 行台账 → 2 台锅炉 + 多条检验记录
 */
@Service
@RequiredArgsConstructor
public class BoilerService {

    private static final String TYPE_EXTERNAL = "外部检验";
    private static final String TYPE_INTERNAL = "内部检验";
    private static final String TYPE_HYDRO = "水压试验";

    private final BoilerMapper boilerMapper;
    private final BoilerInspectionRecordMapper inspectionMapper;

    // ======================== 台账 + 检验记录查询 ========================

    public List<BoilerDTO> list(String keyword, String status) {
        LambdaQueryWrapper<Boiler> w = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            w.and(x -> x.like(Boiler::getDeviceNo, keyword)
                    .or().like(Boiler::getDeviceCode, keyword)
                    .or().like(Boiler::getName, keyword)
                    .or().like(Boiler::getProductNo, keyword)
                    .or().like(Boiler::getRegisterNo, keyword)
                    .or().like(Boiler::getModel, keyword)
                    .or().like(Boiler::getManufacturer, keyword));
        }
        if (StringUtils.hasText(status)) w.eq(Boiler::getStatus, status);
        w.orderByAsc(Boiler::getDeviceCode);
        List<Boiler> boilers = boilerMapper.selectList(w);
        return assemble(boilers);
    }

    public BoilerDTO get(Long id) {
        Boiler b = boilerMapper.selectById(id);
        if (b == null) return null;
        return assemble(Collections.singletonList(b)).get(0);
    }

    private List<BoilerDTO> assemble(List<Boiler> boilers) {
        List<BoilerDTO> result = boilers.stream().map(b -> {
            BoilerDTO dto = new BoilerDTO();
            BeanUtils.copyProperties(b, dto);
            return dto;
        }).collect(Collectors.toList());
        if (result.isEmpty()) return result;

        List<Long> ids = result.stream().map(Boiler::getId).collect(Collectors.toList());
        List<BoilerInspectionRecord> records = inspectionMapper.selectList(
                new LambdaQueryWrapper<BoilerInspectionRecord>()
                        .in(BoilerInspectionRecord::getBoilerId, ids)
                        .orderByDesc(BoilerInspectionRecord::getInspectionDate)
                        .orderByDesc(BoilerInspectionRecord::getId));
        Map<Long, List<BoilerInspectionRecord>> grouped = records.stream()
                .collect(Collectors.groupingBy(BoilerInspectionRecord::getBoilerId));
        result.forEach(dto -> dto.setInspections(grouped.getOrDefault(dto.getId(), new ArrayList<>())));
        return result;
    }

    // ======================== 台账 CRUD ========================

    @Transactional
    public Long create(Boiler b) {
        validate(b);
        ensureUniqueDeviceNo(b.getDeviceNo(), null);
        if (!StringUtils.hasText(b.getStatus())) b.setStatus("在用");
        boilerMapper.insert(b);
        return b.getId();
    }

    @Transactional
    public void update(Long id, Boiler b) {
        if (boilerMapper.selectById(id) == null) throw new IllegalArgumentException("锅炉台账不存在");
        validate(b);
        ensureUniqueDeviceNo(b.getDeviceNo(), id);
        b.setId(id);
        boilerMapper.updateById(b);
        clearNullFields(id, b);
    }

    @Transactional
    public void delete(Long id) {
        if (boilerMapper.selectById(id) == null) throw new IllegalArgumentException("锅炉台账不存在");
        inspectionMapper.delete(new LambdaQueryWrapper<BoilerInspectionRecord>()
                .eq(BoilerInspectionRecord::getBoilerId, id));
        boilerMapper.deleteById(id);
    }

    private void validate(Boiler b) {
        if (!StringUtils.hasText(b.getDeviceNo())) throw new IllegalArgumentException("设备编号不能为空");
        if (!StringUtils.hasText(b.getName())) throw new IllegalArgumentException("设备名称不能为空");
    }

    private void ensureUniqueDeviceNo(String deviceNo, Long excludeId) {
        LambdaQueryWrapper<Boiler> w = new LambdaQueryWrapper<Boiler>().eq(Boiler::getDeviceNo, deviceNo);
        if (excludeId != null) w.ne(Boiler::getId, excludeId);
        if (boilerMapper.selectCount(w) > 0) throw new IllegalArgumentException("设备编号 " + deviceNo + " 已存在");
    }

    /** updateById 忽略 null，显式清空表单中删除的可空字段 */
    private void clearNullFields(Long id, Boiler b) {
        LambdaUpdateWrapper<Boiler> w = new LambdaUpdateWrapper<>();
        w.eq(Boiler::getId, id);
        boolean any = false;
        if (b.getDeviceCode() == null) { w.set(Boiler::getDeviceCode, null); any = true; }
        if (b.getBoilerType() == null) { w.set(Boiler::getBoilerType, null); any = true; }
        if (b.getProductNo() == null) { w.set(Boiler::getProductNo, null); any = true; }
        if (b.getModel() == null) { w.set(Boiler::getModel, null); any = true; }
        if (b.getManufacturer() == null) { w.set(Boiler::getManufacturer, null); any = true; }
        if (b.getManufactureDate() == null) { w.set(Boiler::getManufactureDate, null); any = true; }
        if (b.getPutIntoUseDate() == null) { w.set(Boiler::getPutIntoUseDate, null); any = true; }
        if (b.getRatedEvaporation() == null) { w.set(Boiler::getRatedEvaporation, null); any = true; }
        if (b.getRatedPressure() == null) { w.set(Boiler::getRatedPressure, null); any = true; }
        if (b.getRatedTemperature() == null) { w.set(Boiler::getRatedTemperature, null); any = true; }
        if (b.getRegisterNo() == null) { w.set(Boiler::getRegisterNo, null); any = true; }
        if (b.getRegisterDate() == null) { w.set(Boiler::getRegisterDate, null); any = true; }
        if (b.getInstallLocation() == null) { w.set(Boiler::getInstallLocation, null); any = true; }
        if (b.getStatus() == null) { w.set(Boiler::getStatus, null); any = true; }
        if (b.getResponsiblePerson() == null) { w.set(Boiler::getResponsiblePerson, null); any = true; }
        if (b.getRemark() == null) { w.set(Boiler::getRemark, null); any = true; }
        if (any) boilerMapper.update(null, w);
    }

    // ======================== 检验记录 CRUD ========================

    @Transactional
    public Long createInspection(Long boilerId, BoilerInspectionRecord r) {
        if (boilerMapper.selectById(boilerId) == null) throw new IllegalArgumentException("锅炉台账不存在");
        validateInspection(r);
        r.setId(null);
        r.setBoilerId(boilerId);
        normalizeInspection(r);
        inspectionMapper.insert(r);
        refreshSummary(boilerId);
        return r.getId();
    }

    @Transactional
    public void updateInspection(Long id, BoilerInspectionRecord r) {
        BoilerInspectionRecord existing = inspectionMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("检验记录不存在");
        validateInspection(r);
        r.setId(id);
        r.setBoilerId(existing.getBoilerId());
        normalizeInspection(r);
        inspectionMapper.updateById(r);
        clearInspectionNullFields(id, r);
        refreshSummary(existing.getBoilerId());
    }

    @Transactional
    public void deleteInspection(Long id) {
        BoilerInspectionRecord r = inspectionMapper.selectById(id);
        if (r == null) throw new IllegalArgumentException("检验记录不存在");
        inspectionMapper.deleteById(id);
        refreshSummary(r.getBoilerId());
    }

    private void validateInspection(BoilerInspectionRecord r) {
        if (r.getInspectionDate() == null) throw new IllegalArgumentException("检验日期不能为空");
        if (!StringUtils.hasText(r.getInspectionType())) throw new IllegalArgumentException("检验类型不能为空");
    }

    /** 检验周期按现场台账原值保留；缺省时按法规默认：外检12月、内检24月、水压36月 */
    private void normalizeInspection(BoilerInspectionRecord r) {
        r.setInspectionType(normalizeInspectionType(r.getInspectionType()));
        Integer months = r.getInspectionCycleMonths();
        if (months == null || months <= 0) months = defaultCycleMonths(r.getInspectionType());
        r.setInspectionCycleMonths(months);
        r.setNextInspectionDate(r.getInspectionDate().plusMonths(months));
    }

    private int defaultCycleMonths(String type) {
        if (TYPE_EXTERNAL.equals(type)) return 12;
        if (TYPE_HYDRO.equals(type)) return 36;
        return 24;
    }

    private void clearInspectionNullFields(Long id, BoilerInspectionRecord r) {
        LambdaUpdateWrapper<BoilerInspectionRecord> w = new LambdaUpdateWrapper<>();
        w.eq(BoilerInspectionRecord::getId, id);
        boolean any = false;
        if (r.getConclusion() == null) { w.set(BoilerInspectionRecord::getConclusion, null); any = true; }
        if (r.getAgency() == null) { w.set(BoilerInspectionRecord::getAgency, null); any = true; }
        if (r.getReportNo() == null) { w.set(BoilerInspectionRecord::getReportNo, null); any = true; }
        if (r.getReportUrl() == null) { w.set(BoilerInspectionRecord::getReportUrl, null); any = true; }
        if (r.getRemark() == null) { w.set(BoilerInspectionRecord::getRemark, null); any = true; }
        if (any) inspectionMapper.update(null, w);
    }

    /** 用最新一条外检/内检（含水压）记录回写台账四个到期日，null 也能显式清空 */
    private void refreshSummary(Long boilerId) {
        List<BoilerInspectionRecord> recs = inspectionMapper.selectList(
                new LambdaQueryWrapper<BoilerInspectionRecord>()
                        .eq(BoilerInspectionRecord::getBoilerId, boilerId)
                        .orderByDesc(BoilerInspectionRecord::getInspectionDate)
                        .orderByDesc(BoilerInspectionRecord::getId));
        LocalDate lastExt = null, nextExt = null, lastInt = null, nextInt = null;
        for (BoilerInspectionRecord r : recs) {
            if (TYPE_EXTERNAL.equals(r.getInspectionType())) {
                if (lastExt == null) { lastExt = r.getInspectionDate(); nextExt = r.getNextInspectionDate(); }
            } else if (lastInt == null) {
                lastInt = r.getInspectionDate(); nextInt = r.getNextInspectionDate();
            }
        }
        LambdaUpdateWrapper<Boiler> w = new LambdaUpdateWrapper<Boiler>()
                .eq(Boiler::getId, boilerId)
                .set(Boiler::getLastExternalInspectionDate, lastExt)
                .set(Boiler::getNextExternalInspectionDate, nextExt)
                .set(Boiler::getLastInternalInspectionDate, lastInt)
                .set(Boiler::getNextInternalInspectionDate, nextInt);
        boilerMapper.update(null, w);
    }

    private String normalizeInspectionType(String type) {
        if (!StringUtils.hasText(type)) return null;
        String t = type.trim();
        if (t.contains("外")) return TYPE_EXTERNAL;
        if (t.contains("水") || t.contains("压")) return TYPE_HYDRO;
        if (t.contains("内")) return TYPE_INTERNAL;
        return t;
    }

    // ======================== 历史填写记忆 ========================

    public List<String> getCommonManufacturers(Integer limit) {
        List<Boiler> recs = boilerMapper.selectList(
                new LambdaQueryWrapper<Boiler>()
                        .select(Boiler::getManufacturer, Boiler::getUpdatedAt)
                        .isNotNull(Boiler::getManufacturer).ne(Boiler::getManufacturer, "")
                        .orderByDesc(Boiler::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (Boiler b : recs) if (StringUtils.hasText(b.getManufacturer())) seen.add(b.getManufacturer());
        return limitResult(new ArrayList<>(seen), limit);
    }

    public List<String> getCommonInspectionDates(Integer limit) {
        List<BoilerInspectionRecord> recs = inspectionMapper.selectList(
                new LambdaQueryWrapper<BoilerInspectionRecord>()
                        .select(BoilerInspectionRecord::getInspectionDate, BoilerInspectionRecord::getUpdatedAt)
                        .isNotNull(BoilerInspectionRecord::getInspectionDate)
                        .orderByDesc(BoilerInspectionRecord::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (BoilerInspectionRecord r : recs) if (r.getInspectionDate() != null) seen.add(r.getInspectionDate().toString());
        return limitResult(new ArrayList<>(seen), limit);
    }

    public Map<String, List<String>> getCommonValues() {
        Map<String, LinkedHashSet<String>> sets = new LinkedHashMap<>();
        for (Boiler b : boilerMapper.selectList(new LambdaQueryWrapper<Boiler>().orderByDesc(Boiler::getUpdatedAt))) {
            add(sets, "deviceNo", b.getDeviceNo());
            add(sets, "deviceCode", b.getDeviceCode());
            add(sets, "name", b.getName());
            add(sets, "boilerType", b.getBoilerType());
            add(sets, "productNo", b.getProductNo());
            add(sets, "model", b.getModel());
            add(sets, "registerNo", b.getRegisterNo());
            add(sets, "installLocation", b.getInstallLocation());
            add(sets, "responsiblePerson", b.getResponsiblePerson());
            add(sets, "agency", null);
        }
        for (BoilerInspectionRecord r : inspectionMapper.selectList(null)) {
            add(sets, "agency", r.getAgency());
            add(sets, "reportNo", r.getReportNo());
        }
        Map<String, List<String>> result = new LinkedHashMap<>();
        sets.forEach((k, v) -> result.put(k, limitResult(new ArrayList<>(v), 10)));
        return result;
    }

    private void add(Map<String, LinkedHashSet<String>> sets, String key, Object val) {
        if (val == null) return;
        String s = val.toString().trim();
        if (!s.isEmpty()) sets.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(s);
    }

    private List<String> limitResult(List<String> result, Integer limit) {
        if (limit != null && limit > 0 && result.size() > limit) return result.subList(0, limit);
        return result;
    }

    // ======================== Excel 导入 ========================

    /** 与现有《(锅炉)锅炉.xlsx》列顺序一致（去掉序号） */
    private static final String[] IMPORT_HEADERS = {
            "设备名称*", "检测项目名称*", "设备品种", "设备代码（锅炉注册代码）*", "产品编号",
            "产品型号规格", "使用登记证编号", "生产日期", "投产日期", "检测周期（年）", "上次检验时间*"
    };

    private static final Map<String, String> HEADER_ALIAS = new HashMap<>();
    static {
        HEADER_ALIAS.put("设备名称", "name");
        HEADER_ALIAS.put("检测项目名称", "inspectionProject");
        HEADER_ALIAS.put("设备品种", "boilerType");
        HEADER_ALIAS.put("设备代码（锅炉注册代码）", "deviceCode");
        HEADER_ALIAS.put("设备代码(锅炉注册代码)", "deviceCode");
        HEADER_ALIAS.put("设备代码", "deviceCode");
        HEADER_ALIAS.put("锅炉注册代码", "deviceCode");
        HEADER_ALIAS.put("产品编号", "productNo");
        HEADER_ALIAS.put("产品型号规格", "model");
        HEADER_ALIAS.put("锅炉型号", "model");
        HEADER_ALIAS.put("使用登记证编号", "registerNo");
        HEADER_ALIAS.put("锅炉登记使用证号", "registerNo");
        HEADER_ALIAS.put("生产日期", "manufactureDate");
        HEADER_ALIAS.put("投产日期", "putIntoUseDate");
        HEADER_ALIAS.put("检测周期（年）", "cycleYears");
        HEADER_ALIAS.put("检测周期(年)", "cycleYears");
        HEADER_ALIAS.put("上次检验时间", "inspectionDate");
        HEADER_ALIAS.put("上次检验日期", "inspectionDate");
    }

    private static String normalizeHeader(String s) {
        if (s == null) return "";
        return s.replace("*", "").replaceAll("\\s+", "").trim();
    }

    public byte[] exportTemplate() throws IOException {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("锅炉导入模板");
            CellStyle headerStyle = ExcelUtil.createHeaderStyle(wb);
            CellStyle requiredStyle = ExcelUtil.createRequiredHeaderStyle(wb);
            Row header = sheet.createRow(0);
            for (int i = 0; i < IMPORT_HEADERS.length; i++) {
                Cell cell = header.createCell(i);
                cell.setCellValue(IMPORT_HEADERS[i]);
                cell.setCellStyle(IMPORT_HEADERS[i].endsWith("*") ? requiredStyle : headerStyle);
                sheet.setColumnWidth(i, 20 * 256);
            }
            Row ex = sheet.createRow(1);
            String[] example = {"窑头锅炉（水泥窑AQC余热锅炉）", "窑头锅炉内检", "承压蒸汽锅炉",
                    "110010551201800227", "G2493001", "QC260/500-40.7(3.4)-1.1(0.25)/410(185)",
                    "锅10桂K00037(19)", "2018-12-01", "2019-06-06", "1", "2025-10-30"};
            for (int i = 0; i < example.length; i++) ex.createCell(i).setCellValue(example[i]);
            Row note = sheet.createRow(3);
            note.createCell(0).setCellValue("说明：带*列为必填项。同一台锅炉的内检/外检各占一行，导入时按设备代码自动合并。检测周期按台账原值保留（外检默认1年、内检2年、水压试验3年）。下次检验日期由系统自动计算，无需填写。");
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
            Row header = sheet.getRow(0);
            Map<String, Integer> colIdx = new HashMap<>();
            if (header != null) {
                for (int i = 0; i < header.getLastCellNum(); i++) {
                    String key = HEADER_ALIAS.get(normalizeHeader(ExcelUtil.getCellString(header, i)));
                    if (key != null) colIdx.putIfAbsent(key, i);
                }
            }
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null || ExcelUtil.isRowEmpty(row)) continue;
                totalRows++;
                ImportRowData d = new ImportRowData();
                d.setRowNum(i + 1);
                d.setName(cell(row, colIdx, "name"));
                d.setInspectionProject(cell(row, colIdx, "inspectionProject"));
                d.setBoilerType(cell(row, colIdx, "boilerType"));
                d.setDeviceCode(cell(row, colIdx, "deviceCode"));
                d.setProductNo(cell(row, colIdx, "productNo"));
                d.setModel(cell(row, colIdx, "model"));
                d.setRegisterNo(cell(row, colIdx, "registerNo"));
                d.setManufactureDate(dateCell(row, colIdx, "manufactureDate"));
                d.setPutIntoUseDate(dateCell(row, colIdx, "putIntoUseDate"));
                d.setInspectionDate(dateCell(row, colIdx, "inspectionDate"));
                d.setInspectionType(normalizeInspectionType(d.getInspectionProject()));

                List<String> errors = new ArrayList<>();
                if (!StringUtils.hasText(d.getDeviceCode())) errors.add("设备代码为必填项");
                if (!StringUtils.hasText(d.getName())) errors.add("设备名称为必填项");
                if (d.getInspectionDate() == null) errors.add("上次检验时间为必填项或日期格式错误");
                if (!StringUtils.hasText(d.getInspectionType())) errors.add("检测项目无法识别为内检/外检/水压试验");
                String years = cell(row, colIdx, "cycleYears");
                if (StringUtils.hasText(years)) {
                    try {
                        BigDecimal y = new BigDecimal(years.trim());
                        d.setInspectionCycleMonths((int) Math.round(y.multiply(BigDecimal.valueOf(12)).doubleValue()));
                    } catch (NumberFormatException e) {
                        errors.add("检测周期（年）格式错误");
                    }
                }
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

    private String cell(Row row, Map<String, Integer> colIdx, String field) {
        Integer idx = colIdx.get(field);
        return idx == null ? "" : ExcelUtil.getCellString(row, idx);
    }

    private LocalDate dateCell(Row row, Map<String, Integer> colIdx, String field) {
        Integer idx = colIdx.get(field);
        return idx == null ? null : ExcelUtil.getCellLocalDate(row, idx);
    }

    /** 按设备代码合并台账；检验记录按 锅炉+类型+检验日期 幂等更新 */
    @Transactional
    public int executeImport(List<ImportRowData> rows) {
        if (rows == null || rows.isEmpty()) return 0;
        int imported = 0;
        Map<String, List<ImportRowData>> grouped = new LinkedHashMap<>();
        for (ImportRowData r : rows) {
            if (r == null || !r.isValid()) continue;
            grouped.computeIfAbsent(r.getDeviceCode(), k -> new ArrayList<>()).add(r);
        }
        for (Map.Entry<String, List<ImportRowData>> e : grouped.entrySet()) {
            List<ImportRowData> group = e.getValue();
            ImportRowData first = group.get(0);
            Boiler b = new Boiler();
            b.setDeviceNo(first.getDeviceCode());
            b.setDeviceCode(first.getDeviceCode());
            b.setName(first.getName());
            b.setBoilerType(first.getBoilerType());
            b.setProductNo(first.getProductNo());
            b.setModel(first.getModel());
            b.setRegisterNo(first.getRegisterNo());
            b.setManufactureDate(first.getManufactureDate());
            b.setPutIntoUseDate(first.getPutIntoUseDate());
            b.setStatus("在用");

            Boiler existing = boilerMapper.selectOne(
                    new LambdaQueryWrapper<Boiler>().eq(Boiler::getDeviceCode, first.getDeviceCode()));
            Long boilerId;
            if (existing != null) {
                update(existing.getId(), b);
                boilerId = existing.getId();
            } else {
                boilerId = create(b);
            }

            for (ImportRowData row : group) {
                BoilerInspectionRecord rec = new BoilerInspectionRecord();
                rec.setBoilerId(boilerId);
                rec.setInspectionType(row.getInspectionType());
                rec.setInspectionDate(row.getInspectionDate());
                rec.setInspectionCycleMonths(row.getInspectionCycleMonths());
                normalizeInspection(rec);
                BoilerInspectionRecord old = inspectionMapper.selectOne(
                        new LambdaQueryWrapper<BoilerInspectionRecord>()
                                .eq(BoilerInspectionRecord::getBoilerId, boilerId)
                                .eq(BoilerInspectionRecord::getInspectionType, rec.getInspectionType())
                                .eq(BoilerInspectionRecord::getInspectionDate, rec.getInspectionDate()));
                if (old != null) {
                    rec.setId(old.getId());
                    inspectionMapper.updateById(rec);
                } else {
                    inspectionMapper.insert(rec);
                }
                imported++;
            }
            refreshSummary(boilerId);
        }
        return imported;
    }

    @lombok.Data
    public static class ImportRowData {
        private int rowNum;
        private String deviceCode;
        private String name;
        private String inspectionProject;
        private String inspectionType;
        private String boilerType;
        private String productNo;
        private String model;
        private String registerNo;
        private LocalDate manufactureDate;
        private LocalDate putIntoUseDate;
        private LocalDate inspectionDate;
        private Integer inspectionCycleMonths;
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
