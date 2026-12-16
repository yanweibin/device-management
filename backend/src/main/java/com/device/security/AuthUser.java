package com.device.security;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Collection;
import java.util.Collections;
import java.util.Set;

/** 当前已认证用户（含有效权限集合） */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthUser {

    private Long id;
    private String username;
    private String displayName;
    private Long groupId;
    private String groupName;
    private boolean isAdmin;
    @Builder.Default
    private Set<String> permissions = Collections.emptySet();
    private String token;

    public boolean hasPermission(String permissionCode) {
        if (isAdmin) {
            return true;
        }
        return permissionCode != null && permissions != null && permissions.contains(permissionCode);
    }

    /** 任意一个权限满足即可 */
    public boolean hasAnyPermission(Collection<String> permissionCodes) {
        if (isAdmin) {
            return true;
        }
        if (permissionCodes == null || permissionCodes.isEmpty()) {
            return false;
        }
        for (String code : permissionCodes) {
            if (hasPermission(code)) {
                return true;
            }
        }
        return false;
    }

    /** 对外输出的显示名：优先姓名，否则账号 */
    public String getOperatorName() {
        return displayName != null && !displayName.isBlank() ? displayName : username;
    }
}
