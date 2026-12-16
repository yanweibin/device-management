package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.common.BusinessException;
import com.device.entity.SysAccount;
import com.device.entity.SysAccountGroup;
import com.device.entity.SysAccountPermission;
import com.device.entity.SysGroupPermission;
import com.device.mapper.SysAccountGroupMapper;
import com.device.mapper.SysAccountMapper;
import com.device.mapper.SysAccountPermissionMapper;
import com.device.mapper.SysGroupPermissionMapper;
import com.device.security.AuthException;
import com.device.security.AuthTokenService;
import com.device.security.AuthUser;
import com.device.security.PasswordHasher;
import com.device.security.PermissionCatalog;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.TreeSet;

/** 登录认证、令牌校验与有效权限计算 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final SysAccountMapper accountMapper;
    private final SysAccountGroupMapper groupMapper;
    private final SysGroupPermissionMapper groupPermissionMapper;
    private final SysAccountPermissionMapper accountPermissionMapper;
    private final AuthTokenService tokenService;

    public record LoginResult(String token, AuthUser user) {
    }

    /** 账号密码登录 */
    public LoginResult login(String username, String password) {
        if (username == null || username.isBlank() || password == null || password.isEmpty()) {
            throw new BusinessException(400, "请输入账号和密码");
        }
        SysAccount account = accountMapper.selectOne(new LambdaQueryWrapper<SysAccount>()
                .eq(SysAccount::getUsername, username.trim())
                .last("LIMIT 1"));
        // 统一提示，避免暴露账号是否存在
        if (account == null || !PasswordHasher.matches(password, account.getPasswordHash())) {
            throw new BusinessException(401, "账号或密码错误");
        }
        if (account.getStatus() == null || account.getStatus() != 1) {
            throw new BusinessException(40301, "账号已被禁用，请联系管理员");
        }
        String token = tokenService.issue(account.getId());
        accountMapper.update(null, new LambdaUpdateWrapper<SysAccount>()
                .eq(SysAccount::getId, account.getId())
                .set(SysAccount::getLastLoginAt, LocalDateTime.now()));
        account.setLastLoginAt(LocalDateTime.now());
        return new LoginResult(token, buildAuthUser(account, token));
    }

    /**
     * 根据令牌认证。每次请求实时查询账号状态与权限，因此：
     * - 账号被禁用后立即拒绝访问；
     * - 分组/账号权限调整后立即生效。
     */
    public AuthUser authenticate(String token) {
        if (token == null || token.isBlank()) {
            throw new AuthException(401, 401, "未登录或登录已过期，请重新登录");
        }
        Long accountId = tokenService.resolveAccountId(token);
        if (accountId == null) {
            throw new AuthException(401, 401, "未登录或登录已过期，请重新登录");
        }
        SysAccount account = accountMapper.selectById(accountId);
        if (account == null) {
            tokenService.revoke(token);
            throw new AuthException(401, 401, "账号不存在或已被删除，请重新登录");
        }
        if (account.getStatus() == null || account.getStatus() != 1) {
            tokenService.revoke(token);
            throw new AuthException(403, 40301, "账号已被禁用，请联系管理员");
        }
        return buildAuthUser(account, token);
    }

    public void logout(String token) {
        tokenService.revoke(token);
    }

    public SysAccount requireAccount(Long accountId) {
        SysAccount account = accountMapper.selectById(accountId);
        if (account == null) {
            throw new BusinessException(401, "账号不存在，请重新登录");
        }
        return account;
    }

    /** 修改本人密码：校验原密码，新密码规则 6-64 位，改密后吊销该账号其他登录会话 */
    public void changePassword(Long accountId, String oldPassword, String newPassword, String currentToken) {
        SysAccount account = requireAccount(accountId);
        if (oldPassword == null || !PasswordHasher.matches(oldPassword, account.getPasswordHash())) {
            throw new BusinessException(400, "原密码不正确");
        }
        validatePassword(newPassword);
        if (PasswordHasher.matches(newPassword, account.getPasswordHash())) {
            throw new BusinessException(400, "新密码不能与原密码相同");
        }
        accountMapper.update(null, new LambdaUpdateWrapper<SysAccount>()
                .eq(SysAccount::getId, accountId)
                .set(SysAccount::getPasswordHash, PasswordHasher.hash(newPassword)));
        tokenService.revokeOtherTokens(accountId, currentToken);
    }

    public static void validatePassword(String password) {
        if (password == null || password.length() < 6 || password.length() > 64) {
            throw new BusinessException(400, "密码长度需为 6-64 位");
        }
    }

    /** 组装认证用户对象：有效权限 = 所属分组权限 ∪ 账号独立权限 */
    public AuthUser buildAuthUser(SysAccount account, String token) {
        boolean admin = account.getIsAdmin() != null && account.getIsAdmin() == 1;
        String groupName = null;
        if (account.getGroupId() != null) {
            SysAccountGroup group = groupMapper.selectById(account.getGroupId());
            if (group != null) {
                groupName = group.getGroupName();
            }
        }
        Set<String> permissions = new LinkedHashSet<>();
        if (admin) {
            permissions.addAll(PermissionCatalog.allCodes());
        } else {
            if (account.getGroupId() != null) {
                permissions.addAll(getGroupPermissions(account.getGroupId()));
            }
            permissions.addAll(getAccountExtraPermissions(account.getId()));
        }
        return AuthUser.builder()
                .id(account.getId())
                .username(account.getUsername())
                .displayName(account.getDisplayName())
                .groupId(account.getGroupId())
                .groupName(groupName)
                .isAdmin(admin)
                .permissions(new TreeSet<>(permissions))
                .token(token)
                .build();
    }

    public Set<String> getGroupPermissions(Long groupId) {
        Set<String> result = new LinkedHashSet<>();
        if (groupId == null) {
            return result;
        }
        groupPermissionMapper.selectList(new LambdaQueryWrapper<SysGroupPermission>()
                        .eq(SysGroupPermission::getGroupId, groupId))
                .forEach(p -> {
                    if (PermissionCatalog.isValid(p.getPermissionCode())) {
                        result.add(p.getPermissionCode());
                    }
                });
        return result;
    }

    public Set<String> getAccountExtraPermissions(Long accountId) {
        Set<String> result = new LinkedHashSet<>();
        if (accountId == null) {
            return result;
        }
        accountPermissionMapper.selectList(new LambdaQueryWrapper<SysAccountPermission>()
                        .eq(SysAccountPermission::getAccountId, accountId))
                .forEach(p -> {
                    if (PermissionCatalog.isValid(p.getPermissionCode())) {
                        result.add(p.getPermissionCode());
                    }
                });
        return result;
    }
}
