package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.FieldOption;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface FieldOptionMapper extends BaseMapper<FieldOption> {
    
    /**
     * 根据字段编码查询启用的选项列表
     */
    @Select("SELECT * FROM field_option WHERE field_code = #{fieldCode} AND is_enabled = 1 ORDER BY sort_order, id")
    List<FieldOption> selectEnabledByFieldCode(@Param("fieldCode") String fieldCode);

    /**
     * 根据字段编码查询所有选项（含禁用，用于构建树）
     */
    @Select("SELECT * FROM field_option WHERE field_code = #{fieldCode} ORDER BY sort_order, id")
    List<FieldOption> selectByFieldCode(@Param("fieldCode") String fieldCode);
    
    /**
     * 检查选项是否被设备表引用
     */
    @Select("SELECT COUNT(*) FROM equipment WHERE category = #{value}")
    Long countEquipmentByCategory(@Param("value") String value);
    
    /**
     * 检查选项是否被合同表引用（类型）
     */
    @Select("SELECT COUNT(*) FROM contract WHERE type = #{value}")
    Long countContractByType(@Param("value") String value);
    
    /**
     * 检查选项是否被合同表引用（完成状态）
     */
    @Select("SELECT COUNT(*) FROM contract WHERE is_completed = #{value}")
    Long countContractByCompletionStatus(@Param("value") String value);

    /**
     * 检查选项是否被大检修项目表引用（车间）
     */
    @Select("SELECT COUNT(*) FROM overhaul_item WHERE workshop = #{value}")
    Long countOverhaulItemByWorkshop(@Param("value") String value);
}
