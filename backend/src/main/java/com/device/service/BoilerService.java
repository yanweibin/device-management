package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.device.entity.Boiler;
import com.device.entity.BoilerExternalInspection;
import com.device.entity.BoilerInternalInspection;
import com.device.entity.BoilerInspectionRecord;
import com.device.mapper.BoilerExternalInspectionMapper;
import com.device.mapper.BoilerInternalInspectionMapper;
import com.device.mapper.BoilerInspectionRecordMapper;
import com.device.mapper.BoilerMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * 锅炉台账业务层（特种设备管理 - 锅炉管理）。
 * 仅负责锅炉基本信息 CRUD 与检索。
 * 检验记录已拆分为独立模块：
 * - BoilerExternalInspectionService（外部检验）
 * - BoilerInternalInspectionService（内部检验，含水压试验）
 * 台账上的外检/内检到期日由各自模块回写，本服务不再维护。
 */
@Service
@RequiredArgsConstructor
public class BoilerService {

    private final BoilerMapper boilerMapper;
    private final BoilerExternalInspectionMapper externalRecordMapper;
    private final BoilerInternalInspectionMapper internalRecordMapper;
    private final BoilerInspectionRecordMapper legacyRecordMapper;

    public List<Boiler> list(String keyword, String boilerType, String status) {
        LambdaQueryWrapper<Boiler> w = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            w.and(x -> x.like(Boiler::getDeviceNo, keyword)
                    .or().like(Boiler::getName, keyword)
                    .or().like(Boiler::getModel, keyword)
                    .or().like(Boiler::getInstallLocation, keyword));
        }
        if (StringUtils.hasText(boilerType)) {
            w.eq(Boiler::getBoilerType, boilerType);
        }
        if (StringUtils.hasText(status)) {
            w.eq(Boiler::getStatus, status);
        }
        w.orderByAsc(Boiler::getDeviceNo);
        return boilerMapper.selectList(w);
    }

    public Boiler get(Long id) {
        return boilerMapper.selectById(id);
    }

    @Transactional
    public Long create(Boiler boiler) {
        validate(boiler);
        ensureUniqueDeviceNo(boiler.getDeviceNo(), null);
        if (!StringUtils.hasText(boiler.getStatus())) boiler.setStatus("在用");
        boilerMapper.insert(boiler);
        return boiler.getId();
    }

    @Transactional
    public void update(Long id, Boiler boiler) {
        if (boilerMapper.selectById(id) == null) throw new IllegalArgumentException("锅炉不存在");
        validate(boiler);
        ensureUniqueDeviceNo(boiler.getDeviceNo(), id);
        boiler.setId(id);
        boilerMapper.updateById(boiler);
    }

    @Transactional
    public void delete(Long id) {
        if (boilerMapper.selectById(id) == null) throw new IllegalArgumentException("锅炉不存在");
        // 级联清理两个独立检验模块 + 旧兼容表，避免孤儿记录
        externalRecordMapper.delete(new LambdaQueryWrapper<BoilerExternalInspection>()
                .eq(BoilerExternalInspection::getBoilerId, id));
        internalRecordMapper.delete(new LambdaQueryWrapper<BoilerInternalInspection>()
                .eq(BoilerInternalInspection::getBoilerId, id));
        legacyRecordMapper.delete(new LambdaQueryWrapper<BoilerInspectionRecord>()
                .eq(BoilerInspectionRecord::getBoilerId, id));
        boilerMapper.deleteById(id);
    }

    private void validate(Boiler boiler) {
        if (!StringUtils.hasText(boiler.getDeviceNo())) {
            throw new IllegalArgumentException("设备编号不能为空");
        }
    }

    private void ensureUniqueDeviceNo(String deviceNo, Long excludeId) {
        LambdaQueryWrapper<Boiler> w = new LambdaQueryWrapper<Boiler>().eq(Boiler::getDeviceNo, deviceNo);
        if (excludeId != null) w.ne(Boiler::getId, excludeId);
        if (boilerMapper.selectCount(w) > 0) {
            throw new IllegalArgumentException("设备编号 " + deviceNo + " 已存在");
        }
    }
}
