package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.EquipmentParam;
import com.device.entity.EquipmentParamHistory;
import com.device.mapper.EquipmentParamHistoryMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * 设备参数版本历史服务。
 * 提供参数快照保存和按维度查询历史记录。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EquipmentParamHistoryService extends ServiceImpl<EquipmentParamHistoryMapper, EquipmentParamHistory> {

    private final EquipmentParamHistoryMapper historyMapper;

    /**
     * 批量保存参数历史快照。
     * 将当前参数列表的完整状态记录到历史表。
     *
     * @param ownerType 所属类型（equipment / generic_equipment）
     * @param ownerId   所属ID
     * @param params    当前参数列表
     */
    public void saveHistory(String ownerType, Long ownerId, List<EquipmentParam> params) {
        if (params == null || params.isEmpty()) {
            return;
        }

        List<EquipmentParamHistory> historyList = new ArrayList<>(params.size());
        for (EquipmentParam p : params) {
            EquipmentParamHistory h = new EquipmentParamHistory();
            h.setOwnerType(ownerType);
            h.setOwnerId(ownerId);
            h.setEquipmentId(ownerId); // 兼容旧字段
            h.setParamKey(p.getParamKey());
            h.setParamValue(p.getParamValue());
            h.setDesignValue(p.getDesignValue());
            h.setUpperLimit(p.getUpperLimit());
            h.setLowerLimit(p.getLowerLimit());
            h.setUnit(p.getUnit());
            h.setParamType(p.getParamType());
            h.setIsCritical(p.getIsCritical());
            h.setOldValue(p.getParamValue()); // 保存时记录为旧值快照
            historyList.add(h);
        }

        // 批量插入
        for (EquipmentParamHistory h : historyList) {
            historyMapper.insert(h);
        }
        log.info("参数历史已保存: ownerType={}, ownerId={}, count={}", ownerType, ownerId, historyList.size());
    }

    /**
     * 记录单条参数变更
     */
    public void recordChange(Long equipmentId, String paramKey,
                              String oldValue, String newValue, String changedBy) {
        // 值相同不记录
        if (oldValue == null && newValue == null) return;
        if (oldValue != null && oldValue.equals(newValue)) return;

        EquipmentParamHistory history = new EquipmentParamHistory();
        history.setEquipmentId(equipmentId);
        history.setOwnerType("equipment");
        history.setOwnerId(equipmentId);
        history.setParamKey(paramKey);
        history.setOldValue(oldValue);
        history.setNewValue(newValue);
        history.setChangedBy(changedBy);
        historyMapper.insert(history);
    }

    /**
     * 获取设备的参数变更历史
     */
    public List<EquipmentParamHistory> getHistoryByEquipment(Long equipmentId) {
        LambdaQueryWrapper<EquipmentParamHistory> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParamHistory::getEquipmentId, equipmentId)
               .orderByDesc(EquipmentParamHistory::getChangedAt);
        return historyMapper.selectList(wrapper);
    }

    /**
     * 获取通用设备/产线设备的参数变更历史（按 ownerType + ownerId）
     */
    public List<EquipmentParamHistory> getHistoryByOwner(String ownerType, Long ownerId) {
        LambdaQueryWrapper<EquipmentParamHistory> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParamHistory::getOwnerType, ownerType)
               .eq(EquipmentParamHistory::getOwnerId, ownerId)
               .orderByDesc(EquipmentParamHistory::getChangedAt);
        return historyMapper.selectList(wrapper);
    }

    /**
     * 获取某参数的变更历史
     */
    public List<EquipmentParamHistory> getHistoryByParam(Long equipmentId, String paramKey) {
        LambdaQueryWrapper<EquipmentParamHistory> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentParamHistory::getEquipmentId, equipmentId)
               .eq(EquipmentParamHistory::getParamKey, paramKey)
               .orderByDesc(EquipmentParamHistory::getChangedAt);
        return historyMapper.selectList(wrapper);
    }
}
