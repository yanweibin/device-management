package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.BusinessException;
import com.device.dto.AccountDTO;
import com.device.dto.AccountSaveRequest;
import com.device.dto.PermissionUpdateRequest;
import com.device.entity.SysAccount;
import com.device.entity.SysAccountGroup;
import com.device.entity.SysAccountPermission;
import com.device.mapper.SysAccountGroupMapper;
import com.device.mapper.SysAccountMapper;
import com.device.mapper.SysAccountPermissionMapper;
import com.device.security.AuthTokenService;
import com.device.security.PasswordHasher;
import com.device.security.PermissionCatalog;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** 账号管理：增删改查、启禁用、重置密码、账号独立权限分配 */
@Service
@RequiredArgsConstructor
public class SysAccountService {

    private static final long BUILTIN_ADMIN_ID = 1L;

    private final SysAccountMapper accountMapper;
    private final SysAccountGroupMapper groupMapper;
    private final SysAccountPermissionMapper accountPermissionMapper;
    private final AuthTokenService tokenService;
    private final AuthService authService;

    public IPage<AccountDTO> page(int page, int pageSize, String keyword, Long groupId, Integer status) {
        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(pageSize, 1), 200);
        LambdaQueryWrapper<SysAccount> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            String kw = keyword.trim();
            wrapper.and(w -> w.like(SysAccount::getUsername, kw).or().like(SysAccount::getDisplayName, kw));
        }
        if (groupId != null) {
            wrapper.eq(SysAccount::getGroupId, groupId);
        }
        if (status != null) {
            wrapper.eq(SysAccount::getStatus, status);
        }
        wrapper.orderByAsc(SysAccount::getId);
        Page<SysAccount> rawPage = accountMapper.selectPage(new Page<>(safePage, safeSize), wrapper);

        Map<Long, String> groupNames = new HashMap<>();
        for (SysAccountGroup g : groupMapper.selectList(null)) {
            groupNames.put(g.getId(), g.getGroupName());
        }
        Page<AccountDTO> result = new Page<>(rawPage.getCurrent(), rawPage.getSize(), rawPage.getTotal());
        result.setRecords(rawPage.getRecords().stream().map(a -> toDTO(a, groupNames)).toList());
        return result;
    }

    public AccountDTO create(AccountSaveRequest req) {
        if (req == null) {
            throw new BusinessException(400, "请求参数不能为空");
        }
        String username = req.getUsername() == null ? "" : req.getUsername().trim();
        if (!username.matches("[A-Za-z0-9_.-]{2,50}")) {
            throw new BusinessException(400, "登录账号需为 2-50 位字母、数字、下划线、点或中划线");
        }
        Long exists = accountMapper.selectCount(new LambdaQueryWrapper<SysAccount>()
                .eq(SysAccount::getUsername, username));
        if (exists != null && exists > 0) {
            throw new BusinessException(40911, "登录账号已存在");
        }
        AuthService.validatePassword(req.getPassword());
        if (req.getGroupId() != null) {
            validateGroup(req.getGroupId());
        }
        SysAccount account = new SysAccount();
        account.setUsername(username);
        account.setPasswordHash(PasswordHasher.hash(req.getPassword()));
        String displayName = StringUtils.hasText(req.getDisplayName()) ? req.getDisplayName().trim() : username;
        if (displayName.length() > 100) {
            throw new BusinessException(400, "姓名长度不能超过 100 个字符");
        }
        account.setDisplayName(displayName);
        account.setGroupId(req.getGroupId());
        account.setIsAdmin(0);
        account.setStatus(req.getStatus() != null && req.getStatus() == 0 ? 0 : 1);
        account.setRemark(trimToNull(req.getRemark()));
        accountMapper.insert(account);
        Map<Long, String> groupNames = groupNames();
        return toDTO(accountMapper.selectById(account.getId()), groupNames);
    }

    @Transactional
    public AccountDTO update(Long id, AccountSaveRequest req, Long currentUserId) {
        SysAccount existing = requireAccount(id);
        if (req == null) {
            throw new BusinessException(400, "请求参数不能为空");
        }
        String displayName = StringUtils.hasText(req.getDisplayName())
                ? req.getDisplayName().trim() : existing.getUsername();
        if (displayName.length() > 100) {
            throw new BusinessException(400, "姓名长度不能超过 100 个字符");
        }
        if (req.getGroupId() != null) {
            validateGroup(req.getGroupId());
        }
        int newStatus = req.getStatus() != null ? req.getStatus() : (existing.getStatus() == null ? 1 : existing.getStatus());
        if (newStatus != 0 && newStatus != 1) {
            throw new BusinessException(400, "账号状态只能为启用或禁用");
        }
        if (newStatus == 0) {
            assertCanDisable(existing, currentUserId);
        }
        // 使用 UpdateWrapper 显式 set，支持把分组清空为 null
        accountMapper.update(null, new LambdaUpdateWrapper<SysAccount>()
                .eq(SysAccount::getId, id)
                .set(SysAccount::getDisplayName, displayName)
                .set(SysAccount::getGroupId, req.getGroupId())
                .set(SysAccount::getStatus, newStatus)
                .set(SysAccount::getRemark, trimToNull(req.getRemark())));
        if (newStatus == 0) {
            tokenService.revokeByAccount(id);
        }
        return toDTO(accountMapper.selectById(id), groupNames());
    }

    @Transactional
    public void delete(Long id, Long currentUserId) {
        SysAccount existing = requireAccount(id);
        if (id == BUILTIN_ADMIN_ID) {
            throw new BusinessException(400, "系统内置管理员账号不可删除");
        }
        if (id.equals(currentUserId)) {
            throw new BusinessException(400, "不能删除当前登录账号");
        }
        accountPermissionMapper.delete(new LambdaQueryWrapper<SysAccountPermission>()
                .eq(SysAccountPermission::getAccountId, id));
        tokenService.revokeByAccount(id);
        accountMapper.deleteById(existing.getId());
    }

    @Transactional
    public void updateStatus(Long id, Integer status, Long currentUserId) {
        if (status == null || (status != 0 && status != 1)) {
            throw new BusinessException(400, "账号状态只能为启用或禁用");
        }
        SysAccount existing = requireAccount(id);
        if (status == 0) {
            assertCanDisable(existing, currentUserId);
        }
        accountMapper.update(null, new LambdaUpdateWrapper<SysAccount>()
                .eq(SysAccount::getId, id)
                .set(SysAccount::getStatus, status));
        if (status == 0) {
            tokenService.revokeByAccount(id);
        }
    }

    public void resetPassword(Long id, String newPassword) {
        requireAccount(id);
        AuthService.validatePassword(newPassword);
        accountMapper.update(null, new LambdaUpdateWrapper<SysAccount>()
                .eq(SysAccount::getId, id)
                .set(SysAccount::getPasswordHash, PasswordHasher.hash(newPassword)));
        tokenService.revokeByAccount(id);
    }

    /** 获取账号权限明细：分组权限 + 账号独立权限 + 最终有效权限 */
    public Map<String, Object> getPermissions(Long id) {
        SysAccount account = requireAccount(id);
        boolean admin = account.getIsAdmin() != null && account.getIsAdmin() == 1;
        Set<String> groupPermissions = authService.getGroupPermissions(account.getGroupId());
        Set<String> extraPermissions = authService.getAccountExtraPermissions(id);
        Set<String> effective = new TreeSet<>(groupPermissions);
        effective.addAll(extraPermissions);
        if (admin) {
            effective.addAll(PermissionCatalog.allCodes());
        }
        String groupName = null;
        if (account.getGroupId() != null) {
            SysAccountGroup group = groupMapper.selectById(account.getGroupId());
            if (group != null) {
                groupName = group.getGroupName();
            }
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("accountId", account.getId());
        data.put("username", account.getUsername());
        data.put("isAdmin", admin);
        data.put("groupId", account.getGroupId());
        data.put("groupName", groupName);
        data.put("groupPermissions", new TreeSet<>(groupPermissions));
        data.put("extraPermissions", new TreeSet<>(extraPermissions));
        data.put("effectivePermissions", effective);
        return data;
    }

    /** 覆盖式保存账号独立权限（不影响所属分组权限） */
    @Transactional
    public void updatePermissions(Long id, PermissionUpdateRequest req) {
        SysAccount account = requireAccount(id);
        if (account.getIsAdmin() != null && account.getIsAdmin() == 1) {
            throw new BusinessException(400, "超级管理员默认拥有全部权限，无需单独配置");
        }
        Set<String> normalized = normalizePermissions(req == null ? null : req.getPermissions());
        accountPermissionMapper.delete(new LambdaQueryWrapper<SysAccountPermission>()
                .eq(SysAccountPermission::getAccountId, id));
        for (String code : normalized) {
            SysAccountPermission permission = new SysAccountPermission();
            permission.setAccountId(id);
            permission.setPermissionCode(code);
            accountPermissionMapper.insert(permission);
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

    private void assertCanDisable(SysAccount account, Long currentUserId) {
        if (account.getId() == BUILTIN_ADMIN_ID) {
            throw new BusinessException(400, "系统内置管理员账号不可禁用");
        }
        if (account.getId().equals(currentUserId)) {
            throw new BusinessException(400, "不能禁用当前登录账号");
        }
    }

    private void validateGroup(Long groupId) {
        if (groupId == null) {
            return;
        }
        SysAccountGroup group = groupMapper.selectById(groupId);
        if (group == null) {
            throw new BusinessException(400, "所属分组不存在");
        }
    }

    private SysAccount requireAccount(Long id) {
        SysAccount account = id == null ? null : accountMapper.selectById(id);
        if (account == null) {
            throw new BusinessException(40421, "账号不存在");
        }
        return account;
    }

    private Map<Long, String> groupNames() {
        Map<Long, String> map = new HashMap<>();
        for (SysAccountGroup g : groupMapper.selectList(null)) {
            map.put(g.getId(), g.getGroupName());
        }
        return map;
    }

    private AccountDTO toDTO(SysAccount account, Map<Long, String> groupNames) {
        AccountDTO dto = new AccountDTO();
        dto.setId(account.getId());
        dto.setUsername(account.getUsername());
        dto.setDisplayName(account.getDisplayName());
        dto.setGroupId(account.getGroupId());
        dto.setGroupName(account.getGroupId() == null ? null : groupNames.get(account.getGroupId()));
        dto.setIsAdmin(account.getIsAdmin() != null && account.getIsAdmin() == 1);
        dto.setStatus(account.getStatus());
        dto.setRemark(account.getRemark());
        dto.setLastLoginAt(account.getLastLoginAt());
        dto.setCreatedAt(account.getCreatedAt());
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
