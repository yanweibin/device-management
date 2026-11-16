package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentDocumentGenericLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * 通用文档操作日志 Mapper。
 */
@Mapper
public interface EquipmentDocumentGenericLogMapper extends BaseMapper<EquipmentDocumentGenericLog> {

    /**
     * 按文档ID查询日志列表（按时间降序）。
     */
    List<EquipmentDocumentGenericLog> selectByDocumentId(@Param("documentId") Long documentId);
}
