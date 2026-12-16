package com.device.security;

import com.device.common.Result;
import com.device.common.UserContextFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;

/**
 * 接口权限拦截器：认证通过后，按「模块:功能」校验当前用户（含其所属分组）是否被授权。
 * 超级管理员直接放行；未被映射的接口默认拒绝。
 */
@Component
@RequiredArgsConstructor
public class PermissionInterceptor implements HandlerInterceptor {

    private final ApiPermissionResolver permissionResolver;
    private final ObjectMapper objectMapper;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws IOException {
        if (!(handler instanceof HandlerMethod)) {
            return true;
        }
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        if (Boolean.TRUE.equals(request.getAttribute(UserContextFilter.ATTR_PUBLIC))) {
            return true;
        }

        String path = request.getRequestURI().substring(request.getContextPath().length());
        ApiPermissionResolver.Requirement requirement = permissionResolver.resolve(request.getMethod(), path);
        if (requirement.authOnly()) {
            return true;
        }

        AuthUser user = (AuthUser) request.getAttribute(UserContextFilter.ATTR_AUTH_USER);
        if (user == null) {
            writeError(response, 401, 401, "未登录或登录已过期，请重新登录");
            return false;
        }
        if (requirement.deny() || requirement.anyOf().isEmpty()
                || !user.hasAnyPermission(requirement.anyOf())) {
            writeError(response, 403, 403, "无权限执行该操作");
            return false;
        }
        return true;
    }

    private void writeError(HttpServletResponse response, int httpStatus, int code, String message)
            throws IOException {
        response.setStatus(httpStatus);
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json;charset=UTF-8");
        objectMapper.writeValue(response.getWriter(), Result.fail(code, message));
    }
}
