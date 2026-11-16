package com.device.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.common.Result;
import com.device.entity.EquipmentImage;
import com.device.mapper.EquipmentImageMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import jakarta.validation.Valid;

/**
 * 设备图片接口
 * GET    /api/equipment/{id}/images          查询设备所有图片
 * POST   /api/equipment/{id}/images          保存图片记录（上传后调用）
 * PUT    /api/equipment/images/{imageId}/cover  设为封面
 * DELETE /api/equipment/images/{imageId}     删除图片记录
 */
@RestController
@RequiredArgsConstructor
public class EquipmentImageController {

    private final EquipmentImageMapper imageMapper;

    /** 查询设备所有图片，按类型+排序 */
    @GetMapping("/equipment/{id}/images")
    public Result<List<EquipmentImage>> list(@PathVariable Long id) {
        List<EquipmentImage> images = imageMapper.selectList(
                new LambdaQueryWrapper<EquipmentImage>()
                        .eq(EquipmentImage::getEquipmentId, id)
                        .orderByAsc(EquipmentImage::getImageType)
                        .orderByDesc(EquipmentImage::getIsCover)
                        .orderByAsc(EquipmentImage::getSortOrder)
                        .orderByAsc(EquipmentImage::getCreatedAt)
        );
        return Result.ok(images);
    }

    /** 保存图片记录（前端上传完文件后调用） */
    @PostMapping("/equipment/{id}/images")
    public Result<EquipmentImage> save(@PathVariable Long id, @Valid @RequestBody EquipmentImage image) {
        image.setEquipmentId(id);
        image.setId(null);
        if (image.getIsCover() == null) image.setIsCover(0);
        if (image.getSortOrder() == null) image.setSortOrder(0);

        // 外观照片：若是第一张，自动设为封面
        if ("appearance".equals(image.getImageType())) {
            long count = imageMapper.selectCount(
                    new LambdaQueryWrapper<EquipmentImage>()
                            .eq(EquipmentImage::getEquipmentId, id)
                            .eq(EquipmentImage::getImageType, "appearance"));
            if (count == 0) image.setIsCover(1);
        }

        imageMapper.insert(image);
        return Result.ok(image);
    }

    /** 设为封面（取消同设备其他外观图的封面，设置当前为封面） */
    @PutMapping("/equipment/images/{imageId}/cover")
    public Result<Void> setCover(@PathVariable Long imageId) {
        EquipmentImage img = imageMapper.selectById(imageId);
        if (img == null) return Result.fail("图片不存在");
        if (!"appearance".equals(img.getImageType())) return Result.fail("仅外观照片可设为封面");

        // 取消同设备所有外观图封面
        imageMapper.update(null,
                new LambdaUpdateWrapper<EquipmentImage>()
                        .set(EquipmentImage::getIsCover, 0)
                        .eq(EquipmentImage::getEquipmentId, img.getEquipmentId())
                        .eq(EquipmentImage::getImageType, "appearance"));

        // 设当前为封面
        img.setIsCover(1);
        imageMapper.updateById(img);
        return Result.ok();
    }

    /** 更新图片信息（如重命名显示名称） */
    @PutMapping("/equipment/images/{imageId}")
    public Result<Void> update(@PathVariable Long imageId, @Valid @RequestBody EquipmentImage image) {
        EquipmentImage exist = imageMapper.selectById(imageId);
        if (exist == null) return Result.fail("图片不存在");
        exist.setDisplayName(image.getDisplayName());
        imageMapper.updateById(exist);
        return Result.ok();
    }

    /** 删除图片记录 */
    @DeleteMapping("/equipment/images/{imageId}")
    public Result<Void> delete(@PathVariable Long imageId) {
        EquipmentImage img = imageMapper.selectById(imageId);
        if (img == null) return Result.fail("图片不存在");

        imageMapper.deleteById(imageId);

        // 若删除的是封面且还有其他外观图，将第一张设为新封面
        if (img.getIsCover() != null && img.getIsCover() == 1) {
            List<EquipmentImage> remaining = imageMapper.selectList(
                    new LambdaQueryWrapper<EquipmentImage>()
                            .eq(EquipmentImage::getEquipmentId, img.getEquipmentId())
                            .eq(EquipmentImage::getImageType, "appearance")
                            .orderByAsc(EquipmentImage::getCreatedAt)
                            .last("LIMIT 1"));
            if (!remaining.isEmpty()) {
                remaining.get(0).setIsCover(1);
                imageMapper.updateById(remaining.get(0));
            }
        }
        return Result.ok();
    }
}
