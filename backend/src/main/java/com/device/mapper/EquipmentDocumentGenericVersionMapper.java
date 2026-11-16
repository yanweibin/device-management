package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentDocumentGenericVersion;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * 通用文档版本 Mapper。
 */
@Mapper
public interface EquipmentDocumentGenericVersionMapper extends BaseMapper<EquipmentDocumentGenericVersion> {

    /**
     * 按文档ID查询版本列表（按版本号降序）。
     */
    List<EquipmentDocumentGenericVersion> selectByDocumentId(@Param("documentId") Long documentId);
}
