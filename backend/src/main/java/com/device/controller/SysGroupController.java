package com.device.controller;

import com.device.common.Result;
import com.device.common.UserContextFilter;
import com.device.dto.GroupDTO;
import com.device.dto.GroupSaveRequest;
import com.device.dto.PermissionUpdateRequest;
import com.device.security.PermissionCatalog;
import com.device.service.OperationLogService;
import com.device.service.SysGroupService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 账号分组管理与分组权限分配，同时提供权限目录树 */
@Tag(name = "账号分组与权限")
@RestController
@RequestMapping("/system")
@RequiredArgsConstructor
public class SysGroupController {

    private final SysGroupService groupService;
    private final OperationLogService operationLogService;

    @GetMapping("/groups")
    public Result<List<GroupDTO>> list() {
        return Result.ok(groupService.list());
    }

    @PostMapping("/groups")
    public Result<GroupDTO> create(@RequestBody GroupSaveRequest req) {
        GroupDTO dto = groupService.create(req);
        log("CREATE", dto.getId(), dto.getGroupName(), "新增账号分组: " + dto.getGroupName());
        return Result.ok(dto);
    }

    @PutMapping("/groups/{id}")
    public Result<GroupDTO> update(@PathVariable Long id, @RequestBody GroupSaveRequest req) {
        GroupDTO dto = groupService.update(id, req);
        log("UPDATE", id, dto.getGroupName(), "修改账号分组: " + dto.getGroupName());
        return Result.ok(dto);
    }

    @DeleteMapping("/groups/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        groupService.delete(id);
        log("DELETE", id, null, "删除账号分组 ID=" + id);
        return Result.ok();
    }

    @GetMapping("/groups/{id}/permissions")
    public Result<Map<String, Object>> getPermissions(@PathVariable Long id) {
        return Result.ok(groupService.getPermissions(id));
    }

    @PutMapping("/groups/{id}/permissions")
    public Result<Void> updatePermissions(@PathVariable Long id, @RequestBody(required = false) PermissionUpdateRequest req) {
        groupService.updatePermissions(id, req);
        int count = req == null || req.getPermissions() == null ? 0 : req.getPermissions().size();
        log("ASSIGN", id, null, "调整分组权限 ID=" + id + "，共 " + count + " 项");
        return Result.ok();
    }

    /** 权限目录树：分组 -> 模块 -> 功能（供权限配置页勾选） */
    @GetMapping("/permissions/catalog")
    public Result<Map<String, Object>> catalog() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("groups", PermissionCatalog.toCatalogTree());
        data.put("totalPermissions", PermissionCatalog.allCodes().size());
        return Result.ok(data);
    }

    private void log(String operationType, Long targetId, String targetName, String details) {
        operationLogService.log(UserContextFilter.getCurrentUsername(), operationType, "account_group", targetId, targetName, details);
    }
}
