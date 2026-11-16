package com.device.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.Result;
import com.device.entity.OperationLog;
import com.device.service.OperationLogService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@Tag(name = "操作日志")
@RestController
@RequestMapping("/operation-logs")
@RequiredArgsConstructor
public class OperationLogController {

    private final OperationLogService operationLogService;

    @GetMapping
    public Result<Page<OperationLog>> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String username,
            @RequestParam(required = false) String targetType) {
        return Result.ok(operationLogService.list(page, pageSize, username, targetType));
    }

    @PostMapping
    public Result<Void> log(@RequestBody Map<String, Object> body) {
        String username = (String) body.get("username");
        String operationType = (String) body.get("operationType");
        String targetType = (String) body.get("targetType");
        Long targetId = body.get("targetId") != null ? ((Number) body.get("targetId")).longValue() : null;
        String targetName = (String) body.get("targetName");
        String details = (String) body.get("details");
        operationLogService.log(username, operationType, targetType, targetId, targetName, details);
        return Result.ok();
    }
}
