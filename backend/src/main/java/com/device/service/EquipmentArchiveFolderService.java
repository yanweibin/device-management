package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.EquipmentArchiveFolder;
import com.device.mapper.EquipmentArchiveFolderMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class EquipmentArchiveFolderService extends ServiceImpl<EquipmentArchiveFolderMapper, EquipmentArchiveFolder> {

    private final EquipmentArchiveFolderMapper folderMapper;

    /** 获取所有文件夹 */
    public List<EquipmentArchiveFolder> listAll() {
        LambdaQueryWrapper<EquipmentArchiveFolder> wrapper = new LambdaQueryWrapper<>();
        wrapper.orderByAsc(EquipmentArchiveFolder::getSortOrder);
        return list(wrapper);
    }

    /** 创建文件夹 */
    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public EquipmentArchiveFolder create(String name, Long parentId) {
        EquipmentArchiveFolder folder = new EquipmentArchiveFolder();
        folder.setName(name);
        folder.setParentId(parentId);
        folder.setSortOrder(getNextSortOrder(parentId));
        save(folder);
        return folder;
    }

    /** 重命名文件夹 */
    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public void rename(Long id, String name) {
        EquipmentArchiveFolder folder = new EquipmentArchiveFolder();
        folder.setId(id);
        folder.setName(name);
        updateById(folder);
    }

    /** 删除文件夹及其子文件夹（级联删除由数据库外键处理） */
    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public void delete(Long id) {
        removeById(id);
    }

    private int getNextSortOrder(Long parentId) {
        LambdaQueryWrapper<EquipmentArchiveFolder> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(parentId != null, EquipmentArchiveFolder::getParentId, parentId)
               .isNull(parentId == null, EquipmentArchiveFolder::getParentId)
               .orderByDesc(EquipmentArchiveFolder::getSortOrder)
               .last("LIMIT 1");
        EquipmentArchiveFolder last = getOne(wrapper, false);
        return last != null ? last.getSortOrder() + 1 : 0;
    }
}
