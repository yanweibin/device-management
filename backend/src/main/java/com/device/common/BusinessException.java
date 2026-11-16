package com.device.common;

import lombok.Getter;

/**
 * 业务异常，携带错误码
 * <p>
 * 用法示例:
 * <pre>
 *   throw new BusinessException(BizErrorCode.CONTRACT_NOT_FOUND);
 *   throw new BusinessException(BizErrorCode.CONTRACT_NO_DUPLICATE, "合同编号 CT-001 已存在");
 * </pre>
 */
@Getter
public class BusinessException extends RuntimeException {

    private final int code;

    public BusinessException(BizErrorCode errorCode) {
        super(errorCode.getMessage());
        this.code = errorCode.getCode();
    }

    public BusinessException(BizErrorCode errorCode, String detail) {
        super(detail);
        this.code = errorCode.getCode();
    }

    public BusinessException(int code, String message) {
        super(message);
        this.code = code;
    }
}
