package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.DeviceCategory;
import com.device.mapper.DeviceCategoryMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class DeviceCategoryService extends ServiceImpl<DeviceCategoryMapper, DeviceCategory> {

    private final DeviceCategoryMapper deviceCategoryMapper;

    /**
     * 获取标准类型树（活跃节点）。
     */
    public List<DeviceCategory> getTree() {
        List<DeviceCategory> all = deviceCategoryMapper.selectList(
                new LambdaQueryWrapper<DeviceCategory>()
                        .eq(DeviceCategory::getIsActive, true)
                        .orderByAsc(DeviceCategory::getSortOrder)
                        .orderByAsc(DeviceCategory::getId));

        Map<Long, DeviceCategory> nodeMap = new LinkedHashMap<>();
        for (DeviceCategory dc : all) {
            dc.setChildren(new ArrayList<>());
            nodeMap.put(dc.getId(), dc);
        }

        List<DeviceCategory> roots = new ArrayList<>();
        for (DeviceCategory node : nodeMap.values()) {
            if (node.getParentId() == null) {
                roots.add(node);
            } else {
                DeviceCategory parent = nodeMap.get(node.getParentId());
                if (parent != null) parent.getChildren().add(node);
            }
        }
        return roots;
    }

    @Transactional
    public DeviceCategory addCategory(DeviceCategory category) {
        if (category.getParentId() != null) {
            if (deviceCategoryMapper.selectById(category.getParentId()) == null)
                throw new IllegalArgumentException("父节点不存在");
        }
        category.setIsActive(category.getIsActive() != null ? category.getIsActive() : true);
        category.setSortOrder(category.getSortOrder() != null ? category.getSortOrder() : 0);
        deviceCategoryMapper.insert(category);
        return category;
    }

    @Transactional
    public DeviceCategory updateCategory(DeviceCategory category) {
        deviceCategoryMapper.updateById(category);
        return deviceCategoryMapper.selectById(category.getId());
    }

    @Transactional
    public void deleteCategory(Long id) {
        DeviceCategory dc = deviceCategoryMapper.selectById(id);
        if (dc == null) throw new IllegalArgumentException("节点不存在: id=" + id);

        Long childCount = deviceCategoryMapper.selectCount(
                new LambdaQueryWrapper<DeviceCategory>().eq(DeviceCategory::getParentId, id));
        if (childCount > 0)
            throw new IllegalStateException("该节点下有 " + childCount + " 个子节点，请先删除子节点");

        deviceCategoryMapper.deleteById(id);
    }
}
