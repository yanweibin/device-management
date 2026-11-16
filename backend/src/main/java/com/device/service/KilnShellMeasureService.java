package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.BusinessException;
import com.device.common.Result;
import com.device.dto.KilnShellMeasureDTO;
import com.device.entity.KilnShellMeasure;
import com.device.entity.KilnShellMeasureItem;
import com.device.mapper.KilnShellMeasureItemMapper;
import com.device.mapper.KilnShellMeasureMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 窑筒体厚度测量台账
 * 一条记录 = 一次定期测厚；明细一行 = 一个节段的一组测点（4 个测量点）
 */
@Service
@RequiredArgsConstructor
public class KilnShellMeasureService {

    /**
     * 磨损量预警阈值（%）：磨损量（原厚度 − 四点实测平均）超过**原厚度的 1/3** 即计为预警组。
     * 与前端 kilnShellShared.js 的 WEAR_WARN（100 / 3）保持一致。
     */
    private static final BigDecimal WEAR_WARN = new BigDecimal("100")
            .divide(new BigDecimal("3"), 6, RoundingMode.HALF_UP); // 33.333333
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    /** photos 列（JSON 数组字符串）与 List<String> 互转，约定与 InspectionService 一致 */
    private static final ObjectMapper JSON = new ObjectMapper();

    private final KilnShellMeasureMapper measureMapper;
    private final KilnShellMeasureItemMapper itemMapper;

    /** 统计结果（节段数 / 组数 / 已填组数 / 超阈值组数 / 负磨损组数） */
    private static class Stats {
        int sectionCount;
        int groupCount;
        int filledCount;
        int warnCount;
        int negativeCount;
    }

    // ==================== 查询 ====================

    /** 台账列表（分页，按测量日期倒序） */
    public Result<List<KilnShellMeasureDTO.RecordDTO>> list(int page, int pageSize, String drafter,
                                                            LocalDate startDate, LocalDate endDate) {
        LambdaQueryWrapper<KilnShellMeasure> w = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(drafter)) {
            w.like(KilnShellMeasure::getDrafter, drafter.trim());
        }
        if (startDate != null) {
            w.ge(KilnShellMeasure::getMeasureDate, startDate);
        }
        if (endDate != null) {
            w.le(KilnShellMeasure::getMeasureDate, endDate);
        }
        w.orderByDesc(KilnShellMeasure::getMeasureDate).orderByDesc(KilnShellMeasure::getId);

        IPage<KilnShellMeasure> pg = measureMapper.selectPage(new Page<>(page, pageSize), w);
        List<KilnShellMeasureDTO.RecordDTO> list = pg.getRecords().stream()
                .map(this::toRecord).collect(Collectors.toList());
        return Result.ok(list, pg.getTotal());
    }

    /** 记录详情（含节段与测点明细） */
    public KilnShellMeasureDTO.DetailDTO detail(Long id) {
        KilnShellMeasure m = measureMapper.selectById(id);
        if (m == null) {
            throw new BusinessException(404, "窑筒体测量记录不存在（id=" + id + "）");
        }
        KilnShellMeasureDTO.DetailDTO dto = new KilnShellMeasureDTO.DetailDTO();
        copyHeader(m, dto);
        dto.setPhotos(parseStringList(m.getPhotos()));

        List<KilnShellMeasureItem> items = itemMapper.selectList(
                new LambdaQueryWrapper<KilnShellMeasureItem>()
                        .eq(KilnShellMeasureItem::getMeasureId, id)
                        .orderByAsc(KilnShellMeasureItem::getSectionSeq)
                        .orderByAsc(KilnShellMeasureItem::getGroupIndex));

        // 按节段序号归并：一个节段 = 若干组测点
        Map<Integer, KilnShellMeasureDTO.SectionDTO> bySection = new LinkedHashMap<>();
        for (KilnShellMeasureItem it : items) {
            int seq = it.getSectionSeq() == null ? 0 : it.getSectionSeq();
            KilnShellMeasureDTO.SectionDTO sec = bySection.get(seq);
            if (sec == null) {
                sec = new KilnShellMeasureDTO.SectionDTO();
                sec.setSeq(seq);
                sec.setName(it.getSectionName());
                sec.setOriginalThickness(it.getOriginalThickness());
                sec.setExpectedThickness(it.getExpectedThickness());
                sec.setGroups(new ArrayList<>());
                bySection.put(seq, sec);
            }
            KilnShellMeasureDTO.GroupDTO g = new KilnShellMeasureDTO.GroupDTO();
            g.setP1(it.getP1());
            g.setP2(it.getP2());
            g.setP3(it.getP3());
            g.setP4(it.getP4());
            g.setAvgValue(it.getAvgValue());
            g.setWearPercent(it.getWearPercent());
            sec.getGroups().add(g);
        }
        dto.setSections(new ArrayList<>(bySection.values()));
        return dto;
    }

    // ==================== 写入 ====================

    @Transactional
    public Long create(KilnShellMeasureDTO.SaveRequest req) {
        Stats stats = new Stats();
        List<KilnShellMeasureDTO.SectionDTO> sections = normalize(req, stats);

        KilnShellMeasure m = new KilnShellMeasure();
        applyHeader(m, req, stats);
        measureMapper.insert(m);
        saveItems(m.getId(), sections);
        return m.getId();
    }

    @Transactional
    public void update(Long id, KilnShellMeasureDTO.SaveRequest req) {
        if (measureMapper.selectById(id) == null) {
            throw new BusinessException(404, "窑筒体测量记录不存在（id=" + id + "）");
        }
        Stats stats = new Stats();
        List<KilnShellMeasureDTO.SectionDTO> sections = normalize(req, stats);

        KilnShellMeasure m = new KilnShellMeasure();
        m.setId(id);
        applyHeader(m, req, stats);
        measureMapper.updateById(m);

        // 明细整体重建：先删后插，保证与前端提交的节段结构完全一致
        itemMapper.delete(new LambdaQueryWrapper<KilnShellMeasureItem>()
                .eq(KilnShellMeasureItem::getMeasureId, id));
        saveItems(id, sections);
    }

    @Transactional
    public void delete(Long id) {
        itemMapper.delete(new LambdaQueryWrapper<KilnShellMeasureItem>()
                .eq(KilnShellMeasureItem::getMeasureId, id));
        measureMapper.deleteById(id);
    }

    @Transactional
    public int deleteByIds(List<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return 0;
        }
        itemMapper.delete(new LambdaQueryWrapper<KilnShellMeasureItem>()
                .in(KilnShellMeasureItem::getMeasureId, ids));
        return measureMapper.deleteBatchIds(ids);
    }

    // ==================== 内部 ====================

    /**
     * 归一化节段：序号按数组顺序重排、名称补默认值、组数至少 1，
     * 同时计算每组的四点平均值与磨损量，并把统计写入 stats。
     */
    private List<KilnShellMeasureDTO.SectionDTO> normalize(KilnShellMeasureDTO.SaveRequest req, Stats stats) {
        List<KilnShellMeasureDTO.SectionDTO> sections =
                req.getSections() == null ? new ArrayList<>() : req.getSections();

        for (int i = 0; i < sections.size(); i++) {
            KilnShellMeasureDTO.SectionDTO s = sections.get(i);
            // 序号始终按数组顺序生成，避免前端传来重复序号导致读回时被合并
            s.setSeq(i + 1);
            if (!StringUtils.hasText(s.getName())) {
                s.setName("第" + (i + 1) + "节");
            }
            List<KilnShellMeasureDTO.GroupDTO> groups = s.getGroups();
            if (groups == null || groups.isEmpty()) {
                groups = new ArrayList<>();
                groups.add(new KilnShellMeasureDTO.GroupDTO());
                s.setGroups(groups);
            }
            for (KilnShellMeasureDTO.GroupDTO g : groups) {
                BigDecimal[] avgWear = evalGroup(s.getOriginalThickness(), g);
                g.setAvgValue(avgWear[0]);
                g.setWearPercent(avgWear[1]);
                stats.groupCount++;
                if (avgWear[0] != null) {
                    stats.filledCount++;
                }
                if (avgWear[1] != null) {
                    if (avgWear[1].compareTo(WEAR_WARN) > 0) {
                        stats.warnCount++;
                    }
                    if (avgWear[1].compareTo(BigDecimal.ZERO) < 0) {
                        stats.negativeCount++;
                    }
                }
            }
        }
        stats.sectionCount = sections.size();
        return sections;
    }

    /**
     * 平均厚度与磨损量%：**填几个算几个**（与前端 kilnShellShared.js 的 evalGroup 完全同口径）——
     * 一个测点都没填才返回 [null, null]；只填一部分时按已填测点求平均、照样算磨损量。
     * 这样「已填组数 / 磨损预警组数 / 异常增厚组数」三个统计都不再要求四点填全，
     * 现场一个一个测点地录也能立刻看出哪一组超标（用户 2026-09-25 确认的口径）。
     */
    private static BigDecimal[] evalGroup(BigDecimal original, KilnShellMeasureDTO.GroupDTO g) {
        List<BigDecimal> vals = new ArrayList<>(4);
        if (g.getP1() != null) vals.add(g.getP1());
        if (g.getP2() != null) vals.add(g.getP2());
        if (g.getP3() != null) vals.add(g.getP3());
        if (g.getP4() != null) vals.add(g.getP4());
        if (vals.isEmpty()) {
            return new BigDecimal[]{null, null};
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (BigDecimal v : vals) {
            sum = sum.add(v);
        }
        BigDecimal avg = sum.divide(new BigDecimal(vals.size()), 2, RoundingMode.HALF_UP);
        BigDecimal wear = null;
        if (original != null && original.compareTo(BigDecimal.ZERO) > 0) {
            wear = original.subtract(avg).multiply(HUNDRED)
                    .divide(original, 1, RoundingMode.HALF_UP);
        }
        return new BigDecimal[]{avg, wear};
    }

    private void applyHeader(KilnShellMeasure m, KilnShellMeasureDTO.SaveRequest req, Stats stats) {
        m.setMeasureDate(req.getMeasureDate());
        m.setDrafter(trim(req.getDrafter(), 50));
        m.setNotes(req.getNotes());
        m.setRemark(trim(req.getRemark(), 500));
        // 图片：前端已先调 /api/upload 拿到 url，这里只存 URL 列表（去空白/去重，空则存 null）
        m.setPhotos(serializeStringList(req.getPhotos()));
        m.setSectionCount(stats.sectionCount);
        m.setGroupCount(stats.groupCount);
        m.setFilledGroupCount(stats.filledCount);
        m.setWarnGroupCount(stats.warnCount);
        m.setNegativeGroupCount(stats.negativeCount);
    }

    private void saveItems(Long measureId, List<KilnShellMeasureDTO.SectionDTO> sections) {
        for (KilnShellMeasureDTO.SectionDTO s : sections) {
            List<KilnShellMeasureDTO.GroupDTO> groups = s.getGroups();
            if (groups == null || groups.isEmpty()) {
                continue;
            }
            for (int gi = 0; gi < groups.size(); gi++) {
                KilnShellMeasureDTO.GroupDTO g = groups.get(gi);
                KilnShellMeasureItem it = new KilnShellMeasureItem();
                it.setMeasureId(measureId);
                it.setSectionSeq(s.getSeq());
                it.setSectionName(trim(s.getName(), 100));
                it.setOriginalThickness(s.getOriginalThickness());
                it.setExpectedThickness(s.getExpectedThickness());
                it.setGroupIndex(gi + 1);
                it.setP1(g.getP1());
                it.setP2(g.getP2());
                it.setP3(g.getP3());
                it.setP4(g.getP4());
                it.setAvgValue(g.getAvgValue());
                it.setWearPercent(g.getWearPercent());
                itemMapper.insert(it);
            }
        }
    }

    private KilnShellMeasureDTO.RecordDTO toRecord(KilnShellMeasure m) {
        KilnShellMeasureDTO.RecordDTO dto = new KilnShellMeasureDTO.RecordDTO();
        copyHeader(m, dto);
        return dto;
    }

    private void copyHeader(KilnShellMeasure m, KilnShellMeasureDTO.RecordDTO dto) {
        dto.setId(m.getId());
        dto.setMeasureDate(m.getMeasureDate());
        dto.setDrafter(m.getDrafter());
        dto.setSectionCount(m.getSectionCount());
        dto.setGroupCount(m.getGroupCount());
        dto.setFilledGroupCount(m.getFilledGroupCount());
        dto.setWarnGroupCount(m.getWarnGroupCount());
        dto.setNegativeGroupCount(m.getNegativeGroupCount());
        dto.setPhotoCount(parseStringList(m.getPhotos()).size());
        dto.setNotes(m.getNotes());
        dto.setRemark(m.getRemark());
        dto.setCreatedAt(m.getCreatedAt());
        dto.setUpdatedAt(m.getUpdatedAt());
    }

    // ==================== 图片 URL 列表（JSON 数组列） ====================

    /**
     * List&lt;String&gt; → JSON 数组字符串；去空白、去重，空列表返回 null（不写 '[]'）。
     * 与 InspectionService#serializeStringList 保持同一约定。
     */
    private String serializeStringList(List<String> list) {
        List<String> cleaned = list == null ? new ArrayList<>()
                : list.stream().filter(StringUtils::hasText).map(String::trim).distinct()
                        .collect(Collectors.toList());
        if (cleaned.isEmpty()) {
            return null;
        }
        try {
            return JSON.writeValueAsString(cleaned);
        } catch (Exception e) {
            return null;
        }
    }

    /** JSON 数组字符串 → List&lt;String&gt;；空或解析失败一律返回空列表，绝不抛异常 */
    private List<String> parseStringList(String json) {
        if (!StringUtils.hasText(json)) {
            return new ArrayList<>();
        }
        try {
            List<String> list = JSON.readValue(json, new TypeReference<List<String>>() {});
            if (list == null) {
                return new ArrayList<>();
            }
            return list.stream().filter(StringUtils::hasText).map(String::trim).collect(Collectors.toList());
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    private static String trim(String v, int max) {
        if (v == null) {
            return null;
        }
        String t = v.trim();
        return t.length() <= max ? t : t.substring(0, max);
    }
}
