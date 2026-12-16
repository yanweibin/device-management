package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.Result;
import com.device.common.BusinessException;
import com.device.dto.OverhaulDTO;
import com.device.entity.*;
import com.device.mapper.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.net.URL;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

@Service
@RequiredArgsConstructor
public class OverhaulService {

    private final OverhaulPlanMapper planMapper;
    private final OverhaulItemMapper itemMapper;
    private final OverhaulDailyLogMapper dailyLogMapper;
    private final OverhaulPhotoMapper photoMapper;
    private final OverhaulSparePartMapper sparePartMapper;
    private final OverhaulSafetyPermitMapper permitMapper;
    private final AcceptanceAttachmentMapper acceptanceAttachmentMapper;
    private final EmergencyRepairMapper emergencyRepairMapper;
    private final EquipmentMapper equipmentMapper;
    private final ConstructionNoticeService constructionNoticeService;
    private final ConstructionNoticeMapper constructionNoticeMapper;
    private final AcceptanceRecordMapper acceptanceRecordMapper;

    // ======================== 计划管理 ========================

    public Result<List<OverhaulDTO.PlanDTO>> listPlans(int page, int pageSize,
                                                        String keyword, String status,
                                                        LocalDate startDateFrom, LocalDate startDateTo) {
        LambdaQueryWrapper<OverhaulPlan> wrapper = new LambdaQueryWrapper<OverhaulPlan>()
                .orderByDesc(OverhaulPlan::getStartDate);

        // 关键词搜索（计划名称）
        if (StringUtils.hasText(keyword)) {
            wrapper.like(OverhaulPlan::getPlanName, keyword);
        }

        // 状态筛选
        if (StringUtils.hasText(status) && !"all".equals(status)) {
            wrapper.eq(OverhaulPlan::getStatus, status);
        }

        // 停窑日期范围筛选
        if (startDateFrom != null) {
            wrapper.ge(OverhaulPlan::getStartDate, startDateFrom);
        }
        if (startDateTo != null) {
            wrapper.le(OverhaulPlan::getStartDate, startDateTo);
        }

        IPage<OverhaulPlan> pg = planMapper.selectPage(new Page<>(page, pageSize), wrapper);
        List<OverhaulDTO.PlanDTO> records = pg.getRecords().stream()
                .map(this::toPlanDTO)
                .collect(Collectors.toList());
        return Result.ok(records, pg.getTotal());
    }

    public OverhaulDTO.PlanDTO getPlanDetail(Long planId) {
        OverhaulPlan plan = planMapper.selectById(planId);
        if (plan == null) return null;
        return toPlanDTO(plan);
    }

    public String getPlanName(Long planId) {
        OverhaulPlan plan = planMapper.selectById(planId);
        return plan != null ? plan.getPlanName() : "未知计划";
    }

    @Transactional
    public void savePlan(OverhaulPlan plan) {
        if (plan.getId() == null) {
            planMapper.insert(plan);
        } else {
            planMapper.updateById(plan);
        }
    }

    @Transactional
    public void deletePlan(Long planId) {
        // 级联删除：照片→日报→项目→计划
        List<OverhaulItem> items = itemMapper.selectList(
                new LambdaQueryWrapper<OverhaulItem>().eq(OverhaulItem::getPlanId, planId)
        );
        for (OverhaulItem item : items) {
            deleteItem(item.getId());
        }
        // 三种单据不级联删除，仅置空计划关联（保留独立台账）
        constructionNoticeMapper.update(null, new LambdaUpdateWrapper<ConstructionNotice>()
                .eq(ConstructionNotice::getPlanId, planId)
                .set(ConstructionNotice::getPlanId, null));
        permitMapper.update(null, new LambdaUpdateWrapper<OverhaulSafetyPermit>()
                .eq(OverhaulSafetyPermit::getPlanId, planId)
                .set(OverhaulSafetyPermit::getPlanId, null));
        acceptanceRecordMapper.update(null, new LambdaUpdateWrapper<AcceptanceRecord>()
                .eq(AcceptanceRecord::getPlanId, planId)
                .set(AcceptanceRecord::getPlanId, null));
        // 清理残留的计划级验收附件（项目删除时已清理大部分）
        acceptanceAttachmentMapper.delete(new LambdaQueryWrapper<AcceptanceAttachment>().eq(AcceptanceAttachment::getPlanId, planId));
        planMapper.deleteById(planId);
    }

    // ======================== 项目管理 ========================

    public List<OverhaulDTO.ItemDTO> listItems(Long planId) {
        List<OverhaulItem> items = itemMapper.selectList(
                new LambdaQueryWrapper<OverhaulItem>()
                        .eq(OverhaulItem::getPlanId, planId)
                        .orderByAsc(OverhaulItem::getSortOrder)
                        .orderByAsc(OverhaulItem::getId)
        );
        // 批量获取最新进度
        List<Long> itemIds = items.stream().map(OverhaulItem::getId).collect(Collectors.toList());
        Map<Long, OverhaulDailyLog> latestLogMap = new HashMap<>();
        if (!itemIds.isEmpty()) {
            List<OverhaulDailyLog> allLogs = dailyLogMapper.selectList(
                    new LambdaQueryWrapper<OverhaulDailyLog>()
                            .in(OverhaulDailyLog::getItemId, itemIds)
                            .orderByDesc(OverhaulDailyLog::getLogDate)
            );
            // 每个item只取最新的一条
            for (OverhaulDailyLog log : allLogs) {
                latestLogMap.putIfAbsent(log.getItemId(), log);
            }
        }
        return items.stream().map(item -> {
            OverhaulDTO.ItemDTO dto = toItemDTO(item);
            OverhaulDailyLog latest = latestLogMap.get(item.getId());
            if (latest != null) {
                dto.setLatestCompletion(latest.getCompletionRate());
                dto.setLatestLogDate(latest.getLogDate());
            }
            return dto;
        }).collect(Collectors.toList());
    }

    public OverhaulDTO.ItemDTO getItemDetail(Long itemId) {
        OverhaulItem item = itemMapper.selectById(itemId);
        if (item == null) return null;
        OverhaulDTO.ItemDTO dto = toItemDTO(item);
        // 获取所有日报
        List<OverhaulDailyLog> logs = dailyLogMapper.selectList(
                new LambdaQueryWrapper<OverhaulDailyLog>()
                        .eq(OverhaulDailyLog::getItemId, itemId)
                        .orderByAsc(OverhaulDailyLog::getLogDate)
        );
        List<Long> logIds = logs.stream().map(OverhaulDailyLog::getId).collect(Collectors.toList());
        Map<Long, List<OverhaulPhoto>> photoMap = new HashMap<>();
        if (!logIds.isEmpty()) {
            List<OverhaulPhoto> photos = photoMapper.selectList(
                    new LambdaQueryWrapper<OverhaulPhoto>()
                            .in(OverhaulPhoto::getLogId, logIds)
                            .orderByAsc(OverhaulPhoto::getSortOrder)
            );
            photos.forEach(p -> photoMap.computeIfAbsent(p.getLogId(), k -> new ArrayList<>()).add(p));
        }
        List<OverhaulDTO.DailyLogDTO> logDTOs = logs.stream().map(log -> {
            OverhaulDTO.DailyLogDTO logDto = toDailyLogDTO(log);
            logDto.setPhotos(photoMap.getOrDefault(log.getId(), Collections.emptyList())
                    .stream().map(this::toPhotoDTO).collect(Collectors.toList()));
            return logDto;
        }).collect(Collectors.toList());
        dto.setDailyLogs(logDTOs);
        return dto;
    }

    @Transactional
    public Long saveItem(OverhaulItem item) {
        // 从计划日期自动计算计划天数
        if (item.getPlanStartDate() != null && item.getPlanEndDate() != null) {
            long days = java.time.temporal.ChronoUnit.DAYS.between(item.getPlanStartDate(), item.getPlanEndDate()) + 1;
            item.setPlanDays((int) days);
        }
        if (item.getId() == null) {
            itemMapper.insert(item);
        } else {
            itemMapper.updateById(item);
        }
        return item.getId();
    }

    @Transactional
    public void deleteItem(Long itemId) {
        List<OverhaulDailyLog> logs = dailyLogMapper.selectList(
                new LambdaQueryWrapper<OverhaulDailyLog>().eq(OverhaulDailyLog::getItemId, itemId)
        );
        for (OverhaulDailyLog log : logs) {
            photoMapper.delete(new LambdaQueryWrapper<OverhaulPhoto>().eq(OverhaulPhoto::getLogId, log.getId()));
        }
        dailyLogMapper.delete(new LambdaQueryWrapper<OverhaulDailyLog>().eq(OverhaulDailyLog::getItemId, itemId));
        sparePartMapper.delete(new LambdaQueryWrapper<OverhaulSparePart>().eq(OverhaulSparePart::getItemId, itemId));
        // 看板验收附件随项目删除（宿主不存在）
        acceptanceAttachmentMapper.delete(new LambdaQueryWrapper<AcceptanceAttachment>().eq(AcceptanceAttachment::getItemId, itemId));
        // 三种单据不级联删除，仅置空关联（保留独立台账）
        constructionNoticeMapper.update(null, new LambdaUpdateWrapper<ConstructionNotice>()
                .eq(ConstructionNotice::getItemId, itemId)
                .set(ConstructionNotice::getItemId, null));
        permitMapper.update(null, new LambdaUpdateWrapper<OverhaulSafetyPermit>()
                .eq(OverhaulSafetyPermit::getItemId, itemId)
                .set(OverhaulSafetyPermit::getItemId, null));
        acceptanceRecordMapper.update(null, new LambdaUpdateWrapper<AcceptanceRecord>()
                .eq(AcceptanceRecord::getItemId, itemId)
                .set(AcceptanceRecord::getItemId, null));
        itemMapper.deleteById(itemId);
    }

    /** 更新检修项目阶段 */
    @Transactional
    public void updateItemPhase(Long id, String phase) {
        // 1. 查询旧阶段
        OverhaulItem oldItem = itemMapper.selectById(id);
        String oldPhase = (oldItem != null) ? oldItem.getPhase() : null;

        // 2. 更新阶段
        OverhaulItem item = new OverhaulItem();
        item.setId(id);
        item.setPhase(phase);
        itemMapper.updateById(item);

        // 3. 自动切换规则：离开"准备阶段" → 关联备件全部标记"已到货"
        if ("prepare".equals(oldPhase) && !"prepare".equals(phase)) {
            sparePartMapper.updateStatusByItemId(id, "delivered");
        }
    }

    /** 保存检修项目验收结论 */
    @Transactional
    public void saveItemAcceptance(Long id, String acceptance) {
        OverhaulItem item = new OverhaulItem();
        item.setId(id);
        item.setAcceptance(acceptance);
        itemMapper.updateById(item);
    }

    // ======================== 日报管理 ========================

    @Transactional
    public Long saveDailyLog(OverhaulDTO.SaveDailyLogRequest req) {
        // 查找该item在该日期是否已有日报
        OverhaulDailyLog existing = dailyLogMapper.selectOne(
                new LambdaQueryWrapper<OverhaulDailyLog>()
                        .eq(OverhaulDailyLog::getItemId, req.getItemId())
                        .eq(OverhaulDailyLog::getLogDate, req.getLogDate())
        );
        OverhaulItem item = itemMapper.selectById(req.getItemId());
        OverhaulDailyLog log;
        if (existing != null) {
            log = existing;
            log.setCompletionRate(req.getCompletionRate());
            log.setProgressDesc(req.getProgressDesc());
            log.setRemark(req.getRemark());
            dailyLogMapper.updateById(log);
        } else {
            log = new OverhaulDailyLog();
            log.setItemId(req.getItemId());
            log.setPlanId(item != null ? item.getPlanId() : null);
            log.setLogDate(req.getLogDate());
            log.setCompletionRate(req.getCompletionRate());
            log.setProgressDesc(req.getProgressDesc());
            log.setRemark(req.getRemark());
            dailyLogMapper.insert(log);
        }
        // 处理照片：先删除旧照片，再插入新照片
        photoMapper.delete(new LambdaQueryWrapper<OverhaulPhoto>().eq(OverhaulPhoto::getLogId, log.getId()));
        if (req.getPhotos() != null) {
            for (int i = 0; i < req.getPhotos().size(); i++) {
                OverhaulDTO.SaveDailyLogRequest.PhotoInput pi = req.getPhotos().get(i);
                OverhaulPhoto photo = new OverhaulPhoto();
                photo.setLogId(log.getId());
                photo.setItemId(req.getItemId());
                photo.setPlanId(item != null ? item.getPlanId() : null);
                photo.setLogDate(req.getLogDate());
                photo.setPhotoUrl(pi.getPhotoUrl());
                photo.setPhotoName(pi.getPhotoName());
                photo.setPhotoSize(pi.getPhotoSize());
                photo.setSortOrder(i);
                photoMapper.insert(photo);
            }
        }
        return log.getId();
    }

    @Transactional
    public void deleteDailyLog(Long logId) {
        photoMapper.delete(new LambdaQueryWrapper<OverhaulPhoto>().eq(OverhaulPhoto::getLogId, logId));
        dailyLogMapper.deleteById(logId);
    }

    /** 按计划+日期获取当天所有项目日报（用于日报总览） */
    public List<OverhaulDTO.DailyLogDTO> getDailyLogsByPlanAndDate(Long planId, LocalDate date) {
        List<OverhaulDailyLog> logs = dailyLogMapper.selectList(
                new LambdaQueryWrapper<OverhaulDailyLog>()
                        .eq(OverhaulDailyLog::getPlanId, planId)
                        .eq(OverhaulDailyLog::getLogDate, date)
        );
        List<Long> logIds = logs.stream().map(OverhaulDailyLog::getId).collect(Collectors.toList());
        Map<Long, List<OverhaulPhoto>> photoMap = new HashMap<>();
        if (!logIds.isEmpty()) {
            photoMapper.selectList(
                    new LambdaQueryWrapper<OverhaulPhoto>().in(OverhaulPhoto::getLogId, logIds)
            ).forEach(p -> photoMap.computeIfAbsent(p.getLogId(), k -> new ArrayList<>()).add(p));
        }
        return logs.stream().map(log -> {
            OverhaulDTO.DailyLogDTO dto = toDailyLogDTO(log);
            dto.setPhotos(photoMap.getOrDefault(log.getId(), Collections.emptyList())
                    .stream().map(this::toPhotoDTO).collect(Collectors.toList()));
            return dto;
        }).collect(Collectors.toList());
    }

    /** 按检修项目ID获取所有日报记录（含照片），按日期降序 */
    public List<OverhaulDTO.DailyLogDTO> getDailyLogsByItemId(Long itemId) {
        List<OverhaulDailyLog> logs = dailyLogMapper.selectList(
                new LambdaQueryWrapper<OverhaulDailyLog>()
                        .eq(OverhaulDailyLog::getItemId, itemId)
                        .orderByDesc(OverhaulDailyLog::getLogDate)
        );
        List<Long> logIds = logs.stream().map(OverhaulDailyLog::getId).collect(Collectors.toList());
        Map<Long, List<OverhaulPhoto>> photoMap = new HashMap<>();
        if (!logIds.isEmpty()) {
            photoMapper.selectList(
                    new LambdaQueryWrapper<OverhaulPhoto>()
                            .in(OverhaulPhoto::getLogId, logIds)
                            .orderByAsc(OverhaulPhoto::getSortOrder)
            ).forEach(p -> photoMap.computeIfAbsent(p.getLogId(), k -> new ArrayList<>()).add(p));
        }
        return logs.stream().map(log -> {
            OverhaulDTO.DailyLogDTO dto = toDailyLogDTO(log);
            dto.setPhotos(photoMap.getOrDefault(log.getId(), Collections.emptyList())
                    .stream().map(this::toPhotoDTO).collect(Collectors.toList()));
            return dto;
        }).collect(Collectors.toList());
    }

    /** 获取计划下各项目当天日报填写状态，返回 itemId -> hasLog */
    public Map<Long, Boolean> getTodayLogStatusByPlan(Long planId) {
        List<OverhaulDailyLog> logs = dailyLogMapper.selectList(
                new LambdaQueryWrapper<OverhaulDailyLog>()
                        .eq(OverhaulDailyLog::getPlanId, planId)
                        .eq(OverhaulDailyLog::getLogDate, LocalDate.now())
        );
        Map<Long, Boolean> result = new HashMap<>();
        for (OverhaulDailyLog log : logs) {
            result.put(log.getItemId(), true);
        }
        return result;
    }

    // ======================== 备品备件管理 ========================

    /** 获取某个检修项目的备品备件列表 */
    public List<OverhaulDTO.SparePartDTO> getSparePartsByItem(Long itemId) {
        List<OverhaulSparePart> parts = sparePartMapper.selectList(
                new LambdaQueryWrapper<OverhaulSparePart>()
                        .eq(OverhaulSparePart::getItemId, itemId)
                        .orderByAsc(OverhaulSparePart::getSortOrder)
        );
        return parts.stream().map(this::toSparePartDTO).collect(Collectors.toList());
    }

    /** 批量保存（替换）某个检修项目的备品备件 */
    @Transactional
    public void batchSaveSpareParts(Long itemId, List<OverhaulDTO.SparePartDTO> parts) {
        OverhaulItem item = itemMapper.selectById(itemId);
        if (item == null) throw new RuntimeException("检修项目不存在");
        // 先删除旧的
        sparePartMapper.delete(new LambdaQueryWrapper<OverhaulSparePart>().eq(OverhaulSparePart::getItemId, itemId));
        // 再插入新的
        if (parts != null && !parts.isEmpty()) {
            for (int i = 0; i < parts.size(); i++) {
                OverhaulDTO.SparePartDTO dto = parts.get(i);
                OverhaulSparePart part = new OverhaulSparePart();
                part.setItemId(itemId);
                part.setPlanId(item.getPlanId());
                part.setName(dto.getName() != null ? dto.getName() : "");
                part.setEquipmentId(dto.getEquipmentId());
                part.setModelId(dto.getModelId());
                part.setSource(dto.getSource() != null ? dto.getSource() : "manual");
                part.setSparePartId(dto.getSparePartId());
                part.setQty(dto.getQty() != null ? dto.getQty() : 1);
                part.setUnit(dto.getUnit());
                part.setType(dto.getType() != null ? dto.getType() : "replace");
                part.setScheduledDate(dto.getScheduledDate());
                part.setActualDate(dto.getActualDate());
                part.setStatus(dto.getStatus() != null ? dto.getStatus() : "pending");
                part.setSortOrder(i);
                sparePartMapper.insert(part);
            }
        }
    }

    /** 单独更新一条备品备件 */
    @Transactional
    public void updateSparePart(Long id, OverhaulDTO.SparePartDTO dto) {
        OverhaulSparePart part = sparePartMapper.selectById(id);
        if (part == null) throw new RuntimeException("备品备件不存在");
        if (dto.getName() != null) part.setName(dto.getName());
        if (dto.getEquipmentId() != null) part.setEquipmentId(dto.getEquipmentId());
        if (dto.getModelId() != null) part.setModelId(dto.getModelId());
        if (dto.getSource() != null) part.setSource(dto.getSource());
        if (dto.getQty() != null) part.setQty(dto.getQty());
        if (dto.getUnit() != null) part.setUnit(dto.getUnit());
        if (dto.getType() != null) part.setType(dto.getType());
        part.setScheduledDate(dto.getScheduledDate());
        part.setActualDate(dto.getActualDate());
        if (dto.getStatus() != null) part.setStatus(dto.getStatus());
        // 自动切换规则：填写实际到货时间 → 状态自动变为"已到货"
        if (dto.getActualDate() != null) {
            part.setStatus("delivered");
        }
        sparePartMapper.updateById(part);
    }

    /** 获取某个检修计划下所有项目的备品备件（总览） */
    public List<OverhaulDTO.SparePartDTO> getSparePartsByPlan(Long planId) {
        List<OverhaulSparePart> parts = sparePartMapper.selectList(
                new LambdaQueryWrapper<OverhaulSparePart>()
                        .eq(OverhaulSparePart::getPlanId, planId)
                        .orderByAsc(OverhaulSparePart::getItemId)
                        .orderByAsc(OverhaulSparePart::getSortOrder)
        );
        return parts.stream().map(this::toSparePartDTO).collect(Collectors.toList());
    }

    /** 删除一条备品备件 */
    @Transactional
    public void deleteSparePart(Long id) {
        sparePartMapper.deleteById(id);
    }

    /** 全局施工通知单列表 */
    public List<Map<String, Object>> getAllNotices() {
        List<ConstructionNotice> notices = constructionNoticeService.list(
                new LambdaQueryWrapper<ConstructionNotice>()
                        .orderByDesc(ConstructionNotice::getCreatedAt));
        List<Long> planIds = notices.stream()
                .map(ConstructionNotice::getPlanId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        Map<Long, String> planNameMap = planIds.isEmpty() ? Collections.emptyMap()
                : planMapper.selectBatchIds(planIds).stream()
                        .collect(Collectors.toMap(OverhaulPlan::getId, OverhaulPlan::getPlanName));
        // 批量查询各通知单关联的许可单（严格一对一）
        List<Long> noticeIds = notices.stream().map(ConstructionNotice::getId).collect(Collectors.toList());
        Map<Long, OverhaulSafetyPermit> permitByNotice = Collections.emptyMap();
        if (!noticeIds.isEmpty()) {
            permitByNotice = permitMapper.selectList(new LambdaQueryWrapper<OverhaulSafetyPermit>()
                    .in(OverhaulSafetyPermit::getNoticeId, noticeIds))
                    .stream()
                    .collect(Collectors.toMap(OverhaulSafetyPermit::getNoticeId, p -> p, (a, b) -> a));
        }
        Map<Long, OverhaulSafetyPermit> permitMap = permitByNotice;
        return notices.stream().map(n -> {
            Map<String, Object> m = new HashMap<>();
            m.put("id", n.getId());
            m.put("noticeNo", n.getFileNo());
            m.put("planName", planNameMap.getOrDefault(n.getPlanId(), ""));
            m.put("projectName", n.getProjectName());
            m.put("workContent", n.getConstructionContent());
            m.put("companyName", n.getContractorName());
            m.put("date", n.getCreatedDate());
            m.put("planId", n.getPlanId());
            m.put("itemId", n.getItemId());
            // 完整字段（供查看/编辑回填）
            m.put("workshop", n.getWorkshop());
            m.put("contractorId", n.getContractorId());
            m.put("contractorName", n.getContractorName());
            m.put("supervisorInstall", n.getSupervisorInstall());
            m.put("supervisorSafety", n.getSupervisorSafety());
            m.put("supervisorSite", n.getSupervisorSite());
            m.put("supervisorQuality", n.getSupervisorQuality());
            m.put("supervisorSafetyAdmin", n.getSupervisorSafetyAdmin());
            m.put("periodStart", n.getPeriodStart());
            m.put("periodEnd", n.getPeriodEnd());
            m.put("dispatch", n.getDispatch());
            m.put("endDate", n.getEndDate());
            m.put("reportTo", n.getReportTo());
            m.put("createdDate", n.getCreatedDate());
            m.put("copies", n.getCopies());
            // 关联许可单（严格一对一）
            OverhaulSafetyPermit linked = permitMap.get(n.getId());
            m.put("permitId", linked != null ? linked.getId() : null);
            m.put("permitNo", linked != null ? linked.getPermitNo() : null);
            return m;
        }).collect(Collectors.toList());
    }

    /** 全局备品备件总览 */
    public List<Map<String, Object>> getSparePartsOverview() {
        List<OverhaulSparePart> parts = sparePartMapper.selectList(
                new LambdaQueryWrapper<OverhaulSparePart>()
                        .orderByDesc(OverhaulSparePart::getCreatedAt));
        List<Long> planIds = parts.stream()
                .map(OverhaulSparePart::getPlanId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        List<Long> itemIds = parts.stream()
                .map(OverhaulSparePart::getItemId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        Map<Long, String> planNameMap = planIds.isEmpty() ? Collections.emptyMap()
                : planMapper.selectBatchIds(planIds).stream()
                        .collect(Collectors.toMap(OverhaulPlan::getId, OverhaulPlan::getPlanName));
        Map<Long, String> deviceNameMap = itemIds.isEmpty() ? Collections.emptyMap()
                : itemMapper.selectBatchIds(itemIds).stream()
                        .collect(Collectors.toMap(OverhaulItem::getId, OverhaulItem::getDeviceName));
        return parts.stream().map(p -> {
            Map<String, Object> m = new HashMap<>();
            m.put("id", p.getId());
            m.put("planName", planNameMap.getOrDefault(p.getPlanId(), ""));
            m.put("deviceName", deviceNameMap.getOrDefault(p.getItemId(), ""));
            m.put("partName", p.getName());
            m.put("spec", "");
            m.put("unit", p.getUnit());
            m.put("quantity", p.getQty());
            m.put("status", p.getStatus());
            return m;
        }).collect(Collectors.toList());
    }

    private OverhaulDTO.SparePartDTO toSparePartDTO(OverhaulSparePart p) {
        OverhaulDTO.SparePartDTO dto = new OverhaulDTO.SparePartDTO();
        dto.setId(p.getId());
        dto.setItemId(p.getItemId());
        dto.setPlanId(p.getPlanId());
        dto.setName(p.getName());
        dto.setEquipmentId(p.getEquipmentId());
        dto.setModelId(p.getModelId());
        dto.setSource(p.getSource());
        dto.setSparePartId(p.getSparePartId());
        dto.setQty(p.getQty());
        dto.setUnit(p.getUnit());
        dto.setType(p.getType());
        dto.setScheduledDate(p.getScheduledDate());
        dto.setActualDate(p.getActualDate());
        // 自动切换规则：实际到货时间与状态双向联动
        if (p.getActualDate() != null && "pending".equals(p.getStatus())) {
            dto.setStatus("delivered");
        } else if (p.getActualDate() == null && "delivered".equals(p.getStatus())) {
            dto.setStatus("pending");
        } else {
            dto.setStatus(p.getStatus());
        }
        dto.setSortOrder(p.getSortOrder());
        return dto;
    }

    // ======================== DTO转换 ========================

    private OverhaulDTO.PlanDTO toPlanDTO(OverhaulPlan p) {
        OverhaulDTO.PlanDTO dto = new OverhaulDTO.PlanDTO();
        dto.setId(p.getId());
        dto.setPlanName(p.getPlanName());
        dto.setStartDate(p.getStartDate());
        dto.setEndDate(p.getEndDate());
        dto.setActualEndDate(p.getActualEndDate());
        dto.setStatus(p.getStatus());
        dto.setRemark(p.getRemark());
        dto.setCreatedAt(p.getCreatedAt());
        long itemCount = itemMapper.selectCount(
                new LambdaQueryWrapper<OverhaulItem>().eq(OverhaulItem::getPlanId, p.getId())
        );
        dto.setItemCount((int) itemCount);
        return dto;
    }

    private OverhaulDTO.ItemDTO toItemDTO(OverhaulItem item) {
        OverhaulDTO.ItemDTO dto = new OverhaulDTO.ItemDTO();
        dto.setId(item.getId());
        dto.setPlanId(item.getPlanId());
        dto.setSeqNo(item.getSeqNo());
        dto.setWorkshop(item.getWorkshop());
        dto.setDeviceName(item.getDeviceName());
        dto.setWorkContent(item.getWorkContent());
        dto.setIsOutsource(item.getIsOutsource());
        dto.setContractor(item.getContractor());
        dto.setPlanWorkers(item.getPlanWorkers());
        dto.setPlanStartDate(item.getPlanStartDate());
        dto.setPlanEndDate(item.getPlanEndDate());
        dto.setPlanDays(item.getPlanDays());
        dto.setSortOrder(item.getSortOrder());
        dto.setPhase(item.getPhase());
        dto.setEquipmentId(item.getEquipmentId());
        dto.setAcceptance(item.getAcceptance());
        dto.setIssues(item.getIssues());
        dto.setMaterials(item.getMaterials());
        dto.setSubItems(item.getSubItems());
        return dto;
    }

    private OverhaulDTO.DailyLogDTO toDailyLogDTO(OverhaulDailyLog log) {
        OverhaulDTO.DailyLogDTO dto = new OverhaulDTO.DailyLogDTO();
        dto.setId(log.getId());
        dto.setItemId(log.getItemId());
        dto.setPlanId(log.getPlanId());
        dto.setLogDate(log.getLogDate());
        dto.setCompletionRate(log.getCompletionRate());
        dto.setProgressDesc(log.getProgressDesc());
        dto.setRemark(log.getRemark());
        dto.setCreatedAt(log.getCreatedAt());
        return dto;
    }

    private OverhaulDTO.PhotoDTO toPhotoDTO(OverhaulPhoto photo) {
        OverhaulDTO.PhotoDTO dto = new OverhaulDTO.PhotoDTO();
        dto.setId(photo.getId());
        dto.setLogId(photo.getLogId());
        dto.setItemId(photo.getItemId());
        dto.setPlanId(photo.getPlanId());
        dto.setLogDate(photo.getLogDate());
        dto.setPhotoUrl(photo.getPhotoUrl());
        dto.setPhotoName(photo.getPhotoName());
        dto.setPhotoSize(photo.getPhotoSize());
        dto.setSortOrder(photo.getSortOrder());
        dto.setCreatedAt(photo.getCreatedAt());
        return dto;
    }

    // ======================== Excel导出 ========================

    public byte[] exportDailyReport(Long planId) {
        OverhaulPlan plan = planMapper.selectById(planId);
        if (plan == null) throw new RuntimeException("计划不存在");

        // 获取所有项目
        List<OverhaulItem> items = itemMapper.selectList(
                new LambdaQueryWrapper<OverhaulItem>()
                        .eq(OverhaulItem::getPlanId, planId)
                        .orderByAsc(OverhaulItem::getSortOrder)
                        .orderByAsc(OverhaulItem::getId)
        );

        // 获取所有日报和照片
        List<Long> itemIds = items.stream().map(OverhaulItem::getId).collect(Collectors.toList());
        Map<Long, List<OverhaulDailyLog>> itemLogMap = new HashMap<>();
        Map<Long, List<OverhaulPhoto>> logPhotoMap = new HashMap<>();

        if (!itemIds.isEmpty()) {
            List<OverhaulDailyLog> allLogs = dailyLogMapper.selectList(
                    new LambdaQueryWrapper<OverhaulDailyLog>()
                            .in(OverhaulDailyLog::getItemId, itemIds)
                            .orderByAsc(OverhaulDailyLog::getLogDate)
            );
            for (OverhaulDailyLog log : allLogs) {
                itemLogMap.computeIfAbsent(log.getItemId(), k -> new ArrayList<>()).add(log);
            }
            List<Long> logIds = allLogs.stream().map(OverhaulDailyLog::getId).collect(Collectors.toList());
            if (!logIds.isEmpty()) {
                List<OverhaulPhoto> allPhotos = photoMapper.selectList(
                        new LambdaQueryWrapper<OverhaulPhoto>()
                                .in(OverhaulPhoto::getLogId, logIds)
                                .orderByAsc(OverhaulPhoto::getSortOrder)
                );
                for (OverhaulPhoto photo : allPhotos) {
                    logPhotoMap.computeIfAbsent(photo.getLogId(), k -> new ArrayList<>()).add(photo);
                }
            }
        }

        // 生成日期范围
        List<LocalDate> dateRange = new ArrayList<>();
        LocalDate start = plan.getStartDate();
        LocalDate end = plan.getEndDate();
        if (start != null && end != null) {
            for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
                dateRange.add(d);
            }
        }

        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("每日进度汇报");
            int fixedColCount = 9;
            int totalCols = fixedColCount + dateRange.size() * 2;

            // 样式
            CellStyle titleStyle = wb.createCellStyle();
            Font titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 16);
            titleStyle.setFont(titleFont);
            titleStyle.setAlignment(HorizontalAlignment.CENTER);
            titleStyle.setVerticalAlignment(VerticalAlignment.CENTER);

            CellStyle headerStyle = wb.createCellStyle();
            Font headerFont = wb.createFont();
            headerFont.setBold(true);
            headerFont.setFontHeightInPoints((short) 10);
            headerStyle.setFont(headerFont);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);
            headerStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            headerStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setBorderBottom(BorderStyle.THIN);
            headerStyle.setBorderLeft(BorderStyle.THIN);
            headerStyle.setBorderRight(BorderStyle.THIN);
            headerStyle.setBorderTop(BorderStyle.THIN);
            headerStyle.setWrapText(true);

            CellStyle dataStyle = wb.createCellStyle();
            dataStyle.setBorderBottom(BorderStyle.THIN);
            dataStyle.setBorderLeft(BorderStyle.THIN);
            dataStyle.setBorderRight(BorderStyle.THIN);
            dataStyle.setBorderTop(BorderStyle.THIN);
            dataStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            dataStyle.setWrapText(true);

            CellStyle centerStyle = wb.createCellStyle();
            centerStyle.cloneStyleFrom(dataStyle);
            centerStyle.setAlignment(HorizontalAlignment.CENTER);

            // 第1行：大标题
            Row titleRow = sheet.createRow(0);
            titleRow.setHeightInPoints(36);
            Cell titleCell = titleRow.createCell(0);
            String planName = plan.getPlanName() != null ? plan.getPlanName() : "";
            titleCell.setCellValue(planName + "每日工作进度报表");
            titleCell.setCellStyle(titleStyle);
            if (totalCols > 1) {
                sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, totalCols - 1));
            }

            // 第2行：主标题
            Row headerRow = sheet.createRow(1);
            headerRow.setHeightInPoints(28);
            String[] fixedHeaders = {"序号", "车间", "设备名称", "检修内容", "是否为外协",
                    "施工单位", "计划人数", "计划检修时间", "计划工期"};
            for (int i = 0; i < fixedHeaders.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(fixedHeaders[i]);
                cell.setCellStyle(headerStyle);
            }
            // "每日进度汇报描述及照片" 合并标题
            if (totalCols > fixedColCount) {
                sheet.addMergedRegion(new CellRangeAddress(1, 1, fixedColCount, totalCols - 1));
            }
            Cell descCell = headerRow.createCell(fixedColCount);
            descCell.setCellValue("每日进度汇报描述及照片");
            descCell.setCellStyle(headerStyle);

            // 第3行：日期行
            Row dateRow = sheet.createRow(2);
            dateRow.setHeightInPoints(22);
            for (int i = 0; i < fixedColCount; i++) {
                Cell cell = dateRow.createCell(i);
                cell.setCellStyle(headerStyle);
            }
            CellStyle dateStyle = wb.createCellStyle();
            dateStyle.cloneStyleFrom(headerStyle);
            for (int i = 0; i < dateRange.size(); i++) {
                int col = fixedColCount + i * 2;
                sheet.addMergedRegion(new CellRangeAddress(2, 2, col, col + 1));
                Cell cell = dateRow.createCell(col);
                cell.setCellValue(dateRange.get(i).format(DateTimeFormatter.ofPattern("M/d")));
                cell.setCellStyle(dateStyle);
            }

            // 第4行：子标题（图片/完成情况）
            Row subRow = sheet.createRow(3);
            subRow.setHeightInPoints(20);
            for (int i = 0; i < fixedColCount; i++) {
                Cell cell = subRow.createCell(i);
                cell.setCellStyle(headerStyle);
            }
            for (int i = 0; i < dateRange.size(); i++) {
                int col = fixedColCount + i * 2;
                Cell imgCell = subRow.createCell(col);
                imgCell.setCellValue("图片");
                imgCell.setCellStyle(headerStyle);
                Cell statusCell = subRow.createCell(col + 1);
                statusCell.setCellValue("完成情况");
                statusCell.setCellStyle(headerStyle);
            }

            // 数据行
            Drawing<?> drawing = sheet.createDrawingPatriarch();
            CreationHelper helper = wb.getCreationHelper();
            int rowIdx = 4;
            for (int itemIdx = 0; itemIdx < items.size(); itemIdx++) {
                OverhaulItem item = items.get(itemIdx);
                Row dataRow = sheet.createRow(rowIdx);
                dataRow.setHeightInPoints(80);

                Cell c0 = dataRow.createCell(0);
                c0.setCellValue(item.getSeqNo() != null ? item.getSeqNo() : itemIdx + 1);
                c0.setCellStyle(centerStyle);

                Cell c1 = dataRow.createCell(1);
                c1.setCellValue(item.getWorkshop());
                c1.setCellStyle(dataStyle);

                Cell c2 = dataRow.createCell(2);
                c2.setCellValue(item.getDeviceName());
                c2.setCellStyle(dataStyle);

                Cell c3 = dataRow.createCell(3);
                c3.setCellValue(item.getWorkContent());
                c3.setCellStyle(dataStyle);

                Cell c4 = dataRow.createCell(4);
                c4.setCellValue(Boolean.TRUE.equals(item.getIsOutsource()) ? "是" : "否");
                c4.setCellStyle(centerStyle);

                Cell c5 = dataRow.createCell(5);
                c5.setCellValue(item.getContractor());
                c5.setCellStyle(dataStyle);

                Cell c6 = dataRow.createCell(6);
                c6.setCellValue(item.getPlanWorkers() != null ? item.getPlanWorkers() : 0);
                c6.setCellStyle(centerStyle);

                String timeRange = "";
                if (item.getPlanStartDate() != null && item.getPlanEndDate() != null) {
                    timeRange = item.getPlanStartDate().format(DateTimeFormatter.ofPattern("yyyy.M.d")) + "-"
                            + item.getPlanEndDate().format(DateTimeFormatter.ofPattern("yyyy.M.d"));
                }
                Cell c7 = dataRow.createCell(7);
                c7.setCellValue(timeRange);
                c7.setCellStyle(dataStyle);

                Cell c8 = dataRow.createCell(8);
                c8.setCellValue(item.getPlanDays() != null ? item.getPlanDays() : 0);
                c8.setCellStyle(centerStyle);

                // 日期列数据
                List<OverhaulDailyLog> logs = itemLogMap.getOrDefault(item.getId(), Collections.emptyList());
                Map<LocalDate, OverhaulDailyLog> dateLogMap = logs.stream()
                        .collect(Collectors.toMap(OverhaulDailyLog::getLogDate, log -> log, (a, b) -> a));

                for (int i = 0; i < dateRange.size(); i++) {
                    LocalDate date = dateRange.get(i);
                    int col = fixedColCount + i * 2;
                    OverhaulDailyLog log = dateLogMap.get(date);

                    // 图片列
                    Cell imgCell = dataRow.createCell(col);
                    imgCell.setCellStyle(dataStyle);
                    if (log != null) {
                        List<OverhaulPhoto> photos = logPhotoMap.getOrDefault(log.getId(), Collections.emptyList());
                        if (!photos.isEmpty()) {
                            byte[] imageBytes = downloadImage(photos.get(0).getPhotoUrl());
                            if (imageBytes != null && imageBytes.length > 0 && helper != null) {
                                int picType = getPictureType(photos.get(0).getPhotoUrl());
                                int pictureIdx = wb.addPicture(imageBytes, picType);
                                ClientAnchor anchor = helper.createClientAnchor();
                                anchor.setCol1(col);
                                anchor.setRow1(rowIdx);
                                anchor.setCol2(col + 1);
                                anchor.setRow2(rowIdx + 1);
                                anchor.setDx1(0);
                                anchor.setDy1(0);
                                anchor.setDx2(0);
                                anchor.setDy2(0);
                                Picture pict = drawing.createPicture(anchor, pictureIdx);
                                pict.resize(0.95, 0.95);
                            }
                        }
                    }

                    // 完成情况列
                    Cell statusCell = dataRow.createCell(col + 1);
                    statusCell.setCellStyle(dataStyle);
                    if (log != null) {
                        StringBuilder sb = new StringBuilder();
                        if (log.getCompletionRate() != null) {
                            sb.append(Math.round(log.getCompletionRate().doubleValue() * 100)).append("%");
                        }
                        if (log.getProgressDesc() != null && !log.getProgressDesc().isEmpty()) {
                            if (sb.length() > 0) sb.append("\n");
                            sb.append(log.getProgressDesc());
                        }
                        statusCell.setCellValue(sb.toString());
                    }
                }
                rowIdx++;
            }

            // 设置列宽
            sheet.setColumnWidth(0, 6 * 256);
            sheet.setColumnWidth(1, 10 * 256);
            sheet.setColumnWidth(2, 14 * 256);
            sheet.setColumnWidth(3, 32 * 256);
            sheet.setColumnWidth(4, 10 * 256);
            sheet.setColumnWidth(5, 24 * 256);
            sheet.setColumnWidth(6, 8 * 256);
            sheet.setColumnWidth(7, 20 * 256);
            sheet.setColumnWidth(8, 8 * 256);
            for (int i = 0; i < dateRange.size(); i++) {
                int col = fixedColCount + i * 2;
                sheet.setColumnWidth(col, 12 * 256);
                sheet.setColumnWidth(col + 1, 18 * 256);
            }

            // 冻结窗格：冻结前9列和前4行
            sheet.createFreezePane(fixedColCount, 4);

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("导出Excel失败：" + e.getMessage(), e);
        }
    }

    private byte[] downloadImage(String photoUrl) {
        if (photoUrl == null || photoUrl.isEmpty()) return null;
        try {
            String urlStr = photoUrl.startsWith("http") ? photoUrl : "http://localhost:8080" + photoUrl;
            URL url = new URL(urlStr);
            try (InputStream is = url.openStream();
                 ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int len;
                while ((len = is.read(buffer)) != -1) {
                    baos.write(buffer, 0, len);
                }
                return baos.toByteArray();
            }
        } catch (Exception e) {
            return null;
        }
    }

    private int getPictureType(String url) {
        if (url == null) return Workbook.PICTURE_TYPE_JPEG;
        String lower = url.toLowerCase();
        if (lower.endsWith(".png")) return Workbook.PICTURE_TYPE_PNG;
        // XSSF 不支持 GIF/BMP，统一按 JPEG 处理
        return Workbook.PICTURE_TYPE_JPEG;
    }

    // ======================== 备品备件导出 ========================

    public byte[] exportSpareParts(Long planId) {
        OverhaulPlan plan = planMapper.selectById(planId);
        if (plan == null) throw new RuntimeException("计划不存在");

        List<OverhaulSparePart> parts = sparePartMapper.selectList(
                new LambdaQueryWrapper<OverhaulSparePart>()
                        .eq(OverhaulSparePart::getPlanId, planId)
                        .orderByAsc(OverhaulSparePart::getItemId)
                        .orderByAsc(OverhaulSparePart::getSortOrder)
        );

        // 获取项目名称映射
        Map<Long, String> itemNameMap = new HashMap<>();
        if (!parts.isEmpty()) {
            List<Long> itemIds = parts.stream().map(OverhaulSparePart::getItemId).distinct().collect(Collectors.toList());
            itemMapper.selectBatchIds(itemIds).forEach(item -> itemNameMap.put(item.getId(), item.getDeviceName()));
        }

        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("备品备件清单");

            // ─── 样式定义 ───
            CellStyle titleStyle = wb.createCellStyle();
            Font titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 16);
            titleStyle.setFont(titleFont);
            titleStyle.setAlignment(HorizontalAlignment.CENTER);
            titleStyle.setVerticalAlignment(VerticalAlignment.CENTER);

            CellStyle headerStyle = wb.createCellStyle();
            Font headerFont = wb.createFont();
            headerFont.setBold(true);
            headerFont.setFontHeightInPoints((short) 11);
            headerFont.setColor(IndexedColors.WHITE.getIndex());
            headerStyle.setFont(headerFont);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);
            headerStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            headerStyle.setFillForegroundColor(IndexedColors.ROYAL_BLUE.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setBorderTop(BorderStyle.THIN);
            headerStyle.setBorderBottom(BorderStyle.THIN);
            headerStyle.setBorderLeft(BorderStyle.THIN);
            headerStyle.setBorderRight(BorderStyle.THIN);

            CellStyle dataStyle = wb.createCellStyle();
            dataStyle.setBorderTop(BorderStyle.THIN);
            dataStyle.setBorderBottom(BorderStyle.THIN);
            dataStyle.setBorderLeft(BorderStyle.THIN);
            dataStyle.setBorderRight(BorderStyle.THIN);
            dataStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            dataStyle.setWrapText(true);

            CellStyle deliveredStyle = wb.createCellStyle();
            deliveredStyle.cloneStyleFrom(dataStyle);
            Font deliveredFont = wb.createFont();
            deliveredFont.setColor(IndexedColors.DARK_GREEN.getIndex());
            deliveredFont.setBold(true);
            deliveredStyle.setFont(deliveredFont);
            deliveredStyle.setFillForegroundColor(IndexedColors.LIGHT_GREEN.getIndex());
            deliveredStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);

            CellStyle summaryStyle = wb.createCellStyle();
            summaryStyle.cloneStyleFrom(dataStyle);
            Font summaryFont = wb.createFont();
            summaryFont.setBold(true);
            summaryStyle.setFont(summaryFont);
            summaryStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            summaryStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);

            String[] headers = {"序号", "设备/项目", "备件名称", "来源", "类型", "数量", "单位",
                    "计划到货日期", "实际到货日期", "状态"};
            int[] colWidths = {6, 18, 22, 12, 10, 8, 8, 16, 16, 12};

            // ─── 第1行：大标题 ───
            Row titleRow = sheet.createRow(0);
            titleRow.setHeightInPoints(36);
            Cell titleCell = titleRow.createCell(0);
            titleCell.setCellValue((plan.getPlanName() != null ? plan.getPlanName() : "") + " — 备品备件清单");
            titleCell.setCellStyle(titleStyle);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, headers.length - 1));

            // ─── 第2行：表头 ───
            Row headerRow = sheet.createRow(1);
            headerRow.setHeightInPoints(24);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            // ─── 数据行 ───
            int rowIdx = 2;
            int seq = 1;
            Map<String, Integer> sourceCountMap = new LinkedHashMap<>();
            Map<String, Integer> statusCountMap = new LinkedHashMap<>();
            int totalQty = 0;

            for (OverhaulSparePart p : parts) {
                Row row = sheet.createRow(rowIdx++);
                row.setHeightInPoints(20);
                String deviceName = itemNameMap.getOrDefault(p.getItemId(), "项目#" + p.getItemId());

                // 序号
                createCell(row, 0, seq++, dataStyle);
                // 设备/项目
                createCell(row, 1, deviceName, dataStyle);
                // 备件名称
                createCell(row, 2, p.getName(), dataStyle);
                // 来源
                String sourceLabel = "手动输入";
                if ("equipment".equals(p.getSource())) sourceLabel = "设备清单";
                createCell(row, 3, sourceLabel, dataStyle);
                // 类型
                createCell(row, 4, "replace".equals(p.getType()) ? "更换" : "检修", dataStyle);
                // 数量
                createCell(row, 5, p.getQty() != null ? p.getQty() : 0, dataStyle);
                // 单位
                createCell(row, 6, p.getUnit() != null ? p.getUnit() : "", dataStyle);
                // 计划到货
                createCell(row, 7, p.getScheduledDate() != null ? p.getScheduledDate().toString() : "", dataStyle);
                // 实际到货
                createCell(row, 8, p.getActualDate() != null ? p.getActualDate().toString() : "", dataStyle);
                // 状态
                String statusLabel = "pending".equals(p.getStatus()) ? "未到货" : "已到货";
                CellStyle statusStyle = "delivered".equals(p.getStatus()) ? deliveredStyle : dataStyle;
                createCell(row, 9, statusLabel, statusStyle);

                // 统计
                sourceCountMap.merge(sourceLabel, 1, Integer::sum);
                statusCountMap.merge(statusLabel, 1, Integer::sum);
                totalQty += (p.getQty() != null ? p.getQty() : 0);
            }

            // ─── 汇总行 ───
            rowIdx++; // 空一行
            Row summaryRow = sheet.createRow(rowIdx++);
            summaryRow.setHeightInPoints(22);
            Cell summaryTitle = summaryRow.createCell(0);
            summaryTitle.setCellValue("汇总统计");
            summaryTitle.setCellStyle(summaryStyle);
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 2));

            List<String> summaryItems = new ArrayList<>();
            summaryItems.add("总备件数: " + parts.size() + " 条");
            summaryItems.add("总数量: " + totalQty);
            for (Map.Entry<String, Integer> e : sourceCountMap.entrySet()) {
                summaryItems.add(e.getKey() + ": " + e.getValue());
            }
            for (Map.Entry<String, Integer> e : statusCountMap.entrySet()) {
                summaryItems.add(e.getKey() + ": " + e.getValue());
            }
            for (int i = 0; i < summaryItems.size(); i++) {
                Cell c = summaryRow.createCell(i + 3);
                c.setCellValue(summaryItems.get(i));
                c.setCellStyle(summaryStyle);
            }

            // ─── 设置列宽 ───
            for (int i = 0; i < colWidths.length; i++) {
                sheet.setColumnWidth(i, colWidths[i] * 256);
            }

            // ─── 冻结表头 ───
            sheet.createFreezePane(0, 2);

            // ─── 输出 ───
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("导出失败: " + e.getMessage(), e);
        }
    }

    private void createCell(Row row, int col, String value, CellStyle style) {
        Cell cell = row.createCell(col);
        cell.setCellValue(value != null ? value : "");
        cell.setCellStyle(style);
    }

    private void createCell(Row row, int col, int value, CellStyle style) {
        Cell cell = row.createCell(col);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    // ======================== 设备关联查询 ========================

    /**
     * 查询指定设备的所有检修记录
     * 返回检修项目信息 + 所属计划名称
     * 同时查询 equipment_id 直接匹配 和 subItems JSON 中包含该设备ID的记录
     * @since 2026-08-07 fix: subItems JSON 子设备检修记录关联
     */
    public List<Map<String, Object>> getItemsByEquipment(Long equipmentId) {
        // 查询直接关联（equipment_id = equipmentId）或子项中包含该设备
        String likePattern = "\"equipmentId\":" + equipmentId;
        List<OverhaulItem> items = itemMapper.selectList(
                new LambdaQueryWrapper<OverhaulItem>()
                        .and(w -> w
                            .eq(OverhaulItem::getEquipmentId, equipmentId)
                            .or()
                            .like(OverhaulItem::getSubItems, likePattern)
                        )
                        .orderByDesc(OverhaulItem::getCreatedAt)
        );
        List<Long> planIds = items.stream().map(OverhaulItem::getPlanId).distinct().collect(Collectors.toList());
        Map<Long, String> planNameMap = planIds.isEmpty() ? java.util.Collections.emptyMap()
                : planMapper.selectBatchIds(planIds).stream()
                        .collect(Collectors.toMap(OverhaulPlan::getId, OverhaulPlan::getPlanName));

        return items.stream().map(item -> {
            Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", item.getId());
            m.put("planId", item.getPlanId());
            m.put("planName", planNameMap.getOrDefault(item.getPlanId(), "—"));
            m.put("deviceName", item.getDeviceName());
            m.put("equipmentId", item.getEquipmentId());
            m.put("workContent", item.getWorkContent());
            m.put("workshop", item.getWorkshop());
            m.put("phase", item.getPhase());
            m.put("planStartDate", item.getPlanStartDate());
            m.put("planEndDate", item.getPlanEndDate());
            m.put("isOutsource", item.getIsOutsource());
            m.put("contractor", item.getContractor());
            m.put("createdAt", item.getCreatedAt());
            return m;
        }).collect(Collectors.toList());
    }

    // ======================== 安全许可单 ========================

    /** 获取下一个许可单编号 (YYYYMMDD + 2位序号) */
    public String getNextPermitNo() {
        String datePrefix = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        List<OverhaulSafetyPermit> list = permitMapper.selectList(
                new LambdaQueryWrapper<OverhaulSafetyPermit>()
                        .likeRight(OverhaulSafetyPermit::getPermitNo, datePrefix)
                        .orderByDesc(OverhaulSafetyPermit::getPermitNo)
                        .last("LIMIT 1")
        );
        int seq = list.isEmpty() ? 1 : Integer.parseInt(list.get(0).getPermitNo().substring(8)) + 1;
        return datePrefix + String.format("%02d", seq);
    }

    /** 创建许可单 */
    public Long createPermit(OverhaulSafetyPermit permit) {
        if (permit.getPermitNo() == null || permit.getPermitNo().isEmpty()) {
            permit.setPermitNo(getNextPermitNo());
        }
        // 严格一对一：挂靠施工通知单时，该通知单只能有一张许可单
        if (permit.getNoticeId() != null) {
            Long count = permitMapper.selectCount(new LambdaQueryWrapper<OverhaulSafetyPermit>()
                    .eq(OverhaulSafetyPermit::getNoticeId, permit.getNoticeId()));
            if (count > 0) throw new BusinessException(400, "该施工通知单已关联安全许可单（一对一）");
        }
        permitMapper.insert(permit);
        return permit.getId();
    }

    /** 按检修项目查询许可单 */
    public OverhaulSafetyPermit getPermitByItem(Long itemId) {
        return permitMapper.selectOne(
                new LambdaQueryWrapper<OverhaulSafetyPermit>()
                        .eq(OverhaulSafetyPermit::getItemId, itemId)
        );
    }

    /** 按施工通知单查询关联许可单（严格一对一，返回 null 表示未关联） */
    public OverhaulSafetyPermit getPermitByNotice(Long noticeId) {
        return permitMapper.selectOne(
                new LambdaQueryWrapper<OverhaulSafetyPermit>()
                        .eq(OverhaulSafetyPermit::getNoticeId, noticeId)
        );
    }

    /** 更新许可单 */
    public void updatePermit(Long id, OverhaulSafetyPermit permit) {
        // 严格一对一：改挂靠通知单时，目标通知单不能被其他许可单占用
        if (permit.getNoticeId() != null) {
            Long count = permitMapper.selectCount(new LambdaQueryWrapper<OverhaulSafetyPermit>()
                    .eq(OverhaulSafetyPermit::getNoticeId, permit.getNoticeId())
                    .ne(OverhaulSafetyPermit::getId, id));
            if (count > 0) throw new BusinessException(400, "该施工通知单已关联其他安全许可单（一对一）");
        }
        permit.setId(id);
        permitMapper.updateById(permit);
    }

    /** 删除许可单 */
    public void deletePermit(Long id) {
        permitMapper.deleteById(id);
    }

    /** 按 ID 查询许可单 */
    public OverhaulSafetyPermit getPermitById(Long id) {
        return permitMapper.selectById(id);
    }

    /** 全局安全许可单列表（含计划名/设备名） */
    public List<Map<String, Object>> getAllPermits() {
        List<OverhaulSafetyPermit> permits = permitMapper.selectList(
                new LambdaQueryWrapper<OverhaulSafetyPermit>()
                        .orderByDesc(OverhaulSafetyPermit::getCreatedAt));
        List<Long> planIds = permits.stream()
                .map(OverhaulSafetyPermit::getPlanId).filter(Objects::nonNull).distinct()
                .collect(Collectors.toList());
        List<Long> itemIds = permits.stream()
                .map(OverhaulSafetyPermit::getItemId).filter(Objects::nonNull).distinct()
                .collect(Collectors.toList());
        Map<Long, String> planNameMap = planIds.isEmpty() ? Collections.emptyMap()
                : planMapper.selectBatchIds(planIds).stream()
                        .collect(Collectors.toMap(OverhaulPlan::getId, OverhaulPlan::getPlanName));
        Map<Long, String> deviceNameMap = itemIds.isEmpty() ? Collections.emptyMap()
                : itemMapper.selectBatchIds(itemIds).stream()
                        .collect(Collectors.toMap(OverhaulItem::getId, OverhaulItem::getDeviceName));
        List<Long> noticeIds = permits.stream()
                .map(OverhaulSafetyPermit::getNoticeId).filter(Objects::nonNull).distinct()
                .collect(Collectors.toList());
        Map<Long, String> noticeFileNoMap = noticeIds.isEmpty() ? Collections.emptyMap()
                : constructionNoticeService.listByIds(noticeIds).stream()
                        .collect(Collectors.toMap(ConstructionNotice::getId, ConstructionNotice::getFileNo));
        return permits.stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("planId", p.getPlanId());
            m.put("itemId", p.getItemId());
            m.put("noticeId", p.getNoticeId());
            m.put("noticeFileNo", noticeFileNoMap.getOrDefault(p.getNoticeId(), ""));
            m.put("planName", planNameMap.getOrDefault(p.getPlanId(), ""));
            m.put("deviceName", deviceNameMap.getOrDefault(p.getItemId(), ""));
            m.put("permitNo", p.getPermitNo());
            m.put("fileNo", p.getFileNo());
            m.put("projectName", p.getProjectName());
            m.put("workTime", p.getWorkTime());
            m.put("workContent", p.getWorkContent());
            m.put("workUnit", p.getWorkUnit());
            m.put("workersCount", p.getWorkersCount());
            m.put("risks", p.getRisks());
            m.put("measures", p.getMeasures());
            m.put("siteLeader", p.getSiteLeader());
            m.put("safetyLeader", p.getSafetyLeader());
            m.put("createdAt", p.getCreatedAt());
            return m;
        }).collect(Collectors.toList());
    }

    /** 计划下拉选项（可选挂靠用） */
    public List<Map<String, Object>> getPlanOptions() {
        List<OverhaulPlan> plans = planMapper.selectList(
                new LambdaQueryWrapper<OverhaulPlan>()
                        .orderByDesc(OverhaulPlan::getStartDate));
        return plans.stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("planName", p.getPlanName());
            return m;
        }).collect(Collectors.toList());
    }

    /** 项目下拉选项（可选挂靠用） */
    public List<Map<String, Object>> getItemOptions(Long planId) {
        List<OverhaulItem> items = itemMapper.selectList(
                new LambdaQueryWrapper<OverhaulItem>()
                        .eq(planId != null, OverhaulItem::getPlanId, planId)
                        .orderByAsc(OverhaulItem::getSortOrder)
                        .orderByAsc(OverhaulItem::getId));
        return items.stream().map(it -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", it.getId());
            m.put("planId", it.getPlanId());
            m.put("deviceName", it.getDeviceName());
            m.put("contractor", it.getContractor());
            m.put("workContent", it.getWorkContent());
            return m;
        }).collect(Collectors.toList());
    }

    /** 按 ID 查询检修项目 */
    public OverhaulItem getItem(Long id) {
        return itemMapper.selectById(id);
    }

    /** 施工通知单下拉选项（许可单可选挂靠） */
    public List<Map<String, Object>> getNoticeOptions() {
        List<ConstructionNotice> notices = constructionNoticeService.list(
                new LambdaQueryWrapper<ConstructionNotice>()
                        .orderByDesc(ConstructionNotice::getCreatedAt));
        return notices.stream().map(n -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", n.getId());
            m.put("fileNo", n.getFileNo());
            m.put("projectName", n.getProjectName());
            m.put("contractorName", n.getContractorName());
            m.put("supervisorInstall", n.getSupervisorInstall());
            m.put("supervisorSafety", n.getSupervisorSafety());
            m.put("constructionContent", n.getConstructionContent());
            m.put("periodStart", n.getPeriodStart());
            m.put("periodEnd", n.getPeriodEnd());
            return m;
        }).collect(Collectors.toList());
    }

    /** 获取验收单列表（用于验收单管理页面） */
    public List<Map<String, Object>> getAcceptanceList(String keyword, String status, Long planId, String startDate, String endDate, String contractor) {
        List<OverhaulItem> items = itemMapper.selectList(new LambdaQueryWrapper<OverhaulItem>()
                .orderByAsc(OverhaulItem::getPlanId).orderByAsc(OverhaulItem::getId));

        List<Map<String, Object>> result = new ArrayList<>();
        for (OverhaulItem item : items) {
            // 仅展示验收阶段或外协项目
            boolean isAcceptance = "acceptance".equals(item.getPhase());
            boolean isExternal = item.getContractor() != null && !item.getContractor().isEmpty();
            if (!isAcceptance && !isExternal) continue;

            OverhaulPlan plan = planMapper.selectById(item.getPlanId());
            String planName = plan != null ? plan.getPlanName() : "";
            String deviceName = item.getDeviceName() != null ? item.getDeviceName() : "";

            // 关键词筛选（同时搜索 acceptance JSON 中的合同编号和工程名称）
            if (keyword != null && !keyword.isEmpty()) {
                String acc = item.getAcceptance() != null ? item.getAcceptance() : "";
                if (!deviceName.contains(keyword) && !planName.contains(keyword)
                        && !String.valueOf(item.getId()).contains(keyword)
                        && !acc.contains(keyword)) {
                    continue;
                }
            }

            // 计划筛选
            if (planId != null && !planId.equals(item.getPlanId())) continue;

            // 施工单位筛选
            if (contractor != null && !contractor.isEmpty()
                    && !contractor.equals(item.getContractor())) continue;

            // 日期筛选
            if (startDate != null && item.getPlanStartDate() != null
                    && item.getPlanStartDate().isBefore(java.time.LocalDate.parse(startDate))) continue;
            if (endDate != null && item.getPlanEndDate() != null
                    && item.getPlanEndDate().isAfter(java.time.LocalDate.parse(endDate))) continue;

            // 附件和验收数据
            boolean hasAcceptance = item.getAcceptance() != null && !item.getAcceptance().isEmpty()
                    && !item.getAcceptance().equals("{}");
            Long count = acceptanceAttachmentMapper.selectCount(
                new LambdaQueryWrapper<AcceptanceAttachment>()
                    .eq(AcceptanceAttachment::getItemId, item.getId()));
            boolean hasPdf = count > 0;

            // 状态标签
            String statusLabel;
            if (!hasAcceptance) {
                statusLabel = "未出具验收单";
            } else if (!hasPdf) {
                statusLabel = "未完成验收";
            } else {
                statusLabel = "已上传附件";
            }

            // 状态筛选
            if (status != null && !status.isEmpty() && !statusLabel.equals(status)) continue;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("itemId", item.getId());
            row.put("planId", item.getPlanId());
            row.put("planName", planName);
            row.put("deviceName", deviceName);
            row.put("workshop", item.getWorkshop());
            row.put("contractor", item.getContractor());
            row.put("phase", item.getPhase());
            row.put("planStartDate", item.getPlanStartDate());
            row.put("planEndDate", item.getPlanEndDate());
            row.put("acceptance", item.getAcceptance());
            row.put("hasPdf", hasPdf);
            row.put("pdfCount", count);
            row.put("statusLabel", statusLabel);
            result.add(row);
        }

        // ===== 抢修记录中的外协验收 =====
        List<EmergencyRepair> repairs = emergencyRepairMapper.selectList(
            new LambdaQueryWrapper<EmergencyRepair>()
                .eq(EmergencyRepair::getRepairMethod, "outside")
                .isNotNull(EmergencyRepair::getAcceptance)
                .ne(EmergencyRepair::getAcceptance, "")
                .orderByDesc(EmergencyRepair::getId));
        for (EmergencyRepair repair : repairs) {
            Equipment eq = repair.getEquipmentId() != null
                ? equipmentMapper.selectById(repair.getEquipmentId()) : null;
            String deviceName = eq != null ? eq.getName() : "";
            String deviceNo = eq != null ? eq.getCode() : "";

            // 关键词筛选
            if (keyword != null && !keyword.isEmpty()) {
                String acc = repair.getAcceptance() != null ? repair.getAcceptance() : "";
                if (!deviceName.contains(keyword) && !deviceNo.contains(keyword)
                        && !repair.getRecordNo().contains(keyword)
                        && !acc.contains(keyword)) {
                    continue;
                }
            }

            // 施工单位筛选 - 从 acceptance JSON 中提取
            String acceptanceContractor = null;
            try {
                acceptanceContractor = (String) new com.fasterxml.jackson.databind.ObjectMapper()
                    .readTree(repair.getAcceptance()).get("contractor").asText();
            } catch (Exception ignored) {}
            if (contractor != null && !contractor.isEmpty()
                    && !contractor.equals(acceptanceContractor)) continue;

            // 日期筛选
            if (startDate != null && repair.getRepairStartTime() != null
                    && repair.getRepairStartTime().toLocalDate().isBefore(LocalDate.parse(startDate))) continue;
            if (endDate != null && repair.getRepairEndTime() != null
                    && repair.getRepairEndTime().toLocalDate().isAfter(LocalDate.parse(endDate))) continue;

            // 状态标签
            boolean hasAcceptance = repair.getAcceptance() != null && !repair.getAcceptance().isEmpty();
            String statusLabel = hasAcceptance ? "已出具验收单" : "未出具验收单";

            if (status != null && !status.isEmpty() && !statusLabel.equals(status)) continue;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("itemId", repair.getId());
            row.put("planId", null);
            row.put("planName", "抢修记录");
            row.put("deviceName", deviceName + (deviceNo.isEmpty() ? "" : " (" + deviceNo + ")"));
            row.put("workshop", repair.getWorkshop());
            row.put("contractor", acceptanceContractor);
            row.put("phase", "emergency_repair");
            row.put("planStartDate", repair.getRepairStartTime());
            row.put("planEndDate", repair.getRepairEndTime());
            row.put("acceptance", repair.getAcceptance());
            row.put("hasPdf", false);
            row.put("pdfCount", 0);
            row.put("statusLabel", statusLabel);
            row.put("source", "emergency_repair");
            row.put("sourceLabel", "抢修外协");
            row.put("recordNo", repair.getRecordNo());
            result.add(row);
        }

        // ===== 独立验收单（脱离检修记录直接创建） =====
        List<AcceptanceRecord> records = acceptanceRecordMapper.selectList(
            new LambdaQueryWrapper<AcceptanceRecord>()
                .orderByDesc(AcceptanceRecord::getCreatedAt));
        for (AcceptanceRecord rec : records) {
            String planName = "";
            String deviceName = "";
            if (rec.getPlanId() != null) {
                OverhaulPlan plan = planMapper.selectById(rec.getPlanId());
                if (plan != null) planName = plan.getPlanName();
            }
            if (rec.getItemId() != null) {
                OverhaulItem it = itemMapper.selectById(rec.getItemId());
                if (it != null) deviceName = it.getDeviceName();
            }

            String acc = rec.getAcceptanceJson() != null ? rec.getAcceptanceJson() : "";

            // 关键词筛选
            if (keyword != null && !keyword.isEmpty()) {
                String contractNo = rec.getContractNo() != null ? rec.getContractNo() : "";
                String project = rec.getProjectName() != null ? rec.getProjectName() : "";
                String ctor = rec.getContractor() != null ? rec.getContractor() : "";
                if (!contractNo.contains(keyword) && !project.contains(keyword)
                        && !ctor.contains(keyword) && !deviceName.contains(keyword)
                        && !planName.contains(keyword) && !acc.contains(keyword)) {
                    continue;
                }
            }

            // 计划筛选
            if (planId != null && !planId.equals(rec.getPlanId())) continue;

            // 施工单位筛选
            if (contractor != null && !contractor.isEmpty()
                    && !contractor.equals(rec.getContractor())) continue;

            // 日期筛选（按验收日期）
            if (startDate != null && rec.getAcceptanceDate() != null
                    && rec.getAcceptanceDate().isBefore(LocalDate.parse(startDate))) continue;
            if (endDate != null && rec.getAcceptanceDate() != null
                    && rec.getAcceptanceDate().isAfter(LocalDate.parse(endDate))) continue;

            // 独立验收单附件（uploads/acceptance-record/ 目录；与检修项目附件隔离）
            Long recPdfCount = acceptanceAttachmentMapper.selectCount(
                new LambdaQueryWrapper<AcceptanceAttachment>()
                    .eq(AcceptanceAttachment::getRecordId, rec.getId())
                    .likeRight(AcceptanceAttachment::getFilePath, "uploads/acceptance-record/"));
            boolean recHasPdf = recPdfCount != null && recPdfCount > 0;

            String statusLabel = recHasPdf ? "已上传附件" : "已出具验收单";
            if (status != null && !status.isEmpty() && !statusLabel.equals(status)) continue;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("itemId", rec.getId());       // 兼容前端 itemId 作为行 key
            row.put("recordId", rec.getId());
            row.put("planId", rec.getPlanId());
            row.put("planName", planName.isEmpty() ? "独立验收单" : planName);
            row.put("deviceName", deviceName);
            row.put("workshop", "");
            row.put("contractor", rec.getContractor());
            row.put("phase", "standalone");
            row.put("planStartDate", rec.getStartDate());
            row.put("planEndDate", rec.getEndDate());
            row.put("acceptance", rec.getAcceptanceJson());
            row.put("hasPdf", recHasPdf);
            row.put("pdfCount", recPdfCount == null ? 0 : recPdfCount.intValue());
            row.put("statusLabel", statusLabel);
            row.put("source", "standalone");
            row.put("sourceLabel", "独立验收单");
            row.put("recordNo", rec.getContractNo());
            result.add(row);
        }

        return result;
    }
}
