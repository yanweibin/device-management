package com.device.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.file.*;
import java.util.concurrent.TimeUnit;

/**
 * 使用 LibreOffice headless 将 Office 文件转为 HTML
 * 转换质量远优于 Apache POI，接近原生 Office/WPS 渲染效果
 */
@Slf4j
@Service
public class LibreOfficeConverterService {

    /** LibreOffice 可执行文件路径 */
    private static final String SOFFICE = "C:/Program Files/LibreOffice/program/soffice.exe";

    /** 是否已预热（首次调用后设为 true） */
    private volatile boolean warmedUp = false;

    /**
     * 将 Office 文件转为 HTML
     * @param filePath 源文件路径
     * @param outputDir 输出目录
     * @return 生成的 HTML 文件路径，失败返回 null
     */
    public Path convertToHtml(Path filePath, Path outputDir) throws IOException, InterruptedException {
        Files.createDirectories(outputDir);

        ProcessBuilder pb = new ProcessBuilder(
                SOFFICE,
                "--headless",
                "--norestore",
                "--nologo",
                "--convert-to", "html:HTML:EmbedImages",
                "--outdir", outputDir.toAbsolutePath().toString(),
                filePath.toAbsolutePath().toString()
        );

        // 设置用户安装目录，避免首次启动慢
        Path profileDir = Paths.get(System.getProperty("user.home"), ".libreoffice-profile");
        Files.createDirectories(profileDir);
        pb.environment().put("HOME", System.getProperty("user.home"));

        long start = System.currentTimeMillis();
        Process process = pb.start();

        // 读取 stderr 以便调试
        StringBuilder errOutput = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getErrorStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                errOutput.append(line).append("\n");
            }
        }

        boolean finished = process.waitFor(warmedUp ? 30 : 90, TimeUnit.SECONDS);
        long elapsed = System.currentTimeMillis() - start;

        if (!finished) {
            process.destroyForcibly();
            log.error("LibreOffice 转换超时 ({}ms): {}", elapsed, filePath);
            return null;
        }

        int exitCode = process.exitValue();
        if (exitCode != 0) {
            log.error("LibreOffice 转换失败 (exit={}): {}\nstderr: {}", exitCode, filePath, errOutput);
            return null;
        }

        if (!warmedUp) {
            warmedUp = true;
            log.info("LibreOffice 预热完成 ({}ms)", elapsed);
        }

        // 找到生成的 HTML 文件
        String baseName = filePath.getFileName().toString();
        int dotIdx = baseName.lastIndexOf('.');
        String htmlName = (dotIdx > 0 ? baseName.substring(0, dotIdx) : baseName) + ".html";

        Path htmlPath = outputDir.resolve(htmlName);
        if (Files.exists(htmlPath)) {
            log.debug("LibreOffice 转换完成: {} -> {} ({}ms)", filePath.getFileName(), htmlName, elapsed);
            return htmlPath;
        }

        log.warn("LibreOffice 转换后找不到输出文件: {} in {}", htmlName, outputDir);
        return null;
    }

    /**
     * 检查 LibreOffice 是否可用
     */
    public boolean isAvailable() {
        return Files.exists(Paths.get(SOFFICE));
    }
}
