package com.device.common;

import lombok.Getter;

/**
 * 业务错误码枚举
 * 编码规则：模块前缀(2位) + 错误序号(3位)
 * 模块前缀：EQ=设备, CT=合同, OV=检修, ER=抢修, CR=吊车, SU=合作单位, GE=通用设备, CM=通用
 */
@Getter
public enum BizErrorCode {

    // ---- 通用 ----
    SUCCESS(200, "操作成功"),
    BAD_REQUEST(400, "请求参数错误"),
    NOT_FOUND(404, "资源不存在"),
    CONFLICT(409, "数据冲突"),
    INTERNAL_ERROR(500, "服务器内部错误"),

    // ---- 设备 ----
    EQUIPMENT_NOT_FOUND(40401, "设备不存在"),
    EQUIPMENT_CODE_DUPLICATE(40901, "设备编号已存在"),
    EQUIPMENT_HAS_CHILDREN(40001, "设备存在子设备，无法删除"),
    EQUIPMENT_CATEGORY_INVALID(40002, "设备类型无效"),

    // ---- 合同 ----
    CONTRACT_NOT_FOUND(40402, "合同不存在"),
    CONTRACT_NO_DUPLICATE(40902, "合同编号已存在"),

    // ---- 检修 ----
    OVERHAUL_PLAN_NOT_FOUND(40403, "检修计划不存在"),
    OVERHAUL_ITEM_NOT_FOUND(40404, "检修��目不存在"),
    OVERHAUL_STATUS_INVALID(40003, "检修状态不合法"),

    // ---- 抢修 ----
    EMERGENCY_REPAIR_NOT_FOUND(40405, "抢修记录不存在"),

    // ---- 吊车 ----
    CRANE_USAGE_NOT_FOUND(40406, "吊车使用记录不存在"),
    CRANE_SESSION_OVERLAP(40903, "使用时段重叠"),

    // ---- 合作单位 ----
    SUPPLIER_NOT_FOUND(40407, "合作单位不存在"),

    // ---- 通用设备 ----
    GENERIC_EQUIPMENT_NOT_FOUND(40408, "通用设备不存在"),

    // ---- 文档 ----
    DOCUMENT_NOT_FOUND(40409, "文档不存在"),
    DOCUMENT_UPLOAD_FAILED(50001, "文档上传失败"),

    // ---- 附件 ----
    ATTACHMENT_NOT_FOUND(40410, "附件不存在"),
    ATTACHMENT_NAME_EMPTY(40004, "附件名称不能为空"),

    // ---- 参数模板 ----
    PARAM_TEMPLATE_NOT_FOUND(40411, "参数模板不存在"),

    // ---- 字段选项 ----
    FIELD_OPTION_NOT_FOUND(40412, "字段选项不存在");

    private final int code;
    private final String message;

    BizErrorCode(int code, String message) {
        this.code = code;
        this.message = message;
    }
}
