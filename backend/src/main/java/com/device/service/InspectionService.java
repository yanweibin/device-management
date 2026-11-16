package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.Result;
import com.device.dto.InspectionDTO;
import com.device.entity.InspectionRecord;
import com.device.entity.InspectionRecordPoint;
import com.device.entity.InspectionStandard;
import com.device.entity.InspectionTemplate;
import com.device.mapper.InspectionRecordMapper;
import com.device.mapper.InspectionRecordPointMapper;
import com.device.mapper.InspectionStandardMapper;
import com.device.mapper.InspectionTemplateMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InspectionService {

    private final InspectionRecordMapper recordMapper;
    private final InspectionRecordPointMapper pointMapper;
    private final InspectionStandardMapper standardMapper;
    private final InspectionTemplateMapper templateMapper;

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String DEFAULT_ITEM_TYPE = "五大风机测厚";
    private static final String CHIMNEY_ITEM_TYPE = "烟囱厚度检测";
    private static final BigDecimal DEFAULT_THRESHOLD = new BigDecimal("30");
    private static final List<String> DEFAULT_MEASURE_POINTS = Arrays.asList("测点1", "测点2", "测点3");
    // 矩阵布局模式
    private static final String LAYOUT_ROW_POSITION = "row-position"; // 行=位置·列=测点（默认）
    private static final String LAYOUT_ROW_POINT = "row-point";       // 行=测点·列=位置（转置）
    // 模板布局：行=位置 · 列=部位（如窑头排风机，部位即检测项，单值录入）
    private static final String LAYOUT_COL_PART = "col-part";
    // 模板未标注区块时的默认区块名
    private static final String DEFAULT_BLOCK_NAME = "__DEFAULT__";
    // col-part 布局下「部位即列」时，每个单元格对应的统一测点名
    private static final String COL_PART_MEASURE_POINT = "厚度";

    // ======================== 记录 CRUD ========================

    public Result<List<InspectionDTO.RecordDTO>> listRecords(
            int page, int pageSize,
            String checkItemType, String batchName, String equipmentName, String part,
            LocalDate startDate, LocalDate endDate, Integer qualified) {

        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        LambdaQueryWrapper<InspectionRecord> wrapper = new LambdaQueryWrapper<InspectionRecord>()
                .eq(InspectionRecord::getCheckItemType, itemType)
                .orderByDesc(InspectionRecord::getInspectDate)
                .orderByDesc(InspectionRecord::getId);

        if (StringUtils.hasText(batchName)) {
            wrapper.like(InspectionRecord::getBatchName, batchName);
        }
        if (StringUtils.hasText(equipmentName)) {
            wrapper.eq(InspectionRecord::getEquipmentName, equipmentName);
        }
        if (startDate != null) {
            wrapper.ge(InspectionRecord::getInspectDate, startDate);
        }
        if (endDate != null) {
            wrapper.le(InspectionRecord::getInspectDate, endDate);
        }

        // 部位/合格 是测点级过滤：先求满足条件的记录 id 集合
        if (StringUtils.hasText(part) || qualified != null) {
            List<Long> ids = queryRecordIdsByPoint(part, qualified);
            if (ids.isEmpty()) {
                return Result.ok(new ArrayList<>(), 0);
            }
            wrapper.in(InspectionRecord::getId, ids);
        }

        IPage<InspectionRecord> pg = recordMapper.selectPage(new Page<>(page, pageSize), wrapper);
        List<InspectionDTO.RecordDTO> records = attachPoints(pg.getRecords());
        return Result.ok(records, pg.getTotal());
    }

    private List<Long> queryRecordIdsByPoint(String part, Integer qualified) {
        LambdaQueryWrapper<InspectionRecordPoint> pw = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(part)) {
            pw.eq(InspectionRecordPoint::getPart, part);
        }
        if (qualified != null) {
            pw.eq(InspectionRecordPoint::getIsQualified, qualified);
        }
        return pointMapper.selectList(pw).stream()
                .map(InspectionRecordPoint::getRecordId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
    }

    /** 批量挂载测点明细 + 汇总统计 */
    private List<InspectionDTO.RecordDTO> attachPoints(List<InspectionRecord> records) {
        if (records == null || records.isEmpty()) return new ArrayList<>();
        List<Long> recordIds = records.stream().map(InspectionRecord::getId).collect(Collectors.toList());
        Map<Long, List<InspectionRecordPoint>> grouped = pointMapper.selectList(
                new LambdaQueryWrapper<InspectionRecordPoint>()
                        .in(InspectionRecordPoint::getRecordId, recordIds)
                        .orderByAsc(InspectionRecordPoint::getId))
                .stream().collect(Collectors.groupingBy(InspectionRecordPoint::getRecordId));

        return records.stream().map(r -> {
            InspectionDTO.RecordDTO dto = toRecordDTO(r);
            List<InspectionDTO.PointDTO> points = grouped.getOrDefault(r.getId(), new ArrayList<>())
                    .stream().map(this::toPointDTO).collect(Collectors.toList());
            dto.setPoints(points);
            summarize(dto, points);
            return dto;
        }).collect(Collectors.toList());
    }

    private void summarize(InspectionDTO.RecordDTO dto, List<InspectionDTO.PointDTO> points) {
        dto.setPointCount(points.size());
        dto.setUnqualifiedCount((int) points.stream()
                .filter(p -> p.getIsQualified() != null && p.getIsQualified() == 0).count());
        dto.setMaxWear(points.stream().map(InspectionDTO.PointDTO::getWearValue)
                .filter(Objects::nonNull).max(BigDecimal::compareTo).orElse(null));
        double avg = points.stream().map(InspectionDTO.PointDTO::getWearValue)
                .filter(Objects::nonNull).mapToDouble(BigDecimal::doubleValue).average().orElse(Double.NaN);
        dto.setAvgWear(Double.isNaN(avg) ? null : BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP));
    }

    @Transactional
    public Long createRecord(InspectionDTO.CreateRequest req) {
        InspectionRecord r = new InspectionRecord();
        applyHeader(r, req);
        recordMapper.insert(r);
        savePoints(r.getId(), r.getCheckItemType(), r.getEquipmentName(), req.getPoints());
        return r.getId();
    }

    @Transactional
    public void updateRecord(Long id, InspectionDTO.CreateRequest req) {
        InspectionRecord r = recordMapper.selectById(id);
        if (r == null) throw new RuntimeException("测量记录不存在");
        applyHeader(r, req);
        recordMapper.updateById(r);
        pointMapper.delete(new LambdaQueryWrapper<InspectionRecordPoint>()
                .eq(InspectionRecordPoint::getRecordId, id));
        savePoints(id, r.getCheckItemType(), r.getEquipmentName(), req.getPoints());
    }

    private void savePoints(Long recordId, String checkItemType, String equipmentName, List<InspectionDTO.PointDTO> points) {
        if (points == null) return;
        for (InspectionDTO.PointDTO p : points) {
            if (!StringUtils.hasText(p.getPart())) continue;
            InspectionRecordPoint pt = new InspectionRecordPoint();
            pt.setRecordId(recordId);
            pt.setPart(p.getPart());
            pt.setPositionNo(p.getPositionNo());
            pt.setMeasurePoint(p.getMeasurePoint());
            pt.setMaterial(p.getMaterial());
            pt.setStandardValue(p.getStandardValue());
            pt.setActualValue(p.getActualValue());
            computeWearAndQualified(pt, checkItemType, equipmentName);
            pointMapper.insert(pt);
        }
    }

    @Transactional
    public void deleteRecord(Long id) {
        pointMapper.delete(new LambdaQueryWrapper<InspectionRecordPoint>()
                .eq(InspectionRecordPoint::getRecordId, id));
        recordMapper.deleteById(id);
    }

    @Transactional
    public int deleteByIds(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return 0;
        pointMapper.delete(new LambdaQueryWrapper<InspectionRecordPoint>()
                .in(InspectionRecordPoint::getRecordId, ids));
        return recordMapper.deleteBatchIds(ids);
    }

    private void applyHeader(InspectionRecord r, InspectionDTO.CreateRequest req) {
        r.setCheckItemType(StringUtils.hasText(req.getCheckItemType()) ? req.getCheckItemType() : DEFAULT_ITEM_TYPE);
        r.setBatchName(req.getBatchName());
        r.setEquipmentName(req.getEquipmentName());
        r.setInspectDate(req.getInspectDate());
        r.setInspector(req.getInspector());
        r.setReviewer(req.getReviewer());
        r.setRemark(req.getRemark());
        r.setMeasurePoints(serializeMeasurePoints(req.getMeasurePoints()));
        r.setPhotos(serializeStringList(req.getPhotos()));
        r.setLayoutMode(normalizeLayoutMode(req.getLayoutMode()));
    }

    /** 布局模式归一化：仅接受 row-position / row-point，其余回退默认 */
    private String normalizeLayoutMode(String layoutMode) {
        if (LAYOUT_ROW_POINT.equals(layoutMode)) return LAYOUT_ROW_POINT;
        return LAYOUT_ROW_POSITION;
    }

    /** 测点列名列表 → JSON 字符串（空/无效则存默认三列） */
    private String serializeMeasurePoints(List<String> measurePoints) {
        List<String> list = normalizeMeasurePoints(measurePoints);
        try {
            return JSON.writeValueAsString(list);
        } catch (Exception e) {
            return "[\"测点1\",\"测点2\",\"测点3\"]";
        }
    }

    /** 解析 JSON 字符串 → 测点列名列表；解析失败或空则回退默认三列 */
    private List<String> parseMeasurePoints(String json) {
        if (!StringUtils.hasText(json)) return new ArrayList<>(DEFAULT_MEASURE_POINTS);
        try {
            List<String> list = JSON.readValue(json, new TypeReference<List<String>>() {});
            return normalizeMeasurePoints(list);
        } catch (Exception e) {
            return new ArrayList<>(DEFAULT_MEASURE_POINTS);
        }
    }

    /** 去除空值/去重；若结果为空则回退默认三列 */
    private List<String> normalizeMeasurePoints(List<String> list) {
        if (list == null) return new ArrayList<>(DEFAULT_MEASURE_POINTS);
        List<String> result = list.stream()
                .filter(StringUtils::hasText)
                .map(String::trim)
                .distinct()
                .collect(Collectors.toList());
        return result.isEmpty() ? new ArrayList<>(DEFAULT_MEASURE_POINTS) : result;
    }

    /** 字符串列表 → JSON 字符串（空则 null） */
    private String serializeStringList(List<String> list) {
        List<String> cleaned = list == null ? new ArrayList<>()
                : list.stream().filter(StringUtils::hasText).map(String::trim).distinct().collect(Collectors.toList());
        if (cleaned.isEmpty()) return null;
        try {
            return JSON.writeValueAsString(cleaned);
        } catch (Exception e) {
            return null;
        }
    }

    /** JSON 字符串 → 字符串列表；解析失败或空则空列表 */
    private List<String> parseStringList(String json) {
        if (!StringUtils.hasText(json)) return new ArrayList<>();
        try {
            List<String> list = JSON.readValue(json, new TypeReference<List<String>>() {});
            if (list == null) return new ArrayList<>();
            return list.stream().filter(StringUtils::hasText).map(String::trim).collect(Collectors.toList());
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    private void computeWearAndQualified(InspectionRecordPoint p, String checkItemType, String equipmentName) {
        BigDecimal standard = p.getStandardValue();
        BigDecimal actual = p.getActualValue();
        BigDecimal wear = null;
        if (standard != null && actual != null) {
            wear = standard.subtract(actual).setScale(2, RoundingMode.HALF_UP);
        }
        p.setWearValue(wear);

        Integer qualified = null;
        if (wear != null && standard != null) {
            BigDecimal threshold = findThreshold(checkItemType, equipmentName, p.getPart());
            BigDecimal limit = standard.multiply(threshold).divide(new BigDecimal("100"), 4, RoundingMode.HALF_UP);
            qualified = wear.compareTo(limit) > 0 ? 0 : 1;
        }
        p.setIsQualified(qualified);
    }

    private BigDecimal findThreshold(String checkItemType, String equipmentName, String part) {
        if (!StringUtils.hasText(equipmentName) || !StringUtils.hasText(part)) return DEFAULT_THRESHOLD;
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        InspectionStandard std = standardMapper.selectOne(new LambdaQueryWrapper<InspectionStandard>()
                .eq(InspectionStandard::getCheckItemType, itemType)
                .eq(InspectionStandard::getEquipmentName, equipmentName)
                .eq(InspectionStandard::getPart, part)
                .last("LIMIT 1"));
        if (std == null || std.getQualifiedThreshold() == null) return DEFAULT_THRESHOLD;
        return std.getQualifiedThreshold();
    }

    // ======================== 标准值配置 ========================

    public List<InspectionDTO.StandardDTO> listStandards(String checkItemType) {
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        return standardMapper.selectList(new LambdaQueryWrapper<InspectionStandard>()
                        .eq(InspectionStandard::getCheckItemType, itemType)
                        .orderByAsc(InspectionStandard::getEquipmentName)
                        .orderByAsc(InspectionStandard::getPart))
                .stream().map(this::toStandardDTO).collect(Collectors.toList());
    }

    public List<String> listEquipmentNames(String checkItemType) {
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        return standardMapper.selectList(new LambdaQueryWrapper<InspectionStandard>()
                        .eq(InspectionStandard::getCheckItemType, itemType)
                        .orderByAsc(InspectionStandard::getEquipmentName))
                .stream().map(InspectionStandard::getEquipmentName)
                .distinct().collect(Collectors.toList());
    }

    // ======================== 测点模板 ========================

    /**
     * 查询某设备在某检查项类型下的测点模板。
     * parts   —— 扁平部位列表，供 row-position 布局（行=部位-位置，列=测点）使用；
     * blocks  —— 区块列表，供 col-part 布局（行=位置，列=部位，每区块一张小表）使用。
     */
    public InspectionDTO.TemplateDTO getTemplate(String checkItemType, String equipmentName) {
        if (!StringUtils.hasText(equipmentName)) return null;
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        List<InspectionTemplate> items = templateMapper.selectList(new LambdaQueryWrapper<InspectionTemplate>()
                .eq(InspectionTemplate::getCheckItemType, itemType)
                .eq(InspectionTemplate::getEquipmentName, equipmentName)
                .orderByAsc(InspectionTemplate::getSortNo)
                .orderByAsc(InspectionTemplate::getId));
        if (items.isEmpty()) return null;

        // 布局（首行的 layout 决定整张表形态）
        String layout = LAYOUT_COL_PART.equals(items.get(0).getLayout()) ? LAYOUT_COL_PART : LAYOUT_ROW_POSITION;

        // 测点列名（设备级，取第一条的 measure_points；空则回退默认三列）
        List<String> measurePoints = parseMeasurePoints(items.get(0).getMeasurePoints());

        // 按部位分组（保持出现顺序），收集位置列表与标准值
        Map<String, InspectionDTO.TemplatePartDTO> partMap = new LinkedHashMap<>();
        // 按区块分组（col-part 布局），同一部位实例被 parts 与 blocks 共用
        Map<String, InspectionDTO.TemplateBlockDTO> blockMap = new LinkedHashMap<>();

        for (InspectionTemplate t : items) {
            InspectionDTO.TemplatePartDTO p = partMap.computeIfAbsent(t.getPart(), k -> {
                InspectionDTO.TemplatePartDTO np = new InspectionDTO.TemplatePartDTO();
                np.setPart(k);
                np.setPositions(new ArrayList<>());
                np.setStandardValue(t.getStandardValue());
                return np;
            });
            p.getPositions().add(t.getPositionNo());
            // 取该部位首个非空标准值
            if (p.getStandardValue() == null) p.setStandardValue(t.getStandardValue());

            String blockName = StringUtils.hasText(t.getBlockName()) ? t.getBlockName() : DEFAULT_BLOCK_NAME;
            InspectionDTO.TemplateBlockDTO b = blockMap.computeIfAbsent(blockName, k -> {
                InspectionDTO.TemplateBlockDTO nb = new InspectionDTO.TemplateBlockDTO();
                nb.setBlockName(DEFAULT_BLOCK_NAME.equals(k) ? null : k);
                nb.setParts(new ArrayList<>());
                return nb;
            });
            if (b.getParts().stream().noneMatch(x -> Objects.equals(x.getPart(), p.getPart()))) {
                b.getParts().add(p);
            }
            if (b.getMaterialNote() == null && StringUtils.hasText(t.getMaterialNote())) {
                b.setMaterialNote(t.getMaterialNote().trim());
            }
            // 区块级测点列：区块内首个非空的 measure_points（如蜗壳 测点1/2/3）
            if (b.getMeasurePoints() == null && StringUtils.hasText(t.getMeasurePoints())) {
                b.setMeasurePoints(parseMeasurePoints(t.getMeasurePoints()));
            }
        }

        InspectionDTO.TemplateDTO dto = new InspectionDTO.TemplateDTO();
        dto.setCheckItemType(itemType);
        dto.setEquipmentName(equipmentName);
        dto.setLayout(layout);
        dto.setMeasurePoints(measurePoints);
        dto.setParts(new ArrayList<>(partMap.values()));
        dto.setBlocks(new ArrayList<>(blockMap.values()));
        return dto;
    }

    /** 列出某检查项类型下所有已配置模板的设备名 */
    public List<String> listTemplateEquipmentNames(String checkItemType) {
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        return templateMapper.selectList(new LambdaQueryWrapper<InspectionTemplate>()
                        .eq(InspectionTemplate::getCheckItemType, itemType)
                        .orderByAsc(InspectionTemplate::getEquipmentName))
                .stream().map(InspectionTemplate::getEquipmentName)
                .distinct().collect(Collectors.toList());
    }

    @Transactional
    public Long createStandard(InspectionDTO.StandardDTO dto) {
        InspectionStandard s = new InspectionStandard();
        applyStandard(s, dto);
        standardMapper.insert(s);
        return s.getId();
    }

    @Transactional
    public void updateStandard(Long id, InspectionDTO.StandardDTO dto) {
        InspectionStandard s = standardMapper.selectById(id);
        if (s == null) throw new RuntimeException("标准值配置不存在");
        applyStandard(s, dto);
        standardMapper.updateById(s);
    }

    @Transactional
    public void deleteStandard(Long id) {
        standardMapper.deleteById(id);
    }

    private void applyStandard(InspectionStandard s, InspectionDTO.StandardDTO dto) {
        s.setCheckItemType(StringUtils.hasText(dto.getCheckItemType()) ? dto.getCheckItemType() : DEFAULT_ITEM_TYPE);
        s.setEquipmentName(dto.getEquipmentName());
        s.setPart(dto.getPart());
        s.setPositionNo(dto.getPositionNo());
        s.setMaterial(dto.getMaterial());
        s.setStandardValue(dto.getStandardValue());
        s.setQualifiedThreshold(dto.getQualifiedThreshold() != null ? dto.getQualifiedThreshold() : DEFAULT_THRESHOLD);
        s.setRemark(dto.getRemark());
    }

    // ======================== 看板统计 ========================

    public InspectionDTO.DashboardDTO getDashboard(String checkItemType) {
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : DEFAULT_ITEM_TYPE;
        List<InspectionRecord> records = recordMapper.selectList(new LambdaQueryWrapper<InspectionRecord>()
                .eq(InspectionRecord::getCheckItemType, itemType));
        // 只统计该类型下的测点
        List<Long> recordIds = records.stream().map(InspectionRecord::getId).collect(Collectors.toList());
        List<InspectionRecordPoint> points = recordIds.isEmpty() ? new ArrayList<>()
                : pointMapper.selectList(new LambdaQueryWrapper<InspectionRecordPoint>()
                        .in(InspectionRecordPoint::getRecordId, recordIds));
        Map<Long, InspectionRecord> recordMap = records.stream()
                .collect(Collectors.toMap(InspectionRecord::getId, r -> r));

        InspectionDTO.DashboardDTO dto = new InspectionDTO.DashboardDTO();
        dto.setTotalRecords(records.size());
        dto.setTotalPoints(points.size());
        dto.setEquipmentCount(records.stream().map(InspectionRecord::getEquipmentName)
                .filter(Objects::nonNull).distinct().count());
        dto.setUnqualifiedCount(points.stream()
                .filter(p -> p.getIsQualified() != null && p.getIsQualified() == 0).count());

        double avgWear = points.stream().filter(p -> p.getWearValue() != null)
                .mapToDouble(p -> p.getWearValue().doubleValue()).average().orElse(0);
        dto.setAvgWear(Math.round(avgWear * 100.0) / 100.0);

        // 各风机·部位 磨损量统计
        Map<String, List<InspectionRecordPoint>> grouped = points.stream()
                .filter(p -> p.getWearValue() != null)
                .collect(Collectors.groupingBy(p -> {
                    InspectionRecord r = recordMap.get(p.getRecordId());
                    String eq = r == null ? "" : String.valueOf(r.getEquipmentName());
                    return eq + "|" + (p.getPart() == null ? "" : p.getPart());
                }));
        dto.setWearByEquipmentPart(grouped.entrySet().stream().map(e -> {
            String[] keys = e.getKey().split("\\|", 2);
            List<InspectionRecordPoint> ps = e.getValue();
            double avg = ps.stream().mapToDouble(p -> p.getWearValue().doubleValue()).average().orElse(0);
            double max = ps.stream().mapToDouble(p -> p.getWearValue().doubleValue()).max().orElse(0);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("equipmentName", keys[0]);
            m.put("part", keys.length > 1 ? keys[1] : "");
            m.put("avgWear", Math.round(avg * 100.0) / 100.0);
            m.put("maxWear", Math.round(max * 100.0) / 100.0);
            m.put("count", ps.size());
            return m;
        }).sorted(Comparator.comparingDouble((Map<String, Object> m) ->
                ((Number) m.get("avgWear")).doubleValue()).reversed()).collect(Collectors.toList()));

        // 跨批次磨损量趋势
        Map<String, List<InspectionRecordPoint>> byBatch = points.stream()
                .filter(p -> p.getWearValue() != null)
                .collect(Collectors.groupingBy(p -> {
                    InspectionRecord r = recordMap.get(p.getRecordId());
                    return (r == null || r.getBatchName() == null) ? "未标注批次" : r.getBatchName();
                }, LinkedHashMap::new, Collectors.toList()));
        dto.setWearTrend(byBatch.entrySet().stream().map(e -> {
            double avg = e.getValue().stream().mapToDouble(p -> p.getWearValue().doubleValue()).average().orElse(0);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("batchName", e.getKey());
            m.put("avgWear", Math.round(avg * 100.0) / 100.0);
            m.put("count", e.getValue().size());
            return m;
        }).collect(Collectors.toList()));

        // 不合格明细
        dto.setUnqualifiedList(points.stream()
                .filter(p -> p.getIsQualified() != null && p.getIsQualified() == 0)
                .sorted(Comparator.comparing((InspectionRecordPoint p) ->
                        p.getWearValue() == null ? BigDecimal.ZERO : p.getWearValue()).reversed())
                .limit(100)
                .map(p -> toUnqualifiedDTO(p, recordMap.get(p.getRecordId())))
                .collect(Collectors.toList()));

        return dto;
    }

    // ======================== 烟囱磨损看板 ========================

    /**
     * 双时间段磨损量对比：每个时间段内同一测点取平均减薄量，差值 = B期平均 - A期平均。
     * 仅 part + positionNo 在两个时间段均有数据才进入对比。
     */
    public InspectionDTO.ChimneyCompareDTO getChimneyCompare(String checkItemType,
            LocalDate aStart, LocalDate aEnd, LocalDate bStart, LocalDate bEnd) {
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : CHIMNEY_ITEM_TYPE;
        List<InspectionRecord> records = recordMapper.selectList(new LambdaQueryWrapper<InspectionRecord>()
                .eq(InspectionRecord::getCheckItemType, itemType));
        Map<Long, InspectionRecord> recordMap = records.stream()
                .collect(Collectors.toMap(InspectionRecord::getId, r -> r));
        List<Long> recordIds = records.stream().map(InspectionRecord::getId).collect(Collectors.toList());
        List<InspectionRecordPoint> points = recordIds.isEmpty() ? new ArrayList<>()
                : pointMapper.selectList(new LambdaQueryWrapper<InspectionRecordPoint>()
                        .in(InspectionRecordPoint::getRecordId, recordIds));

        // key -> 各时间段的磨损量列表
        Map<String, List<BigDecimal>> wearA = new LinkedHashMap<>();
        Map<String, List<BigDecimal>> wearB = new LinkedHashMap<>();
        Map<String, String[]> meta = new LinkedHashMap<>(); // key -> {part, positionNo, standardValue}

        for (InspectionRecordPoint p : points) {
            if (p.getWearValue() == null) continue;
            InspectionRecord r = recordMap.get(p.getRecordId());
            if (r == null || r.getInspectDate() == null) continue;
            String key = keyOf(p);
            meta.putIfAbsent(key, new String[]{nullToEmpty(p.getPart()), nullToEmpty(p.getPositionNo()),
                    p.getStandardValue() == null ? null : p.getStandardValue().toPlainString()});
            LocalDate d = r.getInspectDate();
            if (inRange(d, aStart, aEnd)) {
                wearA.computeIfAbsent(key, k -> new ArrayList<>()).add(p.getWearValue());
            }
            if (inRange(d, bStart, bEnd)) {
                wearB.computeIfAbsent(key, k -> new ArrayList<>()).add(p.getWearValue());
            }
        }

        List<InspectionDTO.ChimneyComparePointDTO> list = new ArrayList<>();
        for (String key : meta.keySet()) {
            List<BigDecimal> a = wearA.get(key);
            List<BigDecimal> b = wearB.get(key);
            if (a == null || a.isEmpty() || b == null || b.isEmpty()) continue; // 不可比
            double avgA = avg(a);
            double avgB = avg(b);
            InspectionDTO.ChimneyComparePointDTO dto = new InspectionDTO.ChimneyComparePointDTO();
            String[] m = meta.get(key);
            dto.setPart(m[0]);
            dto.setPositionNo(m[1]);
            dto.setStandardValue(m[2] == null ? null : new BigDecimal(m[2]));
            dto.setWearA(round2(avgA));
            dto.setWearB(round2(avgB));
            dto.setDelta(round2(avgB - avgA));
            list.add(dto);
        }

        InspectionDTO.ChimneyCompareDTO result = new InspectionDTO.ChimneyCompareDTO();
        result.setPoints(list);
        result.setComparableCount(list.size());
        result.setTotalCount(standardMapper.selectCount(
                new LambdaQueryWrapper<InspectionStandard>().eq(InspectionStandard::getCheckItemType, itemType)).intValue());

        if (!list.isEmpty()) {
            double avgDelta = list.stream().mapToDouble(InspectionDTO.ChimneyComparePointDTO::getDelta)
                    .average().orElse(0);
            result.setAvgDelta(round2(avgDelta));
            InspectionDTO.ChimneyComparePointDTO maxP = list.stream()
                    .max(Comparator.comparingDouble(InspectionDTO.ChimneyComparePointDTO::getDelta)).get();
            result.setMaxDelta(maxP.getDelta());
            result.setMaxDeltaPoint(maxP.getPart());
        } else {
            result.setAvgDelta(null);
            result.setMaxDelta(null);
            result.setMaxDeltaPoint(null);
        }
        return result;
    }

    /**
     * 逐月磨损趋势：按检测时间自然月聚合，返回全测点月均序列与逐测点月均序列。
     */
    public InspectionDTO.ChimneyTrendDTO getChimneyTrend(String checkItemType) {
        String itemType = StringUtils.hasText(checkItemType) ? checkItemType : CHIMNEY_ITEM_TYPE;
        List<InspectionRecord> records = recordMapper.selectList(new LambdaQueryWrapper<InspectionRecord>()
                .eq(InspectionRecord::getCheckItemType, itemType));
        Map<Long, InspectionRecord> recordMap = records.stream()
                .collect(Collectors.toMap(InspectionRecord::getId, r -> r));
        List<Long> recordIds = records.stream().map(InspectionRecord::getId).collect(Collectors.toList());
        List<InspectionRecordPoint> points = recordIds.isEmpty() ? new ArrayList<>()
                : pointMapper.selectList(new LambdaQueryWrapper<InspectionRecordPoint>()
                        .in(InspectionRecordPoint::getRecordId, recordIds));

        // month -> key -> 磨损量列表（TreeMap 保证月份升序）
        TreeMap<String, Map<String, List<BigDecimal>>> monthPointWears = new TreeMap<>();
        Map<String, String[]> meta = new LinkedHashMap<>();
        for (InspectionRecordPoint p : points) {
            if (p.getWearValue() == null) continue;
            InspectionRecord r = recordMap.get(p.getRecordId());
            if (r == null || r.getInspectDate() == null) continue;
            LocalDate d = r.getInspectDate();
            String month = d.getYear() + "-" + String.format("%02d", d.getMonthValue());
            String key = keyOf(p);
            meta.putIfAbsent(key, new String[]{nullToEmpty(p.getPart()), nullToEmpty(p.getPositionNo())});
            monthPointWears.computeIfAbsent(month, k -> new LinkedHashMap<>())
                    .computeIfAbsent(key, k -> new ArrayList<>()).add(p.getWearValue());
        }

        List<String> months = new ArrayList<>(monthPointWears.keySet());

        List<Double> avgSeries = new ArrayList<>();
        for (String month : months) {
            Map<String, List<BigDecimal>> byPoint = monthPointWears.get(month);
            List<BigDecimal> all = new ArrayList<>();
            byPoint.values().forEach(all::addAll);
            avgSeries.add(all.isEmpty() ? null : round2(avg(all)));
        }

        List<InspectionDTO.ChimneyTrendPointDTO> pointSeries = new ArrayList<>();
        for (String key : meta.keySet()) {
            String[] m = meta.get(key);
            InspectionDTO.ChimneyTrendPointDTO dto = new InspectionDTO.ChimneyTrendPointDTO();
            dto.setPart(m[0]);
            dto.setPositionNo(m[1]);
            List<Double> values = new ArrayList<>();
            for (String month : months) {
                List<BigDecimal> ws = monthPointWears.get(month).get(key);
                values.add((ws == null || ws.isEmpty()) ? null : round2(avg(ws)));
            }
            dto.setValues(values);
            pointSeries.add(dto);
        }

        InspectionDTO.ChimneyTrendDTO result = new InspectionDTO.ChimneyTrendDTO();
        result.setMonths(months);
        result.setAvgSeries(avgSeries);
        result.setPoints(pointSeries);
        return result;
    }

    private String keyOf(InspectionRecordPoint p) {
        return nullToEmpty(p.getPart()) + "|" + nullToEmpty(p.getPositionNo());
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private boolean inRange(LocalDate d, LocalDate start, LocalDate end) {
        if (d == null) return false;
        if (start != null && d.isBefore(start)) return false;
        if (end != null && d.isAfter(end)) return false;
        return true;
    }

    private double avg(List<BigDecimal> values) {
        return values.stream().mapToDouble(BigDecimal::doubleValue).average().orElse(0);
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    // ======================== Excel 导出 ========================

    /** 单条记录矩阵式导出：部位-位置为行、测点列为列（测点列名/数量可自定义） */
    public byte[] exportExcel(Long recordId) {
        InspectionRecord r = recordMapper.selectById(recordId);
        if (r == null) throw new RuntimeException("测量记录不存在");
        List<InspectionRecordPoint> pts = pointMapper.selectList(new LambdaQueryWrapper<InspectionRecordPoint>()
                .eq(InspectionRecordPoint::getRecordId, recordId)
                .orderByAsc(InspectionRecordPoint::getId));
        List<String> measurePoints = parseMeasurePoints(r.getMeasurePoints());

        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle titleStyle = createExportStyle(wb, false);
            Font titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 14);
            titleStyle.setFont(titleFont);
            titleStyle.setAlignment(HorizontalAlignment.CENTER);

            CellStyle infoStyle = createExportStyle(wb, false);
            infoStyle.setAlignment(HorizontalAlignment.LEFT);

            CellStyle headerStyle = createExportStyle(wb, true);

            String sheetName = buildSheetName(r, new HashMap<>());
            Sheet sheet = wb.createSheet(sheetName);
            // 「部位为列」布局（如窑头排风机）由模板决定，导出还原 Excel 的两级表头与统计行
            InspectionDTO.TemplateDTO tpl = getTemplate(r.getCheckItemType(), r.getEquipmentName());
            boolean colPart = tpl != null && LAYOUT_COL_PART.equals(tpl.getLayout())
                    && tpl.getBlocks() != null && !tpl.getBlocks().isEmpty();
            if (CHIMNEY_ITEM_TYPE.equals(r.getCheckItemType())) {
                writeChimneySheet(sheet, r, pts, titleStyle, infoStyle, headerStyle);
            } else if (colPart) {
                writeColPartSheet(sheet, r, pts, tpl, titleStyle, infoStyle, headerStyle);
            } else {
                writeRecordSheet(sheet, r, pts, measurePoints, titleStyle, infoStyle, headerStyle);
            }

            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("导出失败: " + e.getMessage(), e);
        }
    }

    /** 烟囱厚度检测：平面表格导出（序号/检测点/标高/原厚度/测量数值/减薄量） */
    private void writeChimneySheet(Sheet sheet, InspectionRecord r, List<InspectionRecordPoint> points,
                                   CellStyle titleStyle, CellStyle infoStyle, CellStyle headerStyle) {
        String[] headers = {"序号", "检测点", "标高（楼层）", "原厚度(mm)", "测量数值(mm)", "减薄量(mm)"};
        int totalCols = headers.length;
        int[] widths = {8, 26, 16, 14, 14, 14};
        for (int i = 0; i < totalCols; i++) {
            sheet.setColumnWidth(i, widths[i] * 256);
        }

        CellStyle dataStyle = createExportStyle(sheet.getWorkbook(), false);

        int rowIdx = 0;

        // 标题（合并整行）
        Row titleRow = sheet.createRow(rowIdx++);
        Cell t = titleRow.createCell(0);
        t.setCellValue((r.getEquipmentName() == null ? "烟囱" : r.getEquipmentName()) + "厚度检测记录");
        t.setCellStyle(titleStyle);
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, totalCols - 1));

        // 信息行：检测时间 / 检测人
        String info = "检测时间：" + fmtDate(r.getInspectDate()) + "　检测人：" + nvl(r.getInspector());
        Row infoRow = sheet.createRow(rowIdx++);
        infoRow.setHeightInPoints(20);
        Cell ic = infoRow.createCell(0);
        ic.setCellValue(info);
        ic.setCellStyle(infoStyle);
        sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, totalCols - 1));

        // 备注
        if (StringUtils.hasText(r.getRemark())) {
            Row remarkRow = sheet.createRow(rowIdx++);
            Cell rc = remarkRow.createCell(0);
            rc.setCellValue("备注：" + r.getRemark());
            rc.setCellStyle(infoStyle);
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, totalCols - 1));
        }

        // 表头
        Row headerRow = sheet.createRow(rowIdx++);
        for (int i = 0; i < headers.length; i++) {
            Cell c = headerRow.createCell(i);
            c.setCellValue(headers[i]);
            c.setCellStyle(headerStyle);
        }

        // 数据行：一行一个检测点，序号自增
        int seq = 1;
        for (InspectionRecordPoint p : points) {
            Row row = sheet.createRow(rowIdx++);
            writeCell(row, 0, String.valueOf(seq++), dataStyle);
            writeCell(row, 1, p.getPart(), dataStyle);
            writeCell(row, 2, p.getPositionNo(), dataStyle);
            writeNumCell(row, 3, p.getStandardValue(), dataStyle);
            writeNumCell(row, 4, p.getActualValue(), dataStyle);
            BigDecimal reduce = null;
            if (p.getStandardValue() != null && p.getActualValue() != null) {
                reduce = p.getStandardValue().subtract(p.getActualValue()).setScale(2, RoundingMode.HALF_UP);
            }
            writeNumCell(row, 5, reduce, dataStyle);
        }
    }

    /**
     * 「部位为列」布局导出（窑头排风机等）：
     * 每个区块还原为一张小表 —— 材质说明横条（跨全部数据列）+ 两级表头（部位 / 厚度标准值）
     * + 位置行 + 统计行（平均厚度、磨损量 = 标准厚度 - 实测平均）。
     */
    private void writeColPartSheet(Sheet sheet, InspectionRecord r, List<InspectionRecordPoint> points,
                                   InspectionDTO.TemplateDTO tpl, CellStyle titleStyle, CellStyle infoStyle,
                                   CellStyle headerStyle) {
        List<InspectionDTO.TemplateBlockDTO> blocks = tpl.getBlocks();
        int maxCols = 1;
        for (InspectionDTO.TemplateBlockDTO b : blocks) {
            maxCols = Math.max(maxCols, colCount(b) + 1);
        }
        sheet.setColumnWidth(0, 18 * 256);
        for (int i = 1; i < maxCols; i++) {
            sheet.setColumnWidth(i, 14 * 256);
        }

        Workbook wb = sheet.getWorkbook();
        CellStyle dataStyle = createExportStyle(wb, false);
        // 行标签（主检测位置/部位、平均厚度、磨损量）：灰底
        CellStyle labelStyle = createExportStyle(wb, false);
        labelStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        labelStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        // 二级表头与统计行：加粗
        CellStyle boldStyle = createExportStyle(wb, false);
        Font boldFont = wb.createFont();
        boldFont.setBold(true);
        boldStyle.setFont(boldFont);
        // 材质说明横条：左对齐
        CellStyle noteStyle = createExportStyle(wb, false);
        noteStyle.setAlignment(HorizontalAlignment.LEFT);

        // 实测厚度索引：部位||测点||位置 → 实测值
        Map<String, BigDecimal> actuals = new HashMap<>();
        for (InspectionRecordPoint p : points) {
            if (p.getActualValue() == null) continue;
            actuals.put(rowKey(p.getPart(), p.getMeasurePoint(), p.getPositionNo()), p.getActualValue());
        }

        int rowIdx = 0;

        // 标题（合并整行）
        Row titleRow = sheet.createRow(rowIdx++);
        Cell t = titleRow.createCell(0);
        t.setCellValue((r.getEquipmentName() == null ? "" : r.getEquipmentName()) + " · 叶轮厚度测量");
        t.setCellStyle(titleStyle);
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, maxCols - 1));

        // 记录信息（合并）
        String info = "检修批次：" + nvl(r.getBatchName()) + "　检测日期：" + fmtDate(r.getInspectDate())
                + "　检测人：" + nvl(r.getInspector()) + "　审阅人：" + nvl(r.getReviewer());
        Row infoRow = sheet.createRow(rowIdx++);
        infoRow.setHeightInPoints(20);
        Cell ic = infoRow.createCell(0);
        ic.setCellValue(info);
        ic.setCellStyle(infoStyle);
        sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, maxCols - 1));

        // 备注
        if (StringUtils.hasText(r.getRemark())) {
            Row remarkRow = sheet.createRow(rowIdx++);
            Cell rc = remarkRow.createCell(0);
            rc.setCellValue("备注：" + r.getRemark());
            rc.setCellStyle(noteStyle);
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, maxCols - 1));
        }

        // 冻结首列（位置标签），横向滚动时不丢失行名
        sheet.createFreezePane(1, 0);

        for (InspectionDTO.TemplateBlockDTO b : blocks) {
            List<InspectionDTO.TemplatePartDTO> parts = b.getParts();
            boolean mpCols = hasMeasurePointColumns(b);
            int cols = colCount(b);

            // 列定义：部位为列（主体）或测点为列（蜗壳，区块级 measure_points 给定）
            List<String> colParts = new ArrayList<>();
            List<String> colMeasurePoints = new ArrayList<>();
            List<String> colLabels = new ArrayList<>();
            List<BigDecimal> colStandards = new ArrayList<>();
            if (mpCols) {
                String part = parts.isEmpty() ? null : parts.get(0).getPart();
                BigDecimal std = parts.isEmpty() ? null : parts.get(0).getStandardValue();
                for (String mp : b.getMeasurePoints()) {
                    colParts.add(part);
                    colMeasurePoints.add(mp);
                    colLabels.add(mp);
                    colStandards.add(std);
                }
            } else {
                for (InspectionDTO.TemplatePartDTO p : parts) {
                    colParts.add(p.getPart());
                    colMeasurePoints.add(COL_PART_MEASURE_POINT);
                    colLabels.add(p.getPart());
                    colStandards.add(p.getStandardValue());
                }
            }

            // 位置行 = 各部位位置去重后的并集（保持首次出现顺序）
            List<String> rowNames = new ArrayList<>();
            for (InspectionDTO.TemplatePartDTO p : parts) {
                for (String pos : p.getPositions()) {
                    if (pos != null && !rowNames.contains(pos)) rowNames.add(pos);
                }
            }
            // 模板未覆盖、但记录里已存在的 (部位, 位置) 补进行列表，避免历史数据丢行
            for (InspectionRecordPoint p : points) {
                if (p.getPositionNo() == null || rowNames.contains(p.getPositionNo())) continue;
                if (colParts.contains(p.getPart())) {
                    rowNames.add(p.getPositionNo());
                }
            }

            // 材质说明横条：横跨该区块全部数据列
            if (StringUtils.hasText(b.getMaterialNote())) {
                Row materialRow = sheet.createRow(rowIdx++);
                materialRow.setHeightInPoints(20);
                Cell mc = materialRow.createCell(0);
                mc.setCellValue("材质：" + b.getMaterialNote());
                mc.setCellStyle(noteStyle);
                sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, Math.max(cols, 1)));
            }

            // 一级表头
            Row h1 = sheet.createRow(rowIdx++);
            writeCell(h1, 0, "主检测位置 / 部位", headerStyle);
            if (mpCols) {
                // 测点为列：部位名横跨该区块全部数据列；标准厚度被该区块所有列共用，只标注一次
                String title = colParts.get(0) == null ? "" : colParts.get(0);
                BigDecimal sharedStd = colStandards.isEmpty() ? null : colStandards.get(0);
                if (sharedStd != null) {
                    title = title + "（标准厚度 " + sharedStd.stripTrailingZeros().toPlainString() + "）";
                }
                for (int i = 1; i <= cols; i++) {
                    writeCell(h1, i, i == 1 ? title : "", headerStyle);
                }
                if (cols > 1) {
                    sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 1, cols));
                }
            } else {
                for (int i = 0; i < cols; i++) {
                    writeCell(h1, i + 1, colLabels.get(i), headerStyle);
                }
            }

            // 二级表头：部位为列 → 该部位标准厚度；测点为列 → 测点名
            Row h2 = sheet.createRow(rowIdx++);
            writeCell(h2, 0, "厚度(mm)", boldStyle);
            for (int i = 0; i < cols; i++) {
                if (mpCols) {
                    writeCell(h2, i + 1, colLabels.get(i), boldStyle);
                } else {
                    BigDecimal std = colStandards.get(i);
                    if (std == null) {
                        writeCell(h2, i + 1, "—", boldStyle);
                    } else {
                        writeNumCell(h2, i + 1, std, boldStyle);
                    }
                }
            }

            // 数据行：一行一个位置，逐列实测厚度
            for (String pos : rowNames) {
                Row row = sheet.createRow(rowIdx++);
                writeCell(row, 0, pos, labelStyle);
                for (int i = 0; i < cols; i++) {
                    writeNumCell(row, i + 1, actuals.get(rowKey(colParts.get(i), colMeasurePoints.get(i), pos)), dataStyle);
                }
            }

            // 统计行：平均厚度（该列非空实测值的算术平均）、磨损量（标准厚度 - 实测平均）
            Row avgRow = sheet.createRow(rowIdx++);
            writeCell(avgRow, 0, "平均厚度", labelStyle);
            Row wearRow = sheet.createRow(rowIdx++);
            writeCell(wearRow, 0, "磨损量", labelStyle);
            for (int i = 0; i < cols; i++) {
                BigDecimal sum = BigDecimal.ZERO;
                int n = 0;
                for (String pos : rowNames) {
                    BigDecimal v = actuals.get(rowKey(colParts.get(i), colMeasurePoints.get(i), pos));
                    if (v != null) {
                        sum = sum.add(v);
                        n++;
                    }
                }
                if (n == 0) {
                    writeCell(avgRow, i + 1, "—", boldStyle);
                    writeCell(wearRow, i + 1, "—", boldStyle);
                    continue;
                }
                BigDecimal avg = sum.divide(BigDecimal.valueOf(n), 2, RoundingMode.HALF_UP);
                writeNumCell(avgRow, i + 1, avg, boldStyle);
                BigDecimal std = colStandards.get(i);
                if (std == null) {
                    writeCell(wearRow, i + 1, "—", boldStyle);
                } else {
                    writeNumCell(wearRow, i + 1, std.subtract(avg).setScale(2, RoundingMode.HALF_UP), boldStyle);
                }
            }

            rowIdx++; // 区块之间留一空行
        }
    }

    /** 区块是否使用「测点为列」（区块级 measure_points 给定，如蜗壳 测点1/2/3） */
    private boolean hasMeasurePointColumns(InspectionDTO.TemplateBlockDTO b) {
        return b.getMeasurePoints() != null && !b.getMeasurePoints().isEmpty();
    }

    /** 区块数据列数：测点为列按测点数，部位为列按部位数 */
    private int colCount(InspectionDTO.TemplateBlockDTO b) {
        return hasMeasurePointColumns(b) ? b.getMeasurePoints().size() : b.getParts().size();
    }

    /** col-part 实测值索引键：部位||测点||位置 */
    private String rowKey(String part, String measurePoint, String position) {
        return (part == null ? "" : part) + "||"
                + (measurePoint == null ? "" : measurePoint) + "||"
                + (position == null ? "" : position);
    }

    private void writeRecordSheet(Sheet sheet, InspectionRecord r, List<InspectionRecordPoint> points,
                                  List<String> measurePoints, CellStyle titleStyle, CellStyle infoStyle, CellStyle headerStyle) {
        int measureCols = measurePoints.size();
        // 列宽：部位/位置/材质/标准值 + N 个测点列 + 平均磨损/是否合格
        int totalCols = 4 + measureCols + 2;
        int[] widths = new int[totalCols];
        widths[0] = 18; widths[1] = 12; widths[2] = 30; widths[3] = 12;
        for (int i = 0; i < measureCols; i++) widths[4 + i] = 12;
        widths[totalCols - 2] = 12; widths[totalCols - 1] = 10;
        for (int i = 0; i < widths.length; i++) {
            sheet.setColumnWidth(i, widths[i] * 256);
        }

        CellStyle dataStyle = createExportStyle(sheet.getWorkbook(), false);
        CellStyle partStyle = createExportStyle(sheet.getWorkbook(), false);
        partStyle.setAlignment(HorizontalAlignment.CENTER);
        partStyle.setVerticalAlignment(VerticalAlignment.CENTER);

        int rowIdx = 0;

        // 标题（合并 A1: 末列）
        Row titleRow = sheet.createRow(rowIdx++);
        Cell t = titleRow.createCell(0);
        t.setCellValue((r.getEquipmentName() == null ? "" : r.getEquipmentName()) + " · 叶轮厚度测量");
        t.setCellStyle(titleStyle);
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, totalCols - 1));

        // 记录信息（合并）
        String info = "检修批次：" + nvl(r.getBatchName()) + "　检测日期：" + fmtDate(r.getInspectDate())
                + "　检测人：" + nvl(r.getInspector()) + "　审阅人：" + nvl(r.getReviewer());
        Row infoRow = sheet.createRow(rowIdx++);
        infoRow.setHeightInPoints(20);
        Cell ic = infoRow.createCell(0);
        ic.setCellValue(info);
        ic.setCellStyle(infoStyle);
        sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, totalCols - 1));

        // 备注
        if (StringUtils.hasText(r.getRemark())) {
            Row remarkRow = sheet.createRow(rowIdx++);
            Cell rc = remarkRow.createCell(0);
            rc.setCellValue("备注：" + r.getRemark());
            rc.setCellStyle(infoStyle);
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, totalCols - 1));
        }

        // 表头
        int headerIdx = rowIdx++;
        Row headerRow = sheet.createRow(headerIdx);
        String[] fixedHeaders = {"部位", "位置", "材质", "标准值(mm)"};
        for (int i = 0; i < fixedHeaders.length; i++) {
            Cell c = headerRow.createCell(i);
            c.setCellValue(fixedHeaders[i]);
            c.setCellStyle(headerStyle);
        }
        for (int i = 0; i < measurePoints.size(); i++) {
            Cell c = headerRow.createCell(4 + i);
            c.setCellValue(measurePoints.get(i));
            c.setCellStyle(headerStyle);
        }
        Cell avgH = headerRow.createCell(totalCols - 2);
        avgH.setCellValue("平均磨损(mm)");
        avgH.setCellStyle(headerStyle);
        Cell qH = headerRow.createCell(totalCols - 1);
        qH.setCellValue("是否合格");
        qH.setCellStyle(headerStyle);

        // 数据行（位置级矩阵）
        List<ExportRow> rows = toExportRows(points, r.getCheckItemType(), r.getEquipmentName(), measurePoints);
        int dataStart = rowIdx;
        String prevPart = null;
        for (ExportRow er : rows) {
            Row row = sheet.createRow(rowIdx++);
            boolean firstOfPart = !Objects.equals(er.part, prevPart);
            writeCell(row, 0, firstOfPart ? er.part : "", partStyle);
            writeCell(row, 1, er.positionNo, dataStyle);
            writeCell(row, 2, er.material, dataStyle);
            writeNumCell(row, 3, er.standardValue, dataStyle);
            for (int i = 0; i < measureCols; i++) {
                writeNumCell(row, 4 + i, er.measures.get(i), dataStyle);
            }
            writeNumCell(row, totalCols - 2, er.avgWear, dataStyle);
            writeCell(row, totalCols - 1, er.qualified, dataStyle);
            prevPart = er.part;
        }

        // 部位列合并
        mergePartColumn(sheet, rows, dataStart);
    }

    private void mergePartColumn(Sheet sheet, List<ExportRow> rows, int dataStart) {
        int i = 0;
        while (i < rows.size()) {
            int j = i;
            while (j + 1 < rows.size() && Objects.equals(rows.get(j + 1).part, rows.get(i).part)) {
                j++;
            }
            if (j > i) {
                sheet.addMergedRegion(new CellRangeAddress(dataStart + i, dataStart + j, 0, 0));
            }
            i = j + 1;
        }
    }

    private List<ExportRow> toExportRows(List<InspectionRecordPoint> points, String checkItemType, String equipmentName, List<String> measurePoints) {
        Map<String, ExportRow> map = new LinkedHashMap<>();
        int measureCols = measurePoints.size();
        for (InspectionRecordPoint p : points) {
            String key = (p.getPart() == null ? "" : p.getPart()) + "|" + (p.getPositionNo() == null ? "" : p.getPositionNo());
            ExportRow row = map.computeIfAbsent(key, k -> {
                ExportRow er = new ExportRow(measureCols);
                er.part = p.getPart();
                er.positionNo = p.getPositionNo();
                er.material = p.getMaterial();
                er.standardValue = p.getStandardValue();
                return er;
            });
            int idx = measureIndex(p.getMeasurePoint(), measurePoints);
            if (idx >= 0 && p.getActualValue() != null) {
                row.measures.set(idx, p.getActualValue());
            }
        }

        List<ExportRow> rows = new ArrayList<>(map.values());
        for (ExportRow er : rows) {
            List<BigDecimal> wears = new ArrayList<>();
            boolean anyUnqualified = false;
            boolean hasValue = false;
            if (er.standardValue != null) {
                BigDecimal std = er.standardValue;
                BigDecimal th = (er.part != null) ? findThreshold(checkItemType, equipmentName, er.part) : findThreshold(checkItemType, equipmentName, null);
                for (BigDecimal m : er.measures) {
                    if (m == null) continue;
                    hasValue = true;
                    BigDecimal wear = std.subtract(m).setScale(2, RoundingMode.HALF_UP);
                    wears.add(wear);
                    BigDecimal limit = std.multiply(th).divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
                    if (wear.compareTo(limit) > 0) anyUnqualified = true;
                }
            }
            if (!wears.isEmpty()) {
                BigDecimal sum = wears.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                er.avgWear = sum.divide(BigDecimal.valueOf(wears.size()), 2, RoundingMode.HALF_UP);
            }
            er.qualified = !hasValue ? "" : (anyUnqualified ? "不合格" : "合格");
        }
        return rows;
    }

    private int measureIndex(String mp, List<String> measurePoints) {
        if (mp == null) return -1;
        return measurePoints.indexOf(mp);
    }

    private CellStyle createExportStyle(Workbook wb, boolean header) {
        CellStyle style = wb.createCellStyle();
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        style.setAlignment(HorizontalAlignment.CENTER);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        if (header) {
            Font f = wb.createFont();
            f.setBold(true);
            style.setFont(f);
            style.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        }
        return style;
    }

    private void writeCell(Row row, int col, String value, CellStyle style) {
        Cell c = row.createCell(col);
        c.setCellValue(value == null ? "" : value);
        c.setCellStyle(style);
    }

    private void writeNumCell(Row row, int col, BigDecimal value, CellStyle style) {
        Cell c = row.createCell(col);
        if (value != null) {
            c.setCellValue(value.doubleValue());
        }
        c.setCellStyle(style);
    }

    private String nvl(String s) {
        return s == null || s.isEmpty() ? "—" : s;
    }

    private String fmtDate(LocalDate d) {
        return d == null ? "—" : d.toString();
    }

    private String buildSheetName(InspectionRecord r, Map<String, Integer> count) {
        String base = r.getEquipmentName() == null ? "测量记录" : r.getEquipmentName();
        base = base.replaceAll("[\\\\/:*?\\[\\]]", "").trim();
        if (base.length() > 28) base = base.substring(0, 28);
        int n = count.merge(base, 1, Integer::sum);
        return n == 1 ? base : base + "_" + n;
    }

    private static class ExportRow {
        String part;
        String positionNo;
        String material;
        BigDecimal standardValue;
        final List<BigDecimal> measures;
        BigDecimal avgWear;
        String qualified;

        ExportRow(int measureCols) {
            this.measures = new ArrayList<>(Collections.nCopies(measureCols, null));
        }
    }

    // ======================== Excel 导入 ========================

    @Transactional
    public InspectionDTO.ImportResultDTO importExcel(MultipartFile file) {
        InspectionDTO.ImportResultDTO result = new InspectionDTO.ImportResultDTO();
        result.setErrors(new ArrayList<>());
        int recordCount = 0;
        int pointCount = 0;

        try (InputStream is = file.getInputStream(); Workbook wb = new XSSFWorkbook(is)) {
            DataFormatter fmt = new DataFormatter();
            Map<String, BigDecimal> standardMap = buildStandardMap();

            for (int i = 0; i < wb.getNumberOfSheets(); i++) {
                Sheet sheet = wb.getSheetAt(i);
                String sheetName = normalizeEquipmentName(sheet.getSheetName());
                if ("备用".equals(sheet.getSheetName()) || !isFanSheet(sheetName)) {
                    continue;
                }
                int[] counts = parseFanSheet(sheet, fmt, sheetName, standardMap, result);
                recordCount += counts[0];
                pointCount += counts[1];
            }
        } catch (Exception e) {
            result.getErrors().add("解析失败: " + e.getMessage());
        }
        result.setRecordCount(recordCount);
        result.setPointCount(pointCount);
        result.setStandardCount(standardMapper.selectCount(null).intValue());
        return result;
    }

    private Map<String, BigDecimal> buildStandardMap() {
        Map<String, BigDecimal> map = new HashMap<>();
        for (InspectionStandard s : standardMapper.selectList(new LambdaQueryWrapper<InspectionStandard>()
                .eq(InspectionStandard::getCheckItemType, DEFAULT_ITEM_TYPE))) {
            map.put(s.getEquipmentName() + "|" + s.getPart(), s.getStandardValue());
        }
        return map;
    }

    /** 解析单个风机 sheet，返回 {记录数, 测点数} */
    private int[] parseFanSheet(Sheet sheet, DataFormatter fmt, String equipmentName,
                                Map<String, BigDecimal> standardMap, InspectionDTO.ImportResultDTO result) {
        int[] counts = new int[2];
        int rows = sheet.getPhysicalNumberOfRows();
        String batchName = null;
        String material = null;
        LocalDate inspectDate = null;
        String inspector = null;
        String reviewer = null;

        for (int r = 0; r < rows; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String c0 = fmt.formatCellValue(row.getCell(0)).trim();
            if (r == 0) batchName = extractBatchName(c0);
            if (c0.startsWith("材质")) material = fmt.formatCellValue(row.getCell(1)).trim();
            if (c0.startsWith("日期")) inspectDate = extractDate(fmt.formatCellValue(row.getCell(1)).trim(), batchName);
            if (c0.startsWith("检测人")) inspector = fmt.formatCellValue(row.getCell(1)).trim();
            if (c0.startsWith("审阅人")) reviewer = fmt.formatCellValue(row.getCell(1)).trim();
        }

        boolean hasStandardColumn = false;
        for (int r = 0; r < rows; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (Cell cell : row) {
                if ("标准值".equals(fmt.formatCellValue(cell).trim())) {
                    hasStandardColumn = true;
                    break;
                }
            }
            if (hasStandardColumn) break;
        }

        List<InspectionRecordPoint> points = new ArrayList<>();
        if (hasStandardColumn) {
            parseStructureA(sheet, fmt, equipmentName, batchName, material, inspectDate, standardMap, points);
        } else {
            parseStructureB(sheet, fmt, equipmentName, batchName, material, inspectDate, standardMap, points);
        }

        if (!points.isEmpty()) {
            InspectionRecord rec = new InspectionRecord();
            rec.setCheckItemType(DEFAULT_ITEM_TYPE);
            rec.setBatchName(batchName);
            rec.setEquipmentName(equipmentName);
            rec.setInspectDate(inspectDate);
            rec.setInspector(inspector);
            rec.setReviewer(reviewer);
            recordMapper.insert(rec);
            for (InspectionRecordPoint p : points) {
                p.setRecordId(rec.getId());
                pointMapper.insert(p);
            }
            counts[0] = 1;
            counts[1] = points.size();
        }
        return counts;
    }

    private void parseStructureA(Sheet sheet, DataFormatter fmt, String equipmentName, String batchName,
                                 String material, LocalDate inspectDate, Map<String, BigDecimal> standardMap,
                                 List<InspectionRecordPoint> points) {
        int rows = sheet.getPhysicalNumberOfRows();
        int headerRow = -1;
        for (int r = 0; r < rows; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            if ("标准值".equals(fmt.formatCellValue(row.getCell(1)).trim())) {
                headerRow = r;
                break;
            }
        }
        if (headerRow < 0) return;

        Row header = sheet.getRow(headerRow);
        String[] leftPoints = readMeasurePoints(header, fmt, 2, 4);
        String[] rightPoints = readMeasurePoints(header, fmt, 8, 10);

        for (int r = headerRow + 1; r < rows; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String label = fmt.formatCellValue(row.getCell(0)).trim();
            if (label.startsWith("审阅人") || label.startsWith("检测人") || label.isEmpty()) {
                if (label.startsWith("审阅人")) break;
                continue;
            }
            buildPointsFromRow(row, fmt, equipmentName, "叶片", label, material,
                    batchName, inspectDate, 1, new int[]{2, 3, 4}, leftPoints, standardMap, points);
            String rightLabel = fmt.formatCellValue(row.getCell(6)).trim();
            if (StringUtils.hasText(rightLabel)) {
                buildPointsFromRow(row, fmt, equipmentName, "耐磨复合衬板", rightLabel, material,
                        batchName, inspectDate, 7, new int[]{8, 9, 10}, rightPoints, standardMap, points);
            }
        }
    }

    private void parseStructureB(Sheet sheet, DataFormatter fmt, String equipmentName, String batchName,
                                 String material, LocalDate inspectDate, Map<String, BigDecimal> standardMap,
                                 List<InspectionRecordPoint> points) {
        int rows = sheet.getPhysicalNumberOfRows();
        int posRow = -1;
        for (int r = 0; r < rows; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            if ("主检测位置".equals(fmt.formatCellValue(row.getCell(0)).trim())) {
                posRow = r;
                break;
            }
        }
        if (posRow < 0) return;

        Row header = sheet.getRow(posRow);
        List<String> positions = new ArrayList<>();
        for (int c = 1; c <= 8; c++) {
            String v = fmt.formatCellValue(header.getCell(c)).trim();
            if (StringUtils.hasText(v) && !v.startsWith("主检测位置")) {
                positions.add(v);
            }
        }
        if (positions.isEmpty()) return;

        for (int r = posRow + 1; r < rows; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String label = fmt.formatCellValue(row.getCell(0)).trim();
            if (label.startsWith("审阅人") || label.startsWith("检测人")) break;
            if (label.isEmpty()) continue;
            if (label.startsWith("平均") || label.startsWith("磨损")) continue;

            String part = label.startsWith("蜗壳") ? "蜗壳" : (label.startsWith("叶片") ? "叶片" : null);
            if (part == null) continue;

            for (int ci = 0; ci < positions.size(); ci++) {
                String val = fmt.formatCellValue(row.getCell(ci + 1)).trim();
                if (!StringUtils.hasText(val)) continue;
                BigDecimal actual;
                try {
                    actual = new BigDecimal(val);
                } catch (NumberFormatException e) {
                    continue;
                }
                points.add(buildPoint(equipmentName, part, label, positions.get(ci), material,
                        standardMap.get(equipmentName + "|" + part), actual, batchName, inspectDate));
            }
        }
    }

    private void buildPointsFromRow(Row row, DataFormatter fmt, String equipmentName, String part, String label,
                                    String material, String batchName, LocalDate inspectDate,
                                    int stdCol, int[] measureCols, String[] measurePoints,
                                    Map<String, BigDecimal> standardMap, List<InspectionRecordPoint> points) {
        BigDecimal standard = null;
        String stdStr = fmt.formatCellValue(row.getCell(stdCol)).trim();
        if (StringUtils.hasText(stdStr)) {
            try {
                standard = new BigDecimal(stdStr);
            } catch (NumberFormatException ignored) {
            }
        }
        if (standard == null) {
            standard = standardMap.get(equipmentName + "|" + part);
        }

        for (int i = 0; i < measureCols.length; i++) {
            String val = fmt.formatCellValue(row.getCell(measureCols[i])).trim();
            if (!StringUtils.hasText(val)) continue;
            BigDecimal actual;
            try {
                actual = new BigDecimal(val);
            } catch (NumberFormatException e) {
                continue;
            }
            points.add(buildPoint(equipmentName, part, label, measurePoints[i], material,
                    standard, actual, batchName, inspectDate));
        }
    }

    private InspectionRecordPoint buildPoint(String equipmentName, String part, String positionNo, String measurePoint,
                                             String material, BigDecimal standard, BigDecimal actual,
                                             String batchName, LocalDate inspectDate) {
        InspectionRecordPoint p = new InspectionRecordPoint();
        p.setPart(part);
        p.setPositionNo(positionNo);
        p.setMeasurePoint(measurePoint);
        p.setMaterial(material);
        p.setStandardValue(standard);
        p.setActualValue(actual);
        computeWearAndQualified(p, DEFAULT_ITEM_TYPE, equipmentName);
        return p;
    }

    private String[] readMeasurePoints(Row header, DataFormatter fmt, int startCol, int endCol) {
        List<String> pts = new ArrayList<>();
        for (int c = startCol; c <= endCol; c++) {
            String v = fmt.formatCellValue(header.getCell(c)).trim();
            if (StringUtils.hasText(v) && !v.equals("标准值")) {
                pts.add(v);
            }
        }
        return pts.toArray(new String[0]);
    }

    private boolean isFanSheet(String name) {
        return name.contains("风机") || name.equals("煤磨排风机");
    }

    private String normalizeEquipmentName(String name) {
        if (name == null) return "";
        return name.replaceAll("[）)]\\s*$", "").trim();
    }

    private String extractBatchName(String title) {
        if (title == null) return null;
        Matcher m = Pattern.compile("(\\d{4}年[^风]*?检修)").matcher(title);
        return m.find() ? m.group(1) : null;
    }

    private LocalDate extractDate(String dateStr, String batchName) {
        if (dateStr == null || dateStr.isEmpty()) return null;
        Matcher m = Pattern.compile("(\\d{1,2})月(\\d{1,2})日").matcher(dateStr);
        if (!m.find()) return null;
        int year = LocalDate.now().getYear();
        Matcher ym = Pattern.compile("(\\d{4})").matcher(batchName == null ? "" : batchName);
        if (ym.find()) {
            try {
                year = Integer.parseInt(ym.group(1));
            } catch (NumberFormatException ignored) {
            }
        }
        try {
            return LocalDate.of(year, Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)));
        } catch (Exception e) {
            return null;
        }
    }

    // ======================== 辅助 ========================

    private InspectionDTO.RecordDTO toRecordDTO(InspectionRecord r) {
        InspectionDTO.RecordDTO dto = new InspectionDTO.RecordDTO();
        dto.setId(r.getId());
        dto.setCheckItemType(r.getCheckItemType());
        dto.setBatchName(r.getBatchName());
        dto.setEquipmentName(r.getEquipmentName());
        dto.setInspectDate(r.getInspectDate());
        dto.setInspector(r.getInspector());
        dto.setReviewer(r.getReviewer());
        dto.setRemark(r.getRemark());
        dto.setLayoutMode(r.getLayoutMode());
        dto.setMeasurePoints(parseMeasurePoints(r.getMeasurePoints()));
        dto.setPhotos(parseStringList(r.getPhotos()));
        dto.setCreatedAt(r.getCreatedAt());
        dto.setUpdatedAt(r.getUpdatedAt());
        return dto;
    }

    private InspectionDTO.PointDTO toPointDTO(InspectionRecordPoint p) {
        InspectionDTO.PointDTO dto = new InspectionDTO.PointDTO();
        dto.setId(p.getId());
        dto.setRecordId(p.getRecordId());
        dto.setPart(p.getPart());
        dto.setPositionNo(p.getPositionNo());
        dto.setMeasurePoint(p.getMeasurePoint());
        dto.setMaterial(p.getMaterial());
        dto.setStandardValue(p.getStandardValue());
        dto.setActualValue(p.getActualValue());
        dto.setWearValue(p.getWearValue());
        dto.setIsQualified(p.getIsQualified());
        return dto;
    }

    private InspectionDTO.UnqualifiedPointDTO toUnqualifiedDTO(InspectionRecordPoint p, InspectionRecord r) {
        InspectionDTO.UnqualifiedPointDTO dto = new InspectionDTO.UnqualifiedPointDTO();
        dto.setId(p.getId());
        dto.setRecordId(p.getRecordId());
        dto.setEquipmentName(r == null ? null : r.getEquipmentName());
        dto.setBatchName(r == null ? null : r.getBatchName());
        dto.setPart(p.getPart());
        dto.setPositionNo(p.getPositionNo());
        dto.setMeasurePoint(p.getMeasurePoint());
        dto.setStandardValue(p.getStandardValue());
        dto.setActualValue(p.getActualValue());
        dto.setWearValue(p.getWearValue());
        return dto;
    }

    private InspectionDTO.StandardDTO toStandardDTO(InspectionStandard s) {
        InspectionDTO.StandardDTO dto = new InspectionDTO.StandardDTO();
        dto.setId(s.getId());
        dto.setCheckItemType(s.getCheckItemType());
        dto.setEquipmentName(s.getEquipmentName());
        dto.setPart(s.getPart());
        dto.setPositionNo(s.getPositionNo());
        dto.setMaterial(s.getMaterial());
        dto.setStandardValue(s.getStandardValue());
        dto.setQualifiedThreshold(s.getQualifiedThreshold());
        dto.setRemark(s.getRemark());
        dto.setCreatedAt(s.getCreatedAt());
        dto.setUpdatedAt(s.getUpdatedAt());
        return dto;
    }
}
