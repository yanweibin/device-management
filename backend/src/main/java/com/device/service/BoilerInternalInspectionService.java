package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.entity.Boiler;
import com.device.entity.BoilerInternalInspection;
import com.device.mapper.BoilerInternalInspectionMapper;
import com.device.mapper.BoilerMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * 锅炉内部检验业务层（独立模块）。
 * - 停炉状态下的内部检验，一般每2年1次；水压试验作为检验性质并入本模块
 *   周期默认：内部检验24个月、水压试验36个月
 * - 到期日 = 检验日期 + 周期，回写 boiler 的 last/next_internal_inspection_date
 * - 与外检、外管道定检完全隔离：独立表、独立到期、独立回写字段
 */
@Service
@RequiredArgsConstructor
public class BoilerInternalInspectionService {

    /** 法规默认周期（月）：内部检验一般每2年 */
    public static final int DEFAULT_CYCLE_MONTHS = 24;
    /** 无法内检时的水(耐)压试验替代周期（月）：每3年 */
    public static final int HYDRO_CYCLE_MONTHS = 36;
    private static final String NATURE_HYDRO = "水压试验";

    private final BoilerInternalInspectionMapper recordMapper;
    private final BoilerMapper boilerMapper;

    public List<BoilerInternalInspection> listByBoiler(Long boilerId) {
        return recordMapper.selectList(new LambdaQueryWrapper<BoilerInternalInspection>()
                .eq(BoilerInternalInspection::getBoilerId, boilerId)
                .orderByDesc(BoilerInternalInspection::getInspectionDate)
                .orderByDesc(BoilerInternalInspection::getId));
    }

    public BoilerInternalInspection get(Long id) {
        return recordMapper.selectById(id);
    }

    @Transactional
    public Long add(Long boilerId, BoilerInternalInspection record) {
        if (boilerMapper.selectById(boilerId) == null) throw new IllegalArgumentException("锅炉不存在");
        record.setId(null);
        record.setBoilerId(boilerId);
        normalize(record);
        recordMapper.insert(record);
        refreshBoilerDates(boilerId);
        return record.getId();
    }

    @Transactional
    public void update(Long id, BoilerInternalInspection record) {
        BoilerInternalInspection existing = recordMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("内检记录不存在");
        record.setId(id);
        record.setBoilerId(existing.getBoilerId());
        normalize(record);
        recordMapper.updateById(record);
        refreshBoilerDates(existing.getBoilerId());
    }

    @Transactional
    public void delete(Long id) {
        BoilerInternalInspection existing = recordMapper.selectById(id);
        if (existing == null) throw new IllegalArgumentException("内检记录不存在");
        recordMapper.deleteById(id);
        refreshBoilerDates(existing.getBoilerId());
    }

    @Transactional
    public void deleteByBoiler(Long boilerId) {
        recordMapper.delete(new LambdaQueryWrapper<BoilerInternalInspection>()
                .eq(BoilerInternalInspection::getBoilerId, boilerId));
    }

    /** 下次内检日期 = 检验日期 + 周期；性质缺省为内部检验，周期按其默认（24/36） */
    private void normalize(BoilerInternalInspection record) {
        if (!StringUtils.hasText(record.getInspectionNature())) {
            record.setInspectionNature("内部检验");
        }
        int defaultCycle = NATURE_HYDRO.equals(record.getInspectionNature()) ? HYDRO_CYCLE_MONTHS : DEFAULT_CYCLE_MONTHS;
        if (record.getInspectionCycleMonths() == null || record.getInspectionCycleMonths() <= 0) {
            record.setInspectionCycleMonths(defaultCycle);
        }
        if (record.getInspectionDate() != null) {
            record.setNextInspectionDate(record.getInspectionDate().plusMonths(record.getInspectionCycleMonths()));
        } else {
            record.setNextInspectionDate(null);
        }
    }

    /** 按最新一条内检记录回写台账的内检到期日（不影响外检字段） */
    private void refreshBoilerDates(Long boilerId) {
        BoilerInternalInspection latest = recordMapper.selectOne(
                new LambdaQueryWrapper<BoilerInternalInspection>()
                        .eq(BoilerInternalInspection::getBoilerId, boilerId)
                        .orderByDesc(BoilerInternalInspection::getInspectionDate)
                        .orderByDesc(BoilerInternalInspection::getId)
                        .last("LIMIT 1"));
        LambdaUpdateWrapper<Boiler> uw = new LambdaUpdateWrapper<Boiler>().eq(Boiler::getId, boilerId);
        if (latest != null) {
            uw.set(Boiler::getLastInternalInspectionDate, latest.getInspectionDate())
              .set(Boiler::getNextInternalInspectionDate, latest.getNextInspectionDate());
        } else {
            uw.set(Boiler::getLastInternalInspectionDate, null)
              .set(Boiler::getNextInternalInspectionDate, null);
        }
        boilerMapper.update(null, uw);
    }
}
