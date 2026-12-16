package com.device.security;

import lombok.Getter;

/** 认证/授权过滤器内部使用的异常，携带 HTTP 状态码与业务编码 */
@Getter
public class AuthException extends RuntimeException {

    private final int httpStatus;
    private final int code;

    public AuthException(int httpStatus, int code, String message) {
        super(message);
        this.httpStatus = httpStatus;
        this.code = code;
    }
}
