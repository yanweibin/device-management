package com.device.controller;

import com.device.common.Result;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 吊车使用记录 - 照片水印时间提取
 * <p>
 * 从上传的照片中 OCR 识别时间水印，用于自动填充使用时段的开始/结束时间。
 * 默认调用系统 Tesseract OCR 引擎；若未安装则返回明确错误提示。
 */
@Slf4j
@RestController
@RequestMapping("/crane-usage")
public class CraneUsageTimeExtractController {

    @Value("${file.upload-dir}")
    private String uploadDir;

    @Value("${ocr.paddle-url:http://127.0.0.1:5000/ocr/extract-time}")
    private String paddleOcrUrl;

    /** 时间水印常见格式: HH:mm / HH:mm:ss (允许 OCR 误识的空格、点等) */
    private static final Pattern TIME_PATTERN = Pattern.compile(
            "(\\d{1,2})\\s*[\\.:]\\s*(\\d{2})\\s*[\\.:]\\s*(\\d{2})?|(\\d{1,2})\\s*[\\.:]\\s*(\\d{2})"
    );

    /**
     * 从照片 URL 中提取时间水印
     *
     * @param body { "photoUrl": "/api/files/2026/07/14/xxx.png" }
     * @return { "time": "12:13" }
     */
    @PostMapping("/extract-time")
    public Result<Map<String, String>> extractTime(@RequestBody Map<String, String> body) {
        String photoUrl = body.get("photoUrl");
        if (photoUrl == null || photoUrl.isBlank()) {
            return Result.fail(400, "缺少 photoUrl 参数");
        }

        // 解析本地文件路径: /api/files/yyyy/MM/dd/uuid.ext → uploadDir/yyyy/MM/dd/uuid.ext
        String relativePath = photoUrl;
        if (relativePath.startsWith("/api/files/")) {
            relativePath = relativePath.substring("/api/files/".length());
        }
        // 去掉可能的开头的 /
        if (relativePath.startsWith("/") || relativePath.startsWith("\\")) {
            relativePath = relativePath.substring(1);
        }

        Path filePath = Paths.get(uploadDir, relativePath);
        File imageFile = filePath.toFile();

        if (!imageFile.exists()) {
            log.warn("照片文件不存在: {}", filePath);
            return Result.fail(404, "照片文件不存在，请确认已上传");
        }

        // 验证是否为有效图片
        try {
            BufferedImage image = ImageIO.read(imageFile);
            if (image == null) {
                return Result.fail(400, "无法读取照片，文件可能已损坏或不是图片格式");
            }
        } catch (Exception e) {
            log.warn("读取照片失败: {}", e.getMessage());
            return Result.fail(400, "无法读取照片: " + e.getMessage());
        }

        // OCR 识别
        String ocrText;
        try {
            ocrText = doOcr(imageFile);
        } catch (Exception e) {
            log.error("OCR 识别失败", e);
            return Result.fail(500, "OCR 识别失败: " + e.getMessage());
        }

        if (ocrText == null || ocrText.isBlank()) {
            return Result.fail(500, "未识别到任何文字，请确认照片含有清晰的时间水印");
        }

        // PaddleOCR 可能直接返回 "TIME: 15:30" 格式
        String bestTime;
        if (ocrText.startsWith("TIME: ")) {
            bestTime = ocrText.substring("TIME: ".length()).trim();
        } else {
            // 正则提取时间
            bestTime = extractTimeFromText(ocrText);
        }

        if (bestTime == null) {
            log.warn("OCR 文本中未找到有效时间: {}", ocrText);
            return Result.fail(500, "照片中未识别到时间水印，请手动填写时间");
        }

        log.info("时间提取成功: {} → {}", photoUrl, bestTime);
        return Result.ok(Map.of("time", bestTime));
    }

    /**
     * 从 OCR 文本中用正则提取时间
     */
    private String extractTimeFromText(String text) {
        Matcher matcher = TIME_PATTERN.matcher(text);
        while (matcher.find()) {
            String hour, min;
            if (matcher.group(1) != null) {
                hour = matcher.group(1);
                min = matcher.group(2);
            } else {
                hour = matcher.group(4);
                min = matcher.group(5);
            }
            if (hour == null || min == null) continue;
            try {
                int h = Integer.parseInt(hour.trim());
                int m = Integer.parseInt(min.trim());
                if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
                    return String.format("%d:%02d", h, m);
                }
            } catch (NumberFormatException ignored) {}
        }
        return null;
    }

    /**
     * 调用系统 Tesseract OCR 引擎识别图片文字
     */
    private String doOcr(File imageFile) throws Exception {
        // 方案1: PaddleOCR（推荐）
        try { return doOcrWithPaddle(imageFile); }
        catch (Exception e) { log.info("PaddleOCR 不可用: {}", e.getMessage()); }
        // 方案2: Tesseract
        try { return doOcrWithSystemTesseract(imageFile); }
        catch (Exception e) { log.info("Tesseract 不可用: {}", e.getMessage()); }
        throw new RuntimeException("OCR 引擎不可用");
    }

    /**
     * 通过 PaddleOCR HTTP 服务识别
     */
    private String doOcrWithPaddle(File imageFile) throws Exception {
        String photoUrl = "/api/files/" + Paths.get(uploadDir).relativize(imageFile.toPath()).toString().replace('\\', '/');

        // 构建请求
        ObjectMapper objectMapper = new ObjectMapper();
        Map<String, String> requestBody = Map.of(
                "photoUrl", photoUrl,
                "uploadDir", uploadDir
        );
        String json = objectMapper.writeValueAsString(requestBody);

        java.net.http.HttpClient client = java.net.http.HttpClient.newHttpClient();
        java.net.http.HttpRequest request = java.net.http.HttpRequest.newBuilder()
                .uri(java.net.URI.create(paddleOcrUrl))
                .header("Content-Type", "application/json")
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString(json))
                .build();

        java.net.http.HttpResponse<String> response = client.send(
                request, java.net.http.HttpResponse.BodyHandlers.ofString());

        if (response.statusCode() == 200) {
            @SuppressWarnings("unchecked")
            Map<String, Object> result = objectMapper.readValue(response.body(), Map.class);
            Object timeObj = result.get("time");
            if (timeObj != null) {
                log.info("PaddleOCR 识别成功: {}", timeObj);
                // 返回的 time 直接就是 HH:mm 格式，包一层让正则能匹配
                return "TIME: " + timeObj.toString();
            }
            Object rawText = result.get("rawText");
            if (rawText != null) {
                return rawText.toString();
            }
        }

        ObjectMapper respMapper = new ObjectMapper();
        @SuppressWarnings("unchecked")
        Map<String, Object> errorResult = respMapper.readValue(response.body(), Map.class);
        throw new RuntimeException("PaddleOCR 错误: " + errorResult.getOrDefault("error", "unknown"));
    }

    /** Tesseract 常见安装路径（按优先级排序） */
    private static final String[] TESSERACT_PATHS = {
            "tesseract",                                                           // PATH 中
            "D:\\Program Files\\Tesseract-OCR\\tesseract.exe",                     // 自定义 D 盘
            "C:\\Program Files\\Tesseract-OCR\\tesseract.exe",                     // 默认 C 盘
            "C:\\Program Files (x86)\\Tesseract-OCR\\tesseract.exe",               // 32-bit
    };

    /**
     * 图像预处理：裁剪底部 + 灰度化 + 反色 + 二值化
     * <p>
     * 水印时间通常位于图片底部，且多为白字深色背景。预处理能大幅提升 OCR 识别率。
     */
    private BufferedImage preprocessForOcr(BufferedImage original) {
        int width = original.getWidth();
        int height = original.getHeight();
        // 裁剪底部 50% 区域（水印通常在底部）
        int cropTop = (int) (height * 0.50);
        BufferedImage cropped = original.getSubimage(0, cropTop, width, height - cropTop);

        // 转灰度 + 反色（白字变黑字，更适合 Tesseract）
        int w = cropped.getWidth();
        int h = cropped.getHeight();
        BufferedImage processed = new BufferedImage(w, h, BufferedImage.TYPE_BYTE_GRAY);
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int rgb = cropped.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int gray = (r + g + b) / 3;
                // 自适应阈值：亮于阈值视为文字（白），否则视为背景
                int thresh = 180;
                int v = gray > thresh ? 0 : 255; // 反色：白字→黑字
                int pixel = (v << 16) | (v << 8) | v;
                processed.setRGB(x, y, pixel);
            }
        }
        return processed;
    }

    /**
     * 调用系统安装的 Tesseract 命令行
     * <p>
     * 多种策略组合：多语言 + 多 PSM 模式
     */
    private String doOcrWithSystemTesseract(File imageFile) throws Exception {
        // 先预处理：裁剪底部 + 灰度反色，提高水印时间识别率
        BufferedImage processed = null;
        try {
            BufferedImage original = ImageIO.read(imageFile);
            processed = preprocessForOcr(original);
        } catch (Exception e) {
            log.warn("图像预处理失败，使用原图: {}", e.getMessage());
        }

        Path outputPath = Files.createTempFile("ocr_", "");
        String outputBase = outputPath.toString();

        // 准备 Tesseract 输入文件：优先用预处理后的图
        File tesseractInput;
        if (processed != null) {
            tesseractInput = new File(outputBase + "_pre.png");
            ImageIO.write(processed, "png", tesseractInput);
        } else {
            tesseractInput = imageFile;
        }

        String lastError = "";
        // 多种策略组合：尝试 (语言, PSM) 不同组合
        String[][] strategies = {
                {"eng", "6"},   // 默认
                {"eng", "7"},   // 单行模式
                {"eng", "11"},  // 稀疏文本
                {"eng", "12"},  // 稀疏文本+OSD
                {"chi_sim+eng", "6"},
                {"chi_sim+eng", "7"},
                {"chi_sim+eng", "11"},
        };
        for (String tesseractPath : TESSERACT_PATHS) {
            for (String[] strategy : strategies) {
                try {
                    ProcessBuilder pb = new ProcessBuilder(
                            tesseractPath,
                            tesseractInput.getAbsolutePath(),
                            outputBase,
                            "-l", strategy[0],
                            "--psm", strategy[1]
                    );
                    pb.redirectErrorStream(true);
                    Process process = pb.start();

                    StringBuilder sb = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(process.getInputStream()))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            sb.append(line).append("\n");
                        }
                    }

                    int exitCode = process.waitFor();
                    if (exitCode != 0) {
                        lastError = "Tesseract(" + tesseractPath + " lang=" + strategy[0] + " psm=" + strategy[1] + ") 退出码: " + exitCode;
                        continue;
                    }

                    File outputFile = new File(outputBase + ".txt");
                    if (!outputFile.exists()) {
                        lastError = "Tesseract 未生成输出文件";
                        continue;
                    }

                    String ocrResult = Files.readString(outputFile.toPath()).trim();
                    log.debug("Tesseract 策略 {}|{} 输出: {}", strategy[0], strategy[1], ocrResult);
                    // 一旦成功就返回（多个 PSM 中选第一个能跑出文字的）
                    if (!ocrResult.isBlank()) {
                        log.info("Tesseract OCR 成功: path={} lang={} psm={}", tesseractPath, strategy[0], strategy[1]);
                        return ocrResult;
                    }
                } catch (Exception e) {
                    lastError = tesseractPath + "/" + strategy[0] + ": " + e.getMessage();
                } finally {
                    try {
                        Files.deleteIfExists(Paths.get(outputBase + ".txt"));
                    } catch (Exception ignored) {}
                }
            }
        }

        try { Files.deleteIfExists(outputPath); } catch (Exception ignored) {}
        if (processed != null) {
            try { Files.deleteIfExists(Paths.get(outputBase + "_pre.png")); } catch (Exception ignored) {}
        }
        throw new RuntimeException("所有 Tesseract 路径均失败。最后一个错误: " + lastError);
    }

}
