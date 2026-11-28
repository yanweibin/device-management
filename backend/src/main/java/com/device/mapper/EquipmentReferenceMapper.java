package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentReference;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

@Mapper
public interface EquipmentReferenceMapper extends BaseMapper<EquipmentReference> {

    /**
     * 查询某通用设备被哪些产线设备引用
     * 返回引用记录 + 产线设备信息 + 车间名称
     */
    @Select("SELECT er.id AS reference_id, e.id AS equipment_id, e.name AS equipment_name, " +
            "e.code AS equipment_code, e.location, w.name AS workshop_name, er.remark " +
            "FROM equipment_reference er " +
            "JOIN equipment e ON er.equipment_id = e.id " +
            "LEFT JOIN workshop w ON e.workshop_id = w.id " +
            "WHERE er.generic_equipment_id = #{genericEquipmentId}")
    List<Map<String, Object>> selectReferencedEquipments(@Param("genericEquipmentId") Long genericEquipmentId);

    /**
     * 查询某产线设备引用了哪些通用设备
     * 返回引用记录 + 通用设备信息
     */
    @Select("SELECT er.id AS reference_id, er.reference_type, er.is_primary, er.remark, " +
            "ge.id AS generic_equipment_id, ge.code AS generic_equipment_code, " +
            "ge.name AS generic_equipment_name, ge.model AS generic_equipment_model, " +
            "ge.spec AS generic_equipment_spec, ge.category AS generic_equipment_category " +
            "FROM equipment_reference er " +
            "JOIN generic_equipment ge ON er.generic_equipment_id = ge.id " +
            "WHERE er.equipment_id = #{equipmentId}")
    List<Map<String, Object>> selectByEquipmentId(@Param("equipmentId") Long equipmentId);

    /**
     * 统计通用设备被引用的数量
     */
    @Select("SELECT COUNT(*) FROM equipment_reference WHERE generic_equipment_id = #{genericEquipmentId}")
    int countByGenericEquipmentId(@Param("genericEquipmentId") Long genericEquipmentId);
}
