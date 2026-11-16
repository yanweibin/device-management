package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.entity.Boiler;
import com.device.entity.BoilerInspectionRecord;
import com.device.mapper.BoilerInspectionRecordMapper;
import com.device.mapper.BoilerMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.util.List;

/**
 * 锅炉管理业务层。
 * - 锅炉基本信息 CRUD + 关键字/类型/状态检索
 * - 定期检验记录一对多管理
 * - 下次检验日期：由最新检验记录（检验日期 + 周期）自动计算，回写锅炉 last/next inspection date
 */
@Service
@RequiredArgsConstructor
public class BoilerService {

    private final BoilerMapper boilerMapper;
    private final BoilerInspectionRecordMapper recordMapper;

    // ==================== 锅炉 CRUD ====================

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
        List<Boiler> list = boilerMapper.selectList(w);
        fillInspectionRecords(list);
        return list;
    }

    public Boiler get(Long id) {
        Boiler boiler = boilerMapper.selectById(id);
        if (boiler != null) {
            fillInspectionRecords(List.of(boiler));
        }
        return boiler;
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
        recordMapper.delete(new LambdaQueryWrapper<BoilerInspectionRecord>()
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

    private void fillInspectionRecords(List<Boiler> boilers) {
        if (boilers == null || boilers.isEmpty()) return;
        List<Long> ids = boilers.stream().map(Boiler::getId).filter(java.util.Objects::nonNull).toList();
        if (ids.isEmpty()) return;
        List<BoilerInspectionRecord> records = recordMapper.selectList(
                new LambdaQueryWrapper<BoilerInspectionRecord>()
                        .in(BoilerInspectionRecord::getBoilerId, ids)
                        .orderByDesc(BoilerInspectionRecord::getInspectionDate));
        for (Boiler b : boilers) {
            b.setInspectionRecords(records.stream()
                    .filter(r -> java.util.Objects.equals(r.getBoilerId(), b.getId()))
                    .toList());
        }
    }

    // ==================== 定期检验记录 ====================

    @Transactional
    public Long addRecord(Long boilerId, BoilerInspectionRecord record) {
        if (boilerMapper.selectById(boilerId) == null) throw new IllegalArgumentException("锅炉不存在");
        record.setId(null);
        record.setBoilerId(boilerId);
        normalize(record);
        recordMapper.insert(record);
        refreshBoilerInspectionDates(boilerId);
        return record.getId();
    }

    @Transactional
    public void updateRecord(Long id, BoilerInspectionRecord record) {
        BoilerInspectionRecord existing = recordMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("检验记录不存在");
        record.setId(id);
        record.setBoilerId(existing.getBoilerId());
        normalize(record);
        recordMapper.updateById(record);
        refreshBoilerInspectionDates(existing.getBoilerId());
    }

    @Transactional
    public void deleteRecord(Long id) {
        BoilerInspectionRecord existing = recordMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("检验记录不存在");
        recordMapper.deleteById(id);
        refreshBoilerInspectionDates(existing.getBoilerId());
    }

    /** 计算检验记录的「下次检验日期」= 检验日期 + 周期(月) */
    private void normalize(BoilerInspectionRecord record) {
        if (record.getInspectionDate() != null
                && record.getInspectionCycleMonths() != null
                && record.getInspectionCycleMonths() > 0) {
            record.setNextInspectionDate(record.getInspectionDate().plusMonths(record.getInspectionCycleMonths()));
        } else {
            record.setNextInspectionDate(null);
        }
    }

    /** 按最新一次检验记录回写锅炉的「上次/下次定期检验日期」 */
    private void refreshBoilerInspectionDates(Long boilerId) {
        BoilerInspectionRecord latest = recordMapper.selectOne(
                new LambdaQueryWrapper<BoilerInspectionRecord>()
                        .eq(BoilerInspectionRecord::getBoilerId, boilerId)
                        .orderByDesc(BoilerInspectionRecord::getInspectionDate)
                        .orderByDesc(BoilerInspectionRecord::getId)
                        .last("LIMIT 1"));
        LambdaUpdateWrapper<Boiler> uw = new LambdaUpdateWrapper<Boiler>()
                .eq(Boiler::getId, boilerId);
        if (latest != null) {
            uw.set(Boiler::getLastInspectionDate, latest.getInspectionDate())
              .set(Boiler::getNextInspectionDate, latest.getNextInspectionDate());
        } else {
            uw.set(Boiler::getLastInspectionDate, null)
              .set(Boiler::getNextInspectionDate, null);
        }
        boilerMapper.update(null, uw);
    }
}
