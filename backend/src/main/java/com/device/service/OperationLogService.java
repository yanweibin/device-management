package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.entity.OperationLog;
import com.device.mapper.OperationLogMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class OperationLogService {

    private final OperationLogMapper operationLogMapper;

    public void log(String username, String operationType, String targetType, Long targetId, String targetName, String details) {
        OperationLog ol = new OperationLog();
        ol.setUsername(username != null ? username : "未知");
        ol.setOperationType(operationType);
        ol.setTargetType(targetType);
        ol.setTargetId(targetId);
        ol.setTargetName(targetName != null ? targetName : "");
        ol.setDetails(details != null ? details : "");
        operationLogMapper.insert(ol);
    }

    public Page<OperationLog> list(int page, int pageSize, String username, String targetType) {
        LambdaQueryWrapper<OperationLog> wrapper = new LambdaQueryWrapper<>();
        if (username != null && !username.isBlank()) {
            wrapper.eq(OperationLog::getUsername, username);
        }
        if (targetType != null && !targetType.isBlank()) {
            wrapper.eq(OperationLog::getTargetType, targetType);
        }
        wrapper.orderByDesc(OperationLog::getCreatedAt);
        return operationLogMapper.selectPage(new Page<>(page, pageSize), wrapper);
    }
}
