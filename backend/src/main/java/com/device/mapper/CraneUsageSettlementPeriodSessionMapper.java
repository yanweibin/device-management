package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.CraneUsageSettlementPeriodSession;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface CraneUsageSettlementPeriodSessionMapper extends BaseMapper<CraneUsageSettlementPeriodSession> {

    /**
     * 根据结算时段 ID 查询关联的原时段 ID 列表
     */
    @Select("SELECT session_id FROM crane_usage_settlement_period_session WHERE period_id = #{periodId} ORDER BY id ASC")
    List<Long> selectSessionIdsByPeriodId(@Param("periodId") Long periodId);

    /**
     * 根据结算时段 ID 删除关联记录
     */
    @Delete("DELETE FROM crane_usage_settlement_period_session WHERE period_id = #{periodId}")
    int deleteByPeriodId(@Param("periodId") Long periodId);
}
