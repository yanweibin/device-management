package com.device.controller;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.common.Result;
import com.device.entity.Workshop;
import com.device.mapper.WorkshopMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/workshop")
@RequiredArgsConstructor
public class WorkshopController {

    private final WorkshopMapper workshopMapper;

    /** 查询车间列表（缓存，写操作时失效） */
    @GetMapping("/list")
    @Cacheable(value = "workshops")
    public Result<List<Workshop>> list() {
        return Result.ok(workshopMapper.selectList(null));
    }

    /** 新增车间 — 使 workshops 缓存失效 */
    @PostMapping
    @CacheEvict(value = "workshops", allEntries = true)
    public Result<Void> create(@Valid @RequestBody Workshop workshop) {
        workshopMapper.insert(workshop);
        return Result.ok();
    }

    /** 更新车间 — 使 workshops 缓存失效 */
    @PutMapping("/{id}")
    @CacheEvict(value = "workshops", allEntries = true)
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody Workshop workshop) {
        workshop.setId(id);
        workshopMapper.updateById(workshop);
        return Result.ok();
    }

    /** 删除车间 — 使 workshops 缓存失效 */
    @DeleteMapping("/{id}")
    @CacheEvict(value = "workshops", allEntries = true)
    public Result<Void> delete(@PathVariable Long id) {
        workshopMapper.deleteById(id);
        return Result.ok();
    }
}
