package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.dto.AirTankDTO;
import com.device.dto.AirTankPreset;
import com.device.entity.AirTank;
import com.device.entity.PressureGauge;
import com.device.entity.SafetyValve;
import com.device.mapper.AirTankMapper;
import com.device.mapper.InspectionCycleConfigMapper;
import com.device.mapper.PressureGaugeMapper;
import com.device.mapper.SafetyValveMapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.device.util.ExcelUtil;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.BeanUtils;
import org.springframework.core.io.ClassPathResource;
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
 * 储气罐管理业务层。
 * - 台账 CRUD（关联安全阀/压力表一对多）
 * - 安全阀/压力表绑定、解绑
 * - 预设数据一键导入（按 device_no / factory_no / gauge_no 幂等）
 * - 下次校验日期 = 本次校验日期 + 校验周期（后端自动算，可手动覆盖）
 */
@Service
@RequiredArgsConstructor
public class AirTankService {

    private final AirTankMapper airTankMapper;
    private final SafetyValveMapper safetyValveMapper;
    private final PressureGaugeMapper pressureGaugeMapper;
    private final InspectionCycleConfigMapper inspectionCycleConfigMapper;
    private final ObjectMapper objectMapper;

    // ======================== 台账查询 ========================

    /** 列表：台账 + 绑定安全阀/压力表一体返回 */
    public List<AirTankDTO> listWithAttachments() {
        List<AirTank> tanks = airTankMapper.selectList(
                new LambdaQueryWrapper<AirTank>().orderByAsc(AirTank::getDeviceNo));

        if (tanks.isEmpty()) return Collections.emptyList();

        List<Long> ids = tanks.stream().map(AirTank::getId).collect(Collectors.toList());

        List<SafetyValve> valves = safetyValveMapper.selectList(
                new LambdaQueryWrapper<SafetyValve>()
                        .in(SafetyValve::getTankId, ids)
                        .orderByAsc(SafetyValve::getFactoryNo));
        List<PressureGauge> gauges = pressureGaugeMapper.selectList(
                new LambdaQueryWrapper<PressureGauge>()
                        .in(PressureGauge::getTankId, ids)
                        .orderByAsc(PressureGauge::getGaugeNo));

        Map<Long, List<SafetyValve>> valveMap = new HashMap<>();
        for (SafetyValve v : valves) {
            valveMap.computeIfAbsent(v.getTankId(), k -> new ArrayList<>()).add(v);
        }
        Map<Long, List<PressureGauge>> gaugeMap = new HashMap<>();
        for (PressureGauge g : gauges) {
            gaugeMap.computeIfAbsent(g.getTankId(), k -> new ArrayList<>()).add(g);
        }

        return tanks.stream().map(t -> {
            AirTankDTO dto = new AirTankDTO();
            BeanUtils.copyProperties(t, dto);
            fillInspectionCycle(dto, t);
            dto.setSafetyValves(valveMap.getOrDefault(t.getId(), Collections.emptyList()));
            dto.setPressureGauges(gaugeMap.getOrDefault(t.getId(), Collections.emptyList()));
            return dto;
        }).collect(Collectors.toList());
    }

    public AirTankDTO getDetail(Long id) {
        AirTank tank = airTankMapper.selectById(id);
        if (tank == null) return null;
        AirTankDTO dto = new AirTankDTO();
        BeanUtils.copyProperties(tank, dto);
        fillInspectionCycle(dto, tank);
        dto.setSafetyValves(safetyValveMapper.selectList(
                new LambdaQueryWrapper<SafetyValve>()
                        .eq(SafetyValve::getTankId, id)
                        .orderByAsc(SafetyValve::getFactoryNo)));
        dto.setPressureGauges(pressureGaugeMapper.selectList(
                new LambdaQueryWrapper<PressureGauge>()
                        .eq(PressureGauge::getTankId, id)
                        .orderByAsc(PressureGauge::getGaugeNo)));
        return dto;
    }

    // ======================== 台账 CRUD ========================

    @Transactional
    public Long createTank(AirTank tank) {
        validateTank(tank);
        ensureUniqueDeviceNo(tank.getDeviceNo(), null);
        if (!StringUtils.hasText(tank.getCategory())) tank.setCategory("储气罐");
        if (!StringUtils.hasText(tank.getMedium())) tank.setMedium("空气");
        applyAutoNext(tank);
        airTankMapper.insert(tank);
        return tank.getId();
    }

    @Transactional
    public void updateTank(Long id, AirTank tank) {
        AirTank existing = airTankMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("储气罐不存在");
        validateTank(tank);
        ensureUniqueDeviceNo(tank.getDeviceNo(), id);
        tank.setId(id);
        applyAutoNext(tank);
        airTankMapper.updateById(tank);
    }

    /** 删除台账：先解绑其安全阀/压力表（置 tank_id=null），再删除台账 */
    @Transactional
    public void deleteTank(Long id) {
        if (airTankMapper.selectById(id) == null) throw new IllegalArgumentException("储气罐不存在");
        safetyValveMapper.update(null, new LambdaUpdateWrapper<SafetyValve>()
                .eq(SafetyValve::getTankId, id)
                .set(SafetyValve::getTankId, null));
        pressureGaugeMapper.update(null, new LambdaUpdateWrapper<PressureGauge>()
                .eq(PressureGauge::getTankId, id)
                .set(PressureGauge::getTankId, null));
        airTankMapper.deleteById(id);
    }

    // ======================== 绑定 / 解绑 ========================

    /** 把多个安全阀绑定到储气罐（会覆盖它们原有的绑定，一对多） */
    @Transactional
    public void bindValves(Long tankId, List<Long> valveIds) {
        if (airTankMapper.selectById(tankId) == null) throw new IllegalArgumentException("储气罐不存在");
        if (valveIds == null) return;
        for (Long valveId : valveIds) {
            SafetyValve v = safetyValveMapper.selectById(valveId);
            if (v == null) continue;
            v.setTankId(tankId);
            safetyValveMapper.updateById(v);
        }
    }

    /** 把多个压力表绑定到储气罐 */
    @Transactional
    public void bindGauges(Long tankId, List<Long> gaugeIds) {
        if (airTankMapper.selectById(tankId) == null) throw new IllegalArgumentException("储气罐不存在");
        if (gaugeIds == null) return;
        for (Long gaugeId : gaugeIds) {
            PressureGauge g = pressureGaugeMapper.selectById(gaugeId);
            if (g == null) continue;
            g.setTankId(tankId);
            pressureGaugeMapper.updateById(g);
        }
    }

    /** 解除储气罐与某安全阀的绑定 */
    @Transactional
    public void unbindValve(Long tankId, Long valveId) {
        SafetyValve v = safetyValveMapper.selectById(valveId);
        if (v == null) throw new IllegalArgumentException("安全阀不存在");
        if (Objects.equals(v.getTankId(), tankId)) {
            safetyValveMapper.update(null, new LambdaUpdateWrapper<SafetyValve>()
                    .eq(SafetyValve::getId, valveId)
                    .set(SafetyValve::getTankId, null));
        }
    }

    /** 解除储气罐与某压力表的绑定 */
    @Transactional
    public void unbindGauge(Long tankId, Long gaugeId) {
        PressureGauge g = pressureGaugeMapper.selectById(gaugeId);
        if (g == null) throw new IllegalArgumentException("压力表不存在");
        if (Objects.equals(g.getTankId(), tankId)) {
            pressureGaugeMapper.update(null, new LambdaUpdateWrapper<PressureGauge>()
                    .eq(PressureGauge::getId, gaugeId)
                    .set(PressureGauge::getTankId, null));
        }
    }

    // ======================== 预设数据导入 ========================

    /**
     * 从 classpath:preset/air-tank-preset.json 读取预设数据，
     * 按 device_no / factory_no / gauge_no 幂等导入，已存在则跳过。
     */
    @Transactional
    public Map<String, Object> importPreset() {
        AirTankPreset preset;
        try (InputStream in = new ClassPathResource("preset/air-tank-preset.json").getInputStream()) {
            preset = objectMapper.readValue(in, AirTankPreset.class);
        } catch (Exception e) {
            throw new IllegalStateException("预设数据读取失败: " + e.getMessage());
        }

        int createdTanks = 0, skippedTanks = 0;
        int createdValves = 0, skippedValves = 0;
        int createdGauges = 0, skippedGauges = 0;

        // 1. 台账：按 device_no 幂等，建立 deviceNo -> tankId 映射
        Map<String, Long> tankIdByDeviceNo = new HashMap<>();
        if (preset.getTanks() != null) {
            for (AirTank item : preset.getTanks()) {
                if (!StringUtils.hasText(item.getDeviceNo())) continue;
                AirTank existing = airTankMapper.selectOne(
                        new LambdaQueryWrapper<AirTank>().eq(AirTank::getDeviceNo, item.getDeviceNo()));
                Long tankId;
                if (existing != null) {
                    tankId = existing.getId();
                    skippedTanks++;
                } else {
                    AirTank tank = new AirTank();
                    BeanUtils.copyProperties(item, tank);
                    tank.setId(null);
                    if (!StringUtils.hasText(tank.getCategory())) tank.setCategory("储气罐");
                    if (!StringUtils.hasText(tank.getMedium())) tank.setMedium("空气");
                    applyAutoNext(tank);
                    airTankMapper.insert(tank);
                    tankId = tank.getId();
                    createdTanks++;
                }
                tankIdByDeviceNo.put(item.getDeviceNo(), tankId);
            }
        }

        // 2. 安全阀：按 factory_no 幂等，绑定 tankDeviceNo 对应的储气罐
        if (preset.getSafetyValves() != null) {
            for (AirTankPreset.ValveItem item : preset.getSafetyValves()) {
                if (!StringUtils.hasText(item.getFactoryNo())) continue;
                Long count = safetyValveMapper.selectCount(
                        new LambdaQueryWrapper<SafetyValve>().eq(SafetyValve::getFactoryNo, item.getFactoryNo()));
                if (count != null && count > 0) {
                    skippedValves++;
                    continue;
                }
                SafetyValve v = new SafetyValve();
                BeanUtils.copyProperties(item, v);
                v.setId(null);
                if (!StringUtils.hasText(v.getStatus())) v.setStatus("在用");
                if (StringUtils.hasText(item.getTankDeviceNo())) {
                    v.setTankId(tankIdByDeviceNo.get(item.getTankDeviceNo()));
                }
                normalizeValve(v);
                safetyValveMapper.insert(v);
                createdValves++;
            }
        }

        // 3. 压力表：按 gauge_no 幂等
        if (preset.getPressureGauges() != null) {
            for (AirTankPreset.GaugeItem item : preset.getPressureGauges()) {
                if (!StringUtils.hasText(item.getGaugeNo())) continue;
                Long count = pressureGaugeMapper.selectCount(
                        new LambdaQueryWrapper<PressureGauge>().eq(PressureGauge::getGaugeNo, item.getGaugeNo()));
                if (count != null && count > 0) {
                    skippedGauges++;
                    continue;
                }
                PressureGauge g = new PressureGauge();
                BeanUtils.copyProperties(item, g);
                g.setId(null);
                if (!StringUtils.hasText(g.getStatus())) g.setStatus("在用");
                if (StringUtils.hasText(item.getTankDeviceNo())) {
                    g.setTankId(tankIdByDeviceNo.get(item.getTankDeviceNo()));
                }
                normalizeGauge(g);
                pressureGaugeMapper.insert(g);
                createdGauges++;
            }
        }

        Map<String, Object> report = new HashMap<>();
        report.put("createdTanks", createdTanks);
        report.put("skippedTanks", skippedTanks);
        report.put("createdValves", createdValves);
        report.put("skippedValves", skippedValves);
        report.put("createdGauges", createdGauges);
        report.put("skippedGauges", skippedGauges);
        return report;
    }

    // ======================== 辅助方法 ========================

    /**
     * 下次定期检验日期：只读、纯系统计算，前端不可编辑。
     * 规则：next = 上次定期检验日期 + 定检周期（类别级配置，年转月四舍五入）。
     * 上次日期或周期缺失时，下次日期置空。
     */
    private void applyAutoNext(AirTank tank) {
        if (tank.getLastInspectionDate() == null) {
            tank.setNextPeriodicInspectionDate(null);
            return;
        }
        BigDecimal cycleYears = getCycleYears(tank.getCategory());
        if (cycleYears == null) {
            tank.setNextPeriodicInspectionDate(null);
            return;
        }
        long months = Math.round(cycleYears.multiply(BigDecimal.valueOf(12)).doubleValue());
        tank.setNextPeriodicInspectionDate(tank.getLastInspectionDate().plusMonths(months));
    }

    /** 按设备类别查定检周期（年） */
    private BigDecimal getCycleYears(String category) {
        if (!StringUtils.hasText(category)) return null;
        com.device.entity.InspectionCycleConfig cfg = inspectionCycleConfigMapper.selectOne(
                new LambdaQueryWrapper<com.device.entity.InspectionCycleConfig>()
                        .eq(com.device.entity.InspectionCycleConfig::getCategory, category.trim()));
        return cfg == null ? null : cfg.getCycleYears();
    }

    /** 回填定检周期（类别级配置继承，不落库） */
    private void fillInspectionCycle(AirTankDTO dto, AirTank tank) {
        BigDecimal cycleYears = getCycleYears(tank.getCategory());
        if (cycleYears != null) dto.setInspectionCycleYears(cycleYears);
    }

    private void validateTank(AirTank tank) {
        if (!StringUtils.hasText(tank.getDeviceNo())) {
            throw new IllegalArgumentException("设备编号不能为空");
        }
        if (!StringUtils.hasText(tank.getName())) {
            throw new IllegalArgumentException("设备名称不能为空");
        }
    }

    private void ensureUniqueDeviceNo(String deviceNo, Long excludeId) {
        LambdaQueryWrapper<AirTank> w = new LambdaQueryWrapper<AirTank>().eq(AirTank::getDeviceNo, deviceNo);
        if (excludeId != null) w.ne(AirTank::getId, excludeId);
        if (airTankMapper.selectCount(w) > 0) {
            throw new IllegalArgumentException("设备编号 " + deviceNo + " 已存在");
        }
    }

    private void normalizeValve(SafetyValve v) {
        if (v.getCalibrationDate() != null
                && v.getCalibrationCycleMonths() != null
                && v.getCalibrationCycleMonths() > 0) {
            v.setNextCalibrationDate(v.getCalibrationDate().plusMonths(v.getCalibrationCycleMonths()));
        } else {
            v.setNextCalibrationDate(null);
        }
    }

    private void normalizeGauge(PressureGauge g) {
        if (g.getCalibrationDate() != null
                && g.getCalibrationCycleMonths() != null
                && g.getCalibrationCycleMonths() > 0) {
            g.setNextCalibrationDate(g.getCalibrationDate().plusMonths(g.getCalibrationCycleMonths()));
        } else {
            g.setNextCalibrationDate(null);
        }
    }

    /** 常用制造单位（历史去重，最近填录在前） */
    public List<String> getCommonManufacturers(Integer limit) {
        List<AirTank> recs = airTankMapper.selectList(
                new LambdaQueryWrapper<AirTank>()
                        .select(AirTank::getManufacturer, AirTank::getUpdatedAt)
                        .isNotNull(AirTank::getManufacturer)
                        .ne(AirTank::getManufacturer, "")
                        .orderByDesc(AirTank::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (AirTank r : recs) {
            if (StringUtils.hasText(r.getManufacturer())) seen.add(r.getManufacturer());
        }
        List<String> result = new ArrayList<>(seen);
        if (limit != null && limit > 0 && result.size() > limit) {
            result = result.subList(0, limit);
        }
        return result;
    }

    /** 常用上次定期检验日期（历史去重，最近填录在前） */
    public List<String> getCommonInspectionDates(Integer limit) {
        List<AirTank> recs = airTankMapper.selectList(
                new LambdaQueryWrapper<AirTank>()
                        .select(AirTank::getLastInspectionDate, AirTank::getUpdatedAt)
                        .isNotNull(AirTank::getLastInspectionDate)
                        .orderByDesc(AirTank::getUpdatedAt));
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (AirTank r : recs) {
            if (r.getLastInspectionDate() != null) seen.add(r.getLastInspectionDate().toString());
        }
        List<String> result = new ArrayList<>(seen);
        if (limit != null && limit > 0 && result.size() > limit) {
            result = result.subList(0, limit);
        }
        return result;
    }

    /** 表单各可填字段的常用值（历史去重，供「最近填写」记忆），返回 field → 历史值列表 */
    public Map<String, List<String>> getCommonValues() {
        List<AirTank> all = airTankMapper.selectList(
                new LambdaQueryWrapper<AirTank>().orderByDesc(AirTank::getUpdatedAt));
        Map<String, LinkedHashSet<String>> sets = new LinkedHashMap<>();
        for (AirTank t : all) {
            add(sets, "deviceNo", t.getDeviceNo());
            add(sets, "name", t.getName());
            add(sets, "model", t.getModel());
            add(sets, "designPressure", t.getDesignPressure());
            add(sets, "workingPressure", t.getWorkingPressure());
            add(sets, "volume", t.getVolume());
            add(sets, "designTemperature", t.getDesignTemperature());
            add(sets, "medium", t.getMedium());
            add(sets, "productNo", t.getProductNo());
            add(sets, "manufactureDate", t.getManufactureDate());
            add(sets, "putIntoUseDate", t.getPutIntoUseDate());
            add(sets, "registerNo", t.getRegisterNo());
            add(sets, "registerDate", t.getRegisterDate());
            add(sets, "installLocation", t.getInstallLocation());
            add(sets, "responsiblePerson", t.getResponsiblePerson());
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
            "设备编号*", "设备名称*", "设备类别", "规格型号", "设计压力(MPa)", "工作压力(MPa)",
            "容积(m³)", "设计温度(℃)", "介质", "制造单位", "产品编号", "制造日期",
            "投用日期", "使用登记证编号", "登记日期", "安装位置", "使用状态", "责任人",
            "上次定期检验日期", "备注"
    };

    /** 生成储气罐导入模板 */
    public byte[] exportTemplate() throws IOException {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("储气罐导入模板");
            CellStyle headerStyle = ExcelUtil.createHeaderStyle(wb);
            CellStyle requiredStyle = ExcelUtil.createRequiredHeaderStyle(wb);

            Row headerRow = sheet.createRow(0);
            for (int i = 0; i < IMPORT_HEADERS.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(IMPORT_HEADERS[i]);
                cell.setCellStyle(IMPORT_HEADERS[i].endsWith("*") ? requiredStyle : headerStyle);
                sheet.setColumnWidth(i, 16 * 256);
            }

            // 示例行
            Row ex = sheet.createRow(1);
            String[] example = {"CGQ-001", "1#储气罐", "储气罐", "C-4/0.8", "0.8", "0.7", "4", "150",
                    "空气", "某压力容器厂", "R2024-001", "2024-01-01", "2024-02-01", "2024-0001",
                    "2024-02-01", "空压站", "在用", "张三", "2024-01-01", ""};
            for (int i = 0; i < example.length; i++) {
                ex.createCell(i).setCellValue(example[i]);
            }

            // 说明行
            Row note = sheet.createRow(3);
            note.createCell(0).setCellValue("说明：带*列为必填项。日期格式为 yyyy-MM-dd。示例行供参考，导入时可删除。下次定期检验日期由系统自动计算，无需填写。");
            sheet.createFreezePane(0, 1);

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        }
    }

    /** 导入类别兼容：含「压力容器」的类别统一映射为「储气罐」，以便匹配定检周期配置 */
    private String normalizeImportCategory(String category) {
        if (!StringUtils.hasText(category)) return "储气罐";
        String c = category.trim();
        return c.contains("压力容器") ? "储气罐" : c;
    }

    /** 预览导入：解析 Excel 并校验，返回预览数据 */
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
                d.setDeviceNo(ExcelUtil.getCellString(row, 0));
                d.setName(ExcelUtil.getCellString(row, 1));
                d.setCategory(ExcelUtil.getCellString(row, 2));
                d.setModel(ExcelUtil.getCellString(row, 3));
                d.setDesignPressure(ExcelUtil.getCellString(row, 4));
                d.setWorkingPressure(ExcelUtil.getCellString(row, 5));
                d.setVolume(ExcelUtil.getCellString(row, 6));
                d.setDesignTemperature(ExcelUtil.getCellString(row, 7));
                d.setMedium(ExcelUtil.getCellString(row, 8));
                d.setManufacturer(ExcelUtil.getCellString(row, 9));
                d.setProductNo(ExcelUtil.getCellString(row, 10));
                d.setManufactureDate(ExcelUtil.getCellLocalDate(row, 11));
                d.setPutIntoUseDate(ExcelUtil.getCellLocalDate(row, 12));
                d.setRegisterNo(ExcelUtil.getCellString(row, 13));
                d.setRegisterDate(ExcelUtil.getCellLocalDate(row, 14));
                d.setInstallLocation(ExcelUtil.getCellString(row, 15));
                d.setStatus(ExcelUtil.getCellString(row, 16));
                d.setResponsiblePerson(ExcelUtil.getCellString(row, 17));
                d.setLastInspectionDate(ExcelUtil.getCellLocalDate(row, 18));
                d.setRemark(ExcelUtil.getCellString(row, 19));
                // 类别兼容：压力容器类别（如「第Ⅰ类固定式压力容器」）映射为系统定检周期配置使用的「储气罐」
                d.setCategory(normalizeImportCategory(d.getCategory()));

                List<String> errors = new ArrayList<>();
                if (!StringUtils.hasText(d.getDeviceNo())) errors.add("设备编号为必填项");
                if (!StringUtils.hasText(d.getName())) errors.add("设备名称为必填项");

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

    /** 确认导入：批量写入。产品编号已存在则更新其他信息，不存在（或产品编号为空）则新增。 */
    @Transactional
    public int executeImport(List<ImportRowData> rows) {
        int imported = 0;
        for (ImportRowData row : rows) {
            if (row == null || !row.isValid()) continue;
            try {
                AirTank t = new AirTank();
                t.setDeviceNo(row.getDeviceNo());
                t.setName(row.getName());
                t.setCategory(StringUtils.hasText(row.getCategory()) ? row.getCategory() : "储气罐");
                t.setModel(row.getModel());
                t.setDesignPressure(row.getDesignPressure());
                t.setWorkingPressure(row.getWorkingPressure());
                t.setVolume(row.getVolume());
                t.setDesignTemperature(row.getDesignTemperature());
                t.setMedium(StringUtils.hasText(row.getMedium()) ? row.getMedium() : "空气");
                t.setManufacturer(row.getManufacturer());
                t.setProductNo(row.getProductNo());
                t.setManufactureDate(row.getManufactureDate());
                t.setPutIntoUseDate(row.getPutIntoUseDate());
                t.setRegisterNo(row.getRegisterNo());
                t.setRegisterDate(row.getRegisterDate());
                t.setInstallLocation(row.getInstallLocation());
                if (StringUtils.hasText(row.getStatus())) t.setStatus(row.getStatus());
                t.setResponsiblePerson(row.getResponsiblePerson());
                t.setLastInspectionDate(row.getLastInspectionDate());
                t.setRemark(row.getRemark());
                AirTank existing = null;
                if (StringUtils.hasText(row.getProductNo())) {
                    existing = airTankMapper.selectOne(
                            new LambdaQueryWrapper<AirTank>().eq(AirTank::getProductNo, row.getProductNo()));
                }
                if (existing != null) {
                    updateTank(existing.getId(), t);
                } else {
                    createTank(t);
                }
                imported++;
            } catch (Exception ignored) {
                // 校验失败的行跳过
            }
        }
        return imported;
    }

    /** 导入行数据 */
    @lombok.Data
    public static class ImportRowData {
        private int rowNum;
        private String deviceNo;
        private String name;
        private String category;
        private String model;
        private String designPressure;
        private String workingPressure;
        private String volume;
        private String designTemperature;
        private String medium;
        private String manufacturer;
        private String productNo;
        private LocalDate manufactureDate;
        private LocalDate putIntoUseDate;
        private String registerNo;
        private LocalDate registerDate;
        private String installLocation;
        private String status;
        private String responsiblePerson;
        private LocalDate lastInspectionDate;
        private String remark;
        private boolean valid;
        private List<String> errors;
    }

    /** 导入预览结果 */
    @lombok.Data
    public static class ImportPreviewResult {
        private int totalRows;
        private int validRows;
        private int errorRows;
        private List<ImportRowData> rows;
    }
}
