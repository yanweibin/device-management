package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.GenericEquipment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

@Mapper
public interface GenericEquipmentMapper extends BaseMapper<GenericEquipment> {

    /**
     * 统计通用设备被产线设备引用的数量
     */
    @Select("SELECT COUNT(*) FROM equipment_reference WHERE generic_equipment_id = #{genericEquipmentId}")
    int countReferences(@Param("genericEquipmentId") Long genericEquipmentId);

    /**
     * 按类别返回最常被引用的通用设备 Top N。
     * 基于 equipment_reference 表的引用计数排序。
     */
    @Select("SELECT ge.*, COUNT(er.id) AS ref_count " +
            "FROM generic_equipment ge " +
            "LEFT JOIN equipment_reference er ON ge.id = er.generic_equipment_id " +
            "WHERE ge.category = #{category} AND ge.status = 'active' " +
            "GROUP BY ge.id " +
            "ORDER BY ref_count DESC, ge.code ASC " +
            "LIMIT #{limit}")
    List<Map<String, Object>> selectTopByCategory(@Param("category") String category,
                                                   @Param("limit") int limit);

    /**
     * 查询所有激活的通用设备（用于重复检测和导出）
     */
    @Select("SELECT * FROM generic_equipment WHERE status = 'active' ORDER BY code")
    List<GenericEquipment> selectAllActive();
}
