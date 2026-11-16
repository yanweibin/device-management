package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.InspectionCycleConfig;
import com.device.mapper.InspectionCycleConfigMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class InspectionCycleConfigService extends ServiceImpl<InspectionCycleConfigMapper, InspectionCycleConfig> {

    private final InspectionCycleConfigMapper inspectionCycleConfigMapper;

    public List<InspectionCycleConfig> listAll() {
        return inspectionCycleConfigMapper.selectList(
                new LambdaQueryWrapper<InspectionCycleConfig>()
                        .orderByAsc(InspectionCycleConfig::getCategory));
    }

    /** 类别 → 周期映射，供设备列表/详情批量回填 */
    public Map<String, BigDecimal> getCycleMap() {
        Map<String, BigDecimal> map = new LinkedHashMap<>();
        for (InspectionCycleConfig c : listAll()) {
            if (c.getCategory() != null && !c.getCategory().isBlank()) {
                map.put(c.getCategory(), c.getCycleYears());
            }
        }
        return map;
    }

    /** 按设备类别保存（同类别幂等覆盖） */
    @Transactional
    public InspectionCycleConfig saveByCategory(String category, BigDecimal cycleYears) {
        if (category == null || category.isBlank()) throw new IllegalArgumentException("设备类别不能为空");
        if (cycleYears == null || cycleYears.compareTo(BigDecimal.ZERO) <= 0)
            throw new IllegalArgumentException("定检周期必须大于 0");

        String cat = category.trim();
        InspectionCycleConfig exist = inspectionCycleConfigMapper.selectOne(
                new LambdaQueryWrapper<InspectionCycleConfig>().eq(InspectionCycleConfig::getCategory, cat));
        if (exist != null) {
            exist.setCycleYears(cycleYears);
            inspectionCycleConfigMapper.updateById(exist);
            return exist;
        }
        InspectionCycleConfig c = new InspectionCycleConfig();
        c.setCategory(cat);
        c.setCycleYears(cycleYears);
        inspectionCycleConfigMapper.insert(c);
        return c;
    }

    @Transactional
    public void deleteById(Long id) {
        inspectionCycleConfigMapper.deleteById(id);
    }
}
