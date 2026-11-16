package com.device.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.Result;
import com.device.dto.SparePartDTO;
import com.device.entity.SparePart;
import com.device.service.SparePartService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;

@Tag(name = "备件目录")
@RestController
@RequestMapping("/spare-parts")
@RequiredArgsConstructor
public class SparePartController {

    private final SparePartService sparePartService;

    @GetMapping
    public Result<Page<SparePart>> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String category) {
        return sparePartService.list(page, pageSize, keyword, category);
    }

    @GetMapping("/search")
    public Result<?> search(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "20") int limit) {
        return sparePartService.search(keyword, limit);
    }

    @GetMapping("/{id}")
    public Result<SparePart> detail(@PathVariable Long id) {
        return Result.ok(sparePartService.getById(id));
    }

    @PostMapping
    public Result<SparePart> create(@Valid @RequestBody SparePartDTO dto) {
        return Result.ok(sparePartService.create(dto));
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody SparePartDTO dto) {
        sparePartService.update(id, dto);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        sparePartService.delete(id);
        return Result.ok();
    }
}
