package com.device.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

/**
 * OfficeToHtmlService 单元测试
 * 覆盖 escapeHtml XSS 防护、wrapError 错误包裹、各方法边界/空场景
 */
class OfficeToHtmlServiceTest {

    private final OfficeToHtmlService service = new OfficeToHtmlService();

    // ── escapeHtml（XSS 防护） ──────────────────────────────────

    @Test
    @DisplayName("escapeHtml: 普通文本不变")
    void testEscapeHtmlPlainText() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("escapeHtml", String.class);
        method.setAccessible(true);
        assertEquals("Hello World", method.invoke(service, "Hello World"));
        assertEquals("中文文本测试", method.invoke(service, "中文文本测试"));
    }

    @Test
    @DisplayName("escapeHtml: null 返回空字符串")
    void testEscapeHtmlNull() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("escapeHtml", String.class);
        method.setAccessible(true);
        assertEquals("", method.invoke(service, (Object) null));
    }

    @Test
    @DisplayName("escapeHtml: 转义 HTML 特殊字符 < > & \"")
    void testEscapeHtmlSpecialChars() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("escapeHtml", String.class);
        method.setAccessible(true);

        assertEquals("&lt;script&gt;", method.invoke(service, "<script>"));
        assertEquals("&quot;onload&quot;", method.invoke(service, "\"onload\""));
        assertEquals("a &amp; b", method.invoke(service, "a & b"));
    }

    @Test
    @DisplayName("escapeHtml: & 先转义防止二次转义")
    void testEscapeHtmlAmpersandFirst() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("escapeHtml", String.class);
        method.setAccessible(true);
        // & 必须先转义，否则 &lt; 中的 & 会变成 &amp;lt;
        assertEquals("&amp;lt;", method.invoke(service, "&lt;"));
    }

    @Test
    @DisplayName("escapeHtml: 空字符串不变")
    void testEscapeHtmlEmpty() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("escapeHtml", String.class);
        method.setAccessible(true);
        assertEquals("", method.invoke(service, ""));
    }

    @Test
    @DisplayName("escapeHtml: XSS 注入 payload 完全转义")
    void testEscapeHtmlXssPayload() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("escapeHtml", String.class);
        method.setAccessible(true);
        String payload = "<img src=x onerror=alert(1)>";
        String escaped = (String) method.invoke(service, payload);
        // 转义后不应包含原始 < >
        assertFalse(escaped.contains("<"));
        assertFalse(escaped.contains(">"));
        assertTrue(escaped.contains("&lt;"));
        assertTrue(escaped.contains("&gt;"));
    }

    // ── wrapError（错误包裹） ────────────────────────────────────

    @Test
    @DisplayName("wrapError: 生成完整 HTML 文档")
    void testWrapErrorCompleteHtml() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("wrapError", String.class);
        method.setAccessible(true);
        String result = (String) method.invoke(service, "Something went wrong");
        assertTrue(result.startsWith("<!DOCTYPE html>"));
        assertTrue(result.endsWith("</html>"));
        assertTrue(result.contains("<h2>转换错误</h2>"));
        assertTrue(result.contains("<body>") && result.contains("</body>"));
        assertTrue(result.contains("Something went wrong"));
    }

    @Test
    @DisplayName("wrapError: 对消息内容进行 XSS 转义")
    void testWrapErrorEscapesXss() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("wrapError", String.class);
        method.setAccessible(true);
        String result = (String) method.invoke(service, "<script>alert(1)</script>");
        assertTrue(result.contains("&lt;script&gt;"));
        assertFalse(result.contains("<script>"));
    }

    @Test
    @DisplayName("wrapError: null 消息仍生成有效 HTML")
    void testWrapErrorNullMessage() throws Exception {
        Method method = OfficeToHtmlService.class.getDeclaredMethod("wrapError", String.class);
        method.setAccessible(true);
        String result = (String) method.invoke(service, (Object) null);
        assertNotNull(result);
        assertTrue(result.startsWith("<!DOCTYPE html>"));
    }

    // ── 边界/空场景: docxToHtml ─────────────────────────────────

    @Test
    @DisplayName("docxToHtml: 不存在的文件返回错误页面")
    void testDocxToHtmlFileNotFound(@TempDir Path tempDir) throws IOException {
        Path nonexistent = tempDir.resolve("nonexistent.docx");
        String result = service.docxToHtml(nonexistent);
        assertNotNull(result);
        assertTrue(result.contains("转换错误"));
    }

    @Test
    @DisplayName("docxToHtml: null 路径异常被兜底")
    void testDocxToHtmlNullPath() {
        try {
            String result = service.docxToHtml(null);
            assertNotNull(result);
            assertTrue(result.contains("转换错误"));
        } catch (IOException e) {
            fail("Should not propagate IOException — should be caught internally");
        }
    }

    @Test
    @DisplayName("docxToHtml: 空文件返回错误页面")
    void testDocxToHtmlEmptyFile(@TempDir Path tempDir) throws IOException {
        Path emptyFile = tempDir.resolve("empty.docx");
        Files.writeString(emptyFile, "");
        String result = service.docxToHtml(emptyFile);
        assertNotNull(result);
        // 空文件会触发 XWPFDocument 解析异常 → 错误页面
        assertTrue(result.contains("转换错误"));
    }

    // ── 边界/空场景: excelToHtml ────────────────────────────────

    @Test
    @DisplayName("excelToHtml: 不存在的文件返回错误页面")
    void testExcelToHtmlFileNotFound(@TempDir Path tempDir) throws IOException {
        Path nonexistent = tempDir.resolve("nonexistent.xlsx");
        String result = service.excelToHtml(nonexistent);
        assertNotNull(result);
        assertTrue(result.contains("转换错误"));
    }

    @Test
    @DisplayName("excelToHtml: null 路径异常被兜底")
    void testExcelToHtmlNullPath() {
        try {
            String result = service.excelToHtml(null);
            assertNotNull(result);
            assertTrue(result.contains("转换错误"));
        } catch (IOException e) {
            fail("Should not propagate IOException");
        }
    }

    @Test
    @DisplayName("excelToHtml: 空文件返回错误页面")
    void testExcelToHtmlEmptyFile(@TempDir Path tempDir) throws IOException {
        Path emptyFile = tempDir.resolve("empty.xlsx");
        Files.writeString(emptyFile, "");
        String result = service.excelToHtml(emptyFile);
        assertNotNull(result);
        assertTrue(result.contains("转换错误"));
    }

    // ── 边界/空场景: pptxToHtml ─────────────────────────────────

    @Test
    @DisplayName("pptxToHtml: 不存在的文件返回错误页面")
    void testPptxToHtmlFileNotFound(@TempDir Path tempDir) throws IOException {
        Path nonexistent = tempDir.resolve("nonexistent.pptx");
        String result = service.pptxToHtml(nonexistent);
        assertNotNull(result);
        assertTrue(result.contains("转换错误"));
    }

    @Test
    @DisplayName("pptxToHtml: null 路径异常被兜底")
    void testPptxToHtmlNullPath() {
        try {
            String result = service.pptxToHtml(null);
            assertNotNull(result);
            assertTrue(result.contains("转换错误"));
        } catch (IOException e) {
            fail("Should not propagate IOException");
        }
    }

    @Test
    @DisplayName("pptxToHtml: 空文件返回错误页面")
    void testPptxToHtmlEmptyFile(@TempDir Path tempDir) throws IOException {
        Path emptyFile = tempDir.resolve("empty.pptx");
        Files.writeString(emptyFile, "");
        String result = service.pptxToHtml(emptyFile);
        assertNotNull(result);
        assertTrue(result.contains("转换错误"));
    }
}
