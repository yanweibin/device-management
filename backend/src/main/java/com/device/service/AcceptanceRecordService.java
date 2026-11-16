package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.AcceptanceRecord;
import com.device.mapper.AcceptanceRecordMapper;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * 独立验收单 Service
 */
@Service
public class AcceptanceRecordService extends ServiceImpl<AcceptanceRecordMapper, AcceptanceRecord> {

    /** 按时间倒序查询全部独立验收单 */
    public List<AcceptanceRecord> listAll() {
        return list(new LambdaQueryWrapper<AcceptanceRecord>()
                .orderByDesc(AcceptanceRecord::getCreatedAt));
    }

    /** 按计划ID查询（可选挂靠） */
    public List<AcceptanceRecord> listByPlanId(Long planId) {
        return list(new LambdaQueryWrapper<AcceptanceRecord>()
                .eq(AcceptanceRecord::getPlanId, planId)
                .orderByDesc(AcceptanceRecord::getCreatedAt));
    }
}
