package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.AcceptanceRecord;
import org.apache.ibatis.annotations.Mapper;

/**
 * 独立验收单 Mapper
 */
@Mapper
public interface AcceptanceRecordMapper extends BaseMapper<AcceptanceRecord> {
}
