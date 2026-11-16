package com.device.util;

import com.device.entity.FieldOption;
import com.device.mapper.FieldOptionMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;

/**
 * 字段库选项校验工具。
 */
@Component
@RequiredArgsConstructor
public class FieldOptionValidator {

    private final FieldOptionMapper fieldOptionMapper;

    /**
     * 判断字段值是否存在于字段库选项中。
     */
    public boolean isValid(String fieldCode, String value) {
        if (!StringUtils.hasText(fieldCode) || !StringUtils.hasText(value)) return false;
        List<FieldOption> options = fieldOptionMapper.selectEnabledByFieldCode(fieldCode);
        return options != null && options.stream()
                .anyMatch(o -> value.equals(o.getValue()));
    }

    /**
     * 校验字段值，非法时抛出 IllegalArgumentException。
     */
    public void validate(String fieldCode, String value, String fieldName) {
        if (!StringUtils.hasText(value)) return;
        if (!isValid(fieldCode, value)) {
            throw new IllegalArgumentException(fieldName + "不在字段库选项中: " + value);
        }
    }

    /**
     * 获取字段库所有有效选项值。
     */
    public List<String> getValidValues(String fieldCode) {
        if (!StringUtils.hasText(fieldCode)) return new ArrayList<>();
        List<FieldOption> options = fieldOptionMapper.selectEnabledByFieldCode(fieldCode);
        if (options == null) return new ArrayList<>();
        return options.stream().map(FieldOption::getValue).toList();
    }
}
