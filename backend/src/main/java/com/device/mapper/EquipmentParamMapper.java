package com.device.mapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentParam;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface EquipmentParamMapper extends BaseMapper<EquipmentParam> {

    /**
     * 将引用的设备参数标记为非继承状态
     */
    @Update("UPDATE equipment_param SET is_inherited = 0 " +
            "WHERE owner_type = 'equipment' AND owner_id = #{equipmentId} " +
            "AND source_generic_id = #{genericEquipmentId}")
    int updateInheritedStatus(@Param("equipmentId") Long equipmentId,
                              @Param("genericEquipmentId") Long genericEquipmentId);
}
