package com.device.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.device.common.Result;
import com.device.common.UserContextFilter;
import com.device.dto.AccountDTO;
import com.device.dto.AccountSaveRequest;
import com.device.dto.PasswordUpdateRequest;
import com.device.dto.PermissionUpdateRequest;
import com.device.security.AuthUser;
import com.device.service.OperationLogService;
import com.device.service.SysAccountService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** 账号管理：账号维护、启禁用、重置密码、分配所属分组与账号独立权限 */
@Tag(name = "账号管理")
@RestController
@RequestMapping("/system/accounts")
@RequiredArgsConstructor
public class SysAccountController {

    private final SysAccountService accountService;
    private final OperationLogService operationLogService;

    @GetMapping
    public Result<IPage<AccountDTO>> page(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int pageSize,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long groupId,
            @RequestParam(required = false) Integer status) {
        return Result.ok(accountService.page(page, pageSize, keyword, groupId, status));
    }

    @PostMapping
    public Result<AccountDTO> create(@RequestBody AccountSaveRequest req) {
        AccountDTO dto = accountService.create(req);
        log("CREATE", dto.getId(), dto.getUsername(), "新增账号: " + dto.getUsername() + " (" + dto.getDisplayName() + ")");
        return Result.ok(dto);
    }

    @PutMapping("/{id}")
    public Result<AccountDTO> update(@PathVariable Long id, @RequestBody AccountSaveRequest req) {
        AccountDTO dto = accountService.update(id, req, currentUserId());
        log("UPDATE", id, dto.getUsername(), "修改账号: " + dto.getUsername());
        return Result.ok(dto);
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        accountService.delete(id, currentUserId());
        log("DELETE", id, null, "删除账号 ID=" + id);
        return Result.ok();
    }

    @PutMapping("/{id}/status")
    public Result<Void> updateStatus(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Integer status = body != null && body.get("status") != null
                ? ((Number) body.get("status")).intValue() : null;
        accountService.updateStatus(id, status, currentUserId());
        log("UPDATE", id, null, (status != null && status == 0 ? "禁用" : "启用") + "账号 ID=" + id);
        return Result.ok();
    }

    @PutMapping("/{id}/password")
    public Result<Void> resetPassword(@PathVariable Long id, @RequestBody(required = false) PasswordUpdateRequest req) {
        accountService.resetPassword(id, req == null ? null : req.getNewPassword());
        log("RESET_PASSWORD", id, null, "重置账号密码 ID=" + id);
        return Result.ok();
    }

    @GetMapping("/{id}/permissions")
    public Result<Map<String, Object>> getPermissions(@PathVariable Long id) {
        return Result.ok(accountService.getPermissions(id));
    }

    @PutMapping("/{id}/permissions")
    public Result<Void> updatePermissions(@PathVariable Long id, @RequestBody(required = false) PermissionUpdateRequest req) {
        accountService.updatePermissions(id, req);
        log("ASSIGN", id, null, "调整账号独立权限 ID=" + id);
        return Result.ok();
    }

    private Long currentUserId() {
        AuthUser user = UserContextFilter.getCurrentUser();
        return user != null ? user.getId() : null;
    }

    private void log(String operationType, Long targetId, String targetName, String details) {
        operationLogService.log(UserContextFilter.getCurrentUsername(), operationType, "account", targetId, targetName, details);
    }
}
