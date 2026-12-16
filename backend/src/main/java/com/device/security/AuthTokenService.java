package com.device.security;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 登录令牌存储（纯内存，单实例局域网部署）。
 * 令牌默认 12 小时有效；服务重启后需重新登录；账号禁用/删除/重置密码/改密时主动吊销。
 */
@Component
public class AuthTokenService {

    /** 会话有效期：12 小时 */
    public static final long TTL_MILLIS = 12L * 60 * 60 * 1000;

    private record TokenInfo(Long accountId, long expiresAt) {
    }

    private final Map<String, TokenInfo> tokens = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    public String issue(Long accountId) {
        cleanupExpired();
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        tokens.put(token, new TokenInfo(accountId, System.currentTimeMillis() + TTL_MILLIS));
        return token;
    }

    /** 解析令牌对应的账号ID；不存在或过期返回 null */
    public Long resolveAccountId(String token) {
        if (token == null || token.isBlank()) {
            return null;
        }
        TokenInfo info = tokens.get(token);
        if (info == null) {
            return null;
        }
        if (info.expiresAt() < System.currentTimeMillis()) {
            tokens.remove(token);
            return null;
        }
        return info.accountId();
    }

    public void revoke(String token) {
        if (token != null) {
            tokens.remove(token);
        }
    }

    public void revokeByAccount(Long accountId) {
        if (accountId == null) {
            return;
        }
        tokens.entrySet().removeIf(e -> accountId.equals(e.getValue().accountId()));
    }

    public void revokeOtherTokens(Long accountId, String keepToken) {
        if (accountId == null) {
            return;
        }
        tokens.entrySet().removeIf(e -> accountId.equals(e.getValue().accountId())
                && !e.getKey().equals(keepToken));
    }

    private void cleanupExpired() {
        long now = System.currentTimeMillis();
        tokens.entrySet().removeIf(e -> e.getValue().expiresAt() < now);
    }
}
