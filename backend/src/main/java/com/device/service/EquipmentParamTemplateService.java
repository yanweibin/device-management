package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.dto.EquipmentParamTemplateDTO;
import com.device.dto.FieldOptionDTO;
import com.device.entity.DeviceCategory;
import com.device.entity.EquipmentParam;
import com.device.entity.EquipmentParamTemplate;
import com.device.mapper.DeviceCategoryMapper;
import com.device.mapper.EquipmentParamMapper;
import com.device.mapper.EquipmentParamTemplateMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddressList;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EquipmentParamTemplateService extends ServiceImpl<EquipmentParamTemplateMapper, EquipmentParamTemplate> {

    private final EquipmentParamTemplateMapper templateMapper;
    private final EquipmentParamMapper paramMapper;
    private final FieldOptionService fieldOptionService;
    private final DeviceCategoryMapper deviceCategoryMapper;

    public IPage<EquipmentParamTemplateDTO> pageList(int page, int pageSize,
                                                      String category, String paramGroup, String keyword) {
        LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(StringUtils.hasText(category), EquipmentParamTemplate::getCategory, category);
        wrapper.eq(StringUtils.hasText(paramGroup), EquipmentParamTemplate::getParamGroup, paramGroup);
        wrapper.eq(EquipmentParamTemplate::getEnabled, true);
        if (StringUtils.hasText(keyword)) {
            wrapper.and(w -> w.like(EquipmentParamTemplate::getParamKey, keyword)
                    .or().like(EquipmentParamTemplate::getRemark, keyword));
        }
        wrapper.orderByAsc(EquipmentParamTemplate::getCategory)
               .orderByAsc(EquipmentParamTemplate::getSortOrder)
               .orderByAsc(EquipmentParamTemplate::getId);

        IPage<EquipmentParamTemplate> pg = templateMapper.selectPage(new Page<>(page, pageSize), wrapper);
        List<EquipmentParamTemplateDTO> dtoList = pg.getRecords().stream()
                .map(this::convertToDto)
                .collect(Collectors.toList());
        IPage<EquipmentParamTemplateDTO> result = new Page<>();
        ((Page<EquipmentParamTemplateDTO>) result).setRecords(dtoList);
        result.setTotal(pg.getTotal());
        result.setCurrent(pg.getCurrent());
        result.setSize(pg.getSize());
        return result;
    }

    public List<EquipmentParamTemplateDTO> getByCategory(String category) {
        LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParamTemplate::getStandardCategoryCode, category)
               .eq(EquipmentParamTemplate::getEnabled, true)
               .orderByAsc(EquipmentParamTemplate::getSortOrder)
               .orderByAsc(EquipmentParamTemplate::getId);
        return templateMapper.selectList(wrapper).stream()
                .map(this::convertToDto)
                .collect(Collectors.toList());
    }

    public List<String> getCategories() {
        LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParamTemplate::getEnabled, true)
               .isNotNull(EquipmentParamTemplate::getStandardCategoryCode)
               .orderByAsc(EquipmentParamTemplate::getStandardCategoryCode);
        return templateMapper.selectList(wrapper).stream()
                .map(EquipmentParamTemplate::getStandardCategoryCode)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
    }

    public List<String> getGroups() {
        LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
        wrapper.select(EquipmentParamTemplate::getParamGroup)
               .eq(EquipmentParamTemplate::getEnabled, true)
               .groupBy(EquipmentParamTemplate::getParamGroup)
               .orderByAsc(EquipmentParamTemplate::getParamGroup);
        return templateMapper.selectList(wrapper).stream()
                .map(EquipmentParamTemplate::getParamGroup)
                .distinct()
                .collect(Collectors.toList());
    }

    public Long create(EquipmentParamTemplate template) {
        try {
            autoCreateStandardCategory(template.getStandardCategoryCode());
        } catch (Exception e) {
            log.warn("自动创建标准类型失败: " + e.getMessage());
        }
        try {
            autoCreateParamGroup(template.getParamGroup());
        } catch (Exception e) {
            log.warn("自动创建参数分组失败: " + e.getMessage());
        }

        // 枚举类型：如果前端传了枚举值列表，自动创建字段库定义 + 选项
        if ("enum".equals(template.getParamType())
                && template.getEnumValues() != null && !template.getEnumValues().isEmpty()) {
            String code = generateEnumCode(template.getParamKey());
            fieldOptionService.quickCreateEnumField(code, template.getParamKey(), template.getEnumValues());
            template.setEnumFieldCode(code);
        }
        // 检查重复（基于 standardCategoryCode + paramKey）
        LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParamTemplate::getStandardCategoryCode, template.getStandardCategoryCode())
               .eq(EquipmentParamTemplate::getParamKey, template.getParamKey());
        if (templateMapper.selectCount(wrapper) > 0) {
            throw new RuntimeException("该标准类型下已存在同名参数");
        }
        if (template.getSortOrder() == null) template.setSortOrder(0);
        if (template.getEnabled() == null) template.setEnabled(true);
        templateMapper.insert(template);
        return template.getId();
    }

    /**
     * 根据参数名称生成枚举字段编码（确定性哈希，相同名称生成相同编码）
     */
    private String generateEnumCode(String paramKey) {
        String sanitized = paramKey.replaceAll("[^a-zA-Z0-9\\u4e00-\\u9fff]", "");
        return "equipment.enum_" + Integer.toHexString(sanitized.hashCode());
    }

    @Transactional
    public void update(EquipmentParamTemplate template) {
        EquipmentParamTemplate existing = templateMapper.selectById(template.getId());
        if (existing == null) throw new RuntimeException("模板不存在");

        // 枚举类型：如果前端传了新的枚举值列表，更新字段库定义 + 选项
        if ("enum".equals(template.getParamType())
                && template.getEnumValues() != null && !template.getEnumValues().isEmpty()) {
            String code = template.getEnumFieldCode() != null
                    ? template.getEnumFieldCode()
                    : generateEnumCode(template.getParamKey());
            fieldOptionService.quickCreateEnumField(code, template.getParamKey(), template.getEnumValues());
            template.setEnumFieldCode(code);
        }

        // 如果修改了 standardCategoryCode 或 paramKey，检查重复
        if (!Objects.equals(existing.getStandardCategoryCode(), template.getStandardCategoryCode())
                || !Objects.equals(existing.getParamKey(), template.getParamKey())) {
            LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
            wrapper.eq(EquipmentParamTemplate::getStandardCategoryCode, template.getStandardCategoryCode())
                   .eq(EquipmentParamTemplate::getParamKey, template.getParamKey())
                   .ne(EquipmentParamTemplate::getId, template.getId());
            if (templateMapper.selectCount(wrapper) > 0) {
                throw new RuntimeException("该标准类型下已存在同名参数");
            }
        }
        templateMapper.updateById(template);
    }

    /**
     * 获取模板的引用计数（有多少设备实例引用了该模板）
     */
    public long getRefCount(Long templateId) {
        LambdaQueryWrapper<EquipmentParam> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParam::getTemplateId, templateId);
        return paramMapper.selectCount(wrapper);
    }

    /**
     * 获取模板引用详情（按设备分组统计）
     */
    public List<Map<String, Object>> getRefDetails(Long templateId) {
        LambdaQueryWrapper<EquipmentParam> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParam::getTemplateId, templateId);
        return paramMapper.selectList(wrapper).stream()
                .map(p -> {
                    Map<String, Object> map = new java.util.HashMap<>();
                    map.put("equipmentId", p.getEquipmentId());
                    map.put("paramKey", p.getParamKey());
                    map.put("paramValue", p.getParamValue());
                    return map;
                })
                .collect(Collectors.toList());
    }

    @Transactional
    public void delete(Long id, boolean force) {
        long refCount = getRefCount(id);
        if (refCount > 0 && !force) {
            throw new RuntimeException("该模板已被 " + refCount + " 台设备引用，无法删除。如需强制删除并同步清除设备参数，请使用强制删除。");
        }
        // 强制删除时同步清除设备参数中的模板关联
        if (refCount > 0 && force) {
            LambdaQueryWrapper<EquipmentParam> wrapper = new LambdaQueryWrapper<>();
            wrapper.eq(EquipmentParam::getTemplateId, id);
            paramMapper.delete(wrapper);
        }
        templateMapper.deleteById(id);
    }

    /**
     * 批量添加模板（为指定类别一次性添加多个参数）
     */
    @Transactional
    public int batchCreate(String category, List<EquipmentParamTemplate> templates) {
        int success = 0;
        for (EquipmentParamTemplate t : templates) {
            t.setCategory(category);
            if (t.getStandardCategoryCode() == null || t.getStandardCategoryCode().isBlank()) {
                t.setStandardCategoryCode(category);
            }
            try {
                create(t);
                success++;
            } catch (RuntimeException e) {
                // 重复参数跳过
            }
        }
        return success;
    }

    /**
     * 导出导入模板（含下拉验证、行列尺寸优化、多行示例数据）
     */
    public void exportTemplate(HttpServletResponse response) throws IOException {
        Workbook wb = new XSSFWorkbook();

        // ========== 查询下拉数据 ==========
        List<String> categoryOpts = fieldOptionService.getOptionsByFieldCode("equipment.category")
                .stream().map(FieldOptionDTO::getLabel).distinct().toList();
        List<String> groupOpts = fieldOptionService.getOptionsByFieldCode("equipment.param_group")
                .stream().map(FieldOptionDTO::getLabel).distinct().toList();
        List<String> typeOpts = fieldOptionService.getOptionsByFieldCode("equipment.param_type")
                .stream().map(FieldOptionDTO::getLabel).distinct().toList();
        List<String> paramNameOpts = templateMapper.selectList(
                new LambdaQueryWrapper<EquipmentParamTemplate>()
                        .select(EquipmentParamTemplate::getParamKey)
                        .eq(EquipmentParamTemplate::getEnabled, true)
                        .groupBy(EquipmentParamTemplate::getParamKey)
                        .orderByAsc(EquipmentParamTemplate::getParamKey)
        ).stream().map(EquipmentParamTemplate::getParamKey).distinct().toList();

        // ========== 隐藏Sheet：存放所有下拉选项值 ==========
        Sheet hidden = wb.createSheet("_dropdowns");
        wb.setSheetHidden(wb.getSheetIndex(hidden), true);
        int hr = 0;
        // 列A：设备类别
        int catStart = hr + 1, catEnd;
        for (String s : categoryOpts) hidden.createRow(hr++).createCell(0).setCellValue(s);
        catEnd = hr;
        // 列B：参数名称
        int nameStart = hr + 1, nameEnd;
        for (String s : paramNameOpts) hidden.createRow(hr++).createCell(0).setCellValue(s);
        nameEnd = hr;
        // 列C：参数分组
        int grpStart = hr + 1, grpEnd;
        for (String s : groupOpts) hidden.createRow(hr++).createCell(0).setCellValue(s);
        grpEnd = hr;
        // 列D：参数类型
        int typeStart = hr + 1, typeEnd;
        for (String s : typeOpts) hidden.createRow(hr++).createCell(0).setCellValue(s);
        typeEnd = hr;

        // ========== 主Sheet ==========
        Sheet sheet = wb.createSheet("参数模板");

        // ---------- 样式 ----------
        // 表头样式
        CellStyle headerStyle = wb.createCellStyle();
        Font headerFont = wb.createFont();
        headerFont.setBold(true);
        headerFont.setFontHeightInPoints((short) 11);
        headerStyle.setFont(headerFont);
        headerStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        headerStyle.setAlignment(HorizontalAlignment.CENTER);
        headerStyle.setVerticalAlignment(VerticalAlignment.CENTER);
        setThinBorder(headerStyle);

        // 数据行居中样式
        CellStyle centerStyle = wb.createCellStyle();
        centerStyle.setAlignment(HorizontalAlignment.CENTER);
        centerStyle.setVerticalAlignment(VerticalAlignment.CENTER);
        setThinBorder(centerStyle);

        // 数据行左对齐样式
        CellStyle leftStyle = wb.createCellStyle();
        leftStyle.setAlignment(HorizontalAlignment.LEFT);
        leftStyle.setVerticalAlignment(VerticalAlignment.CENTER);
        setThinBorder(leftStyle);

        // ---------- 表头 ----------
        String[] headers = {"设备类别", "参数名称", "参数分组", "参数类型", "单位", "是否关键", "设计值", "报警上限", "报警下限", "排序号", "备注"};
        Row headerRow = sheet.createRow(0);
        headerRow.setHeightInPoints(26);
        for (int i = 0; i < headers.length; i++) {
            Cell cell = headerRow.createCell(i);
            cell.setCellValue(headers[i]);
            cell.setCellStyle(headerStyle);
        }

        // ---------- 示例数据 ----------
        String[][] examples = {
            {"电机", "额定功率",   "电气参数", "number",  "kW",    "是", "75",   "80",   "70",   "1", "搅拌电机主参数"},
            {"电机", "额定电压",   "电气参数", "number",  "V",     "是", "380",  "420",  "360",  "2", ""},
            {"电机", "绝缘等级",   "电气参数", "enum",    "",      "否", "F级",   "",     "",     "3", "F/H可选"},
            {"风机", "风量",       "机械参数", "number",  "m³/h",  "是", "50000","55000","45000","1", "设计工况"},
            {"风机", "全压",       "机械参数", "number",  "Pa",    "是", "3500", "3850", "3150", "2", ""},
            {"风机", "转速",       "机械参数", "number",  "r/min", "是", "1450", "1500", "1400", "3", "变频调节"},
            {"泵类", "流量",       "工艺参数", "number",  "m³/h",  "是", "200",  "220",  "180",  "1", "额定工况"},
            {"泵类", "扬程",       "工艺参数", "number",  "m",     "是", "50",   "55",   "45",   "2", ""},
            {"破碎设备","破碎能力", "工艺参数", "number",  "t/h",   "是", "100",  "110",  "90",   "1", ""},
            {"输送设备","输送量",  "工艺参数", "number",  "t/h",   "是", "300",  "330",  "270",  "1", "设计能力"},
        };
        for (int r = 0; r < examples.length; r++) {
            Row row = sheet.createRow(r + 1);
            row.setHeightInPoints(18);
            for (int c = 0; c < examples[r].length; c++) {
                Cell cell = row.createCell(c);
                cell.setCellValue(examples[r][c]);
                // 备注列左对齐，其他列居中
                cell.setCellStyle(c == headers.length - 1 ? leftStyle : centerStyle);
            }
        }

        // ---------- 列宽（约为字符宽度 × 256） ----------
        int[] colWidths = {4200, 4800, 4000, 3400, 2800, 3200, 3800, 3800, 3800, 2800, 5600};
        for (int i = 0; i < colWidths.length; i++) {
            sheet.setColumnWidth(i, colWidths[i]);
        }

        // ---------- 下拉验证（数据区覆盖第2行到第500行） ----------
        int dataFirstRow = 1, dataLastRow = 500;
        DataValidationHelper dvHelper = sheet.getDataValidationHelper();

        addDropdown(sheet, dvHelper, 0, "'_dropdowns'!$A$" + catStart  + ":$A$" + catEnd,  dataFirstRow, dataLastRow);
        addDropdown(sheet, dvHelper, 1, "'_dropdowns'!$A$" + nameStart + ":$A$" + nameEnd, dataFirstRow, dataLastRow);
        addDropdown(sheet, dvHelper, 2, "'_dropdowns'!$A$" + grpStart  + ":$A$" + grpEnd,  dataFirstRow, dataLastRow);
        addDropdown(sheet, dvHelper, 3, "'_dropdowns'!$A$" + typeStart + ":$A$" + typeEnd, dataFirstRow, dataLastRow);

        // ---------- 冻结表头 ----------
        sheet.createFreezePane(0, 1);

        // ---------- 输出 ----------
        response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        response.setHeader("Content-Disposition",
                "attachment; filename=" + URLEncoder.encode("参数模板导入模板.xlsx", StandardCharsets.UTF_8));
        wb.write(response.getOutputStream());
        wb.close();
    }

    /** 给单元格样式设四边细边框 */
    private void setThinBorder(CellStyle style) {
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
    }

    /** 为指定列添加下拉验证（公式列表约束，数据来自隐藏Sheet） */
    private void addDropdown(Sheet sheet, DataValidationHelper dvHelper,
                              int colIndex, String formulaRef, int firstRow, int lastRow) {
        DataValidationConstraint constraint = dvHelper.createFormulaListConstraint(formulaRef);
        CellRangeAddressList range = new CellRangeAddressList(firstRow, lastRow, colIndex, colIndex);
        DataValidation validation = dvHelper.createValidation(constraint, range);
        validation.setShowErrorBox(true);
        validation.createErrorBox("输入错误", "请从下拉列表中选择有效值");
        validation.setEmptyCellAllowed(true);
        sheet.addValidationData(validation);
    }

    /**
     * 从Excel批量导入参数模板
     */
    @Transactional
    public Map<String, Object> importFromExcel(MultipartFile file) {
        int success = 0;
        int fail = 0;
        List<String> failMessages = new ArrayList<>();
        try (InputStream is = file.getInputStream(); Workbook wb = new XSSFWorkbook(is)) {
            Sheet sheet = wb.getSheetAt(0);
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;
                try {
                    String category = getCellString(row.getCell(0));
                    String paramKey = getCellString(row.getCell(1));
                    if (!StringUtils.hasText(category) || !StringUtils.hasText(paramKey)) {
                        fail++;
                        failMessages.add("第" + (i + 1) + "行：设备类别和参数名称不能为空");
                        continue;
                    }
                    EquipmentParamTemplate t = new EquipmentParamTemplate();
                    t.setCategory(category.trim());
                    // 标准类型编码默认用 category（自动创建依赖此字段）
                    t.setStandardCategoryCode(getCellString(row.getCell(11)).isBlank() ? category.trim() : getCellString(row.getCell(11)).trim());
                    t.setParamKey(paramKey.trim());
                    t.setParamGroup(getCellString(row.getCell(2)));
                    t.setParamType(getCellString(row.getCell(3)));
                    t.setUnit(getCellString(row.getCell(4)));
                    t.setIsCritical("1".equals(getCellString(row.getCell(5))) || "是".equals(getCellString(row.getCell(5))));
                    t.setDesignValue(getCellString(row.getCell(6)));
                    String upper = getCellString(row.getCell(7));
                    t.setUpperLimit(StringUtils.hasText(upper) ? new BigDecimal(upper.trim()) : null);
                    String lower = getCellString(row.getCell(8));
                    t.setLowerLimit(StringUtils.hasText(lower) ? new BigDecimal(lower.trim()) : null);
                    String sort = getCellString(row.getCell(9));
                    t.setSortOrder(StringUtils.hasText(sort) ? Integer.valueOf(sort.trim()) : 0);
                    t.setRemark(getCellString(row.getCell(10)));
                    t.setEnabled(true);
                    create(t);
                    success++;
                } catch (Exception e) {
                    fail++;
                    failMessages.add("第" + (i + 1) + "行：" + e.getMessage());
                }
            }
        } catch (IOException e) {
            throw new RuntimeException("Excel解析失败：" + e.getMessage());
        }
        return Map.of("success", success, "fail", fail, "messages", failMessages);
    }

    private String getCellString(Cell cell) {
        if (cell == null) return "";
        return switch (cell.getCellType()) {
            case STRING -> cell.getStringCellValue().trim();
            case NUMERIC -> {
                if (DateUtil.isCellDateFormatted(cell)) {
                    yield cell.getDateCellValue().toString();
                }
                double d = cell.getNumericCellValue();
                if (d == Math.floor(d)) {
                    yield String.valueOf((long) d);
                }
                yield String.valueOf(d);
            }
            case BOOLEAN -> String.valueOf(cell.getBooleanCellValue());
            case FORMULA -> cell.getCellFormula();
            default -> "";
        };
    }

    /**
     * 根据标准类型编码解析参数模板。
     * 匹配逻辑：
     * 1. 按 template 表的 standard_category_code 字段精确匹配
     * 2. 无结果 → 回退到 category 字段匹配（调用 getByCategory）
     * 3. 仍无结果 → 返回空列表
     *
     * @param standardCode 标准类型编码
     * @param category     设备原始类别（用于兜底匹配）
     * @return 匹配到的参数模板实体列表
     */
    public List<EquipmentParamTemplate> resolveTemplateByStandardCode(String standardCode, String category) {
        // 第一层：按 standard_category_code 精确匹配
        if (org.springframework.util.StringUtils.hasText(standardCode)) {
            LambdaQueryWrapper<EquipmentParamTemplate> standardWrapper = new LambdaQueryWrapper<>();
            standardWrapper.eq(EquipmentParamTemplate::getStandardCategoryCode, standardCode)
                           .eq(EquipmentParamTemplate::getEnabled, true)
                           .orderByAsc(EquipmentParamTemplate::getSortOrder)
                           .orderByAsc(EquipmentParamTemplate::getId);
            List<EquipmentParamTemplate> list = templateMapper.selectList(standardWrapper);
            if (!list.isEmpty()) {
                return list;
            }
        }

        // 第二层：回退到 category 字段匹配（复用已有 getByCategory 的查询逻辑）
        if (org.springframework.util.StringUtils.hasText(category)) {
            LambdaQueryWrapper<EquipmentParamTemplate> fallbackWrapper = new LambdaQueryWrapper<>();
            fallbackWrapper.eq(EquipmentParamTemplate::getCategory, category)
                           .eq(EquipmentParamTemplate::getEnabled, true)
                           .orderByAsc(EquipmentParamTemplate::getSortOrder)
                           .orderByAsc(EquipmentParamTemplate::getId);
            List<EquipmentParamTemplate> list = templateMapper.selectList(fallbackWrapper);

            // 精确匹配无结果，且传入的是路径格式，则取最后一级再匹配
            if (list.isEmpty() && category.contains("/")) {
                String lastSegment = category.substring(category.lastIndexOf("/") + 1);
                if (!lastSegment.isEmpty() && !lastSegment.equals(category)) {
                    LambdaQueryWrapper<EquipmentParamTemplate> lastWrapper = new LambdaQueryWrapper<>();
                    lastWrapper.eq(EquipmentParamTemplate::getCategory, lastSegment)
                               .eq(EquipmentParamTemplate::getEnabled, true)
                               .orderByAsc(EquipmentParamTemplate::getSortOrder)
                               .orderByAsc(EquipmentParamTemplate::getId);
                    list = templateMapper.selectList(lastWrapper);
                }
            }

            if (!list.isEmpty()) {
                return list;
            }
        }

        return new ArrayList<>();
    }

    private EquipmentParamTemplateDTO convertToDto(EquipmentParamTemplate t) {
        EquipmentParamTemplateDTO dto = new EquipmentParamTemplateDTO();
        dto.setId(t.getId());
        dto.setCategory(t.getCategory());
        dto.setStandardCategoryCode(t.getStandardCategoryCode());
        dto.setEnumFieldCode(t.getEnumFieldCode());
        dto.setParamKey(t.getParamKey());
        dto.setParamType(t.getParamType());
        dto.setUnit(t.getUnit());
        dto.setIsCritical(t.getIsCritical());
        dto.setDesignValue(t.getDesignValue());
        dto.setUpperLimit(t.getUpperLimit());
        dto.setLowerLimit(t.getLowerLimit());
        dto.setParamGroup(t.getParamGroup());
        dto.setSortOrder(t.getSortOrder());
        dto.setRemark(t.getRemark());
        dto.setEnabled(t.getEnabled());
        dto.setCreatedAt(t.getCreatedAt());
        dto.setUpdatedAt(t.getUpdatedAt());
        return dto;
    }

    /** 按分组批量删除参数模板 */
    public int deleteByGroup(String standardCategoryCode, String paramGroup) {
        LambdaQueryWrapper<EquipmentParamTemplate> wrapper = new LambdaQueryWrapper<>();
        if ("__null__".equals(standardCategoryCode)) {
            wrapper.isNull(EquipmentParamTemplate::getStandardCategoryCode);
        } else if (standardCategoryCode != null && !standardCategoryCode.isBlank()) {
            wrapper.eq(EquipmentParamTemplate::getStandardCategoryCode, standardCategoryCode);
        }
        if (paramGroup != null && !paramGroup.isBlank()) {
            wrapper.eq(EquipmentParamTemplate::getParamGroup, paramGroup);
        }
        List<EquipmentParamTemplate> list = templateMapper.selectList(wrapper);
        int count = list.size();
        for (EquipmentParamTemplate t : list) {
            templateMapper.deleteById(t.getId());
        }
        return count;
    }

    /** 自动创建缺失的标准类型 */
    private void autoCreateStandardCategory(String code) {
        if (code == null || code.isBlank()) return;
        // 检查是否已存在
        if (deviceCategoryMapper.selectOne(
                new LambdaQueryWrapper<DeviceCategory>().eq(DeviceCategory::getCode, code)) != null) {
            return;
        }
        // 处理路径格式：如 "旋转电机/交流电机"
        String[] parts = code.split("/");
        Long parentId = null;
        for (String part : parts) {
            DeviceCategory existing = deviceCategoryMapper.selectOne(
                new LambdaQueryWrapper<DeviceCategory>()
                    .eq(DeviceCategory::getCode, part)
                    .eq(parentId == null, DeviceCategory::getParentId, parentId));
            if (existing != null) {
                parentId = existing.getId();
            } else {
                DeviceCategory dc = new DeviceCategory();
                dc.setCode(part);
                dc.setName(part);
                dc.setParentId(parentId);
                dc.setSortOrder(0);
                deviceCategoryMapper.insert(dc);
                parentId = dc.getId();
            }
        }
    }

    /** 自动创建缺失的参数分组字段选项 */
    private void autoCreateParamGroup(String group) {
        if (group == null || group.isBlank()) return;
        try {
            com.device.entity.FieldOption opt = new com.device.entity.FieldOption();
            opt.setFieldCode("param_template.group");
            opt.setLabel(group);
            opt.setValue(group);
            opt.setSortOrder(99);
            opt.setEnabled(true);
            fieldOptionService.addOption(opt);
        } catch (Exception ignored) {
            // 已存在则忽略
        }
    }
}
