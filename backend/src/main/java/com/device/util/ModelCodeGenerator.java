package com.device.util;

import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 型号编码生成器。
 * 规则：M-{categoryPrefix}-{seq}，总长度不超过 100 字符。
 */
@Component
public class ModelCodeGenerator {

    private static final Map<String, String> CATEGORY_PREFIX_MAP = new HashMap<>();
    private static final String DEFAULT_PREFIX = "XX";

    static {
        CATEGORY_PREFIX_MAP.put("主机", "ZJ");
        CATEGORY_PREFIX_MAP.put("传动部件", "CDBJ");
        CATEGORY_PREFIX_MAP.put("阀门", "FM");
        CATEGORY_PREFIX_MAP.put("泵", "BE");
        CATEGORY_PREFIX_MAP.put("电机", "DJ");
        CATEGORY_PREFIX_MAP.put("减速机", "JSJ");
        CATEGORY_PREFIX_MAP.put("轴承", "ZC");
        CATEGORY_PREFIX_MAP.put("空压机", "KYJ");
        CATEGORY_PREFIX_MAP.put("风机", "FJ");
        CATEGORY_PREFIX_MAP.put("输送机", "SSJ");
        CATEGORY_PREFIX_MAP.put("液压站", "YYZ");
        CATEGORY_PREFIX_MAP.put("皮带机", "PDJ");
        CATEGORY_PREFIX_MAP.put("破碎机", "PSJ");
        CATEGORY_PREFIX_MAP.put("提升机", "TSJ");
        CATEGORY_PREFIX_MAP.put("回转窑", "HZY");
    }

    // 仅用于演示/测试，真实序号应来自数据库；实际使用 AtomicInteger 保证线程安全
    private final AtomicInteger seq = new AtomicInteger(0);

    /**
     * 根据类别生成型号编码。
     */
    public String generate(String category) {
        String prefix = resolveCategoryPrefix(category);
        int next = seq.incrementAndGet();
        return "M-" + prefix + "-" + String.format("%04d", next);
    }

    /**
     * 解析类别前缀。
     */
    public String resolveCategoryPrefix(String category) {
        if (!StringUtils.hasText(category)) return DEFAULT_PREFIX;
        String normalized = category.trim();
        if (CATEGORY_PREFIX_MAP.containsKey(normalized)) {
            return CATEGORY_PREFIX_MAP.get(normalized);
        }
        // 取类别前 2 位（英文或数字）大写
        StringBuilder sb = new StringBuilder();
        for (char c : normalized.toCharArray()) {
            if (sb.length() >= 2) break;
            if (Character.isLetterOrDigit(c)) {
                sb.append(Character.toUpperCase(c));
            }
        }
        if (sb.length() > 0) return sb.toString();
        // 非 ASCII 类别使用 MD5 前 2 位大写
        return md5FirstTwoUpper(normalized);
    }

    private String md5FirstTwoUpper(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            String hex = String.format("%02X%02X", digest[0], digest[1]);
            return hex;
        } catch (NoSuchAlgorithmException e) {
            return DEFAULT_PREFIX;
        }
    }
}
