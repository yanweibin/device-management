package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.common.BusinessException;
import com.device.dto.GroupDTO;
import com.device.dto.GroupSaveRequest;
import com.device.dto.PermissionUpdateRequest;
import com.device.entity.SysAccount;
import com.device.entity.SysAccountGroup;
import com.device.entity.SysGroupPermission;
import com.device.mapper.SysAccountGroupMapper;
import com.device.mapper.SysAccountMapper;
import com.device.mapper.SysGroupPermissionMapper;
import com.device.security.PermissionCatalog;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** 账号分组管理 + 分组权限分配 */
@Service
@RequiredArgsConstructor
public class SysGroupService {

    private final SysAccountGroupMapper groupMapper;
    private final SysGroupPermissionMapper groupPermissionMapper;
    private final SysAccountMapper accountMapper;

    public List<GroupDTO> list() {
        List<SysAccountGroup> groups = groupMapper.selectList(new LambdaQueryWrapper<SysAccountGroup>()
                .orderByAsc(SysAccountGroup::getId));
        List<GroupDTO> result = new ArrayList<>();
        for (SysAccountGroup group : groups) {
            GroupDTO dto = new GroupDTO();
            dto.setId(group.getId());
            dto.setGroupName(group.getGroupName());
            dto.setDescription(group.getDescription());
            Long accountCount = accountMapper.selectCount(new LambdaQueryWrapper<SysAccount>()
                    .eq(SysAccount::getGroupId, group.getId()));
            Long permissionCount = groupPermissionMapper.selectCount(new LambdaQueryWrapper<SysGroupPermission>()
                    .eq(SysGroupPermission::getGroupId, group.getId()));
            dto.setAccountCount(accountCount == null ? 0L : accountCount);
            dto.setPermissionCount(permissionCount == null ? 0 : permissionCount.intValue());
            dto.setCreatedAt(group.getCreatedAt());
            result.add(dto);
        }
        return result;
    }

    public GroupDTO create(GroupSaveRequest req) {
        if (req == null) {
            throw new BusinessException(400, "请求参数不能为空");
        }
        String groupName = validateGroupName(req.getGroupName(), null);
        SysAccountGroup group = new SysAccountGroup();
        group.setGroupName(groupName);
        group.setDescription(trimToNull(req.getDescription()));
        groupMapper.insert(group);
        return toDTO(groupMapper.selectById(group.getId()));
    }

    public GroupDTO update(Long id, GroupSaveRequest req) {
        SysAccountGroup existing = requireGroup(id);
        if (req == null) {
            throw new BusinessException(400, "请求参数不能为空");
        }
        String groupName = validateGroupName(req.getGroupName(), id);
        groupMapper.update(null, new LambdaUpdateWrapper<SysAccountGroup>()
                .eq(SysAccountGroup::getId, existing.getId())
                .set(SysAccountGroup::getGroupName, groupName)
                .set(SysAccountGroup::getDescription, trimToNull(req.getDescription())));
        return toDTO(groupMapper.selectById(id));
    }

    @Transactional
    public void delete(Long id) {
        requireGroup(id);
        // 分组删除后，组内账号变为“未分组”，保留账号本身及其独立权限
        accountMapper.update(null, new LambdaUpdateWrapper<SysAccount>()
                .eq(SysAccount::getGroupId, id)
                .set(SysAccount::getGroupId, null));
        groupPermissionMapper.delete(new LambdaQueryWrapper<SysGroupPermission>()
                .eq(SysGroupPermission::getGroupId, id));
        groupMapper.deleteById(id);
    }

    public Map<String, Object> getPermissions(Long id) {
        SysAccountGroup group = requireGroup(id);
        List<SysGroupPermission> rows = groupPermissionMapper.selectList(new LambdaQueryWrapper<SysGroupPermission>()
                .eq(SysGroupPermission::getGroupId, id));
        Set<String> codes = new TreeSet<>();
        for (SysGroupPermission row : rows) {
            if (PermissionCatalog.isValid(row.getPermissionCode())) {
                codes.add(row.getPermissionCode());
            }
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("groupId", group.getId());
        data.put("groupName", group.getGroupName());
        data.put("permissions", codes);
        return data;
    }

    @Transactional
    public void updatePermissions(Long id, PermissionUpdateRequest req) {
        requireGroup(id);
        Set<String> normalized = normalizePermissions(req == null ? null : req.getPermissions());
        groupPermissionMapper.delete(new LambdaQueryWrapper<SysGroupPermission>()
                .eq(SysGroupPermission::getGroupId, id));
        for (String code : normalized) {
            SysGroupPermission permission = new SysGroupPermission();
            permission.setGroupId(id);
            permission.setPermissionCode(code);
            groupPermissionMapper.insert(permission);
        }
    }

    private Set<String> normalizePermissions(List<String> permissions) {
        Set<String> result = new LinkedHashSet<>();
        if (permissions == null) {
            return result;
        }
        for (String raw : permissions) {
            if (raw == null) {
                continue;
            }
            String code = raw.trim();
            if (code.isEmpty()) {
                continue;
            }
            if (!PermissionCatalog.isValid(code)) {
                throw new BusinessException(400, "存在无效的权限编码: " + code);
            }
            result.add(code);
        }
        return result;
    }

    private String validateGroupName(String rawName, Long excludeId) {
        if (!StringUtils.hasText(rawName)) {
            throw new BusinessException(400, "分组名称不能为空");
        }
        String groupName = rawName.trim();
        if (groupName.length() > 100) {
            throw new BusinessException(400, "分组名称长度不能超过 100 个字符");
        }
        LambdaQueryWrapper<SysAccountGroup> wrapper = new LambdaQueryWrapper<SysAccountGroup>()
                .eq(SysAccountGroup::getGroupName, groupName);
        if (excludeId != null) {
            wrapper.ne(SysAccountGroup::getId, excludeId);
        }
        Long count = groupMapper.selectCount(wrapper);
        if (count != null && count > 0) {
            throw new BusinessException(40912, "分组名称已存在");
        }
        return groupName;
    }

    private SysAccountGroup requireGroup(Long id) {
        SysAccountGroup group = id == null ? null : groupMapper.selectById(id);
        if (group == null) {
            throw new BusinessException(40422, "账号分组不存在");
        }
        return group;
    }

    private GroupDTO toDTO(SysAccountGroup group) {
        GroupDTO dto = new GroupDTO();
        dto.setId(group.getId());
        dto.setGroupName(group.getGroupName());
        dto.setDescription(group.getDescription());
        dto.setCreatedAt(group.getCreatedAt());
        Long accountCount = accountMapper.selectCount(new LambdaQueryWrapper<SysAccount>()
                .eq(SysAccount::getGroupId, group.getId()));
        Long permissionCount = groupPermissionMapper.selectCount(new LambdaQueryWrapper<SysGroupPermission>()
                .eq(SysGroupPermission::getGroupId, group.getId()));
        dto.setAccountCount(accountCount == null ? 0L : accountCount);
        dto.setPermissionCount(permissionCount == null ? 0 : permissionCount.intValue());
        return dto;
    }

    private String trimToNull(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > 500 ? trimmed.substring(0, 500) : trimmed;
    }
}
