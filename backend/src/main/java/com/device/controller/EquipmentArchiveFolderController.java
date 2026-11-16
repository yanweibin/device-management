package com.device.controller;

import com.device.common.Result;
import com.device.entity.EquipmentArchiveFolder;
import com.device.service.EquipmentArchiveFolderService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/archive-folder")
@RequiredArgsConstructor
public class EquipmentArchiveFolderController {

    private final EquipmentArchiveFolderService folderService;

    /** 获取所有文件夹 */
    @GetMapping
    public Result<List<EquipmentArchiveFolder>> list() {
        return Result.ok(folderService.listAll());
    }

    /** 创建文件夹 */
    @PostMapping
    public Result<EquipmentArchiveFolder> create(@RequestBody Map<String, Object> body) {
        String name = (String) body.get("name");
        Long parentId = body.get("parentId") != null ? ((Number) body.get("parentId")).longValue() : null;
        return Result.ok(folderService.create(name, parentId));
    }

    /** 重命名文件夹 */
    @PutMapping("/{id}")
    public Result<Void> rename(@PathVariable Long id, @RequestBody Map<String, String> body) {
        folderService.rename(id, body.get("name"));
        return Result.ok();
    }

    /** 删除文件夹 */
    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        folderService.delete(id);
        return Result.ok();
    }
}
