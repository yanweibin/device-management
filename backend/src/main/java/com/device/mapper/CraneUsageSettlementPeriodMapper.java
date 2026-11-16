package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.CraneUsageSettlementPeriod;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;

@Mapper
public interface CraneUsageSettlementPeriodMapper extends BaseMapper<CraneUsageSettlementPeriod> {

    /**
     * 根据记录 ID 查询结算时段，按序号升序
     */
    @Select("SELECT * FROM crane_usage_settlement_period WHERE record_id = #{recordId} ORDER BY sequence_no ASC")
    List<CraneUsageSettlementPeriod> selectByRecordId(@Param("recordId") Long recordId);

    /**
     * 根据记录 ID 删除结算时段
     */
    @Delete("DELETE FROM crane_usage_settlement_period WHERE record_id = #{recordId}")
    int deleteByRecordId(@Param("recordId") Long recordId);

    /**
     * 更新作业单图片URL
     */
    @Update("UPDATE crane_usage_settlement_period SET work_order_urls = #{workOrderUrls}, updated_at = NOW() WHERE id = #{id}")
    int updateWorkOrderUrls(@Param("id") Long id, @Param("workOrderUrls") String workOrderUrls);
}
