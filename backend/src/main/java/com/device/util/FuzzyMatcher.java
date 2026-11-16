package com.device.util;

/**
 * 基于 Levenshtein 距离的字符串相似度计算工具。
 * 用于设备类别模糊匹配，零外部依赖。
 */
public final class FuzzyMatcher {

    private FuzzyMatcher() {}

    /**
     * 计算两个字符串的相似度。
     * @param s1 字符串1
     * @param s2 字符串2
     * @return 0.0（完全不同）到 1.0（完全相同）
     */
    public static double similarity(String s1, String s2) {
        if (s1 == null || s2 == null) return 0.0;
        if (s1.equals(s2)) return 1.0;
        int distance = levenshtein(s1, s2);
        int maxLen = Math.max(s1.length(), s2.length());
        return 1.0 - (double) distance / maxLen;
    }

    /**
     * 计算 Levenshtein 编辑距离。
     * @param s1 字符串1
     * @param s2 字符串2
     * @return 编辑距离（最少单字符编辑次数）
     */
    private static int levenshtein(String s1, String s2) {
        int len1 = s1.length();
        int len2 = s2.length();
        int[][] dp = new int[len1 + 1][len2 + 1];
        for (int i = 0; i <= len1; i++) dp[i][0] = i;
        for (int j = 0; j <= len2; j++) dp[0][j] = j;
        for (int i = 1; i <= len1; i++) {
            for (int j = 1; j <= len2; j++) {
                int cost = s1.charAt(i - 1) == s2.charAt(j - 1) ? 0 : 1;
                dp[i][j] = Math.min(
                    Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1),
                    dp[i - 1][j - 1] + cost);
            }
        }
        return dp[len1][len2];
    }
}
