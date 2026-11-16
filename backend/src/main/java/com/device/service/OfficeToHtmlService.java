package com.device.service;

import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xslf.usermodel.*;
import org.apache.poi.xssf.usermodel.*;
import org.apache.poi.xwpf.usermodel.*;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.*;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigInteger;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

/**
 * Office 文档 → HTML 转换服务
 * 保留丰富格式：字体、颜色、对齐、缩进、列表、合并单元格、背景色、图片等
 */
@Slf4j
@Service
public class OfficeToHtmlService {

    // ─── HTML 模板 ───────────────────────────────────────────────

    private static final String HTML_START = """
            <!DOCTYPE html>
            <html lang="zh-CN">
            <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
              body { font-family: 'Microsoft YaHei', 'SimSun', sans-serif; padding: 30px; color: #333; line-height: 1.6; }
              table { border-collapse: collapse; width: auto; margin: 15px 0; }
              td, th { border: 1px solid #b0b0b0; padding: 5px 10px; vertical-align: middle; }
              img { max-width: 100%; height: auto; }
              h1,h2,h3,h4 { color: #1a1a1a; }
              .word-page { background: #fff; max-width: 900px; margin: 0 auto; padding: 40px; box-shadow: 0 0 10px rgba(0,0,0,0.1); }
              .slide-container { max-width: 960px; margin: 0 auto; }
              .slide { border: 1px solid #e0e0e0; border-radius: 8px; margin-bottom: 20px; padding: 24px; background: #fff; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
              .slide-title { font-size: 22px; font-weight: bold; color: #1a1a1a; margin-bottom: 12px; border-bottom: 2px solid #1677ff; padding-bottom: 8px; }
              .sheet-title { font-size: 16px; font-weight: bold; color: #1a1a1a; margin: 20px 0 8px 0; }
              .excel-table { border-collapse: collapse; }
              .excel-table td, .excel-table th { border: 1px solid #b0b0b0; padding: 4px 8px; font-size: 13px; }
            </style>
            </head>
            <body><div class="word-page">
            """;

    private static final String HTML_END = """
            </div></body></html>
            """;

    // ═══════════════════════════════════════════════════════════════
    //  Word (.docx) → HTML
    // ═══════════════════════════════════════════════════════════════

    public String docxToHtml(Path filePath) throws IOException {
        try (InputStream is = Files.newInputStream(filePath);
             XWPFDocument doc = new XWPFDocument(is)) {

            StringBuilder html = new StringBuilder(HTML_START);

            List<IBodyElement> elements = doc.getBodyElements();
            processBodyElements(elements, doc, html);

            html.append(HTML_END);
            return html.toString();
        } catch (Exception e) {
            log.error("Word 转 HTML 失败: {}", e.getMessage(), e);
            return wrapError("Word 文档转换失败: " + e.getMessage());
        }
    }

    /**
     * 顺序处理文档的 body elements（段落 + 表格交替）
     */

    private void processBodyElements(List<IBodyElement> elements, XWPFDocument doc, StringBuilder html) {
        List<XWPFParagraph> pendingListParagraphs = new ArrayList<>();

        for (IBodyElement element : elements) {
            if (element instanceof XWPFParagraph p) {
                if (p.getNumID() != null) {
                    pendingListParagraphs.add(p);
                } else {
                    flushListParagraphs(pendingListParagraphs, doc, html);
                    renderParagraph(doc, p, html, null);
                }
            } else if (element instanceof XWPFTable table) {
                flushListParagraphs(pendingListParagraphs, doc, html);
                renderTable(table, html);
            }
        }
        flushListParagraphs(pendingListParagraphs, doc, html);
    }

    // ── 列表 ────────────────────────────────────────────────────

    private void flushListParagraphs(List<XWPFParagraph> items, XWPFDocument doc, StringBuilder html) {
        if (items.isEmpty()) return;
        String listTag = detectListTag(items, doc);
        html.append("<").append(listTag).append(">");
        for (XWPFParagraph p : items) {
            renderParagraph(doc, p, html, "li");
        }
        html.append("</").append(listTag).append(">");
        items.clear();
    }

    private String detectListTag(List<XWPFParagraph> items, XWPFDocument doc) {
        if (items.isEmpty()) return "ul";
        try {
            BigInteger numId = items.get(0).getNumID();
            if (numId == null) return "ul";

            XWPFNumbering numbering = doc.getNumbering();
            if (numbering == null) return "ol";

            XWPFNum num = numbering.getNum(numId);
            if (num == null || num.getCTNum() == null) return "ol";
            if (num.getCTNum().getAbstractNumId() == null) return "ol";

            BigInteger abstractNumId = num.getCTNum().getAbstractNumId().getVal();
            XWPFAbstractNum abstractNum = numbering.getAbstractNum(abstractNumId);
            if (abstractNum == null || abstractNum.getCTAbstractNum() == null) return "ol";

            CTAbstractNum ctAbstractNum = abstractNum.getCTAbstractNum();
            if (ctAbstractNum.getLvlList() == null || ctAbstractNum.getLvlList().isEmpty()) return "ol";

            CTLvl firstLevel = ctAbstractNum.getLvlList().get(0);
            if (firstLevel.getNumFmt() != null
                    && firstLevel.getNumFmt().getVal() != null
                    && firstLevel.getNumFmt().getVal() == STNumberFormat.BULLET) {
                return "ul";
            }
            return "ol";
        } catch (Exception e) {
            return "ol";
        }
    }

    // ── 段落渲染（带行内格式） ──────────────────────────────────

    private void renderParagraph(XWPFDocument doc, XWPFParagraph p, StringBuilder html, String tagOverride) {
        String style = p.getStyle();

        // 标题样式
        if (tagOverride == null && style != null && style.startsWith("Heading")) {
            try {
                int level = Integer.parseInt(style.replace("Heading", "").trim());
                level = Math.max(1, Math.min(level, 4));
                String tag = "h" + level;
                html.append("<").append(tag).append(">");
                renderRuns(p, html);
                html.append("</").append(tag).append(">");
                return;
            } catch (NumberFormatException ignored) { /* fall through */ }
        }

        String tag = (tagOverride != null) ? tagOverride : "p";
        String attrs = buildParagraphAttrs(p);

        html.append("<").append(tag).append(attrs).append(">");
        renderRuns(p, html);
        html.append("</").append(tag).append(">");
    }

    private String buildParagraphAttrs(XWPFParagraph p) {
        StringBuilder sb = new StringBuilder();

        // 对齐
        ParagraphAlignment align = p.getAlignment();
        if (align != null) {
            switch (align) {
                case LEFT   -> sb.append("text-align:left;");
                case CENTER -> sb.append("text-align:center;");
                case RIGHT  -> sb.append("text-align:right;");
                case BOTH   -> sb.append("text-align:justify;");
            }
        }

        // 缩进（twips → px，除以 15）
        int leftIndent = p.getIndentationLeft();
        int rightIndent = p.getIndentationRight();
        if (leftIndent > 0) sb.append("margin-left:").append(leftIndent / 15).append("px;");
        if (rightIndent > 0) sb.append("margin-right:").append(rightIndent / 15).append("px;");

        if (!sb.isEmpty()) return " style=\"" + sb + "\"";
        return "";
    }

    private void renderRuns(XWPFParagraph p, StringBuilder html) {
        boolean hasContent = false;
        for (XWPFRun run : p.getRuns()) {
            // 嵌入图片
            List<XWPFPicture> pictures = run.getEmbeddedPictures();
            if (pictures != null && !pictures.isEmpty()) {
                for (XWPFPicture pic : pictures) {
                    try {
                        XWPFPictureData picData = pic.getPictureData();
                        if (picData != null && picData.getData() != null) {
                            String base64 = Base64.getEncoder().encodeToString(picData.getData());
                            String ext = picData.suggestFileExtension();
                            String mime = "png".equalsIgnoreCase(ext) ? "image/png"
                                    : "jpeg".equalsIgnoreCase(ext) || "jpg".equalsIgnoreCase(ext) ? "image/jpeg"
                                    : "gif".equalsIgnoreCase(ext) ? "image/gif"
                                    : "image/png";
                            html.append("<img src=\"data:").append(mime).append(";base64,").append(base64).append("\" />");
                            hasContent = true;
                        }
                    } catch (Exception e) {
                        log.debug("图片提取失败: {}", e.getMessage());
                    }
                }
            }

            // 文本
            String text = run.text();
            if (text != null && !text.isEmpty()) {
                hasContent = true;
                String runStyle = buildRunStyle(run);
                if (!runStyle.isEmpty()) {
                    html.append("<span style=\"").append(runStyle).append("\">");
                }
                html.append(escapeHtml(text));
                if (!runStyle.isEmpty()) {
                    html.append("</span>");
                }
            }
        }
        if (!hasContent) {
            html.append("&nbsp;");
        }
    }

    private String buildRunStyle(XWPFRun run) {
        StringBuilder sb = new StringBuilder();

        if (run.isBold())  sb.append("font-weight:bold;");
        if (run.isItalic()) sb.append("font-style:italic;");

        String color = run.getColor();
        if (color != null && !color.isEmpty() && !"auto".equalsIgnoreCase(color)) {
            sb.append("color:#").append(color).append(";");
        }

        if (run.getFontSize() > 0) {
            int px = run.getFontSize() / 2;  // half-points → px
            sb.append("font-size:").append(px).append("px;");
        }

        String fontFamily = run.getFontFamily();
        if (fontFamily != null && !fontFamily.isEmpty()) {
            sb.append("font-family:").append(fontFamily).append(";");
        }

        if (run.isStrikeThrough()) sb.append("text-decoration:line-through;");

        UnderlinePatterns underline = run.getUnderline();
        if (underline != null && underline != UnderlinePatterns.NONE) {
            // 如果已有 line-through，则不加；否则添加 underline
            if (!run.isStrikeThrough()) {
                sb.append("text-decoration:underline;");
            }
        }

        return sb.toString();
    }

    // ── 表格 ────────────────────────────────────────────────────

    private void renderTable(XWPFTable table, StringBuilder html) {
        html.append("<table style=\"border-collapse:collapse;border:1px solid #ccc;\">");

        for (XWPFTableRow row : table.getRows()) {
            if (row == null) continue;
            html.append("<tr>");
            for (XWPFTableCell cell : row.getTableCells()) {
                if (cell == null) continue;

                CTTcPr tcPr = cell.getCTTc() != null ? cell.getCTTc().getTcPr() : null;

                // 检查 vMerge continue → 跳过（上级 restart 单元格已用 rowspan 承担）
                if (tcPr != null && tcPr.getVMerge() != null) {
                    Object vMergeVal = tcPr.getVMerge().getVal();
                    if (vMergeVal == null || "continue".equalsIgnoreCase(vMergeVal.toString())) {
                        continue; // 跳过 continue 单元格
                    }
                }

                StringBuilder cellStyle = new StringBuilder();
                StringBuilder cellAttrs = new StringBuilder();

                // gridSpan (colspan)
                if (tcPr != null && tcPr.getGridSpan() != null) {
                    int span = tcPr.getGridSpan().getVal().intValue();
                    if (span > 1) {
                        cellAttrs.append(" colspan=\"").append(span).append("\"");
                    }
                }

                // 单元格背景色
                String cellBg = cell.getColor();
                if (cellBg != null && !cellBg.isEmpty()) {
                    cellStyle.append("background-color:").append(cellBg).append(";");
                }

                if (!cellStyle.isEmpty()) {
                    cellAttrs.append(" style=\"").append(cellStyle).append("\"");
                }

                html.append("<td").append(cellAttrs).append(">");

                // 单元格内段落
                for (XWPFParagraph para : cell.getParagraphs()) {
                    renderParagraph(null, para, html, null);
                }

                html.append("</td>");
            }
            html.append("</tr>");
        }

        html.append("</table>");
    }

    // ═══════════════════════════════════════════════════════════════
    //  Excel (.xlsx) → HTML
    // ═══════════════════════════════════════════════════════════════

    public String excelToHtml(Path filePath) throws IOException {
        try (InputStream is = Files.newInputStream(filePath);
             XSSFWorkbook wb = new XSSFWorkbook(is)) {

            StringBuilder html = new StringBuilder();
            html.append("<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n")
                    .append("<meta charset=\"UTF-8\">\n")
                    .append("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n")
                    .append("<style>\n")
                    .append("  body { font-family: 'Microsoft YaHei', 'SimSun', sans-serif; padding: 20px; color: #333; }\n")
                    .append("  table { border-collapse: collapse; }\n")
                    .append("  td, th { border: 1px solid #b0b0b0; padding: 4px 8px; font-size: 13px; }\n")
                    .append("  .sheet-title { font-size: 16px; font-weight: bold; margin: 20px 0 8px; color: #1a1a1a; }\n")
                    .append("  .excel-wrapper { max-width: 100%; overflow-x: auto; }\n")
                    .append("</style>\n</head>\n<body>\n");

            DataFormatter dataFormatter = new DataFormatter();

            for (int si = 0; si < wb.getNumberOfSheets(); si++) {
                Sheet sheet = wb.getSheetAt(si);
                html.append("<h3 class=\"sheet-title\">").append(escapeHtml(sheet.getSheetName())).append("</h3>\n");
                html.append("<div class=\"excel-wrapper\"><table class=\"excel-table\">\n");

                renderExcelTable(sheet, dataFormatter, html);

                html.append("</table></div>\n");
            }

            html.append("</body>\n</html>");
            return html.toString();
        } catch (Exception e) {
            log.error("Excel 转 HTML 失败: {}", e.getMessage(), e);
            return wrapError("Excel 文档转换失败: " + e.getMessage());
        }
    }

    private void renderExcelTable(Sheet sheet, DataFormatter formatter, StringBuilder html) {
        int lastRowNum = sheet.getLastRowNum();
        if (lastRowNum < 0) return;

        // ── 合并单元格预处理 ──
        List<CellRangeAddress> mergedRegions = sheet.getMergedRegions();
        Set<String> skippedCells = new HashSet<>();
        Map<String, int[]> spanMap = new LinkedHashMap<>();

        for (CellRangeAddress region : mergedRegions) {
            int fr = region.getFirstRow();
            int fc = region.getFirstColumn();
            int lr = region.getLastRow();
            int lc = region.getLastColumn();

            spanMap.put(fr + "," + fc, new int[]{lr - fr + 1, lc - fc + 1});

            for (int r = fr; r <= lr; r++) {
                for (int c = fc; c <= lc; c++) {
                    if (r != fr || c != fc) {
                        skippedCells.add(r + "," + c);
                    }
                }
            }
        }

        // ── 计算最大列数 ──
        int maxCols = 0;
        for (int r = 0; r <= lastRowNum; r++) {
            Row row = sheet.getRow(r);
            if (row != null) {
                maxCols = Math.max(maxCols, row.getLastCellNum());
            }
        }

        // ── 渲染每行 ──
        for (int r = 0; r <= lastRowNum; r++) {
            Row row = sheet.getRow(r);
            if (row == null) {
                html.append("<tr></tr>\n");
                continue;
            }

            html.append("<tr>");

            for (int c = 0; c < maxCols; c++) {
                String key = r + "," + c;
                if (skippedCells.contains(key)) continue;

                Cell cell = row.getCell(c);
                boolean isHeader = (r == 0);

                String tag = isHeader ? "th" : "td";

                // colspan / rowspan
                StringBuilder attrs = new StringBuilder();
                int[] span = spanMap.get(key);
                if (span != null) {
                    if (span[0] > 1) attrs.append(" rowspan=\"").append(span[0]).append("\"");
                    if (span[1] > 1) attrs.append(" colspan=\"").append(span[1]).append("\"");
                }

                // 样式
                String cellCss = buildExcelCellStyle(cell, sheet, isHeader);
                if (!cellCss.isEmpty()) {
                    attrs.append(" style=\"").append(cellCss).append("\"");
                }

                html.append("<").append(tag).append(attrs).append(">");

                String val = cell == null ? "" : formatter.formatCellValue(cell);
                html.append(val.isEmpty() ? "&nbsp;" : escapeHtml(val));

                html.append("</").append(tag).append(">");
            }

            html.append("</tr>\n");
        }
    }

    private String buildExcelCellStyle(Cell cell, Sheet sheet, boolean isHeader) {
        if (cell == null) return "";
        StringBuilder sb = new StringBuilder();

        CellStyle style = cell.getCellStyle();
        Workbook wb = sheet.getWorkbook();

        // 字体样式
        Font font = wb.getFontAt(style.getFontIndex());
        if (font != null) {
            if (font.getBold()) sb.append("font-weight:bold;");
            if (font.getItalic()) sb.append("font-style:italic;");
            if (font.getFontHeightInPoints() > 0) {
                sb.append("font-size:").append(font.getFontHeightInPoints()).append("pt;");
            }
            String fontColor = getFontColorHex(font);
            if (fontColor != null) {
                sb.append("color:#").append(fontColor).append(";");
            }
            if (font.getUnderline() != Font.U_NONE) {
                sb.append("text-decoration:underline;");
            }
        }

        // 背景色
        if (style instanceof XSSFCellStyle xssfStyle) {
            XSSFColor fillColor = xssfStyle.getFillForegroundXSSFColor();
            if (fillColor != null && fillColor.getARGBHex() != null) {
                String hex = fillColor.getARGBHex();
                if (hex.length() >= 6) {
                    String rgb = hex.substring(hex.length() - 6);
                    if (!"FFFFFF".equalsIgnoreCase(rgb) && !"000000".equalsIgnoreCase(rgb)) {
                        sb.append("background-color:#").append(rgb).append(";");
                    }
                }
            }
        }

        // 对齐
        switch (style.getAlignment()) {
            case LEFT    -> sb.append("text-align:left;");
            case CENTER  -> sb.append("text-align:center;");
            case RIGHT   -> sb.append("text-align:right;");
            case JUSTIFY -> sb.append("text-align:justify;");
            default      -> { /* GENERAL */ }
        }
        switch (style.getVerticalAlignment()) {
            case TOP    -> sb.append("vertical-align:top;");
            case CENTER -> sb.append("vertical-align:middle;");
            case BOTTOM -> sb.append("vertical-align:bottom;");
            default     -> { /* default */ }
        }

        // 列宽（只对第一行生效，避免被 rowspan/colspan 干扰）
        if (cell.getRowIndex() == 0 && cell.getColumnIndex() < 256) {
            int colWidth = sheet.getColumnWidth(cell.getColumnIndex());
            if (colWidth > 0) {
                double px = colWidth / 256.0 * 7.0;
                sb.append("min-width:").append(Math.round(px)).append("px;");
            }
        }

        return sb.toString();
    }

    private String getFontColorHex(Font font) {
        if (font instanceof XSSFFont xssfFont) {
            XSSFColor color = xssfFont.getXSSFColor();
            if (color != null && color.getARGBHex() != null) {
                String hex = color.getARGBHex();
                if (hex.length() >= 6) {
                    return hex.substring(hex.length() - 6);
                }
            }
        }
        return null;
    }

    // ═══════════════════════════════════════════════════════════════
    //  PPT (.pptx) → HTML
    // ═══════════════════════════════════════════════════════════════

    public String pptxToHtml(Path filePath) throws IOException {
        try (InputStream is = Files.newInputStream(filePath);
             XMLSlideShow ppt = new XMLSlideShow(is)) {

            StringBuilder html = new StringBuilder();
            html.append("<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n")
                    .append("<meta charset=\"UTF-8\">\n")
                    .append("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n")
                    .append("<style>\n")
                    .append("  body { font-family: 'Microsoft YaHei', 'SimSun', sans-serif; padding: 20px; color: #333; background: #f0f2f5; }\n")
                    .append("  .slide-container { max-width: 960px; margin: 0 auto; }\n")
                    .append("  .slide { border: 1px solid #e0e0e0; border-radius: 8px; margin-bottom: 24px; padding: 28px; background: #fff; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }\n")
                    .append("  .slide-title { font-size: 24px; font-weight: bold; color: #1a1a1a; margin-bottom: 14px; border-bottom: 2px solid #1677ff; padding-bottom: 8px; }\n")
                    .append("  .slide-num { font-size: 12px; color: #999; margin-bottom: 8px; }\n")
                    .append("  img { max-width: 100%; height: auto; }\n")
                    .append("</style>\n</head>\n<body>\n")
                    .append("<div class=\"slide-container\">\n");

            List<XSLFSlide> slides = ppt.getSlides();
            for (int i = 0; i < slides.size(); i++) {
                XSLFSlide slide = slides.get(i);
                html.append("<div class=\"slide\"");
                String bgColor = getSlideBackgroundColor(slide);
                if (bgColor != null) {
                    html.append(" style=\"background-color:").append(bgColor).append(";\"");
                }
                html.append(">\n");

                html.append("<div class=\"slide-num\">第 ").append(i + 1).append(" 页</div>\n");

                String title = slide.getTitle();
                if (title != null && !title.isBlank()) {
                    html.append("<div class=\"slide-title\">").append(escapeHtml(title)).append("</div>\n");
                }

                // 递归处理所有形状
                for (XSLFShape shape : slide.getShapes()) {
                    renderPptShape(shape, html);
                }

                html.append("</div>\n");
            }

            html.append("</div>\n</body>\n</html>");
            return html.toString();
        } catch (Exception e) {
            log.error("PPT 转 HTML 失败: {}", e.getMessage(), e);
            return wrapError("PPT 文档转换失败: " + e.getMessage());
        }
    }

    private void renderPptShape(XSLFShape shape, StringBuilder html) {
        if (shape instanceof XSLFTextShape ts) {
            renderPptTextShape(ts, html);
        } else if (shape instanceof XSLFTable table) {
            renderPptTable(table, html);
        } else if (shape instanceof XSLFGroupShape group) {
            for (XSLFShape child : group.getShapes()) {
                renderPptShape(child, html);
            }
        }
    }

    private void renderPptTextShape(XSLFTextShape ts, StringBuilder html) {
        for (XSLFTextParagraph para : ts.getTextParagraphs()) {
            renderPptParagraph(para, html);
        }
    }

    private void renderPptParagraph(XSLFTextParagraph para, StringBuilder html) {
        // 对齐
        StringBuilder paraStyle = new StringBuilder();
        switch (para.getTextAlign()) {
            case LEFT    -> paraStyle.append("text-align:left;");
            case CENTER  -> paraStyle.append("text-align:center;");
            case RIGHT   -> paraStyle.append("text-align:right;");
            case JUSTIFY -> paraStyle.append("text-align:justify;");
        }
        String ps = paraStyle.isEmpty() ? "" : " style=\"" + paraStyle + "\"";

        html.append("<p").append(ps).append(">");

        boolean hasContent = false;
        for (XSLFTextRun run : para.getTextRuns()) {
            String text = run.getRawText();
            if (text == null || text.isEmpty()) continue;
            hasContent = true;

            String runStyle = buildPptRunStyle(run);
            if (!runStyle.isEmpty()) {
                html.append("<span style=\"").append(runStyle).append("\">");
            }
            html.append(escapeHtml(text));
            if (!runStyle.isEmpty()) {
                html.append("</span>");
            }
        }
        if (!hasContent) html.append("&nbsp;");
        html.append("</p>");
    }

    private String buildPptRunStyle(XSLFTextRun run) {
        StringBuilder sb = new StringBuilder();

        if (run.isBold())  sb.append("font-weight:bold;");
        if (run.isItalic()) sb.append("font-style:italic;");

        if (run.getFontColor() != null) {
            try {
                String hexColor = paintStyleToHex(run.getFontColor());
                if (hexColor != null) {
                    sb.append("color:#").append(hexColor).append(";");
                }
            } catch (Exception ignored) { /* skip if color extraction fails */ }
        }

        double fontSize = run.getFontSize();
        if (fontSize > 0) sb.append("font-size:").append(fontSize).append("pt;");

        String fontFamily = run.getFontFamily();
        if (fontFamily != null && !fontFamily.isEmpty()) {
            sb.append("font-family:").append(fontFamily).append(";");
        }

        if (run.isStrikethrough()) sb.append("text-decoration:line-through;");
        if (run.isUnderlined() && !run.isStrikethrough()) sb.append("text-decoration:underline;");

        return sb.toString();
    }

    private void renderPptTable(XSLFTable table, StringBuilder html) {
        html.append("<table style=\"border-collapse:collapse;border:1px solid #ccc;width:100%;margin:10px 0;\">");
        for (XSLFTableRow row : table.getRows()) {
            html.append("<tr>");
            for (XSLFTableCell cell : row.getCells()) {
                html.append("<td style=\"border:1px solid #ccc;padding:6px;");

                // 单元格背景色
                java.awt.Color fillColor = cell.getFillColor();
                if (fillColor != null) {
                    html.append("background-color:#")
                            .append(String.format("%02X%02X%02X", fillColor.getRed(), fillColor.getGreen(), fillColor.getBlue()))
                            .append(";");
                }
                html.append("\">");

                for (XSLFTextParagraph para : cell.getTextParagraphs()) {
                    renderPptParagraph(para, html);
                }

                html.append("</td>");
            }
            html.append("</tr>");
        }
        html.append("</table>");
    }

    private String getSlideBackgroundColor(XSLFSlide slide) {
        try {
            var bg = slide.getBackground();
            if (bg != null) {
                var fill = bg.getFillStyle();
                if (fill != null) {
                    var paint = fill.getPaint();
                    if (paint != null) {
                        String hex = paintStyleToHex(paint);
                        if (hex != null) return "#" + hex;
                    }
                }
            }
        } catch (Exception e) {
            log.debug("获取幻灯片背景色失败: {}", e.getMessage());
        }
        return null;
    }

    /** 将 Apache POI PaintStyle 转为 6 位十六进制 RGB 字符串 */
    private String paintStyleToHex(org.apache.poi.sl.usermodel.PaintStyle paint) {
        if (paint instanceof org.apache.poi.sl.usermodel.PaintStyle.SolidPaint sp) {
            java.awt.Color c = sp.getSolidColor().getColor();
            return String.format("%02X%02X%02X", c.getRed(), c.getGreen(), c.getBlue());
        }
        return null;
    }

    // ═══════════════════════════════════════════════════════════════
    //  通用工具方法
    // ═══════════════════════════════════════════════════════════════

    /** XSS 防护：转义 HTML 特殊字符 */
    private String escapeHtml(String text) {
        if (text == null) return "";
        return text.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    /** 转换失败时返回友好的错误页面 */
    private String wrapError(String message) {
        return "<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"UTF-8\"><style>"
                + "body{font-family:'Microsoft YaHei',sans-serif;padding:40px;color:#c00}"
                + "</style></head><body><h2>转换错误</h2><p>"
                + escapeHtml(message) + "</p></body></html>";
    }
}
