package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.dto.*;
import com.device.entity.Equipment;
import com.device.entity.EquipmentParam;
import com.device.entity.GenericEquipment;
import com.device.entity.Supplier;
import com.device.mapper.*;
import com.device.util.FuzzyMatcher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class GenericEquipmentService extends ServiceImpl<GenericEquipmentMapper, GenericEquipment> {

    private final EquipmentParamMapper paramMapper;
    private final SupplierMapper supplierMapper;
    private final GenericEquipmentMapper genericEquipmentMapper;
    private final EquipmentReferenceMapper equipmentReferenceMapper;
    private final EquipmentMapper equipmentMapper;
    private final EquipmentParamHistoryService paramHistoryService;

    /** 类别缩写映射 */
    private static final Map<String, String> CATEGORY_ABBR_MAP = new LinkedHashMap<>();
    static {
        CATEGORY_ABBR_MAP.put("轴承", "BRG");
        CATEGORY_ABBR_MAP.put("电动机", "MOT");
        CATEGORY_ABBR_MAP.put("减速机", "RED");
        CATEGORY_ABBR_MAP.put("衬板", "LIN");
        CATEGORY_ABBR_MAP.put("密封件", "SEAL");
        CATEGORY_ABBR_MAP.put("风机", "FAN");
        CATEGORY_ABBR_MAP.put("泵", "PUMP");
        CATEGORY_ABBR_MAP.put("阀门", "VALVE");
    }

    /** Excel 导出列头 */
    private static final String[] EXPORT_HEADERS = {
        "编码", "名称", "类别", "型号", "规格", "件型", "ABC分类", "默认单位", "描述", "状态"
    };

    /** Excel 列宽 */
    private static final int[] EXPORT_COL_WIDTHS = { 20, 30, 15, 20, 25, 12, 12, 12, 40, 10 };

    // =====================================================
    // 分页查询
    // =====================================================

    /**
     * 分页查询通用设备列表
     */
    public IPage<GenericEquipmentDTO> pageList(GenericEquipmentPageQuery query) {
        LambdaQueryWrapper<GenericEquipment> wrapper = new LambdaQueryWrapper<>();
        wrapper.like(StringUtils.hasText(query.getCategory()), GenericEquipment::getCategory, query.getCategory());
        if (StringUtils.hasText(query.getKeyword())) {
            wrapper.and(w -> w
                    .like(GenericEquipment::getName, query.getKeyword())
                    .or().like(GenericEquipment::getModel, query.getKeyword()));
        }
        wrapper.eq(StringUtils.hasText(query.getStatus()), GenericEquipment::getStatus, query.getStatus());
        wrapper.orderByAsc(GenericEquipment::getCode);

        Page<GenericEquipment> pg = baseMapper.selectPage(
                new Page<>(query.getPage(), query.getPageSize()), wrapper);

        // 批量查厂家名称
        Map<Long, String> supplierMap = getSupplierMap();

        // 批量统计子设备数量
        List<Long> ids = pg.getRecords().stream().map(GenericEquipment::getId).collect(Collectors.toList());
        Map<Long, Long> childCountMap = new HashMap<>();
        if (!ids.isEmpty()) {
            baseMapper.selectList(new LambdaQueryWrapper<GenericEquipment>()
                    .in(GenericEquipment::getParentId, ids))
                    .forEach(e -> childCountMap.merge(e.getParentId(), 1L, Long::sum));
        }

        // 批量统计引用数量
        Map<Long, Integer> refCountMap = getReferenceCountMap(ids);

        List<GenericEquipmentDTO> dtoList = pg.getRecords().stream().map(e -> {
            GenericEquipmentDTO dto = new GenericEquipmentDTO();
            copyProperties(e, dto);
            dto.setManufacturerName(supplierMap.get(e.getManufacturerId()));
            dto.setChildCount(childCountMap.getOrDefault(e.getId(), 0L).intValue());
            dto.setReferenceCount(refCountMap.getOrDefault(e.getId(), 0));
            return dto;
        }).collect(Collectors.toList());

        IPage<GenericEquipmentDTO> result = new Page<>();
        ((Page<GenericEquipmentDTO>) result).setRecords(dtoList);
        result.setTotal(pg.getTotal());
        result.setCurrent(pg.getCurrent());
        result.setSize(pg.getSize());
        return result;
    }

    /**
     * 获取通用设备详情
     */
    public GenericEquipmentDTO getDetail(Long id) {
        GenericEquipment entity = getById(id);
        if (entity == null) return null;

        GenericEquipmentDTO dto = new GenericEquipmentDTO();
        copyProperties(entity, dto);

        // 加载技术参数
        List<EquipmentParam> params = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getOwnerType, "generic_equipment")
                        .eq(EquipmentParam::getOwnerId, id)
                        .orderByAsc(EquipmentParam::getSortOrder));
        dto.setParams(params);

        // 制造商名称
        if (entity.getManufacturerId() != null) {
            Supplier supplier = supplierMapper.selectById(entity.getManufacturerId());
            if (supplier != null) dto.setManufacturerName(supplier.getName());
        }

        // 子设备数量
        Long childCount = baseMapper.selectCount(new LambdaQueryWrapper<GenericEquipment>()
                .eq(GenericEquipment::getParentId, id));
        dto.setChildCount(childCount.intValue());

        // 引用数量
        dto.setReferenceCount(getReferenceCount(id));

        // 被引用的产线设备列表
        List<GenericEquipmentDTO.ReferencedEquipment> referencedEquipments =
                loadReferencedEquipments(id);
        dto.setReferencedEquipments(referencedEquipments);

        return dto;
    }

    /**
     * 保存通用设备（含参数）
     */
    @Transactional
    public void saveWithParams(GenericEquipmentDTO dto) {
        // 转为 Entity
        GenericEquipment entity = new GenericEquipment();
        copyProperties(dto, entity);

        // 新增时自动生成编码
        if (dto.getId() == null && !StringUtils.hasText(entity.getCode())) {
            entity.setCode(generateCode(entity.getCategory()));
        }

        boolean isUpdate = dto.getId() != null;

        if (!isUpdate) {
            save(entity);
            dto.setId(entity.getId());
        } else {
            // 更新前记录参数历史快照
            List<EquipmentParam> oldParams = paramMapper.selectList(
                    new LambdaQueryWrapper<EquipmentParam>()
                            .eq(EquipmentParam::getOwnerType, "generic_equipment")
                            .eq(EquipmentParam::getOwnerId, dto.getId()));
            if (!oldParams.isEmpty()) {
                paramHistoryService.saveHistory("generic_equipment", dto.getId(), oldParams);
            }

            entity.setId(dto.getId());
            updateById(entity);
        }

        // 处理参数：先删后插
        paramMapper.delete(new LambdaQueryWrapper<EquipmentParam>()
                .eq(EquipmentParam::getOwnerType, "generic_equipment")
                .eq(EquipmentParam::getOwnerId, dto.getId()));

        if (dto.getParams() != null) {
            for (int i = 0; i < dto.getParams().size(); i++) {
                EquipmentParam p = dto.getParams().get(i);
                p.setId(null);
                p.setEquipmentId(null);
                p.setOwnerType("generic_equipment");
                p.setOwnerId(dto.getId());
                p.setSortOrder(i + 1);
                if (p.getIsInherited() == null) {
                    p.setIsInherited(0);
                }
                paramMapper.insert(p);
            }
        }
    }

    /**
     * 删除通用设备（校验引用关系）
     */
    @Transactional
    public void deleteWithCheck(Long id) {
        int refCount = getReferenceCount(id);
        if (refCount > 0) {
            throw new ReferenceExistsException(refCount);
        }

        // 级联删除参数
        paramMapper.delete(new LambdaQueryWrapper<EquipmentParam>()
                .eq(EquipmentParam::getOwnerType, "generic_equipment")
                .eq(EquipmentParam::getOwnerId, id));

        // 删除记录
        removeById(id);
    }

    /**
     * 获取通用设备层级树
     */
    public List<GenericEquipmentDTO> getTree() {
        List<GenericEquipment> allList = list(new LambdaQueryWrapper<GenericEquipment>()
                .orderByAsc(GenericEquipment::getCode));

        Map<Long, GenericEquipmentDTO> nodeMap = new LinkedHashMap<>();
        for (GenericEquipment e : allList) {
            GenericEquipmentDTO dto = new GenericEquipmentDTO();
            copyProperties(e, dto);
            dto.setChildren(new ArrayList<>());
            nodeMap.put(e.getId(), dto);
        }

        List<GenericEquipmentDTO> roots = new ArrayList<>();
        for (GenericEquipmentDTO node : nodeMap.values()) {
            if (node.getParentId() == null) {
                roots.add(node);
            } else {
                GenericEquipmentDTO parent = nodeMap.get(node.getParentId());
                if (parent != null && parent.getChildren() != null) {
                    parent.getChildren().add(node);
                } else {
                    roots.add(node);
                }
            }
        }

        cleanEmptyChildren(roots);
        return roots;
    }

    // =====================================================
    // Excel 导出
    // =====================================================

    /**
     * 导出所有通用设备到 Excel。
     * 使用 Apache POI 生成 xlsx 文件。
     *
     * @return Excel 文件的字节数组
     */
    public byte[] exportExcel() throws IOException {
        List<GenericEquipment> list = baseMapper.selectList(
                new LambdaQueryWrapper<GenericEquipment>().orderByAsc(GenericEquipment::getCode));

        try (Workbook workbook = new XSSFWorkbook()) {
            Sheet sheet = workbook.createSheet("通用设备");

            // 表头样式
            CellStyle headerStyle = workbook.createCellStyle();
            Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerFont.setFontHeightInPoints((short) 11);
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setBorderBottom(BorderStyle.THIN);
            headerStyle.setBorderTop(BorderStyle.THIN);
            headerStyle.setBorderLeft(BorderStyle.THIN);
            headerStyle.setBorderRight(BorderStyle.THIN);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);

            // 数据样式
            CellStyle dataStyle = workbook.createCellStyle();
            dataStyle.setBorderBottom(BorderStyle.THIN);
            dataStyle.setBorderTop(BorderStyle.THIN);
            dataStyle.setBorderLeft(BorderStyle.THIN);
            dataStyle.setBorderRight(BorderStyle.THIN);

            // 写入表头
            Row headerRow = sheet.createRow(0);
            for (int i = 0; i < EXPORT_HEADERS.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(EXPORT_HEADERS[i]);
                cell.setCellStyle(headerStyle);
                sheet.setColumnWidth(i, EXPORT_COL_WIDTHS[i] * 256);
            }

            // 写入数据行
            int rowIdx = 1;
            for (GenericEquipment e : list) {
                Row row = sheet.createRow(rowIdx++);
                int col = 0;
                createCell(row, col++, nvl(e.getCode()), dataStyle);
                createCell(row, col++, nvl(e.getName()), dataStyle);
                createCell(row, col++, nvl(e.getCategory()), dataStyle);
                createCell(row, col++, nvl(e.getModel()), dataStyle);
                createCell(row, col++, nvl(e.getSpec()), dataStyle);
                createCell(row, col++, nvl(e.getPartType()), dataStyle);
                createCell(row, col++, nvl(e.getAbcClass()), dataStyle);
                createCell(row, col++, nvl(e.getQuantityUnit()), dataStyle);
                createCell(row, col++, nvl(e.getDescription()), dataStyle);
                createCell(row, col++, "archived".equals(e.getStatus()) ? "已归档" : "在用", dataStyle);
            }

            // 冻结首行
            sheet.createFreezePane(0, 1);

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            workbook.write(bos);
            return bos.toByteArray();
        }
    }

    /**
     * 生成空的导入模板 Excel 文件。
     *
     * @return 模板 Excel 文件字节数组
     */
    public byte[] exportTemplate() throws IOException {
        try (Workbook workbook = new XSSFWorkbook()) {
            Sheet sheet = workbook.createSheet("通用设备导入模板");

            // 表头样式
            CellStyle headerStyle = workbook.createCellStyle();
            Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(IndexedColors.LIGHT_BLUE.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setBorderBottom(BorderStyle.THIN);
            headerStyle.setBorderTop(BorderStyle.THIN);
            headerStyle.setBorderLeft(BorderStyle.THIN);
            headerStyle.setBorderRight(BorderStyle.THIN);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);

            // 必填标记样式
            CellStyle requiredStyle = workbook.createCellStyle();
            requiredStyle.cloneStyleFrom(headerStyle);
            Font reqFont = workbook.createFont();
            reqFont.setBold(true);
            reqFont.setColor(IndexedColors.RED.getIndex());
            requiredStyle.setFont(reqFont);

            // 写入表头（标注必填）
            String[] templateHeaders = {"编码*", "名称*", "类别*", "型号", "规格", "件型", "ABC分类", "默认单位", "描述", "状态"};
            Row headerRow = sheet.createRow(0);
            for (int i = 0; i < templateHeaders.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(templateHeaders[i]);
                cell.setCellStyle(i < 3 ? requiredStyle : headerStyle);
                sheet.setColumnWidth(i, EXPORT_COL_WIDTHS[i] * 256);
            }

            // 添加示例数据行
            Row exampleRow = sheet.createRow(1);
            exampleRow.createCell(0).setCellValue("GE-BRG-00001");
            exampleRow.createCell(1).setCellValue("SKF 22220EK 调心滚子轴承");
            exampleRow.createCell(2).setCellValue("轴承");
            exampleRow.createCell(3).setCellValue("22220EK");
            exampleRow.createCell(4).setCellValue("Φ100×Φ180×46");
            exampleRow.createCell(5).setCellValue("标准件");
            exampleRow.createCell(6).setCellValue("B");
            exampleRow.createCell(7).setCellValue("套");
            exampleRow.createCell(8).setCellValue("SKF进口轴承");
            exampleRow.createCell(9).setCellValue("在用");

            // 添加说明行
            Row noteRow = sheet.createRow(3);
            Cell noteCell = noteRow.createCell(0);
            noteCell.setCellValue("说明：带*列为必填项。编码留空将自动生成。状态填写「在用」或「已归档」。示例行供参考，导入时可删除。");

            sheet.createFreezePane(0, 1);

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            workbook.write(bos);
            return bos.toByteArray();
        }
    }

    /**
     * 预览导入：解析 Excel 文件并返回预览数据（含校验结果）。
     *
     * @param file 上传的 Excel 文件
     * @return 导入预览结果
     */
    public ImportPreviewResult previewImport(MultipartFile file) throws IOException {
        ImportPreviewResult result = new ImportPreviewResult();
        List<ImportRowData> rows = new ArrayList<>();

        try (InputStream is = file.getInputStream();
             Workbook workbook = new XSSFWorkbook(is)) {

            Sheet sheet = workbook.getSheetAt(0);
            int totalRows = 0;
            int validRows = 0;
            int errorRows = 0;

            // 跳过表头（第0行），从第1行开始读取
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;

                // 跳过完全空行
                if (isRowEmpty(row)) continue;

                totalRows++;

                ImportRowData rowData = new ImportRowData();
                rowData.setRowNum(i + 1); // Excel 行号（1-based）

                String code = getCellString(row, 0);
                String name = getCellString(row, 1);
                String category = getCellString(row, 2);
                String model = getCellString(row, 3);
                String spec = getCellString(row, 4);
                String partType = getCellString(row, 5);
                String abcClass = getCellString(row, 6);
                String quantityUnit = getCellString(row, 7);
                String description = getCellString(row, 8);
                String status = getCellString(row, 9);

                rowData.setCode(code);
                rowData.setName(name);
                rowData.setCategory(category);
                rowData.setModel(model);
                rowData.setSpec(spec);
                rowData.setPartType(partType);
                rowData.setAbcClass(abcClass);
                rowData.setQuantityUnit(quantityUnit);
                rowData.setDescription(description);
                rowData.setStatus(status);

                // 校验
                List<String> errors = new ArrayList<>();
                if (!StringUtils.hasText(name)) {
                    errors.add("名称为必填项");
                }
                if (!StringUtils.hasText(category)) {
                    errors.add("类别为必填项");
                }
                // 状态标准化
                if (StringUtils.hasText(status)) {
                    if ("已归档".equals(status)) {
                        rowData.setStatus("archived");
                    } else if ("在用".equals(status)) {
                        rowData.setStatus("active");
                    } else if (!"active".equals(status) && !"archived".equals(status)) {
                        errors.add("状态只能为「在用」或「已归档」");
                    }
                } else {
                    rowData.setStatus("active"); // 默认在用
                }

                if (errors.isEmpty()) {
                    rowData.setValid(true);
                    validRows++;
                } else {
                    rowData.setValid(false);
                    rowData.setErrors(errors);
                    errorRows++;
                }

                rows.add(rowData);
            }

            result.setTotalRows(totalRows);
            result.setValidRows(validRows);
            result.setErrorRows(errorRows);
            result.setRows(rows);
        }

        return result;
    }

    /**
     * 确认导入：将预览通过的数据批量写入数据库。
     *
     * @param rows 已校验通过的导入行数据
     * @return 成功导入数量
     */
    @Transactional
    public int executeImport(List<ImportRowData> rows) {
        int imported = 0;
        for (ImportRowData row : rows) {
            if (!row.isValid()) continue;

            GenericEquipment entity = new GenericEquipment();
            // 编码：有则使用，无则自动生成
            if (StringUtils.hasText(row.getCode())) {
                // 检查编码是否已存在
                Long count = baseMapper.selectCount(
                        new LambdaQueryWrapper<GenericEquipment>()
                                .eq(GenericEquipment::getCode, row.getCode()));
                if (count > 0) {
                    log.warn("编码 {} 已存在，跳过导入", row.getCode());
                    continue;
                }
                entity.setCode(row.getCode());
            } else {
                entity.setCode(generateCode(row.getCategory()));
            }

            entity.setName(row.getName());
            entity.setCategory(row.getCategory());
            entity.setModel(row.getModel());
            entity.setSpec(row.getSpec());
            entity.setPartType(row.getPartType());
            entity.setAbcClass(row.getAbcClass());
            entity.setQuantityUnit(row.getQuantityUnit());
            entity.setDescription(row.getDescription());
            entity.setStatus(row.getStatus() != null ? row.getStatus() : "active");

            save(entity);
            imported++;
        }
        return imported;
    }

    // =====================================================
    // 智能推荐
    // =====================================================

    /**
     * 按类别推荐最常被引用的通用设备 Top N。
     * 排序依据：equipment_reference 表中的引用次数。
     *
     * @param category 设备类别
     * @param limit    返回数量上限（默认5）
     * @return 推荐设备列表
     */
    public List<GenericEquipmentDTO> recommendByCategory(String category, int limit) {
        if (limit <= 0) limit = 5;
        if (limit > 20) limit = 20;

        List<Map<String, Object>> rows = genericEquipmentMapper.selectTopByCategory(category, limit);
        return rows.stream().map(row -> {
            GenericEquipmentDTO dto = new GenericEquipmentDTO();
            dto.setId(toLong(row.get("id")));
            dto.setCode((String) row.get("code"));
            dto.setName((String) row.get("name"));
            dto.setCategory((String) row.get("category"));
            dto.setModel((String) row.get("model"));
            dto.setSpec((String) row.get("spec"));
            dto.setPartType((String) row.get("part_type"));
            dto.setAbcClass((String) row.get("abc_class"));
            dto.setReferenceCount(toInt(row.get("ref_count")));
            return dto;
        }).collect(Collectors.toList());
    }

    // =====================================================
    // 冗余检测
    // =====================================================

    /**
     * 检测名称/型号/规格相似的重复/冗余记录。
     * 使用 FuzzyMatcher 计算组合相似度。
     *
     * @param threshold 相似度阈值（0.0 - 1.0），默认 0.8
     * @return 相似设备对列表
     */
    public List<DuplicatePair> detectDuplicates(double threshold) {
        if (threshold <= 0) threshold = 0.8;
        if (threshold > 1.0) threshold = 1.0;

        List<GenericEquipment> all = genericEquipmentMapper.selectAllActive();
        if (all.size() < 2) return Collections.emptyList();

        List<DuplicatePair> result = new ArrayList<>();
        int n = all.size();

        for (int i = 0; i < n; i++) {
            for (int j = i + 1; j < n; j++) {
                GenericEquipment a = all.get(i);
                GenericEquipment b = all.get(j);

                // 计算组合相似度：名称权重0.5，型号权重0.3，规格权重0.2
                double nameSim = similarity(nvl(a.getName()), nvl(b.getName()));
                double modelSim = similarity(nvl(a.getModel()), nvl(b.getModel()));
                double specSim = similarity(nvl(a.getSpec()), nvl(b.getSpec()));

                // 如果型号或规格都为空，降低权重
                double modelWeight = (StringUtils.hasText(a.getModel()) || StringUtils.hasText(b.getModel())) ? 0.3 : 0;
                double specWeight = (StringUtils.hasText(a.getSpec()) || StringUtils.hasText(b.getSpec())) ? 0.2 : 0;
                double nameWeight = 1.0 - modelWeight - specWeight;

                double combinedSim = nameSim * nameWeight + modelSim * modelWeight + specSim * specWeight;

                if (combinedSim >= threshold) {
                    DuplicatePair pair = new DuplicatePair();
                    pair.setEquipmentA(toSummary(a));
                    pair.setEquipmentB(toSummary(b));
                    pair.setSimilarity(Math.round(combinedSim * 100.0) / 100.0);
                    pair.setReason(buildReason(nameSim, modelSim, specSim));
                    result.add(pair);
                }
            }
        }

        // 按相似度降序排列
        result.sort((a, b) -> Double.compare(b.getSimilarity(), a.getSimilarity()));

        // 限制返回数量
        if (result.size() > 50) {
            return result.subList(0, 50);
        }
        return result;
    }

    // =====================================================
    // 参数同步
    // =====================================================

    /**
     * 参数同步预览
     */
    public List<SyncPreviewItem> syncPreview(Long genericId) {
        List<EquipmentParam> genericParams = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getOwnerType, "generic_equipment")
                        .eq(EquipmentParam::getOwnerId, genericId));

        Map<String, EquipmentParam> genericParamMap = genericParams.stream()
                .collect(Collectors.toMap(EquipmentParam::getParamKey, p -> p, (a, b) -> a));

        List<EquipmentParam> allInheritedParams = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getSourceGenericId, genericId));

        if (allInheritedParams.isEmpty()) {
            return Collections.emptyList();
        }

        Map<Long, List<EquipmentParam>> equipmentParamMap = allInheritedParams.stream()
                .collect(Collectors.groupingBy(EquipmentParam::getOwnerId));

        Set<Long> equipmentIds = equipmentParamMap.keySet();
        Map<Long, String> equipmentNameMap = new HashMap<>();
        if (!equipmentIds.isEmpty()) {
            List<Equipment> equipmentList = equipmentMapper.selectBatchIds(equipmentIds);
            for (Equipment e : equipmentList) {
                if (e != null) {
                    equipmentNameMap.put(e.getId(),
                            (e.getName() != null ? e.getName() : "")
                                    + (e.getCode() != null ? " (" + e.getCode() + ")" : ""));
                }
            }
        }

        List<SyncPreviewItem> result = new ArrayList<>();
        for (Map.Entry<Long, List<EquipmentParam>> entry : equipmentParamMap.entrySet()) {
            Long eqId = entry.getKey();
            String eqName = equipmentNameMap.getOrDefault(eqId, "设备#" + eqId);

            for (EquipmentParam ep : entry.getValue()) {
                SyncPreviewItem item = new SyncPreviewItem();
                item.setEquipmentId(eqId);
                item.setEquipmentName(eqName);
                item.setParamId(ep.getId());
                item.setParamKey(ep.getParamKey());
                item.setParamGroup(ep.getParamGroup());

                if (ep.getIsInherited() != null && ep.getIsInherited() == 0) {
                    item.setCurrentValue(null);
                    item.setInheritedValue(ep.getParamValue());
                    item.setIsDifferent(false);
                    item.setIsManuallyOverridden(true);
                } else {
                    EquipmentParam gp = genericParamMap.get(ep.getParamKey());
                    String genericValue = gp != null ? gp.getParamValue() : null;
                    item.setCurrentValue(genericValue);
                    item.setInheritedValue(ep.getParamValue());
                    item.setIsDifferent(!Objects.equals(genericValue, ep.getParamValue()));
                    item.setIsManuallyOverridden(false);
                }

                result.add(item);
            }
        }

        return result;
    }

    /**
     * 执行参数同步
     */
    @Transactional
    public SyncExecuteResult syncExecute(Long genericId, List<Long> equipmentIds) {
        List<EquipmentParam> genericParams = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getOwnerType, "generic_equipment")
                        .eq(EquipmentParam::getOwnerId, genericId));

        Map<String, String> genericValueMap = genericParams.stream()
                .collect(Collectors.toMap(EquipmentParam::getParamKey,
                        p -> p.getParamValue() != null ? p.getParamValue() : "",
                        (a, b) -> a));

        int totalUpdated = 0;
        int totalSkipped = 0;

        for (Long equipmentId : equipmentIds) {
            List<EquipmentParam> inheritedParams = paramMapper.selectList(
                    new LambdaQueryWrapper<EquipmentParam>()
                            .eq(EquipmentParam::getOwnerType, "equipment")
                            .eq(EquipmentParam::getOwnerId, equipmentId)
                            .eq(EquipmentParam::getSourceGenericId, genericId)
                            .eq(EquipmentParam::getIsInherited, 1));

            for (EquipmentParam ep : inheritedParams) {
                String genericValue = genericValueMap.get(ep.getParamKey());
                if (genericValue != null && !Objects.equals(genericValue, ep.getParamValue())) {
                    ep.setParamValue(genericValue);
                    EquipmentParam gp = genericParams.stream()
                            .filter(p -> Objects.equals(p.getParamKey(), ep.getParamKey()))
                            .findFirst().orElse(null);
                    if (gp != null) {
                        ep.setDesignValue(gp.getDesignValue());
                        ep.setUpperLimit(gp.getUpperLimit());
                        ep.setLowerLimit(gp.getLowerLimit());
                        ep.setUnit(gp.getUnit());
                        ep.setParamType(gp.getParamType());
                        ep.setIsCritical(gp.getIsCritical());
                    }
                    paramMapper.updateById(ep);
                    totalUpdated++;
                }
            }

            Long skipped = paramMapper.selectCount(
                    new LambdaQueryWrapper<EquipmentParam>()
                            .eq(EquipmentParam::getOwnerType, "equipment")
                            .eq(EquipmentParam::getOwnerId, equipmentId)
                            .eq(EquipmentParam::getSourceGenericId, genericId)
                            .eq(EquipmentParam::getIsInherited, 0));
            totalSkipped += (skipped != null ? skipped.intValue() : 0);
        }

        SyncExecuteResult result = new SyncExecuteResult();
        result.setTotalUpdated(totalUpdated);
        result.setTotalSkipped(totalSkipped);
        return result;
    }

    // =====================================================
    // 编码生成
    // =====================================================

    /**
     * 生成通用设备编码
     */
    public String generateCode(String category) {
        String abbr = "GEN";
        if (StringUtils.hasText(category)) {
            String matched = CATEGORY_ABBR_MAP.get(category);
            if (matched != null) {
                abbr = matched;
            } else {
                for (Map.Entry<String, String> entry : CATEGORY_ABBR_MAP.entrySet()) {
                    if (category.contains(entry.getKey())) {
                        abbr = entry.getValue();
                        break;
                    }
                }
            }
        }

        String prefix = "GE-" + abbr + "-";

        LambdaQueryWrapper<GenericEquipment> wrapper = new LambdaQueryWrapper<GenericEquipment>()
                .likeRight(GenericEquipment::getCode, prefix)
                .orderByDesc(GenericEquipment::getCode)
                .last("LIMIT 1");

        GenericEquipment last = baseMapper.selectOne(wrapper);
        int nextSeq = 1;
        if (last != null && last.getCode() != null && last.getCode().startsWith(prefix)) {
            try {
                String seqStr = last.getCode().substring(prefix.length());
                nextSeq = Integer.parseInt(seqStr) + 1;
            } catch (NumberFormatException e) {
                log.warn("解析通用设备编码序号失败: {}", last.getCode());
            }
        }

        return prefix + String.format("%05d", nextSeq);
    }

    // =====================================================
    // 私有辅助方法
    // =====================================================

    private void copyProperties(GenericEquipment src, GenericEquipmentDTO dst) {
        dst.setId(src.getId());
        dst.setCode(src.getCode());
        dst.setName(src.getName());
        dst.setCategory(src.getCategory());
        dst.setModel(src.getModel());
        dst.setSpec(src.getSpec());
        dst.setPartType(src.getPartType());
        dst.setAbcClass(src.getAbcClass());
        dst.setQuantityUnit(src.getQuantityUnit());
        dst.setManufacturerId(src.getManufacturerId());
        dst.setParentId(src.getParentId());
        dst.setPath(src.getPath());
        dst.setDescription(src.getDescription());
        dst.setImageUrl(src.getImageUrl());
        dst.setStatus(src.getStatus());
        dst.setCreatedAt(src.getCreatedAt());
        dst.setUpdatedAt(src.getUpdatedAt());
    }

    private void copyProperties(GenericEquipmentDTO src, GenericEquipment dst) {
        dst.setCode(src.getCode());
        dst.setName(src.getName());
        dst.setCategory(src.getCategory());
        dst.setModel(src.getModel());
        dst.setSpec(src.getSpec());
        dst.setPartType(src.getPartType());
        dst.setAbcClass(src.getAbcClass());
        dst.setQuantityUnit(src.getQuantityUnit());
        dst.setManufacturerId(src.getManufacturerId());
        dst.setParentId(src.getParentId());
        dst.setPath(src.getPath());
        dst.setDescription(src.getDescription());
        dst.setImageUrl(src.getImageUrl());
        dst.setStatus(src.getStatus());
    }

    private Map<Long, String> getSupplierMap() {
        return supplierMapper.selectList(null).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getName, (a, b) -> a));
    }

    private int getReferenceCount(Long genericEquipmentId) {
        try {
            return equipmentReferenceMapper.countByGenericEquipmentId(genericEquipmentId);
        } catch (Exception e) {
            log.warn("查询引用计数失败: {}", e.getMessage());
            return 0;
        }
    }

    private Map<Long, Integer> getReferenceCountMap(List<Long> ids) {
        Map<Long, Integer> map = new HashMap<>();
        if (ids.isEmpty()) return map;
        for (Long id : ids) {
            map.put(id, getReferenceCount(id));
        }
        return map;
    }

    private void cleanEmptyChildren(List<GenericEquipmentDTO> nodes) {
        for (GenericEquipmentDTO node : nodes) {
            if (node.getChildren() != null && node.getChildren().isEmpty()) {
                node.setChildren(null);
            } else if (node.getChildren() != null) {
                cleanEmptyChildren(node.getChildren());
            }
        }
    }

    private List<GenericEquipmentDTO.ReferencedEquipment> loadReferencedEquipments(Long genericId) {
        try {
            List<Map<String, Object>> rows = equipmentReferenceMapper.selectReferencedEquipments(genericId);
            if (rows == null || rows.isEmpty()) return null;

            return rows.stream().map(row -> {
                GenericEquipmentDTO.ReferencedEquipment ref = new GenericEquipmentDTO.ReferencedEquipment();
                ref.setEquipmentId(toLong(row.get("equipment_id")));
                ref.setEquipmentName((String) row.get("equipment_name"));
                ref.setEquipmentCode((String) row.get("equipment_code"));
                ref.setWorkshopName((String) row.get("workshop_name"));
                ref.setLocation((String) row.get("location"));
                return ref;
            }).collect(Collectors.toList());
        } catch (Exception e) {
            log.warn("加载引用设备列表失败: {}", e.getMessage());
            return null;
        }
    }

    // ==================== Excel 辅助方法 ====================

    private void createCell(Row row, int col, String value, CellStyle style) {
        Cell cell = row.createCell(col);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private String getCellString(Row row, int col) {
        Cell cell = row.getCell(col);
        if (cell == null) return "";
        switch (cell.getCellType()) {
            case STRING:
                return cell.getStringCellValue().trim();
            case NUMERIC:
                // 避免科学计数法
                double val = cell.getNumericCellValue();
                if (val == Math.floor(val) && !Double.isInfinite(val)) {
                    return String.valueOf((long) val);
                }
                return String.valueOf(val);
            case BOOLEAN:
                return String.valueOf(cell.getBooleanCellValue());
            case FORMULA:
                try {
                    return cell.getStringCellValue().trim();
                } catch (Exception e) {
                    return String.valueOf(cell.getNumericCellValue());
                }
            default:
                return "";
        }
    }

    private boolean isRowEmpty(Row row) {
        for (int i = 0; i < row.getLastCellNum(); i++) {
            Cell cell = row.getCell(i);
            if (cell != null && cell.getCellType() != CellType.BLANK
                    && StringUtils.hasText(getCellString(row, i))) {
                return false;
            }
        }
        return true;
    }

    // ==================== 冗余检测辅助方法 ====================

    private double similarity(String s1, String s2) {
        if (!StringUtils.hasText(s1) && !StringUtils.hasText(s2)) return 1.0;
        if (!StringUtils.hasText(s1) || !StringUtils.hasText(s2)) return 0.0;
        return FuzzyMatcher.similarity(s1.trim(), s2.trim());
    }

    private DuplicatePair.EquipmentSummary toSummary(GenericEquipment e) {
        DuplicatePair.EquipmentSummary s = new DuplicatePair.EquipmentSummary();
        s.setId(e.getId());
        s.setCode(e.getCode());
        s.setName(e.getName());
        s.setModel(e.getModel());
        s.setSpec(e.getSpec());
        s.setCategory(e.getCategory());
        return s;
    }

    private String buildReason(double nameSim, double modelSim, double specSim) {
        List<String> parts = new ArrayList<>();
        if (nameSim >= 0.8) parts.add("名称高度相似");
        if (modelSim >= 0.8) parts.add("型号高度相似");
        if (specSim >= 0.8) parts.add("规格高度相似");

        if (parts.isEmpty()) {
            if (nameSim >= 0.5) parts.add("名称较相似");
            if (modelSim >= 0.5) parts.add("型号较相似");
            if (specSim >= 0.5) parts.add("规格较相似");
        }

        return parts.isEmpty() ? "综合相似" : String.join("、", parts);
    }

    // ==================== 通用工具方法 ====================

    private Long toLong(Object obj) {
        if (obj == null) return null;
        if (obj instanceof Long) return (Long) obj;
        if (obj instanceof BigDecimal) return ((BigDecimal) obj).longValue();
        if (obj instanceof Number) return ((Number) obj).longValue();
        try {
            return Long.parseLong(obj.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private int toInt(Object obj) {
        if (obj == null) return 0;
        if (obj instanceof Integer) return (Integer) obj;
        if (obj instanceof Long) return ((Long) obj).intValue();
        if (obj instanceof BigDecimal) return ((BigDecimal) obj).intValue();
        if (obj instanceof Number) return ((Number) obj).intValue();
        try {
            return Integer.parseInt(obj.toString());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private String nvl(String s) { return s != null ? s : ""; }

    // =====================================================
    // 异常类
    // =====================================================

    /**
     * 引用存在异常（409）
     */
    public static class ReferenceExistsException extends RuntimeException {
        private final int referenceCount;

        public ReferenceExistsException(int referenceCount) {
            super("该通用设备被" + referenceCount + "台产线设备引用，无法删除");
            this.referenceCount = referenceCount;
        }

        public int getReferenceCount() {
            return referenceCount;
        }
    }

    // =====================================================
    // 内部 DTO 类
    // =====================================================

    /**
     * Excel 导入预览结果
     */
    @lombok.Data
    public static class ImportPreviewResult {
        private int totalRows;
        private int validRows;
        private int errorRows;
        private List<ImportRowData> rows;
    }

    /**
     * Excel 导入行数据
     */
    @lombok.Data
    public static class ImportRowData {
        private int rowNum;
        private String code;
        private String name;
        private String category;
        private String model;
        private String spec;
        private String partType;
        private String abcClass;
        private String quantityUnit;
        private String description;
        private String status;
        private boolean valid;
        private List<String> errors;
    }

    /**
     * 冗余检测结果：一对相似设备
     */
    @lombok.Data
    public static class DuplicatePair {
        private EquipmentSummary equipmentA;
        private EquipmentSummary equipmentB;
        private double similarity;
        private String reason;

        @lombok.Data
        public static class EquipmentSummary {
            private Long id;
            private String code;
            private String name;
            private String model;
            private String spec;
            private String category;
        }
    }
}
