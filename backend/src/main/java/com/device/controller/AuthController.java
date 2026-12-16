package com.device.controller;

import com.device.common.BusinessException;
import com.device.common.Result;
import com.device.common.UserContextFilter;
import com.device.dto.LoginRequest;
import com.device.dto.PasswordUpdateRequest;
import com.device.security.AuthTokenService;
import com.device.security.AuthUser;
import com.device.service.AuthService;
import com.device.service.OperationLogService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/** 登录认证：登录、退出、当前登录用户、修改本人密码 */
@Tag(name = "登录认证")
@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final AuthTokenService authTokenService;
    private final OperationLogService operationLogService;

    @PostMapping("/login")
    public ResponseEntity<Result<Map<String, Object>>> login(@RequestBody(required = false) LoginRequest req) {
        try {
            AuthService.LoginResult result = authService.login(
                    req == null ? null : req.getUsername(),
                    req == null ? null : req.getPassword());
            ResponseCookie cookie = ResponseCookie.from(UserContextFilter.COOKIE_NAME, result.token())
                    .httpOnly(true)
                    .path("/api")
                    .maxAge(Duration.ofMillis(AuthTokenService.TTL_MILLIS))
                    .sameSite("Lax")
                    .build();
            operationLogService.log(result.user().getOperatorName(), "LOGIN", "auth",
                    result.user().getId(), result.user().getUsername(), "账号登录成功");
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("token", result.token());
            data.put("user", toUserMap(result.user()));
            data.put("permissions", result.user().getPermissions());
            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, cookie.toString())
                    .body(Result.ok(data));
        } catch (BusinessException e) {
            HttpStatus status = e.getCode() == 40301 ? HttpStatus.FORBIDDEN
                    : (e.getCode() == 401 ? HttpStatus.UNAUTHORIZED : HttpStatus.BAD_REQUEST);
            return ResponseEntity.status(status)
                    .body(Result.<Map<String, Object>>fail(e.getCode(), e.getMessage()));
        }
    }

    @GetMapping("/me")
    public Result<Map<String, Object>> me(HttpServletRequest request) {
        AuthUser user = (AuthUser) request.getAttribute(UserContextFilter.ATTR_AUTH_USER);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("user", toUserMap(user));
        data.put("permissions", user.getPermissions());
        return Result.ok(data);
    }

    @PostMapping("/logout")
    public ResponseEntity<Result<Void>> logout(HttpServletRequest request) {
        String token = UserContextFilter.extractToken(request);
        if (token != null) {
            authService.logout(token);
        }
        ResponseCookie cookie = ResponseCookie.from(UserContextFilter.COOKIE_NAME, "")
                .httpOnly(true)
                .path("/api")
                .maxAge(0)
                .sameSite("Lax")
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(Result.ok());
    }

    @PutMapping("/password")
    public Result<Void> changePassword(@RequestBody(required = false) PasswordUpdateRequest req,
                                       HttpServletRequest request) {
        AuthUser user = (AuthUser) request.getAttribute(UserContextFilter.ATTR_AUTH_USER);
        authService.changePassword(user.getId(),
                req == null ? null : req.getOldPassword(),
                req == null ? null : req.getNewPassword(),
                user.getToken());
        operationLogService.log(user.getOperatorName(), "UPDATE", "auth",
                user.getId(), user.getUsername(), "修改本人登录密码");
        return Result.ok();
    }

    private Map<String, Object> toUserMap(AuthUser user) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", user.getId());
        map.put("username", user.getUsername());
        map.put("displayName", user.getDisplayName());
        map.put("operatorName", user.getOperatorName());
        map.put("groupId", user.getGroupId());
        map.put("groupName", user.getGroupName());
        map.put("isAdmin", user.isAdmin());
        return map;
    }
}
