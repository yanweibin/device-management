package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.Equipment;
import com.device.entity.EquipmentParam;
import com.device.entity.EquipmentReference;
import com.device.entity.GenericEquipment;
import com.device.mapper.EquipmentMapper;
import com.device.mapper.EquipmentParamMapper;
import com.device.mapper.EquipmentReferenceMapper;
import com.device.mapper.GenericEquipmentMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.*;
import java.util.stream.Collectors;

/**
 * 设备引用关系服务
 * 管理产线设备与通用设备之间的引用关系
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EquipmentReferenceService extends ServiceImpl<EquipmentReferenceMapper, EquipmentReference> {

    private final EquipmentReferenceMapper equipmentReferenceMapper;
    private final GenericEquipmentMapper genericEquipmentMapper;
    private final EquipmentMapper equipmentMapper;
    private final EquipmentParamMapper equipmentParamMapper;

    /**
     * 批量创建引用项：通用设备ID + 可选配件备注
     */
    @lombok.Data
    public static class ReferenceItem {
        private Long genericId;
        /** 配件备注（用途/使用位置），可空 */
        private String remark;
    }

    /**
     * 批量创建引用关系
     * 将通用设备的信息复制为产线设备的子设备，并建立引用关系
     *
     * @param parentEquipmentId 父产线设备ID
     * @param items 引用项列表（通用设备ID + 可选配件备注）
     */
    @Transactional
    public void batchCreate(Long parentEquipmentId, List<ReferenceItem> items) {
        log.info("批量创建引用: parentEquipmentId={}, count={}", parentEquipmentId, items.size());

        for (ReferenceItem item : items) {
            Long genericId = item.getGenericId();
            // 1. 查询通用设备
            GenericEquipment generic = genericEquipmentMapper.selectById(genericId);
            if (generic == null) {
                throw new IllegalArgumentException("通用设备不存在: " + genericId);
            }

            // 2. 创建产线设备子记录
            Equipment equipment = new Equipment();
            equipment.setParentId(parentEquipmentId);
            equipment.setName(generic.getName());
            equipment.setModel(generic.getModel());
            equipment.setSpec(generic.getSpec());
            equipment.setCategory(generic.getCategory());
            equipment.setPartType(generic.getPartType());
            equipment.setQuantityUnit(generic.getQuantityUnit());
            equipment.setManufacturerId(generic.getManufacturerId());
            equipment.setStatus(1);
            equipment.setAddSource("generic_library");

            // 生成设备编码：通用设备编码 + 序号后缀（防重复）
            equipment.setCode(generateChildEquipmentCode(generic.getCode()));

            equipmentMapper.insert(equipment);
            log.debug("创建子设备: id={}, code={}, name={}", equipment.getId(), equipment.getCode(), equipment.getName());

            // 3. 复制通用设备的技术参数到产线设备参数表
            List<EquipmentParam> genericParams = equipmentParamMapper.selectList(
                    new LambdaQueryWrapper<EquipmentParam>()
                            .eq(EquipmentParam::getOwnerType, "generic_equipment")
                            .eq(EquipmentParam::getOwnerId, genericId)
                            .orderByAsc(EquipmentParam::getSortOrder));

            for (EquipmentParam gp : genericParams) {
                EquipmentParam newParam = new EquipmentParam();
                newParam.setEquipmentId(equipment.getId());
                newParam.setOwnerType("equipment");
                newParam.setOwnerId(equipment.getId());
                newParam.setIsInherited(1);
                newParam.setSourceGenericId(genericId);
                newParam.setParamKey(gp.getParamKey());
                newParam.setParamValue(gp.getParamValue());
                newParam.setParamGroup(gp.getParamGroup());
                newParam.setParamType(gp.getParamType());
                newParam.setEnumFieldCode(gp.getEnumFieldCode());
                newParam.setUnit(gp.getUnit());
                newParam.setIsCritical(gp.getIsCritical());
                newParam.setDesignValue(gp.getDesignValue());
                newParam.setUpperLimit(gp.getUpperLimit());
                newParam.setLowerLimit(gp.getLowerLimit());
                newParam.setTemplateId(gp.getTemplateId());
                newParam.setTemplateSnapshot(gp.getTemplateSnapshot());
                newParam.setSortOrder(gp.getSortOrder());

                equipmentParamMapper.insert(newParam);
            }
            log.debug("复制技术参数: equipmentId={}, count={}", equipment.getId(), genericParams.size());

            // 4. 创建引用关系记录
            EquipmentReference ref = new EquipmentReference();
            ref.setGenericEquipmentId(genericId);
            ref.setEquipmentId(equipment.getId());
            ref.setReferenceType("sub_component");
            ref.setIsPrimary(1);
            ref.setRemark(StringUtils.hasText(item.getRemark()) ? item.getRemark().trim() : null);
            save(ref);
            log.debug("创建引用关系: genericEquipmentId={}, equipmentId={}", genericId, equipment.getId());
        }
    }

    /**
     * 查询某通用设备被哪些产线设备引用
     */
    public List<Map<String, Object>> getByGenericEquipmentId(Long genericId) {
        return equipmentReferenceMapper.selectReferencedEquipments(genericId);
    }

    /**
     * 查询某产线设备引用了哪些通用设备
     */
    public List<Map<String, Object>> getByEquipmentId(Long equipmentId) {
        return equipmentReferenceMapper.selectByEquipmentId(equipmentId);
    }

    /**
     * 更新引用关系的配件备注（可修改、可清空）
     */
    @Transactional
    public void updateRemark(Long referenceId, String remark) {
        EquipmentReference ref = getById(referenceId);
        if (ref == null) {
            throw new IllegalArgumentException("引用关系不存在: " + referenceId);
        }
        String value = StringUtils.hasText(remark) ? remark.trim() : null;
        // 用 LambdaUpdateWrapper 确保清空（set null）也能落库，updateById 会忽略 null
        update(new com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<EquipmentReference>()
                .eq(EquipmentReference::getId, referenceId)
                .set(EquipmentReference::getRemark, value));
        log.info("更新引用备注: id={}, remark={}", referenceId, value);
    }

    /**
     * 删除引用关系
     * 引用关系删除后，参数保留但标记 is_inherited→false
     */
    @Transactional
    public void removeReference(Long referenceId) {
        EquipmentReference ref = getById(referenceId);
        if (ref == null) {
            throw new IllegalArgumentException("引用关系不存在: " + referenceId);
        }

        // 将该引用关联的设备参数标记为非继承
        equipmentParamMapper.updateInheritedStatus(ref.getEquipmentId(), ref.getGenericEquipmentId());

        // 删除引用关系记录
        removeById(referenceId);
        log.info("删除引用关系: id={}, equipmentId={}, genericId={}",
                referenceId, ref.getEquipmentId(), ref.getGenericEquipmentId());
    }

    // =====================================================
    // 私有辅助方法
    // =====================================================

    /**
     * 为从通用设备库创建的子设备生成编码
     * 格式: {通用设备编码}-{序号}，确保在 equipment 表中唯一
     */
    private String generateChildEquipmentCode(String genericCode) {
        String base = (StringUtils.hasText(genericCode)) ? genericCode : "GE-REF";
        // 查询以 base 开头的最大序号
        List<Equipment> existingList = equipmentMapper.selectList(
                new LambdaQueryWrapper<Equipment>()
                        .likeRight(Equipment::getCode, base)
                        .orderByDesc(Equipment::getCode));

        if (existingList.isEmpty()) {
            return base;
        }

        // 尝试查找 base-N 格式的最大序号
        int maxSeq = 0;
        String prefix = base + "-";
        for (Equipment e : existingList) {
            String code = e.getCode();
            if (code != null && code.startsWith(prefix)) {
                try {
                    int seq = Integer.parseInt(code.substring(prefix.length()));
                    if (seq > maxSeq) maxSeq = seq;
                } catch (NumberFormatException ignored) {
                    // 忽略非数字后缀
                }
            }
        }

        return prefix + (maxSeq + 1);
    }
}
