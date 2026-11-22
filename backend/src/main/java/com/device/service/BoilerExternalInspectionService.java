package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.entity.Boiler;
import com.device.entity.BoilerExternalInspection;
import com.device.mapper.BoilerExternalInspectionMapper;
import com.device.mapper.BoilerMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 锅炉外部检验业务层（独立模块）。
 * - 运行状态下的年度外部检验，每年1次（周期默认12个月）
 * - 到期日 = 检验日期 + 周期，回写 boiler 的 last/next_external_inspection_date
 * - 与内部检验模块完全隔离：独立表、独立到期、独立回写字段
 */
@Service
@RequiredArgsConstructor
public class BoilerExternalInspectionService {

    /** 法规默认周期（月）：外部检验每年1次 */
    public static final int DEFAULT_CYCLE_MONTHS = 12;

    private final BoilerExternalInspectionMapper recordMapper;
    private final BoilerMapper boilerMapper;

    public List<BoilerExternalInspection> listByBoiler(Long boilerId) {
        return recordMapper.selectList(new LambdaQueryWrapper<BoilerExternalInspection>()
                .eq(BoilerExternalInspection::getBoilerId, boilerId)
                .orderByDesc(BoilerExternalInspection::getInspectionDate)
                .orderByDesc(BoilerExternalInspection::getId));
    }

    public BoilerExternalInspection get(Long id) {
        return recordMapper.selectById(id);
    }

    @Transactional
    public Long add(Long boilerId, BoilerExternalInspection record) {
        if (boilerMapper.selectById(boilerId) == null) throw new IllegalArgumentException("锅炉不存在");
        record.setId(null);
        record.setBoilerId(boilerId);
        normalize(record);
        recordMapper.insert(record);
        refreshBoilerDates(boilerId);
        return record.getId();
    }

    @Transactional
    public void update(Long id, BoilerExternalInspection record) {
        BoilerExternalInspection existing = recordMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("外检记录不存在");
        record.setId(id);
        record.setBoilerId(existing.getBoilerId());
        normalize(record);
        recordMapper.updateById(record);
        refreshBoilerDates(existing.getBoilerId());
    }

    @Transactional
    public void delete(Long id) {
        BoilerExternalInspection existing = recordMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("外检记录不存在");
        recordMapper.deleteById(id);
        refreshBoilerDates(existing.getBoilerId());
    }

    @Transactional
    public void deleteByBoiler(Long boilerId) {
        recordMapper.delete(new LambdaQueryWrapper<BoilerExternalInspection>()
                .eq(BoilerExternalInspection::getBoilerId, boilerId));
    }

    /** 下次外检日期 = 检验日期 + 周期；周期缺省按法规12个月 */
    private void normalize(BoilerExternalInspection record) {
        if (record.getInspectionCycleMonths() == null || record.getInspectionCycleMonths() <= 0) {
            record.setInspectionCycleMonths(DEFAULT_CYCLE_MONTHS);
        }
        if (record.getInspectionDate() != null) {
            record.setNextInspectionDate(record.getInspectionDate().plusMonths(record.getInspectionCycleMonths()));
        } else {
            record.setNextInspectionDate(null);
        }
    }

    /** 按最新一条外检记录回写台账的外检到期日（不影响内检字段） */
    private void refreshBoilerDates(Long boilerId) {
        BoilerExternalInspection latest = recordMapper.selectOne(
                new LambdaQueryWrapper<BoilerExternalInspection>()
                        .eq(BoilerExternalInspection::getBoilerId, boilerId)
                        .orderByDesc(BoilerExternalInspection::getInspectionDate)
                        .orderByDesc(BoilerExternalInspection::getId)
                        .last("LIMIT 1"));
        LambdaUpdateWrapper<Boiler> uw = new LambdaUpdateWrapper<Boiler>().eq(Boiler::getId, boilerId);
        if (latest != null) {
            uw.set(Boiler::getLastExternalInspectionDate, latest.getInspectionDate())
              .set(Boiler::getNextExternalInspectionDate, latest.getNextInspectionDate());
        } else {
            uw.set(Boiler::getLastExternalInspectionDate, null)
              .set(Boiler::getNextExternalInspectionDate, null);
        }
        boilerMapper.update(null, uw);
    }
}
