package com.device.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.File;

/**
 * 静态资源映射配置
 * 将本地 uploads/ 目录映射为 /api/files/** 可访问的 URL
 */
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    @Value("${file.upload-dir:uploads}")
    private String uploadDir;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // 确保目录存在
        File dir = new File(uploadDir);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }

        // /api/files/** → 本地 uploads/ 目录
        // Windows 路径反斜杠转正斜杠，确保 file: 协议 URL 正确解析
        String absPath = dir.getAbsolutePath().replace("\\", "/");
        String location = "file:///" + absPath + "/";
        registry.addResourceHandler("/files/**")
                .addResourceLocations(location);
    }
}
