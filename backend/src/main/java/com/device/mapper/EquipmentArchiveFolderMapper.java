package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentArchiveFolder;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface EquipmentArchiveFolderMapper extends BaseMapper<EquipmentArchiveFolder> {

    /** 查询所有归档文件夹 */
    @Select("SELECT id, name, parent_id, sort_order FROM equipment_archive_folder ORDER BY sort_order")
    List<EquipmentArchiveFolder> selectAll();

    /** 查询某文件夹下的直接子文件夹 */
    @Select("SELECT id, name, parent_id, sort_order FROM equipment_archive_folder WHERE parent_id = #{parentId} ORDER BY sort_order")
    List<EquipmentArchiveFolder> selectByParentId(@Param("parentId") Long parentId);
}
