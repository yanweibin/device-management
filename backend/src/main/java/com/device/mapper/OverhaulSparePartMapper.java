package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.OverhaulSparePart;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface OverhaulSparePartMapper extends BaseMapper<OverhaulSparePart> {

    @Update("UPDATE overhaul_spare_part SET status = #{status} WHERE item_id = #{itemId}")
    int updateStatusByItemId(@Param("itemId") Long itemId, @Param("status") String status);
}
