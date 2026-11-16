package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.device.dto.CraneUsageDTO;
import com.device.entity.CraneUsageRecord;
import com.device.entity.CraneUsageSession;
import com.device.mapper.CraneUsageRecordMapper;
import com.device.mapper.CraneUsageSessionMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 吊车使用记录业务层
 * - 主从 CRUD（写操作整体 @Transactional，更新时先删旧 sessions 再插新）
 * - 分组树查询（年→月→日→车牌 四级嵌套）
 * - 常用车牌（历史去重）
 * - 时长由后端按 end-start 重算（1 位小数），并校验 end ≥ start
 */
@Service
@RequiredArgsConstructor
public class CraneUsageService {

    private final CraneUsageRecordMapper recordMapper;
    private final CraneUsageSessionMapper sessionMapper;
    private final CraneUsageSettlementPeriodService settlementPeriodService;

    // ======================== 分组树查询 ========================

    public List<CraneUsageDTO.GroupNode> getGroupedTree(Integer year, Integer month, String keyword, String workshop) {
        LambdaQueryWrapper<CraneUsageRecord> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(workshop)) {
            wrapper.eq(CraneUsageRecord::getWorkshop, workshop);
        }
        if (StringUtils.hasText(keyword)) {
            List<Long> contentRecordIds = sessionMapper.selectList(
                    new LambdaQueryWrapper<CraneUsageSession>()
                            .like(CraneUsageSession::getContent, keyword)
                            .select(CraneUsageSession::getRecordId)
            ).stream().map(CraneUsageSession::getRecordId).distinct().collect(Collectors.toList());

            wrapper.and(w -> {
                w.like(CraneUsageRecord::getPlateNo, keyword);
                if (!contentRecordIds.isEmpty()) {
                    w.or().in(CraneUsageRecord::getId, contentRecordIds);
                }
            });
        }
        if (year != null) {
            wrapper.apply("YEAR(use_date) = {0}", year);
        }
        if (month != null) {
            wrapper.apply("MONTH(use_date) = {0}", month);
        }
        wrapper.orderByAsc(CraneUsageRecord::getUseDate).orderByAsc(CraneUsageRecord::getPlateNo);

        List<CraneUsageRecord> records = recordMapper.selectList(wrapper);

        // 批量加载所有相关 sessions，避免 N+1
        Map<Long, List<CraneUsageDTO.SessionDTO>> sessionMap = new HashMap<>();
        if (!records.isEmpty()) {
            List<Long> ids = records.stream().map(CraneUsageRecord::getId).collect(Collectors.toList());
            List<CraneUsageSession> allSessions = sessionMapper.selectList(
                    new LambdaQueryWrapper<CraneUsageSession>()
                            .in(CraneUsageSession::getRecordId, ids)
                            .orderByAsc(CraneUsageSession::getSortOrder)
            );
            for (CraneUsageSession s : allSessions) {
                sessionMap.computeIfAbsent(s.getRecordId(), k -> new ArrayList<>()).add(toSessionDTO(s));
            }
        }

        // 构建 年 -> 月 -> 日 -> 车牌 结构
        Map<Integer, Map<Integer, Map<Integer, Map<String, List<CraneUsageRecord>>>>> structure =
                new TreeMap<>();
        for (CraneUsageRecord r : records) {
            LocalDate d = r.getUseDate();
            int y = d.getYear();
            int m = d.getMonthValue();
            int day = d.getDayOfMonth();
            String plate = r.getPlateNo() == null ? "" : r.getPlateNo();
            structure
                    .computeIfAbsent(y, k -> new TreeMap<>())
                    .computeIfAbsent(m, k -> new TreeMap<>())
                    .computeIfAbsent(day, k -> new TreeMap<>())
                    .computeIfAbsent(plate, k -> new ArrayList<>())
                    .add(r);
        }

        List<CraneUsageDTO.GroupNode> yearNodes = new ArrayList<>();
        for (Map.Entry<Integer, Map<Integer, Map<Integer, Map<String, List<CraneUsageRecord>>>>> yEntry : structure.entrySet()) {
            CraneUsageDTO.GroupNode yearNode = new CraneUsageDTO.GroupNode();
            yearNode.setLevel("year");
            yearNode.setKey("year-" + yEntry.getKey());
            yearNode.setLabel(yEntry.getKey() + "年");
            long yearCount = 0;
            List<CraneUsageDTO.GroupNode> monthNodes = new ArrayList<>();
            for (Map.Entry<Integer, Map<Integer, Map<String, List<CraneUsageRecord>>>> mEntry : yEntry.getValue().entrySet()) {
                CraneUsageDTO.GroupNode monthNode = new CraneUsageDTO.GroupNode();
                monthNode.setLevel("month");
                monthNode.setKey("month-" + yEntry.getKey() + "-" + mEntry.getKey());
                monthNode.setLabel(mEntry.getKey() + "月");
                long monthCount = 0;
                List<CraneUsageDTO.GroupNode> dayNodes = new ArrayList<>();
                for (Map.Entry<Integer, Map<String, List<CraneUsageRecord>>> dEntry : mEntry.getValue().entrySet()) {
                    CraneUsageDTO.GroupNode dayNode = new CraneUsageDTO.GroupNode();
                    dayNode.setLevel("day");
                    dayNode.setKey("day-" + yEntry.getKey() + "-" + mEntry.getKey() + "-" + dEntry.getKey());
                    dayNode.setLabel(String.format("%02d-%02d", mEntry.getKey(), dEntry.getKey()));
                    long dayCount = 0;
                    List<CraneUsageDTO.GroupNode> plateNodes = new ArrayList<>();
                    for (Map.Entry<String, List<CraneUsageRecord>> pEntry : dEntry.getValue().entrySet()) {
                        CraneUsageDTO.GroupNode plateNode = new CraneUsageDTO.GroupNode();
                        plateNode.setLevel("plate");
                        plateNode.setKey("plate-" + dayNode.getKey() + "-" + pEntry.getKey());
                        plateNode.setLabel(pEntry.getKey());
                        List<CraneUsageDTO.RecordDTO> recordDTOs = pEntry.getValue().stream()
                                .map(r -> toRecordDTO(r, sessionMap.getOrDefault(r.getId(), Collections.emptyList())))
                                .collect(Collectors.toList());
                        plateNode.setRecords(recordDTOs);
                        plateNode.setCount((long) recordDTOs.size());
                        plateNodes.add(plateNode);
                        dayCount += recordDTOs.size();
                    }
                    dayNode.setChildren(plateNodes);
                    dayNode.setCount(dayCount);
                    dayNodes.add(dayNode);
                    monthCount += dayCount;
                }
                monthNode.setChildren(dayNodes);
                monthNode.setCount(monthCount);
                monthNodes.add(monthNode);
                yearCount += monthCount;
            }
            yearNode.setChildren(monthNodes);
            yearNode.setCount(yearCount);
            yearNodes.add(yearNode);
        }
        return yearNodes;
    }

    // ======================== 记录 CRUD ========================

    public CraneUsageDTO.RecordDTO getRecordDetail(Long id) {
        CraneUsageRecord rec = recordMapper.selectById(id);
        if (rec == null) return null;
        List<CraneUsageSession> sessions = sessionMapper.selectList(
                new LambdaQueryWrapper<CraneUsageSession>()
                        .eq(CraneUsageSession::getRecordId, id)
                        .orderByAsc(CraneUsageSession::getSortOrder)
        );
        List<CraneUsageDTO.SessionDTO> sessionDTOs = sessions.stream()
                .map(this::toSessionDTO)
                .collect(Collectors.toList());
        CraneUsageDTO.RecordDTO dto = toRecordDTO(rec, sessionDTOs);
        dto.setSettlementPeriods(settlementPeriodService.getByRecordId(id));
        return dto;
    }

    @Transactional
    public Long createRecord(CraneUsageDTO.CreateRequest req) {
        validateRequest(req);
        CraneUsageRecord rec = new CraneUsageRecord();
        rec.setUseDate(req.getUseDate());
        rec.setPlateNo(req.getPlateNo());
        rec.setWorkshop(req.getWorkshop());
        rec.setSpec(req.getSpec());
        rec.setRemark(req.getRemark());
        recordMapper.insert(rec);
        List<CraneUsageSession> savedSessions = saveSessions(rec.getId(), req.getSessions());
        Map<Integer, List<String>> workOrders = new HashMap<>();
        if (req.getSettlementWorkOrders() != null) {
            req.getSettlementWorkOrders().forEach((key, val) -> {
                try { workOrders.put(Integer.parseInt(key), val); } catch (NumberFormatException ignored) {}
            });
        }
        settlementPeriodService.generateAndSave(rec.getId(), savedSessions, workOrders);
        return rec.getId();
    }

    @Transactional
    public void updateRecord(Long id, CraneUsageDTO.CreateRequest req) {
        CraneUsageRecord rec = recordMapper.selectById(id);
        if (rec == null) throw new IllegalArgumentException("吊车使用记录不存在");
        validateRequest(req);
        rec.setUseDate(req.getUseDate());
        rec.setPlateNo(req.getPlateNo());
        rec.setWorkshop(req.getWorkshop());
        rec.setSpec(req.getSpec());
        rec.setRemark(req.getRemark());
        recordMapper.updateById(rec);
        // 先删除旧 sessions，再插入新 sessions（覆盖编辑场景的增删）
        sessionMapper.delete(new LambdaQueryWrapper<CraneUsageSession>().eq(CraneUsageSession::getRecordId, id));
        List<CraneUsageSession> savedSessions = saveSessions(id, req.getSessions());
        Map<Integer, List<String>> workOrders = new HashMap<>();
        if (req.getSettlementWorkOrders() != null) {
            req.getSettlementWorkOrders().forEach((key, val) -> {
                try { workOrders.put(Integer.parseInt(key), val); } catch (NumberFormatException ignored) {}
            });
        }
        settlementPeriodService.generateAndSave(id, savedSessions, workOrders);
    }

    @Transactional
    public void deleteRecord(Long id) {
        settlementPeriodService.deleteByRecordId(id);
        sessionMapper.delete(new LambdaQueryWrapper<CraneUsageSession>().eq(CraneUsageSession::getRecordId, id));
        recordMapper.deleteById(id);
    }

    // ======================== 常用车牌（历史去重） ========================

    public List<String> getCommonLicenses(Integer limit) {
        List<CraneUsageRecord> recs = recordMapper.selectList(
                new LambdaQueryWrapper<CraneUsageRecord>()
                        .select(CraneUsageRecord::getPlateNo, CraneUsageRecord::getCreatedAt)
                        .isNotNull(CraneUsageRecord::getPlateNo)
                        .ne(CraneUsageRecord::getPlateNo, "")
                        .orderByDesc(CraneUsageRecord::getCreatedAt)
        );
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (CraneUsageRecord r : recs) {
            if (StringUtils.hasText(r.getPlateNo())) {
                seen.add(r.getPlateNo());
            }
        }
        List<String> result = new ArrayList<>(seen);
        if (limit != null && limit > 0 && result.size() > limit) {
            result = result.subList(0, limit);
        }
        return result;
    }

    public List<CraneUsageDTO.SettlementPeriodDTO> getSettlementPeriods(Long recordId) {
        return settlementPeriodService.getByRecordId(recordId);
    }

    // ======================== 辅助方法 ========================

    private void validateRequest(CraneUsageDTO.CreateRequest req) {
        if (req.getUseDate() == null) {
            throw new IllegalArgumentException("使用日期不能为空");
        }
        if (!StringUtils.hasText(req.getPlateNo())) {
            throw new IllegalArgumentException("车牌号不能为空");
        }
        if (!StringUtils.hasText(req.getWorkshop())) {
            throw new IllegalArgumentException("使用部门不能为空");
        }
        if (req.getSessions() == null || req.getSessions().isEmpty()) {
            throw new IllegalArgumentException("至少填写一个使用时段");
        }
    }

    private List<CraneUsageSession> saveSessions(Long recordId, List<CraneUsageDTO.SessionDTO> sessions) {
        List<CraneUsageSession> saved = new ArrayList<>();
        if (sessions == null) return saved;
        for (int i = 0; i < sessions.size(); i++) {
            CraneUsageDTO.SessionDTO s = sessions.get(i);
            if (s.getStartTime() == null || s.getEndTime() == null) {
                throw new IllegalArgumentException("时段开始时间和结束时间均不能为空");
            }
            if (s.getEndTime().isBefore(s.getStartTime())) {
                throw new IllegalArgumentException("结束时间须不早于开始时间");
            }
            if (!StringUtils.hasText(s.getOperator())) {
                throw new IllegalArgumentException("每个时段的负责人不能为空");
            }
            // 后端按 end-start 重算时长（小时，1 位小数）
            long minutes = Duration.between(s.getStartTime(), s.getEndTime()).toMinutes();
            BigDecimal duration = BigDecimal.valueOf(minutes)
                    .divide(BigDecimal.valueOf(60), 1, RoundingMode.HALF_UP);

            CraneUsageSession entity = new CraneUsageSession();
            entity.setRecordId(recordId);
            entity.setContent(s.getContent());
            entity.setOperator(s.getOperator());
            entity.setStartTime(s.getStartTime());
            entity.setEndTime(s.getEndTime());
            entity.setDurationHours(duration);
            entity.setStartPhotoUrl(s.getStartPhotoUrl());
            entity.setEndPhotoUrl(s.getEndPhotoUrl());
            entity.setWorkOrderUrl(s.getWorkOrderUrl());
            entity.setWorkshop(s.getWorkshop());
            entity.setSortOrder(i);
            sessionMapper.insert(entity);
            saved.add(entity);
        }
        return saved;
    }

    private CraneUsageDTO.RecordDTO toRecordDTO(CraneUsageRecord r, List<CraneUsageDTO.SessionDTO> sessions) {
        CraneUsageDTO.RecordDTO dto = new CraneUsageDTO.RecordDTO();
        dto.setId(r.getId());
        dto.setUseDate(r.getUseDate());
        dto.setPlateNo(r.getPlateNo());
        dto.setWorkshop(r.getWorkshop());
        dto.setSpec(r.getSpec());
        dto.setRemark(r.getRemark());
        dto.setCreatedAt(r.getCreatedAt());
        dto.setUpdatedAt(r.getUpdatedAt());
        dto.setSessions(sessions);
        return dto;
    }

    private CraneUsageDTO.SessionDTO toSessionDTO(CraneUsageSession s) {
        CraneUsageDTO.SessionDTO dto = new CraneUsageDTO.SessionDTO();
        dto.setId(s.getId());
        dto.setRecordId(s.getRecordId());
        dto.setContent(s.getContent());
        dto.setOperator(s.getOperator());
        dto.setStartTime(s.getStartTime());
        dto.setEndTime(s.getEndTime());
        dto.setDurationHours(s.getDurationHours());
        dto.setStartPhotoUrl(s.getStartPhotoUrl());
        dto.setEndPhotoUrl(s.getEndPhotoUrl());
        dto.setWorkOrderUrl(s.getWorkOrderUrl());
        dto.setWorkshop(s.getWorkshop());
        dto.setSortOrder(s.getSortOrder());
        dto.setCreatedAt(s.getCreatedAt());
        dto.setUpdatedAt(s.getUpdatedAt());
        return dto;
    }
}
