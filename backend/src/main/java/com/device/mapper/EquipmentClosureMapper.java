package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentClosure;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import java.util.List;

/**
 * 设备闭包表Mapper
 */
@Mapper
public interface EquipmentClosureMapper extends BaseMapper<EquipmentClosure> {

    /**
     * 查询设备的所有祖先ID列表（从近到远）
     */
    @Select("SELECT ancestor_id FROM equipment_closure WHERE descendant_id = #{descendantId} AND depth > 0 ORDER BY depth DESC")
    List<Long> selectAncestorIds(@Param("descendantId") Long descendantId);

    /**
     * 查询设备的所有子孙ID列表
     */
    @Select("SELECT descendant_id FROM equipment_closure WHERE ancestor_id = #{ancestorId} AND depth > 0 ORDER BY depth ASC")
    List<Long> selectDescendantIds(@Param("ancestorId") Long ancestorId);

    /**
     * 查询设备与某个祖先之间的深度
     */
    @Select("SELECT depth FROM equipment_closure WHERE ancestor_id = #{ancestorId} AND descendant_id = #{descendantId}")
    Integer selectDepth(@Param("ancestorId") Long ancestorId, @Param("descendantId") Long descendantId);

    /**
     * 删除某个设备的所有闭包关系
     */
    @Select("DELETE FROM equipment_closure WHERE ancestor_id = #{equipmentId} OR descendant_id = #{equipmentId}")
    void deleteByEquipmentId(@Param("equipmentId") Long equipmentId);

    /**
     * 批量插入闭包关系
     */
    void batchInsert(@Param("closures") List<EquipmentClosure> closures);
}
