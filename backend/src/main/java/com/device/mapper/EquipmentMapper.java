package com.device.mapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.device.entity.Equipment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import java.util.List;

@Mapper
public interface EquipmentMapper extends BaseMapper<Equipment> {

    /**
     * 查询设备树数据（一次SQL返回设备及其子设备数量）
     * @param workshopId 车间ID（可选）
     * @return 设备列表（含childCount字段）
     */
    List<Equipment> selectTreeData(@Param("workshopId") Long workshopId);
}
