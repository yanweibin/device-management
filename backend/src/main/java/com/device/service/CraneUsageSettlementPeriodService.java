package com.device.service;

import com.device.dto.CraneUsageDTO;
import com.device.entity.CraneUsageSession;
import com.device.entity.CraneUsageSettlementPeriod;
import com.device.entity.CraneUsageSettlementPeriodSession;
import com.device.mapper.CraneUsageSessionMapper;
import com.device.mapper.CraneUsageSettlementPeriodMapper;
import com.device.mapper.CraneUsageSettlementPeriodSessionMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.CollectionUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 吊车使用记录结算时段服务
 * - 按半天分组、午休不计入间隔、2 小时内合并
 * - 生成并持久化结算时段及与原时段的关联
 * - 查询时连带返回包含的原时段明细
 */
@Service
@RequiredArgsConstructor
public class CraneUsageSettlementPeriodService {

    private static final LocalTime AM_END = LocalTime.of(12, 0);
    private static final LocalTime LUNCH_START = LocalTime.of(12, 0);
    private static final LocalTime LUNCH_END = LocalTime.of(13, 30);
    private static final int MAX_GAP_MINUTES = 120;

    private final CraneUsageSettlementPeriodMapper periodMapper;
    private final CraneUsageSettlementPeriodSessionMapper linkMapper;
    private final CraneUsageSessionMapper sessionMapper;
    private final ObjectMapper objectMapper;

    /**
     * 重新计算并保存某记录下的结算时段
     *
     * @param recordId 记录 ID
     * @param sessions 已保存的原时段（须已分配主键）
     * @param workOrders 按 sequenceNo 分组的作业单图片URL列表
     * @return 保存后的结算时段 DTO 列表
     */
    @Transactional
    public List<CraneUsageDTO.SettlementPeriodDTO> generateAndSave(Long recordId, List<CraneUsageSession> sessions,
                                                                    Map<Integer, List<String>> workOrders) {
        deleteByRecordId(recordId);

        if (CollectionUtils.isEmpty(sessions)) {
            return new ArrayList<>();
        }

        List<PeriodCalculationResult> results = calculatePeriods(recordId, sessions);
        System.out.println("DEBUG generateAndSave: workOrders=" + workOrders + " results=" + results.size());
        for (PeriodCalculationResult result : results) {
            periodMapper.insert(result.getPeriod());
            saveLinks(result.getPeriod().getId(), result.getSessionIds());

            // 保存作业单图片URL
            Integer seqNo = result.getPeriod().getSequenceNo();
            if (workOrders != null && workOrders.containsKey(seqNo)) {
                List<String> urls = workOrders.get(seqNo);
                if (!CollectionUtils.isEmpty(urls)) {
                    try {
                        String json = objectMapper.writeValueAsString(urls);
                        periodMapper.updateWorkOrderUrls(result.getPeriod().getId(), json);
                    } catch (Exception e) {
                        // 忽略，不影响主流程
                    }
                }
            }
        }

        return getByRecordId(recordId);
    }

    /**
     * 根据记录 ID 查询结算时段（含原时段明细）
     */
    @Transactional(readOnly = true)
    public List<CraneUsageDTO.SettlementPeriodDTO> getByRecordId(Long recordId) {
        List<CraneUsageSettlementPeriod> periods = periodMapper.selectByRecordId(recordId);
        if (periods.isEmpty()) {
            return new ArrayList<>();
        }

        List<Long> allSessionIds = new ArrayList<>();
        for (CraneUsageSettlementPeriod period : periods) {
            allSessionIds.addAll(linkMapper.selectSessionIdsByPeriodId(period.getId()));
        }

        Map<Long, CraneUsageSession> sessionMap;
        if (allSessionIds.isEmpty()) {
            sessionMap = Map.of();
        } else {
            sessionMap = sessionMapper.selectBatchIds(allSessionIds).stream()
                    .collect(Collectors.toMap(CraneUsageSession::getId, s -> s));
        }

        List<CraneUsageDTO.SettlementPeriodDTO> result = new ArrayList<>();
        for (CraneUsageSettlementPeriod period : periods) {
            List<Long> sessionIds = linkMapper.selectSessionIdsByPeriodId(period.getId());
            List<CraneUsageSession> includedSessions = sessionIds.stream()
                    .map(sessionMap::get)
                    .filter(s -> s != null)
                    .sorted(Comparator.comparing(CraneUsageSession::getStartTime)
                            .thenComparing(CraneUsageSession::getEndTime))
                    .collect(Collectors.toList());
            result.add(toDto(period, includedSessions));
        }
        return result;
    }

    /**
     * 批量查询多个记录的结算时段
     *
     * @param recordIds 记录 ID 列表
     * @return Map<recordId, List<SettlementPeriodDTO>>
     */
    @Transactional(readOnly = true)
    public Map<Long, List<CraneUsageDTO.SettlementPeriodDTO>> getByRecordIds(List<Long> recordIds) {
        return recordIds.stream()
                .distinct()
                .collect(Collectors.toMap(id -> id, this::getByRecordId, (a, b) -> a, LinkedHashMap::new));
    }

    /**
     * 删除某记录下的全部结算时段及关联
     */
    @Transactional
    public void deleteByRecordId(Long recordId) {
        List<CraneUsageSettlementPeriod> oldPeriods = periodMapper.selectByRecordId(recordId);
        for (CraneUsageSettlementPeriod period : oldPeriods) {
            linkMapper.deleteByPeriodId(period.getId());
        }
        periodMapper.deleteByRecordId(recordId);
    }

    // ======================== 结算算法 ========================

    private List<PeriodCalculationResult> calculatePeriods(Long recordId, List<CraneUsageSession> sessions) {
        // 计算全局部门使用时间（分母：同一天、同一车牌号所有session时长之和）
        Map<String, BigDecimal> globalByWorkshop = new LinkedHashMap<>();
        BigDecimal globalTotal = BigDecimal.ZERO;
        for (CraneUsageSession s : sessions) {
            if (s.getStartTime() == null || s.getEndTime() == null) {
                continue;
            }
            String ws = s.getWorkshop() != null ? s.getWorkshop().trim() : "";
            if (ws.isEmpty()) ws = "未指定";
            BigDecimal dur = s.getDurationHours() != null ? s.getDurationHours() : BigDecimal.ZERO;
            globalByWorkshop.merge(ws, dur, BigDecimal::add);
            globalTotal = globalTotal.add(dur);
        }

        List<CraneUsageSession> morning = new ArrayList<>();
        List<CraneUsageSession> afternoon = new ArrayList<>();

        for (CraneUsageSession session : sessions) {
            if (session.getStartTime() == null || session.getEndTime() == null) {
                continue;
            }
            if (session.getStartTime().isBefore(AM_END)) {
                morning.add(session);
            } else {
                afternoon.add(session);
            }
        }

        List<PeriodCalculationResult> result = new ArrayList<>();
        int sequenceNo = 1;

        List<CraneUsageSession>[] groups = new List[]{morning, afternoon};
        for (List<CraneUsageSession> group : groups) {
            if (group.isEmpty()) {
                continue;
            }
            List<CraneUsageSession> sorted = group.stream()
                    .sorted(Comparator.comparing(CraneUsageSession::getStartTime)
                            .thenComparing(CraneUsageSession::getEndTime))
                    .collect(Collectors.toList());

            List<CraneUsageSession> current = new ArrayList<>();
            current.add(sorted.get(0));

            for (int i = 1; i < sorted.size(); i++) {
                CraneUsageSession next = sorted.get(i);
                LocalTime currentEnd = maxEndTime(current);

                if (next.getStartTime().isBefore(currentEnd)) {
                    current.add(next);
                } else {
                    long gap = effectiveGap(currentEnd, next.getStartTime());
                    if (gap <= MAX_GAP_MINUTES) {
                        current.add(next);
                    } else {
                        result.add(finalizePeriod(recordId, current, sequenceNo));
                        sequenceNo++;
                        current = new ArrayList<>();
                        current.add(next);
                    }
                }
            }

            if (!current.isEmpty()) {
                result.add(finalizePeriod(recordId, current, sequenceNo));
                sequenceNo++;
            }
        }

        // 部门占比累加：同一天同一车牌号，同部门跨时段累加
        String accumulatedUsageJson = null;
        if (globalTotal.compareTo(BigDecimal.ZERO) > 0) {
            List<Map<String, Object>> list = new ArrayList<>();
            for (Map.Entry<String, BigDecimal> entry : globalByWorkshop.entrySet()) {
                BigDecimal proportion = entry.getValue()
                        .divide(globalTotal, 4, RoundingMode.HALF_UP);
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("workshop", entry.getKey());
                item.put("durationHours", entry.getValue());
                item.put("proportion", proportion);
                list.add(item);
            }
            try {
                accumulatedUsageJson = objectMapper.writeValueAsString(list);
            } catch (Exception e) {
                accumulatedUsageJson = null;
            }
        }
        for (PeriodCalculationResult r : result) {
            r.getPeriod().setWorkshopUsage(accumulatedUsageJson);
        }

        return result;
    }

    private long effectiveGap(LocalTime endTime, LocalTime startTime) {
        long actualGap = Duration.between(endTime, startTime).toMinutes();
        if (actualGap <= 0) {
            return 0;
        }
        long lunchOverlap = overlapMinutes(endTime, startTime, LUNCH_START, LUNCH_END);
        // 午休是硬分割线：间隙含午休则强制分拆，阻止跨午休合并
        if (lunchOverlap > 0) {
            return MAX_GAP_MINUTES + 1;
        }
        return actualGap;
    }

    private long overlapMinutes(LocalTime aStart, LocalTime aEnd, LocalTime bStart, LocalTime bEnd) {
        LocalTime start = aStart.isAfter(bStart) ? aStart : bStart;
        LocalTime end = aEnd.isBefore(bEnd) ? aEnd : bEnd;
        if (end.isAfter(start)) {
            return Duration.between(start, end).toMinutes();
        }
        return 0;
    }

    private LocalTime maxEndTime(List<CraneUsageSession> sessions) {
        return sessions.stream()
                .map(CraneUsageSession::getEndTime)
                .max(Comparator.naturalOrder())
                .orElse(sessions.get(0).getEndTime());
    }

    private PeriodCalculationResult finalizePeriod(Long recordId, List<CraneUsageSession> includedSessions, int sequenceNo) {
        List<CraneUsageSession> sorted = includedSessions.stream()
                .sorted(Comparator.comparing(CraneUsageSession::getStartTime)
                        .thenComparing(CraneUsageSession::getEndTime))
                .collect(Collectors.toList());

        CraneUsageSession first = sorted.get(0);
        CraneUsageSession last = sorted.stream()
                .max(Comparator.comparing(CraneUsageSession::getEndTime))
                .orElse(first);

        LocalTime startTime = first.getStartTime();
        LocalTime endTime = last.getEndTime();
        long minutes = Duration.between(startTime, endTime).toMinutes();

        // 扣除每个相邻 session 间隙中与午休时段重叠的时间
        for (int i = 0; i < sorted.size() - 1; i++) {
            LocalTime gapStart = sorted.get(i).getEndTime();
            LocalTime gapEnd = sorted.get(i + 1).getStartTime();
            if (gapStart.isBefore(gapEnd)) {
                long lunchOverlap = overlapMinutes(gapStart, gapEnd, LUNCH_START, LUNCH_END);
                minutes -= lunchOverlap;
            }
        }

        BigDecimal totalDurationHours = BigDecimal.valueOf(minutes)
                .divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);

        CraneUsageSettlementPeriod period = new CraneUsageSettlementPeriod();
        period.setRecordId(recordId);
        period.setSequenceNo(sequenceNo);
        period.setStartTime(startTime);
        period.setEndTime(endTime);
        period.setTotalDurationHours(totalDurationHours);
        period.setStartPhotoUrl(first.getStartPhotoUrl());
        period.setEndPhotoUrl(last.getEndPhotoUrl());
        period.setIncludedSessionCount(sorted.size());

        List<Long> sessionIds = sorted.stream()
                .map(CraneUsageSession::getId)
                .collect(Collectors.toList());

        return new PeriodCalculationResult(period, sessionIds);
    }

    // ======================== 数据持久化辅助 ========================

    private void saveLinks(Long periodId, List<Long> sessionIds) {
        for (Long sessionId : sessionIds) {
            CraneUsageSettlementPeriodSession link = new CraneUsageSettlementPeriodSession();
            link.setPeriodId(periodId);
            link.setSessionId(sessionId);
            linkMapper.insert(link);
        }
    }

    private CraneUsageDTO.SettlementPeriodDTO toDto(CraneUsageSettlementPeriod period, List<CraneUsageSession> includedSessions) {
        CraneUsageDTO.SettlementPeriodDTO dto = new CraneUsageDTO.SettlementPeriodDTO();
        dto.setId(period.getId());
        dto.setRecordId(period.getRecordId());
        dto.setSequenceNo(period.getSequenceNo());
        dto.setStartTime(period.getStartTime());
        dto.setEndTime(period.getEndTime());
        dto.setTotalDurationHours(period.getTotalDurationHours());
        dto.setStartPhotoUrl(period.getStartPhotoUrl());
        dto.setEndPhotoUrl(period.getEndPhotoUrl());
        dto.setIncludedSessionCount(period.getIncludedSessionCount());
        // 解析作业单图片URL JSON
        if (period.getWorkOrderUrls() != null && !period.getWorkOrderUrls().isEmpty()) {
            try {
                List<String> urls = objectMapper.readValue(period.getWorkOrderUrls(), new TypeReference<List<String>>() {});
                dto.setWorkOrderUrls(urls);
            } catch (Exception e) {
                dto.setWorkOrderUrls(new ArrayList<>());
            }
        } else {
            dto.setWorkOrderUrls(new ArrayList<>());
        }
        dto.setIncludedSessions(includedSessions.stream()
                .map(this::toSessionDto)
                .collect(Collectors.toList()));
        // 解析部门使用时间占比
        if (period.getWorkshopUsage() != null && !period.getWorkshopUsage().isEmpty()) {
            try {
                List<CraneUsageDTO.WorkshopUsageDTO> wuList = objectMapper.readValue(
                        period.getWorkshopUsage(), new TypeReference<List<CraneUsageDTO.WorkshopUsageDTO>>() {});
                dto.setWorkshopUsage(wuList);
            } catch (Exception e) {
                dto.setWorkshopUsage(new ArrayList<>());
            }
        } else {
            dto.setWorkshopUsage(new ArrayList<>());
        }
        return dto;
    }

    private CraneUsageDTO.SessionDTO toSessionDto(CraneUsageSession session) {
        CraneUsageDTO.SessionDTO dto = new CraneUsageDTO.SessionDTO();
        dto.setId(session.getId());
        dto.setRecordId(session.getRecordId());
        dto.setContent(session.getContent());
        dto.setOperator(session.getOperator());
        dto.setStartTime(session.getStartTime());
        dto.setEndTime(session.getEndTime());
        dto.setDurationHours(session.getDurationHours());
        dto.setStartPhotoUrl(session.getStartPhotoUrl());
        dto.setEndPhotoUrl(session.getEndPhotoUrl());
        dto.setWorkOrderUrl(session.getWorkOrderUrl());
        dto.setSortOrder(session.getSortOrder());
        dto.setCreatedAt(session.getCreatedAt());
        dto.setUpdatedAt(session.getUpdatedAt());
        return dto;
    }

    /**
     * 结算时段计算中间结果：包含 period 实体及关联的 sessionId 列表
     */
    private static class PeriodCalculationResult {
        private final CraneUsageSettlementPeriod period;
        private final List<Long> sessionIds;

        PeriodCalculationResult(CraneUsageSettlementPeriod period, List<Long> sessionIds) {
            this.period = period;
            this.sessionIds = sessionIds;
        }

        CraneUsageSettlementPeriod getPeriod() {
            return period;
        }

        List<Long> getSessionIds() {
            return sessionIds;
        }
    }
}
