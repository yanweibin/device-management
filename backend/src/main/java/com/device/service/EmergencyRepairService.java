package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.Result;
import com.device.dto.EmergencyRepairDTO;
import com.device.entity.EmergencyRepair;
import com.device.entity.EmergencyRepairPart;
import com.device.entity.EmergencyRepairSubEquipment;
import com.device.entity.Equipment;
import com.device.mapper.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EmergencyRepairService {

    private final EmergencyRepairMapper repairMapper;
    private final EmergencyRepairPartMapper partMapper;
    private final EmergencyRepairSubEquipmentMapper subEquipmentMapper;
    private final EquipmentMapper equipmentMapper;

    // ======================== 编号生成 ========================

    public String generateRecordNo() {
        String today = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String prefix = "ER-" + today + "-";

        LambdaQueryWrapper<EmergencyRepair> wrapper = new LambdaQueryWrapper<EmergencyRepair>()
                .likeRight(EmergencyRepair::getRecordNo, prefix)
                .orderByDesc(EmergencyRepair::getRecordNo)
                .last("LIMIT 1");

        EmergencyRepair last = repairMapper.selectOne(wrapper);
        int seq = 1;
        if (last != null && last.getRecordNo().length() > prefix.length()) {
            try {
                seq = Integer.parseInt(last.getRecordNo().substring(prefix.length())) + 1;
            } catch (NumberFormatException ignored) {}
        }
        return prefix + String.format("%03d", seq);
    }

    // ======================== CRUD ========================

    public Result<List<EmergencyRepairDTO.RecordDTO>> listRecords(
            int page, int pageSize,
            String keyword, String status, Long equipmentId,
            String workshop,
            LocalDate startDate, LocalDate endDate) {

        LambdaQueryWrapper<EmergencyRepair> wrapper = new LambdaQueryWrapper<EmergencyRepair>()
                .orderByDesc(EmergencyRepair::getRepairStartTime);

        if (StringUtils.hasText(keyword)) {
            wrapper.and(w -> w
                    .like(EmergencyRepair::getRecordNo, keyword)
                    .or().like(EmergencyRepair::getFaultDescription, keyword));
        }
        if (StringUtils.hasText(status) && !"all".equals(status)) {
            wrapper.eq(EmergencyRepair::getStatus, status);
        }
        if (equipmentId != null) {
            wrapper.eq(EmergencyRepair::getEquipmentId, equipmentId);
        }
        if (StringUtils.hasText(workshop)) {
            wrapper.eq(EmergencyRepair::getWorkshop, workshop);
        }
        if (startDate != null) {
            wrapper.ge(EmergencyRepair::getRepairStartTime, startDate.atStartOfDay());
        }
        if (endDate != null) {
            wrapper.le(EmergencyRepair::getRepairStartTime, endDate.atTime(23, 59, 59));
        }

        IPage<EmergencyRepair> pg = repairMapper.selectPage(new Page<>(page, pageSize), wrapper);
        List<EmergencyRepairDTO.RecordDTO> records = pg.getRecords().stream()
                .map(this::toRecordDTO)
                .collect(Collectors.toList());
        return Result.ok(records, pg.getTotal());
    }

    public EmergencyRepairDTO.RecordDTO getRecordDetail(Long id) {
        EmergencyRepair repair = repairMapper.selectById(id);
        if (repair == null) return null;
        return toRecordDTO(repair);
    }

    @Transactional
    public Long createRecord(EmergencyRepairDTO.CreateRequest req) {
        EmergencyRepair repair = new EmergencyRepair();
        repair.setEquipmentId(req.getEquipmentId());
        repair.setRecordNo(generateRecordNo());
        repair.setFaultDescription(req.getFaultDescription());
        repair.setFaultCause(req.getFaultCause());
        repair.setRepairStartTime(req.getRepairStartTime());
        repair.setRepairEndTime(req.getRepairEndTime());
        repair.setHandlingResult(req.getHandlingResult());
        repair.setStatus(req.getStatus() != null ? req.getStatus() : "completed");
        repair.setRepairMethod(req.getRepairMethod() != null ? req.getRepairMethod() : "self");
        repair.setExternalContractorId(req.getExternalContractorId());
        repair.setAcceptance(req.getAcceptance());
        repair.setWorkshop(req.getWorkshop());
        repair.setRemark(req.getRemark());
        repairMapper.insert(repair);

        // 保存关联子设备
        saveSubEquipments(repair.getId(), req.getSubEquipmentIds());

        // 保存配件
        saveParts(repair.getId(), req.getParts());

        return repair.getId();
    }

    @Transactional
    public void updateRecord(Long id, EmergencyRepairDTO.CreateRequest req) {
        EmergencyRepair repair = repairMapper.selectById(id);
        if (repair == null) throw new RuntimeException("抢修记录不存在");

        repair.setEquipmentId(req.getEquipmentId());
        repair.setFaultDescription(req.getFaultDescription());
        repair.setFaultCause(req.getFaultCause());
        repair.setRepairStartTime(req.getRepairStartTime());
        repair.setRepairEndTime(req.getRepairEndTime());
        repair.setHandlingResult(req.getHandlingResult());
        repair.setStatus(req.getStatus());
        repair.setRepairMethod(req.getRepairMethod());
        repair.setExternalContractorId(req.getExternalContractorId());
        repair.setAcceptance(req.getAcceptance());
        repair.setWorkshop(req.getWorkshop());
        repair.setRemark(req.getRemark());
        repairMapper.updateById(repair);

        // 更新关联子设备
        saveSubEquipments(id, req.getSubEquipmentIds());

        // 更新配件
        saveParts(id, req.getParts());
    }

    @Transactional
    public void deleteRecord(Long id) {
        LambdaQueryWrapper<EmergencyRepairPart> partWrapper = new LambdaQueryWrapper<EmergencyRepairPart>()
                .eq(EmergencyRepairPart::getRepairId, id);
        partMapper.delete(partWrapper);

        LambdaQueryWrapper<EmergencyRepairSubEquipment> subEqWrapper = new LambdaQueryWrapper<EmergencyRepairSubEquipment>()
                .eq(EmergencyRepairSubEquipment::getRepairId, id);
        subEquipmentMapper.delete(subEqWrapper);

        repairMapper.deleteById(id);
    }

    // ======================== 查询 ========================

    public List<EmergencyRepairDTO.RecordDTO> getByEquipmentId(Long equipmentId) {
        // 1. 直接关联的抢修记录
        LambdaQueryWrapper<EmergencyRepair> wrapper = new LambdaQueryWrapper<EmergencyRepair>()
                .eq(EmergencyRepair::getEquipmentId, equipmentId)
                .orderByDesc(EmergencyRepair::getRepairStartTime);
        List<EmergencyRepair> repairs = repairMapper.selectList(wrapper);

        // 2. 该设备作为子设备关联的抢修记录
        List<EmergencyRepairSubEquipment> subRefs = subEquipmentMapper.selectList(
                new LambdaQueryWrapper<EmergencyRepairSubEquipment>()
                        .eq(EmergencyRepairSubEquipment::getEquipmentId, equipmentId));
        if (!subRefs.isEmpty()) {
            List<Long> repairIds = subRefs.stream()
                    .map(EmergencyRepairSubEquipment::getRepairId)
                    .distinct().collect(Collectors.toList());
            List<EmergencyRepair> subRepairs = repairMapper.selectBatchIds(repairIds);
            // 合并去重
            Set<Long> existingIds = repairs.stream().map(EmergencyRepair::getId).collect(Collectors.toSet());
            subRepairs.stream().filter(r -> !existingIds.contains(r.getId())).forEach(repairs::add);
            repairs.sort((a, b) -> {
                LocalDateTime ta = a.getRepairStartTime() != null ? a.getRepairStartTime() : a.getCreatedAt();
                LocalDateTime tb = b.getRepairStartTime() != null ? b.getRepairStartTime() : b.getCreatedAt();
                if (ta == null) return 1;
                if (tb == null) return -1;
                return tb.compareTo(ta);
            });
        }

        return repairs.stream()
                .map(this::toRecordDTO)
                .collect(Collectors.toList());
    }

    public List<EmergencyRepairPart> getPartsByRepairId(Long repairId) {
        LambdaQueryWrapper<EmergencyRepairPart> wrapper = new LambdaQueryWrapper<EmergencyRepairPart>()
                .eq(EmergencyRepairPart::getRepairId, repairId)
                .orderByAsc(EmergencyRepairPart::getId);
        return partMapper.selectList(wrapper);
    }

    public List<EmergencyRepairSubEquipment> getSubEquipmentsByRepairId(Long repairId) {
        LambdaQueryWrapper<EmergencyRepairSubEquipment> wrapper = new LambdaQueryWrapper<EmergencyRepairSubEquipment>()
                .eq(EmergencyRepairSubEquipment::getRepairId, repairId)
                .orderByAsc(EmergencyRepairSubEquipment::getId);
        return subEquipmentMapper.selectList(wrapper);
    }

    @Transactional
    public void batchSaveParts(Long repairId, List<EmergencyRepairDTO.PartDTO> parts) {
        saveParts(repairId, parts);
    }

    @Transactional
    public void deletePart(Long partId) {
        partMapper.deleteById(partId);
    }

    // ======================== 统计 ========================

    public EmergencyRepairDTO.StatsDTO getStats(LocalDate startDate, LocalDate endDate, String workshop) {
        LambdaQueryWrapper<EmergencyRepair> wrapper = new LambdaQueryWrapper<>();
        if (startDate != null) {
            wrapper.ge(EmergencyRepair::getRepairStartTime, startDate.atStartOfDay());
        }
        if (endDate != null) {
            wrapper.le(EmergencyRepair::getRepairStartTime, endDate.atTime(23, 59, 59));
        }
        if (StringUtils.hasText(workshop)) {
            wrapper.eq(EmergencyRepair::getWorkshop, workshop);
        }

        List<EmergencyRepair> all = repairMapper.selectList(wrapper);
        EmergencyRepairDTO.StatsDTO stats = new EmergencyRepairDTO.StatsDTO();
        stats.setTotalCount((long) all.size());

        // 按状态
        stats.setByStatus(all.stream()
                .filter(r -> r.getStatus() != null)
                .collect(Collectors.groupingBy(EmergencyRepair::getStatus, Collectors.counting())));

        // 按车间
        stats.setByWorkshop(all.stream()
                .filter(r -> r.getWorkshop() != null)
                .collect(Collectors.groupingBy(EmergencyRepair::getWorkshop, Collectors.counting())));

        // 按月
        stats.setByMonth(all.stream()
                .collect(Collectors.groupingBy(
                        r -> r.getRepairStartTime().format(DateTimeFormatter.ofPattern("yyyy-MM")),
                        Collectors.counting()))
                .entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("month", e.getKey());
                    m.put("count", e.getValue());
                    return m;
                })
                .collect(Collectors.toList()));

        // 配件频率
        List<Long> repairIds = all.stream().map(EmergencyRepair::getId).collect(Collectors.toList());
        Map<String, Long> partFreq = new LinkedHashMap<>();
        if (!repairIds.isEmpty()) {
            List<EmergencyRepairPart> allParts = partMapper.selectList(
                    new LambdaQueryWrapper<EmergencyRepairPart>().in(EmergencyRepairPart::getRepairId, repairIds));
            partFreq = allParts.stream()
                    .collect(Collectors.groupingBy(EmergencyRepairPart::getPartName, Collectors.summingLong(p -> (long) p.getQuantity())))
                    .entrySet().stream()
                    .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                    .limit(10)
                    .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));
        }
        stats.setTopParts(partFreq.entrySet().stream().map(e -> {
            EmergencyRepairDTO.PartFrequency pf = new EmergencyRepairDTO.PartFrequency();
            pf.setPartName(e.getKey());
            pf.setCount(e.getValue());
            return pf;
        }).collect(Collectors.toList()));

        // 平均抢修时长
        double avgHours = all.stream()
                .filter(r -> r.getRepairEndTime() != null)
                .mapToLong(r -> Duration.between(r.getRepairStartTime(), r.getRepairEndTime()).toMinutes())
                .average().orElse(0) / 60.0;
        stats.setAvgRepairDuration(Math.round(avgHours * 10.0) / 10.0);

        return stats;
    }

    // ======================== 辅助方法 ========================

    private void saveSubEquipments(Long repairId, List<Long> subEquipmentIds) {
        LambdaQueryWrapper<EmergencyRepairSubEquipment> wrapper = new LambdaQueryWrapper<EmergencyRepairSubEquipment>()
                .eq(EmergencyRepairSubEquipment::getRepairId, repairId);
        subEquipmentMapper.delete(wrapper);

        if (subEquipmentIds != null && !subEquipmentIds.isEmpty()) {
            for (Long eqId : subEquipmentIds) {
                if (eqId == null) continue;
                EmergencyRepairSubEquipment sub = new EmergencyRepairSubEquipment();
                sub.setRepairId(repairId);
                sub.setEquipmentId(eqId);
                subEquipmentMapper.insert(sub);
            }
        }
    }

    private void saveParts(Long repairId, List<EmergencyRepairDTO.PartDTO> parts) {
        LambdaQueryWrapper<EmergencyRepairPart> wrapper = new LambdaQueryWrapper<EmergencyRepairPart>()
                .eq(EmergencyRepairPart::getRepairId, repairId);
        partMapper.delete(wrapper);

        if (parts != null && !parts.isEmpty()) {
            for (EmergencyRepairDTO.PartDTO p : parts) {
                if (!StringUtils.hasText(p.getPartName())) continue;
                EmergencyRepairPart part = new EmergencyRepairPart();
                part.setRepairId(repairId);
                part.setSubEquipmentId(p.getSubEquipmentId());
                part.setPartSourceType(p.getPartSourceType() != null ? p.getPartSourceType() : "custom");
                part.setPartName(p.getPartName());
                part.setPartModel(p.getPartModel());
                part.setPartSpec(p.getPartSpec());
                part.setQuantity(p.getQuantity() != null ? p.getQuantity() : 1);
                part.setUnit(p.getUnit() != null ? p.getUnit() : "个");
                part.setPartSource(p.getPartSource());
                part.setOldPartCondition(p.getOldPartCondition());
                part.setRemark(p.getRemark());
                partMapper.insert(part);
            }
        }
    }

    // ======================== 配件来源 ========================

    /**
     * 获取设备的配件来源信息（仅从设备清单获取，不含型号库）
     */
    public List<EmergencyRepairDTO.PartSourceDTO> getPartSources(List<Long> equipmentIds) {
        if (equipmentIds == null || equipmentIds.isEmpty()) {
            return Collections.emptyList();
        }
        List<Long> distinctIds = equipmentIds.stream().distinct().collect(Collectors.toList());
        List<Equipment> equipmentList = equipmentMapper.selectBatchIds(distinctIds);
        if (equipmentList.isEmpty()) {
            return Collections.emptyList();
        }
        return equipmentList.stream().map(e -> {
            EmergencyRepairDTO.PartSourceDTO dto = new EmergencyRepairDTO.PartSourceDTO();
            dto.setEquipmentId(e.getId());
            dto.setEquipmentName(e.getName());
            dto.setEquipmentNo(e.getCode());
            return dto;
        }).collect(Collectors.toList());
    }

    private EmergencyRepairDTO.RecordDTO toRecordDTO(EmergencyRepair repair) {
        EmergencyRepairDTO.RecordDTO dto = new EmergencyRepairDTO.RecordDTO();
        dto.setId(repair.getId());
        dto.setEquipmentId(repair.getEquipmentId());
        dto.setRecordNo(repair.getRecordNo());
        dto.setFaultDescription(repair.getFaultDescription());
        dto.setFaultCause(repair.getFaultCause());
        dto.setRepairStartTime(repair.getRepairStartTime());
        dto.setRepairEndTime(repair.getRepairEndTime());
        dto.setHandlingResult(repair.getHandlingResult());
        dto.setStatus(repair.getStatus());
        dto.setRepairMethod(repair.getRepairMethod());
        dto.setExternalContractorId(repair.getExternalContractorId());
        dto.setAcceptance(repair.getAcceptance());
        dto.setWorkshop(repair.getWorkshop());
        dto.setRemark(repair.getRemark());
        dto.setCreatedAt(repair.getCreatedAt());
        dto.setUpdatedAt(repair.getUpdatedAt());

        // 关联设备名称
        Map<Long, Equipment> equipmentCache = new HashMap<>();
        if (repair.getEquipmentId() != null) {
            Equipment eq = equipmentMapper.selectById(repair.getEquipmentId());
            if (eq != null) {
                dto.setEquipmentName(eq.getName());
                dto.setEquipmentNo(eq.getCode());
                equipmentCache.put(repair.getEquipmentId(), eq);
            }
        }

        // 关联子设备
        List<EmergencyRepairSubEquipment> subList = getSubEquipmentsByRepairId(repair.getId());
        dto.setSubEquipmentList(subList.stream().map(sub -> {
            EmergencyRepairDTO.SubEquipmentDTO subDto = new EmergencyRepairDTO.SubEquipmentDTO();
            subDto.setId(sub.getId());
            subDto.setRepairId(sub.getRepairId());
            subDto.setEquipmentId(sub.getEquipmentId());
            Equipment eq = equipmentCache.computeIfAbsent(sub.getEquipmentId(), equipmentMapper::selectById);
            if (eq != null) {
                subDto.setEquipmentName(eq.getName());
                subDto.setEquipmentNo(eq.getCode());
            }
            subDto.setCreatedAt(sub.getCreatedAt());
            return subDto;
        }).collect(Collectors.toList()));

        // 配件列表
        List<EmergencyRepairPart> parts = getPartsByRepairId(repair.getId());
        dto.setParts(parts.stream().map(p -> toPartDTO(p, equipmentCache)).collect(Collectors.toList()));
        dto.setPartCount(parts.size());

        return dto;
    }

    private EmergencyRepairDTO.PartDTO toPartDTO(EmergencyRepairPart part, Map<Long, Equipment> equipmentCache) {
        EmergencyRepairDTO.PartDTO dto = new EmergencyRepairDTO.PartDTO();
        dto.setId(part.getId());
        dto.setRepairId(part.getRepairId());
        dto.setSubEquipmentId(part.getSubEquipmentId());
        if (part.getSubEquipmentId() != null) {
            Equipment eq = equipmentCache.computeIfAbsent(part.getSubEquipmentId(), equipmentMapper::selectById);
            if (eq != null) {
                dto.setSubEquipmentName(eq.getName());
            }
        }
        dto.setPartSourceType(part.getPartSourceType());
        dto.setPartName(part.getPartName());
        dto.setPartModel(part.getPartModel());
        dto.setPartSpec(part.getPartSpec());
        dto.setQuantity(part.getQuantity());
        dto.setUnit(part.getUnit());
        dto.setPartSource(part.getPartSource());
        dto.setOldPartCondition(part.getOldPartCondition());
        dto.setRemark(part.getRemark());
        dto.setCreatedAt(part.getCreatedAt());
        dto.setUpdatedAt(part.getUpdatedAt());
        return dto;
    }

    // ======================== 验收 ========================

    @Transactional
    public void saveAcceptance(Long repairId, Map<String, Object> acceptanceData) {
        EmergencyRepair repair = repairMapper.selectById(repairId);
        if (repair == null) throw new RuntimeException("抢修记录不存在");
        try {
            String json = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(acceptanceData);
            repair.setAcceptance(json);
            repairMapper.updateById(repair);
        } catch (Exception e) {
            throw new RuntimeException("保存验收数据失败", e);
        }
    }

    public Map<String, Object> getAcceptance(Long repairId) {
        EmergencyRepair repair = repairMapper.selectById(repairId);
        if (repair == null) return Collections.emptyMap();
        if (repair.getAcceptance() == null) return Collections.emptyMap();
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().readValue(repair.getAcceptance(), Map.class);
        } catch (Exception e) {
            return Collections.emptyMap();
        }
    }

}
