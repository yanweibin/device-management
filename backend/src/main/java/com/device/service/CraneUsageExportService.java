package com.device.service;

import com.device.dto.CraneUsageDTO;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CraneUsageExportService {

    private final CraneUsageService craneUsageService;
    private final CraneUsageSettlementPeriodService settlementPeriodService;

    /**
     * 导出单条记录的 Excel（原有方法，保持不变）
     */
    public byte[] exportRecord(CraneUsageDTO.RecordDTO record) throws Exception {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("吊车使用记录");

            // ===== 列宽 =====
            sheet.setColumnWidth(0, (int) (20.0 * 256));   // A
            sheet.setColumnWidth(1, (int) (28.67 * 256));  // B
            sheet.setColumnWidth(2, (int) (23.56 * 256));  // C

            // ===== 页边距 =====
            sheet.setMargin(Sheet.LeftMargin, 0.75);
            sheet.setMargin(Sheet.RightMargin, 0.75);
            sheet.setMargin(Sheet.TopMargin, 1.0);
            sheet.setMargin(Sheet.BottomMargin, 1.0);
            sheet.setMargin(Sheet.HeaderMargin, 0.5);
            sheet.setMargin(Sheet.FooterMargin, 0.5);

            // ===== 字体创建 =====
            Font fontSong14Bold = wb.createFont();
            fontSong14Bold.setFontName("宋体");
            fontSong14Bold.setFontHeightInPoints((short) 14);
            fontSong14Bold.setBold(true);

            Font fontSong11Bold = wb.createFont();
            fontSong11Bold.setFontName("宋体");
            fontSong11Bold.setFontHeightInPoints((short) 11);
            fontSong11Bold.setBold(true);

            Font fontYahei14 = wb.createFont();
            fontYahei14.setFontName("微软雅黑");
            fontYahei14.setFontHeightInPoints((short) 14);

            Font fontYahei10 = wb.createFont();
            fontYahei10.setFontName("微软雅黑");
            fontYahei10.setFontHeightInPoints((short) 10);

            Font fontYahei12 = wb.createFont();
            fontYahei12.setFontName("微软雅黑");
            fontYahei12.setFontHeightInPoints((short) 12);

            // ===== 行高 =====
            Row row1 = sheet.createRow(0);
            row1.setHeightInPoints(19.5f);
            Row row2 = sheet.createRow(1);
            // row2 默认高度
            Row row3 = sheet.createRow(2);
            row3.setHeightInPoints(147.0f);
            Row row4 = sheet.createRow(3);
            row4.setHeightInPoints(147.0f);
            Row row5 = sheet.createRow(4);
            row5.setHeightInPoints(147.0f);
            Row row6 = sheet.createRow(5);
            row6.setHeightInPoints(147.0f);
            Row row7 = sheet.createRow(6);
            row7.setHeightInPoints(25.0f);
            Row row8 = sheet.createRow(7);
            row8.setHeightInPoints(25.0f);

            // ===== 边框样式辅助 =====
            // （边框在数据填充完成后统一应用）

            // ===== A1:C1 合并 & 标题 =====
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 2));
            Cell titleCell = row1.createCell(0);
            LocalDate useDate = record.getUseDate();
            String dateStr = useDate.format(DateTimeFormatter.ofPattern("yyyy年M月d日"));
            titleCell.setCellValue(dateStr + "吊车使用记录");
            CellStyle titleStyle = wb.createCellStyle();
            titleStyle.setFont(fontSong14Bold);
            titleStyle.setAlignment(HorizontalAlignment.CENTER);
            titleStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            titleCell.setCellStyle(titleStyle);

            // ===== 第2行：列标题 =====
            String[] headers = {"时间", "照片", "内容"};
            CellStyle headerStyle = wb.createCellStyle();
            headerStyle.setFont(fontSong11Bold);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);
            for (int i = 0; i < 3; i++) {
                Cell cell = row2.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            // ===== 数据填充 =====
            List<CraneUsageDTO.SettlementPeriodDTO> periods = record.getSettlementPeriods();
            List<CraneUsageDTO.SessionDTO> sessions = record.getSessions();

            CellStyle yahei14Style = wb.createCellStyle();
            yahei14Style.setFont(fontYahei14);
            yahei14Style.setAlignment(HorizontalAlignment.CENTER);
            yahei14Style.setVerticalAlignment(VerticalAlignment.CENTER);
            yahei14Style.setWrapText(true);

            CellStyle yahei10Style = wb.createCellStyle();
            yahei10Style.setFont(fontYahei10);
            yahei10Style.setAlignment(HorizontalAlignment.CENTER);
            yahei10Style.setVerticalAlignment(VerticalAlignment.CENTER);
            yahei10Style.setWrapText(true);

            CellStyle yahei12CenterStyle = wb.createCellStyle();
            yahei12CenterStyle.setFont(fontYahei12);
            yahei12CenterStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            yahei12CenterStyle.setAlignment(HorizontalAlignment.CENTER);

            // 填充 A3-A6（时间）、B3-B6（图片）、C3-C6（内容）
            for (int i = 0; i < 4; i++) {
                int rowIdx = i + 2; // 0-based: row3=2, row4=3, row5=4, row6=5

                // A列：时间
                Cell aCell = sheet.getRow(rowIdx).createCell(0);
                aCell.setCellStyle(yahei14Style);

                // B列：图片
                Cell bCell = sheet.getRow(rowIdx).createCell(1);
                bCell.setCellStyle(yahei10Style);

                // C列：内容（10号字体）
                Cell cCell = sheet.getRow(rowIdx).createCell(2);
                cCell.setCellStyle(yahei10Style);

                if (i < periods.size() * 2) {
                    int periodIdx = i / 2;
                    boolean isEnd = i % 2 == 1;
                    CraneUsageDTO.SettlementPeriodDTO period = periods.get(periodIdx);

                    // A列时间
                    LocalTime t = isEnd ? period.getEndTime() : period.getStartTime();
                    aCell.setCellValue(t.format(DateTimeFormatter.ofPattern("HH:mm")));

                    // B列图片
                    String photoUrl = isEnd ? period.getEndPhotoUrl() : period.getStartPhotoUrl();
                    if (photoUrl != null && !photoUrl.isEmpty()) {
                        try {
                            insertImage(sheet, photoUrl, rowIdx, 1);
                        } catch (Exception ignored) {
                            bCell.setCellValue("图片加载失败");
                        }
                    }

                    // C列内容：该结算时段包含的所有 session 的 content
                    String contents = period.getIncludedSessions().stream()
                            .map(s -> s.getContent() != null ? s.getContent() : "")
                            .filter(s -> !s.isEmpty())
                            .collect(Collectors.joining("; "));
                    cCell.setCellValue(contents);
                }
            }

            // ===== 第7行：车牌号 + 记录员标签 =====
            Cell a7 = row7.createCell(0);
            a7.setCellStyle(yahei12CenterStyle);
            a7.setCellValue("车牌号");

            Cell b7v = row7.createCell(1);
            b7v.setCellStyle(yahei12CenterStyle);
            b7v.setCellValue(record.getPlateNo() != null ? record.getPlateNo() : "");

            Cell c7 = row7.createCell(2);
            c7.setCellStyle(yahei12CenterStyle);
            c7.setCellValue("记录员");

            // ===== 第8行：吨位/规格 + 记录员姓名 =====
            Cell a8 = row8.createCell(0);
            a8.setCellStyle(yahei12CenterStyle);
            a8.setCellValue("吨位/规格");

            Cell b8v = row8.createCell(1);
            b8v.setCellStyle(yahei12CenterStyle);
            b8v.setCellValue(record.getSpec() != null ? record.getSpec() : "");

            Cell c8 = row8.createCell(2);
            c8.setCellStyle(yahei12CenterStyle);
            String operator = (sessions != null && !sessions.isEmpty() && sessions.get(0).getOperator() != null)
                    ? sessions.get(0).getOperator() : "";
            c8.setCellValue(operator);

            // ===== A2:C8 单元格边框 =====
            for (int r = 1; r <= 7; r++) {  // row 2 to row 8 (0-based: 1~7)
                Row row = sheet.getRow(r);
                if (row == null) continue;
                for (int c = 0; c <= 2; c++) {  // col A to C
                    Cell cell = row.getCell(c);
                    if (cell == null) cell = row.createCell(c);
                    CellStyle style = cell.getCellStyle();
                    CellStyle newStyle = wb.createCellStyle();
                    newStyle.cloneStyleFrom(style);
                    newStyle.setBorderTop(BorderStyle.THIN);
                    newStyle.setBorderBottom(BorderStyle.THIN);
                    newStyle.setBorderLeft(BorderStyle.THIN);
                    newStyle.setBorderRight(BorderStyle.THIN);
                    cell.setCellStyle(newStyle);
                }
            }

            // ===== 输出 =====
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        }
    }

    // ========================================================================
    //  批量导出全部记录
    // ========================================================================

    /**
     * 按年份/月份筛选后，导出全部吊车使用记录为 Excel。
     * 一个 session 展开为一行，同记录(A,B,C)合并，同结算时段(K,L)合并。
     */
    public byte[] exportAllRecords(Integer year, Integer month) throws Exception {
        // 1. 获取分组树数据
        List<CraneUsageDTO.GroupNode> tree = craneUsageService.getGroupedTree(year, month, null, null);

        // 2. 收集所有记录的 ID 和 RecordDTO
        List<FlatRecord> allRecords = new ArrayList<>();
        collectRecords(tree, allRecords);

        if (allRecords.isEmpty()) {
            try (Workbook wb = new XSSFWorkbook()) {
                wb.createSheet("吊车使用记录");
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                wb.write(bos);
                return bos.toByteArray();
            }
        }

        // 3. 批量加载结算时段
        List<Long> recordIds = allRecords.stream()
                .map(fr -> fr.record.getId())
                .distinct()
                .collect(Collectors.toList());
        Map<Long, List<CraneUsageDTO.SettlementPeriodDTO>> settlementMap =
                settlementPeriodService.getByRecordIds(recordIds);

        // 4. 构建导出行（每 session 一行）
        List<ExportRow> exportRows = new ArrayList<>();
        for (FlatRecord fr : allRecords) {
            List<CraneUsageDTO.SettlementPeriodDTO> periods =
                    settlementMap.getOrDefault(fr.record.getId(), Collections.emptyList());
            for (CraneUsageDTO.SessionDTO session : fr.record.getSessions()) {
                CraneUsageDTO.SettlementPeriodDTO matchedPeriod = findPeriodForSession(periods, session);
                exportRows.add(new ExportRow(fr.record, session, matchedPeriod));
            }
        }

        if (exportRows.isEmpty()) {
            try (Workbook wb = new XSSFWorkbook()) {
                wb.createSheet("吊车使用记录");
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                wb.write(bos);
                return bos.toByteArray();
            }
        }

        // 5. 创建 Workbook
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("吊车使用记录");

            // ===== 列宽 =====
            double[] colWidths = {9.375, 13.0, 13.0, 13.0, 16.0, 19.125, 13.0, 13.0, 12.5, 13.0, 12.625, 12.875};
            for (int i = 0; i < colWidths.length; i++) {
                sheet.setColumnWidth(i, (int) (colWidths[i] * 256));
            }

            // ===== 页边距 =====
            sheet.setMargin(Sheet.LeftMargin, 0.75);
            sheet.setMargin(Sheet.RightMargin, 0.75);
            sheet.setMargin(Sheet.TopMargin, 1.0);
            sheet.setMargin(Sheet.BottomMargin, 1.0);
            sheet.setMargin(Sheet.HeaderMargin, 0.5);
            sheet.setMargin(Sheet.FooterMargin, 0.5);

            // ===== 字体 =====
            Font song11Bold = wb.createFont();
            song11Bold.setFontName("宋体");
            song11Bold.setFontHeightInPoints((short) 11);
            song11Bold.setBold(true);

            Font song11 = wb.createFont();
            song11.setFontName("宋体");
            song11.setFontHeightInPoints((short) 11);

            Font segoe105 = wb.createFont();
            segoe105.setFontName("Segoe UI");
            segoe105.setFontHeight((short) 210);

            // ===== 标题行样式 =====
            CellStyle headerStyle = wb.createCellStyle();
            headerStyle.setFont(song11Bold);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);
            headerStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            headerStyle.setWrapText(true);
            headerStyle.setBorderTop(BorderStyle.THIN);
            headerStyle.setBorderBottom(BorderStyle.THIN);
            headerStyle.setBorderLeft(BorderStyle.THIN);
            headerStyle.setBorderRight(BorderStyle.THIN);

            // ===== 数据行样式 =====
            CellStyle aStyle = createDataStyle(wb, song11);
            CellStyle bStyle = createDataStyle(wb, segoe105);
            CellStyle cStyle = createDataStyle(wb, song11);
            CellStyle dStyle = createDataStyle(wb, song11);
            CellStyle eStyle = createDataStyle(wb, segoe105);
            CellStyle fStyle = createDataStyle(wb, song11);
            CellStyle gStyle = createDataStyle(wb, song11);
            CellStyle hStyle = createDataStyle(wb, song11);
            CellStyle iStyle = createDataStyle(wb, song11);
            CellStyle jStyle = createDataStyle(wb, song11);
            CellStyle kStyle = createDataStyle(wb, segoe105);
            CellStyle lStyle = createDataStyle(wb, song11);

            // ===== 标题行 =====
            Row titleRow = sheet.createRow(0);
            String[] headers = {"使用日期", "车牌号", "规格", "使用部门", "使用时段", "使用内容", "责任人", "累计时长", "开始照片", "结束照片", "结算时段", "结算累计时长"};
            for (int i = 0; i < 12; i++) {
                Cell cell = titleRow.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            float[] rowHeights = {56.75f, 56.2f, 75.0f, 56.2f};

            for (int i = 0; i < exportRows.size(); i++) {
                ExportRow er = exportRows.get(i);
                int rowIdx = i + 1;
                Row row = sheet.createRow(rowIdx);
                row.setHeightInPoints(rowHeights[i % 4]);

                Cell a = row.createCell(0);
                a.setCellValue(er.useDate != null ? er.useDate.format(DateTimeFormatter.ofPattern("yyyy-MM-dd")) : "");
                a.setCellStyle(aStyle);

                Cell b = row.createCell(1);
                b.setCellValue(er.plateNo != null ? er.plateNo : "");
                b.setCellStyle(bStyle);

                Cell c = row.createCell(2);
                c.setCellValue(er.spec != null ? er.spec : "");
                c.setCellStyle(cStyle);

                Cell d = row.createCell(3);
                String workshop = er.sessionWorkshop != null ? er.sessionWorkshop : er.recordWorkshop;
                d.setCellValue(workshop != null ? workshop : "");
                d.setCellStyle(dStyle);

                Cell e = row.createCell(4);
                String periodStr = "";
                if (er.startTime != null) {
                    periodStr = er.startTime.format(DateTimeFormatter.ofPattern("HH:mm"));
                }
                if (er.endTime != null) {
                    periodStr += " ~ " + er.endTime.format(DateTimeFormatter.ofPattern("HH:mm"));
                }
                e.setCellValue(periodStr);
                e.setCellStyle(eStyle);

                Cell f = row.createCell(5);
                f.setCellValue(er.content != null ? er.content : "");
                f.setCellStyle(fStyle);

                Cell g = row.createCell(6);
                g.setCellValue(er.operator != null ? er.operator : "");
                g.setCellStyle(gStyle);

                Cell h = row.createCell(7);
                if (er.durationHours != null) {
                    h.setCellValue(er.durationHours.setScale(1, RoundingMode.HALF_UP).toString() + "h");
                } else {
                    h.setCellValue("");
                }
                h.setCellStyle(hStyle);

                Cell iCell = row.createCell(8);
                iCell.setCellStyle(iStyle);
                if (er.startPhotoUrl != null && !er.startPhotoUrl.isEmpty()) {
                    try {
                        insertImage(sheet, er.startPhotoUrl, rowIdx, 8);
                    } catch (Exception ignored) { }
                }

                Cell jCell = row.createCell(9);
                jCell.setCellStyle(jStyle);
                if (er.endPhotoUrl != null && !er.endPhotoUrl.isEmpty()) {
                    try {
                        insertImage(sheet, er.endPhotoUrl, rowIdx, 9);
                    } catch (Exception ignored) { }
                }

                Cell k = row.createCell(10);
                if (er.settlementPeriod != null) {
                    StringBuilder sb = new StringBuilder();
                    if (er.settlementPeriod.getStartTime() != null) {
                        sb.append(er.settlementPeriod.getStartTime().format(DateTimeFormatter.ofPattern("HH:mm")));
                    }
                    if (er.settlementPeriod.getEndTime() != null) {
                        sb.append(" ~ ").append(er.settlementPeriod.getEndTime().format(DateTimeFormatter.ofPattern("HH:mm")));
                    }
                    k.setCellValue(sb.toString());
                } else {
                    k.setCellValue("");
                }
                k.setCellStyle(kStyle);

                Cell l = row.createCell(11);
                if (er.settlementPeriod != null && er.settlementPeriod.getTotalDurationHours() != null) {
                    l.setCellValue(er.settlementPeriod.getTotalDurationHours().setScale(2, RoundingMode.HALF_UP).toString() + "h");
                } else {
                    l.setCellValue("");
                }
                l.setCellStyle(lStyle);
            }

            mergeByRecordId(sheet, exportRows);
            mergeBySettlementPeriod(sheet, exportRows);

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        }
    }

    // ========================================================================
    //  辅助方法
    // ========================================================================

    /** 创建带边框、居中、自动换行的数据单元格样式 */
    private CellStyle createDataStyle(Workbook wb, Font font) {
        CellStyle style = wb.createCellStyle();
        style.setFont(font);
        style.setAlignment(HorizontalAlignment.CENTER);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        style.setWrapText(true);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        return style;
    }

    /** 从分组树中递归收集所有记录的 FlatRecord */
    private void collectRecords(List<CraneUsageDTO.GroupNode> nodes, List<FlatRecord> result) {
        if (nodes == null) return;
        for (CraneUsageDTO.GroupNode node : nodes) {
            if ("plate".equals(node.getLevel()) && node.getRecords() != null) {
                for (CraneUsageDTO.RecordDTO rec : node.getRecords()) {
                    result.add(new FlatRecord(rec));
                }
            } else if (node.getChildren() != null) {
                collectRecords(node.getChildren(), result);
            }
        }
    }

    /** 在某个 record 的结算时段列表中，找到指定 session 所属的结算时段 */
    private CraneUsageDTO.SettlementPeriodDTO findPeriodForSession(
            List<CraneUsageDTO.SettlementPeriodDTO> periods,
            CraneUsageDTO.SessionDTO session) {
        if (periods == null || session == null || session.getId() == null) {
            return null;
        }
        for (CraneUsageDTO.SettlementPeriodDTO period : periods) {
            if (period.getIncludedSessions() != null) {
                for (CraneUsageDTO.SessionDTO s : period.getIncludedSessions()) {
                    if (s.getId() != null && s.getId().equals(session.getId())) {
                        return period;
                    }
                }
            }
        }
        return null;
    }

    /** 合并通用信息列(A,B,C) — 相同 recordId 的连续行 */
    private void mergeByRecordId(Sheet sheet, List<ExportRow> rows) {
        int rowCount = rows.size();
        int start = 0;
        for (int i = 0; i < rowCount; i++) {
            if (!Objects.equals(rows.get(i).recordId, rows.get(start).recordId)) {
                if (i - start > 1) {
                    int firstRow = start + 1;
                    int lastRow = i;
                    sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 0, 0));
                    sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 1, 1));
                    sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 2, 2));
                }
                start = i;
            }
        }
        if (rowCount - start > 1) {
            int firstRow = start + 1;
            int lastRow = rowCount;
            sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 0, 0));
            sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 1, 1));
            sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 2, 2));
        }
    }

    /** 合并结算时段列(K,L) — 相同结算时段(或同无结算时段)的连续行 */
    private void mergeBySettlementPeriod(Sheet sheet, List<ExportRow> rows) {
        int rowCount = rows.size();
        int start = 0;
        for (int i = 0; i < rowCount; i++) {
            if (!isSameSettlementPeriod(rows.get(i), rows.get(start))) {
                if (i - start > 1) {
                    int firstRow = start + 1;
                    int lastRow = i;
                    sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 10, 10));
                    sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 11, 11));
                }
                start = i;
            }
        }
        if (rowCount - start > 1) {
            int firstRow = start + 1;
            int lastRow = rowCount;
            sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 10, 10));
            sheet.addMergedRegion(new CellRangeAddress(firstRow, lastRow, 11, 11));
        }
    }

    /** 判断两行是否属于同一个结算时段 */
    private boolean isSameSettlementPeriod(ExportRow a, ExportRow b) {
        if (a.settlementPeriod == null && b.settlementPeriod == null) return true;
        if (a.settlementPeriod == null || b.settlementPeriod == null) return false;
        return Objects.equals(a.settlementPeriod.getId(), b.settlementPeriod.getId());
    }

    /** 插入图片到指定单元格（contain 模式：等比例、居中、完整显示、允许留白，保留原图清晰度） */
    private void insertImage(Sheet sheet, String imageUrl, int rowIdx, int colIdx) {
        try {
            String resolvedUrl = imageUrl;
            if (!imageUrl.startsWith("http")) {
                resolvedUrl = "http://localhost:8080" + imageUrl;
            }

            // 1. 下载原图字节数组并解析尺寸
            byte[] imageBytes = readImageBytes(resolvedUrl);
            if (imageBytes == null || imageBytes.length == 0) {
                return;
            }

            BufferedImage img = ImageIO.read(new ByteArrayInputStream(imageBytes));
            if (img == null) {
                return;
            }
            int imgW = img.getWidth();
            int imgH = img.getHeight();
            if (imgW <= 0 || imgH <= 0) {
                return;
            }

            // 2. 判断图片格式
            int pictureType = resolvePictureType(resolvedUrl, imageBytes);

            // 3. 原图直接加入 workbook，避免预缩放损失清晰度
            int pictureIdx = sheet.getWorkbook().addPicture(imageBytes, pictureType);

            // 4. 计算单元格尺寸与 contain 缩放后的显示尺寸（EMU）
            Row row = sheet.getRow(rowIdx);
            if (row == null) {
                return;
            }
            // Excel 列宽像素 = 字符数 * 7 + 5（默认字体边距），必须包含 5px 边距才能与 Excel 实际渲染一致
            double cellWidthPx = sheet.getColumnWidth(colIdx) / 256.0 * 7.0 + 5.0;
            double cellWEmu = cellWidthPx * 9525.0;
            double cellHEmu = row.getHeightInPoints() * 12700;

            double imgWEmu = imgW * 9525.0;
            double imgHEmu = imgH * 9525.0;
            double scale = Math.min(cellWEmu / imgWEmu, cellHEmu / imgHEmu);
            double scaledW = imgWEmu * scale;
            double scaledH = imgHEmu * scale;

            // 5. 居中偏移（允许留白）
            double dx1 = (cellWEmu - scaledW) / 2.0;
            double dy1 = (cellHEmu - scaledH) / 2.0;

            // 6. ClientAnchor 限制在同一单元格内，按 contain 尺寸显示
            CreationHelper helper = sheet.getWorkbook().getCreationHelper();
            Drawing<?> drawing = sheet.createDrawingPatriarch();
            ClientAnchor anchor = helper.createClientAnchor();
            // 使用 MOVE_AND_RESIZE，图片大小与位置随单元格联动，Excel 渲染时保持居中
            anchor.setAnchorType(ClientAnchor.AnchorType.MOVE_AND_RESIZE);
            anchor.setCol1(colIdx);
            anchor.setRow1(rowIdx);
            anchor.setDx1((int) Math.round(dx1));
            anchor.setDy1((int) Math.round(dy1));
            anchor.setCol2(colIdx);
            anchor.setRow2(rowIdx);
            anchor.setDx2((int) Math.round(dx1 + scaledW));
            anchor.setDy2((int) Math.round(dy1 + scaledH));

            drawing.createPicture(anchor, pictureIdx);
        } catch (Exception e) {
            // 图片加载或处理失败则跳过
        }
    }

    /** 从 URL 读取图片原始字节，支持 HTTP 超时与响应码校验 */
    private byte[] readImageBytes(String url) throws Exception {
        URL imageUrl = new URL(url);
        URLConnection conn = imageUrl.openConnection();
        if (conn instanceof HttpURLConnection) {
            HttpURLConnection httpConn = (HttpURLConnection) conn;
            httpConn.setConnectTimeout(10000);
            httpConn.setReadTimeout(30000);
            httpConn.setRequestMethod("GET");
            httpConn.setDoInput(true);
            httpConn.connect();
            int responseCode = httpConn.getResponseCode();
            if (responseCode != HttpURLConnection.HTTP_OK) {
                httpConn.disconnect();
                throw new RuntimeException("Failed to fetch image, HTTP status: " + responseCode);
            }
        }
        try (InputStream is = conn.getInputStream();
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int len;
            while ((len = is.read(buffer)) != -1) {
                bos.write(buffer, 0, len);
            }
            return bos.toByteArray();
        }
    }

    /** 根据 URL 后缀或图片字节判断 POI 图片类型 */
    private int resolvePictureType(String url, byte[] bytes) {
        try {
            String path = new URL(url).getPath().toLowerCase();
            if (path.endsWith(".png")) {
                return Workbook.PICTURE_TYPE_PNG;
            }
            if (path.endsWith(".jpg") || path.endsWith(".jpeg")) {
                return Workbook.PICTURE_TYPE_JPEG;
            }
        } catch (Exception ignored) {
            // URL 解析失败时继续按图片头判断
        }
        if (isPng(bytes)) {
            return Workbook.PICTURE_TYPE_PNG;
        }
        if (isJpeg(bytes)) {
            return Workbook.PICTURE_TYPE_JPEG;
        }
        return Workbook.PICTURE_TYPE_JPEG;
    }

    private boolean isPng(byte[] bytes) {
        return bytes.length >= 8
                && (bytes[0] & 0xFF) == 0x89
                && (bytes[1] & 0xFF) == 0x50
                && (bytes[2] & 0xFF) == 0x4E
                && (bytes[3] & 0xFF) == 0x47;
    }

    private boolean isJpeg(byte[] bytes) {
        return bytes.length >= 2
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8;
    }

    // ========================================================================
    //  内部数据类
    // ========================================================================

    /** 扁平化的记录（仅保存 record 引用） */
    private static class FlatRecord {
        final CraneUsageDTO.RecordDTO record;
        FlatRecord(CraneUsageDTO.RecordDTO record) {
            this.record = record;
        }
    }

    /** 导出行数据（一行 = 一个 session 展开） */
    private static class ExportRow {
        final Long recordId;
        final LocalDate useDate;
        final String plateNo;
        final String spec;
        final String recordWorkshop;
        final String sessionWorkshop;
        final String operator;
        final String content;
        final LocalTime startTime;
        final LocalTime endTime;
        final BigDecimal durationHours;
        final String startPhotoUrl;
        final String endPhotoUrl;
        final CraneUsageDTO.SettlementPeriodDTO settlementPeriod;

        ExportRow(CraneUsageDTO.RecordDTO record, CraneUsageDTO.SessionDTO session,
                  CraneUsageDTO.SettlementPeriodDTO settlementPeriod) {
            this.recordId = record.getId();
            this.useDate = record.getUseDate();
            this.plateNo = record.getPlateNo();
            this.spec = record.getSpec();
            this.recordWorkshop = record.getWorkshop();
            this.sessionWorkshop = session.getWorkshop();
            this.operator = session.getOperator();
            this.content = session.getContent();
            this.startTime = session.getStartTime();
            this.endTime = session.getEndTime();
            this.durationHours = session.getDurationHours();
            this.startPhotoUrl = session.getStartPhotoUrl();
            this.endPhotoUrl = session.getEndPhotoUrl();
            this.settlementPeriod = settlementPeriod;
        }
    }
}
