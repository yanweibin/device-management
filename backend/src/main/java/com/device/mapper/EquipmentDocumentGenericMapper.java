package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.EquipmentDocumentGeneric;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * 通用文档 Mapper。
 */
@Mapper
public interface EquipmentDocumentGenericMapper extends BaseMapper<EquipmentDocumentGeneric> {

    /**
     * 全文检索文档。
     */
    List<EquipmentDocumentGeneric> fulltextSearch(
            @Param("ownerType") String ownerType,
            @Param("keyword") String keyword,
            @Param("offset") long offset,
            @Param("limit") int limit);

    /**
     * 全文检索计数。
     */
    Long fulltextSearchCount(@Param("ownerType") String ownerType, @Param("keyword") String keyword);
}
