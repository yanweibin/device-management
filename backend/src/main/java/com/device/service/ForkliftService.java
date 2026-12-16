package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.entity.Forklift;
import com.device.entity.InspectionCycleConfig;
import com.device.mapper.ForkliftMapper;
import com.device.mapper.InspectionCycleConfigMapper;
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
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

/**
 * 叉车台账业务层（特种设备管理）。
 * - CRUD + 关键词/状态查询
 * - 下次检验日期 = 上次检验日期 + 类别定检周期（默认 2 年，后端自动计算）
 * - Excel 导入：按表头名称映射，兼容现有《(叉车)叉车.xlsx》原始台账
 */
@Service
@RequiredArgsConstructor
public class ForkliftService {

    private static final String CATEGORY = "叉车";

    private final ForkliftMapper forkliftMapper;
    private final InspectionCycleConfigMapper inspectionCycleConfigMapper;

    public List<Forklift> list(String keyword, String status) {
        LambdaQueryWrapper<Forklift> w = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            w.and(x -> x.like(Forklift::getDeviceCode, keyword)
                    .or().like(Forklift::getName, keyword)
                    .or().like(Forklift::getProductNo, keyword)
                    .or().like(Forklift::getRegisterNo, keyword)
                    .or().like(Forklift::getPlateNo, keyword)
                    .or().like(Forklift::getManufacturer, keyword)
                    .or().like(Forklift::getModel, keyword));
        }
        if (StringUtils.hasText(status)) {
            w.eq(Forklift::getStatus, status);
        }
        w.orderByAsc(Forklift::getDeviceCode);
        List<Forklift> list = forkliftMapper.selectList(w);
        list.forEach(this::fillInspectionCycle);
        return list;
    }

    public Forklift get(Long id) {
        Forklift f = forkliftMapper.selectById(id);
        if (f != null) fillInspectionCycle(f);
        return f;
    }

    @Transactional
    public Long create(Forklift forklift) {
        validate(forklift);
        ensureUniqueDeviceCode(forklift.getDeviceCode(), null);
        if (!StringUtils.hasText(forklift.getStatus())) forklift.setStatus("在用");
        forklift.setDeviceType(normalizeDeviceType(forklift.getDeviceType()));
        forklift.setRegisterNo(normalizeRegisterNo(forklift.getRegisterNo()));
        forklift.setPlateNo(normalizePlateNo(forklift.getPlateNo()));
        applyAutoNext(forklift);
        forkliftMapper.insert(forklift);
        return forklift.getId();
    }

    @Transactional
    public void update(Long id, Forklift forklift) {
        if (forkliftMapper.selectById(id) == null) throw new IllegalArgumentException("叉车台账不存在");
        validate(forklift);
        ensureUniqueDeviceCode(forklift.getDeviceCode(), id);
        forklift.setId(id);
        forklift.setDeviceType(normalizeDeviceType(forklift.getDeviceType()));
        forklift.setRegisterNo(normalizeRegisterNo(forklift.getRegisterNo()));
        forklift.setPlateNo(normalizePlateNo(forklift.getPlateNo()));
        applyAutoNext(forklift);
        forkliftMapper.updateById(forklift);
        // updateById 会忽略 null，需显式清空用户删除的可空字段（含自动计算的下次检验日期）
        clearNullFields(id, forklift);
    }

    /** 显式把表单中清空的可空字段写回 null（MyBatis-Plus updateById 默认忽略 null） */
    private void clearNullFields(Long id, Forklift f) {
        LambdaUpdateWrapper<Forklift> w = new LambdaUpdateWrapper<>();
        w.eq(Forklift::getId, id);
        boolean any = false;
        if (f.getDeviceType() == null) { w.set(Forklift::getDeviceType, null); any = true; }
        if (f.getManufacturer() == null) { w.set(Forklift::getManufacturer, null); any = true; }
        if (f.getProductNo() == null) { w.set(Forklift::getProductNo, null); any = true; }
        if (f.getModel() == null) { w.set(Forklift::getModel, null); any = true; }
        if (f.getRegisterNo() == null) { w.set(Forklift::getRegisterNo, null); any = true; }
        if (f.getPlateNo() == null) { w.set(Forklift::getPlateNo, null); any = true; }
        if (f.getManufactureDate() == null) { w.set(Forklift::getManufactureDate, null); any = true; }
        if (f.getPutIntoUseDate() == null) { w.set(Forklift::getPutIntoUseDate, null); any = true; }
        if (f.getRegisterDate() == null) { w.set(Forklift::getRegisterDate, null); any = true; }
        if (f.getRatedLoad() == null) { w.set(Forklift::getRatedLoad, null); any = true; }
        if (f.getLastInspectionDate() == null) { w.set(Forklift::getLastInspectionDate, null); any = true; }
        if (f.getNextInspectionDate() == null) { w.set(Forklift::getNextInspectionDate, null); any = true; }
        if (f.getInspectionResult() == null) { w.set(Forklift::getInspectionResult, null); any = true; }
        if (f.getReportNo() == null) { w.set(Forklift::getReportNo, null); any = true; }
        if (f.getStatus() == null) { w.set(Forklift::getStatus, null); any = true; }
        if (f.getLocation() == null) { w.set(Forklift::getLocation, null); any = true; }
        if (f.getResponsiblePerson() == null) { w.set(Forklift::getResponsiblePerson, null); any = true; }
        if (f.getRemark() == null) { w.set(Forklift::getRemark, null); any = true; }
        if (any) forkliftMapper.update(null, w);
    }

    @Transactional
    public void delete(Long id) {
        if (forkliftMapper.selectById(id) == null) throw new IllegalArgumentException("叉车台账不存在");
        forkliftMapper.deleteById(id);
    }

    private void validate(Forklift f) {
        if (!StringUtils.hasText(f.getDeviceCode())) throw new IllegalArgumentException("设备代码不能为空");
        if (!StringUtils.hasText(f.getName())) throw new IllegalArgumentException("设备名称不能为空");
    }

    private void ensureUniqueDeviceCode(String deviceCode, Long excludeId) {
        LambdaQueryWrapper<Forklift> w = new LambdaQueryWrapper<Forklift>().eq(Forklift::getDeviceCode, deviceCode);
        if (excludeId != null) w.ne(Forklift::getId, excludeId);
        if (forkliftMapper.selectCount(w) > 0) {
            throw new IllegalArgumentException("设备代码 " + deviceCode + " 已存在");
        }
    }

    /** 下次检验日期：只读、纯系统计算。上次检验日期或周期缺失时置空。 */
    private void applyAutoNext(Forklift f) {
        if (f.getLastInspectionDate() == null) {
            f.setNextInspectionDate(null);
            return;
        }
        BigDecimal cycleYears = getCycleYears();
        if (cycleYears == null) {
            f.setNextInspectionDate(null);
            return;
        }
        long months = Math.round(cycleYears.multiply(BigDecimal.valueOf(12)).doubleValue());
        f.setNextInspectionDate(f.getLastInspectionDate().plusMonths(months));
    }

    /** 按「叉车」类别查定检周期（年） */
    private BigDecimal getCycleYears() {
        InspectionCycleConfig cfg = inspectionCycleConfigMapper.selectOne(
                new LambdaQueryWrapper<InspectionCycleConfig>()
                        .eq(InspectionCycleConfig::getCategory, CATEGORY));
        return cfg == null ? null : cfg.getCycleYears();
    }

    /** 回填定检周期（类别级配置继承，不落库） */
    private void fillInspectionCycle(Forklift f) {
        BigDecimal cycleYears = getCycleYears();
        if (cycleYears != null) f.setInspectionCycleYears(cycleYears);
    }

    /** Excel 中设备品种写法不统一：含「内燃」优先归为内燃平衡重式叉车 */
    private String normalizeDeviceType(String type) {
        if (!StringUtils.hasText(type)) return null;
        String t = type.trim();
        if (t.contains("内燃")) return "内燃平衡重式叉车";
        if (t.contains("平衡重")) return "平衡重式叉车";
        return t;
    }

    /** 登记证编号中的小写桂k统一为大写桂K */
    private String normalizeRegisterNo(String no) {
        if (!StringUtils.hasText(no)) return null;
        return no.trim().replace("桂k", "桂K");
    }

    /** 车牌号前缀统一为「场内」 */
    private String normalizePlateNo(String no) {
        if (!StringUtils.hasText(no)) return null;
        return no.trim().replace("厂内", "场内");
    }

    /** 常用制造单位（历史去重，最近填录在前） */
    public List<String> getCommonManufacturers(Integer limit) {
        List<Forklift> recs = forkliftMapper.selectList(
                new LambdaQueryWrapper<Forklift>()
                        .select(Forklift::getManufacturer, Forklift::getUpdatedAt)
                        .isNotNull(Forklift::getManufacturer)
                        .ne(Forklift::getManufacturer, "")
                        .orderByDesc(Forklift::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (Forklift f : recs) {
            if (StringUtils.hasText(f.getManufacturer())) seen.add(f.getManufacturer());
        }
        return limitResult(new ArrayList<>(seen), limit);
    }

    /** 常用上次检验日期（历史去重，最近填录在前） */
    public List<String> getCommonInspectionDates(Integer limit) {
        List<Forklift> recs = forkliftMapper.selectList(
                new LambdaQueryWrapper<Forklift>()
                        .select(Forklift::getLastInspectionDate, Forklift::getUpdatedAt)
                        .isNotNull(Forklift::getLastInspectionDate)
                        .orderByDesc(Forklift::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (Forklift f : recs) {
            if (f.getLastInspectionDate() != null) seen.add(f.getLastInspectionDate().toString());
        }
        return limitResult(new ArrayList<>(seen), limit);
    }

    /** 表单各可填字段的常用值（历史去重） */
    public Map<String, List<String>> getCommonValues() {
        List<Forklift> all = forkliftMapper.selectList(
                new LambdaQueryWrapper<Forklift>().orderByDesc(Forklift::getUpdatedAt));
        Map<String, LinkedHashSet<String>> sets = new LinkedHashMap<>();
        for (Forklift f : all) {
            add(sets, "deviceCode", f.getDeviceCode());
            add(sets, "name", f.getName());
            add(sets, "deviceType", f.getDeviceType());
            add(sets, "productNo", f.getProductNo());
            add(sets, "model", f.getModel());
            add(sets, "registerNo", f.getRegisterNo());
            add(sets, "plateNo", f.getPlateNo());
            add(sets, "ratedLoad", f.getRatedLoad());
            add(sets, "reportNo", f.getReportNo());
            add(sets, "location", f.getLocation());
            add(sets, "responsiblePerson", f.getResponsiblePerson());
        }
        Map<String, List<String>> result = new LinkedHashMap<>();
        for (Map.Entry<String, LinkedHashSet<String>> e : sets.entrySet()) {
            result.put(e.getKey(), limitResult(new ArrayList<>(e.getValue()), 10));
        }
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

    /** 模板列：前 8 列与现有《(叉车)叉车.xlsx》对应（不含序号），后续为扩展列 */
    private static final String[] IMPORT_HEADERS = {
            "设备名称*", "制造单位", "设备品种", "设备代码*", "产品编号", "产品型号规格",
            "使用登记证编号", "车牌号", "制造日期", "投用日期", "使用登记日期",
            "额定起重量(t)", "上次检验日期", "检验结论", "报告编号", "使用状态",
            "使用地点", "责任人", "备注"
    };

    /** 表头别名：兼容原始台账中的列名写法，按名称而非固定列序取值 */
    private static final Map<String, String> HEADER_ALIAS = new HashMap<>();
    static {
        HEADER_ALIAS.put("设备名称", "name");
        HEADER_ALIAS.put("制造单位", "manufacturer");
        HEADER_ALIAS.put("设备品种", "deviceType");
        HEADER_ALIAS.put("设备代码", "deviceCode");
        HEADER_ALIAS.put("产品编号", "productNo");
        HEADER_ALIAS.put("产品型号规格", "model");
        HEADER_ALIAS.put("型号规格", "model");
        HEADER_ALIAS.put("使用登记证编号", "registerNo");
        HEADER_ALIAS.put("登记证编号", "registerNo");
        HEADER_ALIAS.put("车牌号", "plateNo");
        HEADER_ALIAS.put("制造日期", "manufactureDate");
        HEADER_ALIAS.put("投用日期", "putIntoUseDate");
        HEADER_ALIAS.put("使用登记日期", "registerDate");
        HEADER_ALIAS.put("登记日期", "registerDate");
        HEADER_ALIAS.put("额定起重量(t)", "ratedLoad");
        HEADER_ALIAS.put("额定起重量", "ratedLoad");
        HEADER_ALIAS.put("上次检验日期", "lastInspectionDate");
        HEADER_ALIAS.put("检验结论", "inspectionResult");
        HEADER_ALIAS.put("报告编号", "reportNo");
        HEADER_ALIAS.put("使用状态", "status");
        HEADER_ALIAS.put("使用地点", "location");
        HEADER_ALIAS.put("责任人", "responsiblePerson");
        HEADER_ALIAS.put("备注", "remark");
    }

    private static String normalizeHeader(String s) {
        if (s == null) return "";
        return s.replace("*", "").replace("（", "(").replace("）", ")")
                .replaceAll("\\s+", "").trim();
    }

    public byte[] exportTemplate() throws IOException {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("叉车导入模板");
            CellStyle headerStyle = ExcelUtil.createHeaderStyle(wb);
            CellStyle requiredStyle = ExcelUtil.createRequiredHeaderStyle(wb);

            Row headerRow = sheet.createRow(0);
            for (int i = 0; i < IMPORT_HEADERS.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(IMPORT_HEADERS[i]);
                cell.setCellStyle(IMPORT_HEADERS[i].endsWith("*") ? requiredStyle : headerStyle);
                sheet.setColumnWidth(i, 18 * 256);
            }

            Row ex = sheet.createRow(1);
            String[] example = {"5吨叉车（烧成用）", "杭叉集团股份有限公司", "内燃平衡重式叉车",
                    "511010002202277163", "G8BB29992", "CPCD型 5.0t", "车11桂K00274(22)",
                    "场内桂K·00429", "2022-01-01", "2022-02-01", "2022-02-01", "5.0",
                    "", "", "", "在用", "烧成车间", "张三", ""};
            for (int i = 0; i < example.length; i++) ex.createCell(i).setCellValue(example[i]);

            Row note = sheet.createRow(3);
            note.createCell(0).setCellValue("说明：带*列为必填项。日期格式为 yyyy-MM-dd。表头可按名称识别，现有《(叉车)叉车.xlsx》台账可直接上传。下次检验日期由系统按「上次检验日期 + 2年」自动计算，无需填写。");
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
            Set<String> seenCodes = new HashSet<>();
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null || ExcelUtil.isRowEmpty(row)) continue;
                totalRows++;

                ImportRowData d = new ImportRowData();
                d.setRowNum(i + 1);
                d.setName(cell(row, colIdx, "name"));
                d.setManufacturer(cell(row, colIdx, "manufacturer"));
                d.setDeviceType(cell(row, colIdx, "deviceType"));
                d.setDeviceCode(cell(row, colIdx, "deviceCode"));
                d.setProductNo(cell(row, colIdx, "productNo"));
                d.setModel(cell(row, colIdx, "model"));
                d.setRegisterNo(cell(row, colIdx, "registerNo"));
                d.setPlateNo(cell(row, colIdx, "plateNo"));
                d.setManufactureDate(dateCell(row, colIdx, "manufactureDate"));
                d.setPutIntoUseDate(dateCell(row, colIdx, "putIntoUseDate"));
                d.setRegisterDate(dateCell(row, colIdx, "registerDate"));
                d.setLastInspectionDate(dateCell(row, colIdx, "lastInspectionDate"));
                d.setInspectionResult(cell(row, colIdx, "inspectionResult"));
                d.setReportNo(cell(row, colIdx, "reportNo"));
                d.setStatus(cell(row, colIdx, "status"));
                d.setLocation(cell(row, colIdx, "location"));
                d.setResponsiblePerson(cell(row, colIdx, "responsiblePerson"));
                d.setRemark(cell(row, colIdx, "remark"));
                d.setDeviceType(normalizeDeviceType(d.getDeviceType()));
                d.setRegisterNo(normalizeRegisterNo(d.getRegisterNo()));
                d.setPlateNo(normalizePlateNo(d.getPlateNo()));

                List<String> errors = new ArrayList<>();
                if (!StringUtils.hasText(d.getDeviceCode())) errors.add("设备代码为必填项");
                if (!StringUtils.hasText(d.getName())) errors.add("设备名称为必填项");
                if (StringUtils.hasText(d.getDeviceCode()) && !seenCodes.add(d.getDeviceCode())) {
                    errors.add("设备代码在本文件中重复");
                }
                String load = cell(row, colIdx, "ratedLoad");
                if (StringUtils.hasText(load)) {
                    try {
                        d.setRatedLoad(new BigDecimal(load.replace("t", "").replace("T", "").trim()));
                    } catch (NumberFormatException e) {
                        errors.add("额定起重量格式错误");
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

    /** 确认导入：以设备代码为幂等键，已存在则更新，不存在则新增。 */
    @Transactional
    public int executeImport(List<ImportRowData> rows) {
        int imported = 0;
        for (ImportRowData row : rows) {
            if (row == null || !row.isValid()) continue;
            try {
                Forklift f = new Forklift();
                f.setDeviceCode(row.getDeviceCode());
                f.setName(row.getName());
                f.setDeviceType(row.getDeviceType());
                f.setManufacturer(row.getManufacturer());
                f.setProductNo(row.getProductNo());
                f.setModel(row.getModel());
                f.setRegisterNo(row.getRegisterNo());
                f.setPlateNo(row.getPlateNo());
                f.setManufactureDate(row.getManufactureDate());
                f.setPutIntoUseDate(row.getPutIntoUseDate());
                f.setRegisterDate(row.getRegisterDate());
                f.setRatedLoad(row.getRatedLoad());
                f.setLastInspectionDate(row.getLastInspectionDate());
                f.setInspectionResult(row.getInspectionResult());
                f.setReportNo(row.getReportNo());
                f.setStatus(StringUtils.hasText(row.getStatus()) ? row.getStatus() : "在用");
                f.setLocation(row.getLocation());
                f.setResponsiblePerson(row.getResponsiblePerson());
                f.setRemark(row.getRemark());

                Forklift existing = forkliftMapper.selectOne(
                        new LambdaQueryWrapper<Forklift>().eq(Forklift::getDeviceCode, row.getDeviceCode()));
                if (existing != null) update(existing.getId(), f);
                else create(f);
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
        private String deviceCode;
        private String name;
        private String deviceType;
        private String manufacturer;
        private String productNo;
        private String model;
        private String registerNo;
        private String plateNo;
        private LocalDate manufactureDate;
        private LocalDate putIntoUseDate;
        private LocalDate registerDate;
        private BigDecimal ratedLoad;
        private LocalDate lastInspectionDate;
        private String inspectionResult;
        private String reportNo;
        private String status;
        private String location;
        private String responsiblePerson;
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
