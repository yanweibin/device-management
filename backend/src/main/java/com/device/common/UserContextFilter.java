package com.device.common;

import com.device.entity.SysAccount;
import com.device.service.AuthService;
import com.device.security.AuthException;
import com.device.security.AuthTokenService;
import com.device.security.AuthUser;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.io.IOException;

/**
 * 登录认证过滤器（原仅透传 X-Username 请求头，现升级为统一认证入口）。
 * <p>
 * - 白名单路径（登录、静态文件、接口文档等）直接放行；
 * - 其余 /api/** 请求必须携带有效登录令牌（Authorization: Bearer 或 HttpOnly Cookie）；
 * - 认证成功后将 AuthUser 写入请求属性与线程上下文，供权限拦截器与操作日志使用；
 * - 未登录返回 HTTP 401，账号被禁用返回 HTTP 403 + 业务码 40301。
 */
@Component
@RequiredArgsConstructor
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class UserContextFilter implements Filter {

    public static final String ATTR_PUBLIC = "AUTH_PUBLIC_ENDPOINT";
    public static final String ATTR_AUTH_USER = "AUTH_USER";
    public static final String COOKIE_NAME = "DEVICE_AUTH_TOKEN";
    public static final String HEADER_NAME = "Authorization";

    private static final ThreadLocal<AuthUser> CURRENT_USER = new ThreadLocal<>();

    private final AuthService authService;
    private final AuthTokenService tokenService;
    private final ObjectMapper objectMapper;

    public static AuthUser getCurrentUser() {
        return CURRENT_USER.get();
    }

    /** 操作日志使用的操作人名称（优先姓名，其次账号） */
    public static String getCurrentUsername() {
        AuthUser user = CURRENT_USER.get();
        return user != null ? user.getOperatorName() : null;
    }

    /** 当前请求的登录账号（登录后可用） */
    public static SysAccount getCurrentAccount(AuthService authService) {
        AuthUser user = CURRENT_USER.get();
        return user != null ? authService.requireAccount(user.getId()) : null;
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest req = (HttpServletRequest) request;
        HttpServletResponse res = (HttpServletResponse) response;

        String method = req.getMethod();
        String path = resolvePath(req);

        if ("OPTIONS".equalsIgnoreCase(method) || isPublicPath(path)) {
            req.setAttribute(ATTR_PUBLIC, Boolean.TRUE);
            chain.doFilter(request, response);
            return;
        }

        String token = extractToken(req);
        try {
            AuthUser user = authService.authenticate(token);
            req.setAttribute(ATTR_AUTH_USER, user);
            CURRENT_USER.set(user);
            chain.doFilter(request, response);
        } catch (AuthException e) {
            writeError(res, e.getHttpStatus(), e.getCode(), e.getMessage());
        } finally {
            CURRENT_USER.remove();
        }
    }

    /** 从请求中提取令牌：优先 Authorization: Bearer，其次 HttpOnly Cookie（用于 window.open 下载等场景） */
    public static String extractToken(HttpServletRequest req) {
        String authHeader = req.getHeader(HEADER_NAME);
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            if (!token.isEmpty()) {
                return token;
            }
        }
        Cookie[] cookies = req.getCookies();
        if (cookies != null) {
            for (Cookie cookie : cookies) {
                if (COOKIE_NAME.equals(cookie.getName()) && cookie.getValue() != null && !cookie.getValue().isBlank()) {
                    return cookie.getValue();
                }
            }
        }
        return null;
    }

    private String resolvePath(HttpServletRequest req) {
        String uri = req.getRequestURI();
        String context = req.getContextPath();
        if (context != null && !context.isEmpty() && uri.startsWith(context)) {
            return uri.substring(context.length());
        }
        return uri;
    }

    private boolean isPublicPath(String path) {
        if (path == null) {
            return false;
        }
        return path.equals("/auth/login")
                || path.equals("/auth/logout")
                || path.startsWith("/files/")
                || path.equals("/files")
                || path.startsWith("/v3/api-docs")
                || path.startsWith("/swagger-ui")
                || path.equals("/error");
    }

    private void writeError(HttpServletResponse res, int httpStatus, int code, String message) throws IOException {
        res.setStatus(httpStatus);
        res.setCharacterEncoding("UTF-8");
        res.setContentType("application/json;charset=UTF-8");
        objectMapper.writeValue(res.getWriter(), Result.fail(code, message));
    }
}
