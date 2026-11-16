package com.device.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.PartnerContact;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface PartnerContactMapper extends BaseMapper<PartnerContact> {

    @Select("SELECT * FROM partner_contact WHERE partner_id = #{partnerId}")
    List<PartnerContact> selectByPartnerId(Long partnerId);

    @Select("SELECT COUNT(*) FROM partner_contact WHERE partner_id = #{partnerId} AND id_card = #{idCard} AND id != #{excludeId}")
    int countDuplicate(Long partnerId, String idCard, Long excludeId);
}
