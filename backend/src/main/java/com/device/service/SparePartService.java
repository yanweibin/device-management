package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.device.common.BizErrorCode;
import com.device.common.BusinessException;
import com.device.common.Result;
import com.device.dto.SparePartDTO;
import com.device.entity.SparePart;
import com.device.mapper.SparePartMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

@Service
@RequiredArgsConstructor
@Slf4j
public class SparePartService {

    private final SparePartMapper sparePartMapper;

    public Result<Page<SparePart>> list(int page, int pageSize, String keyword, String category) {
        LambdaQueryWrapper<SparePart> wrapper = new LambdaQueryWrapper<>();
        if (keyword != null && !keyword.isBlank()) {
            wrapper.and(w -> w
                .like(SparePart::getCode, keyword)
                .or()
                .like(SparePart::getName, keyword)
                .or()
                .like(SparePart::getSpec, keyword)
                .or()
                .like(SparePart::getModel, keyword)
            );
        }
        if (category != null && !category.isBlank()) {
            wrapper.eq(SparePart::getCategory, category);
        }
        wrapper.orderByDesc(SparePart::getCreatedAt);
        return Result.ok(sparePartMapper.selectPage(new Page<>(page, pageSize), wrapper));
    }

    public SparePart getById(Long id) {
        SparePart part = sparePartMapper.selectById(id);
        if (part == null) {
            throw new BusinessException(BizErrorCode.NOT_FOUND, "备件不存在");
        }
        return part;
    }

    @Transactional
    public SparePart create(SparePartDTO dto) {
        SparePart part = new SparePart();
        part.setCode(generateCode());
        part.setName(dto.getName());
        part.setCategory(dto.getCategory());
        part.setSpec(dto.getSpec());
        part.setModel(dto.getModel());
        part.setUnit(dto.getUnit());
        part.setDrawingNo(dto.getDrawingNo());
        part.setMaterial(dto.getMaterial());
        part.setApplicableEquipment(dto.getApplicableEquipment());
        part.setRemark(dto.getRemark());
        sparePartMapper.insert(part);
        log.info("备件目录新增: code={}, name={}", part.getCode(), part.getName());
        return part;
    }

    @Transactional
    public void update(Long id, SparePartDTO dto) {
        SparePart part = getById(id);
        part.setName(dto.getName());
        part.setCategory(dto.getCategory());
        part.setSpec(dto.getSpec());
        part.setModel(dto.getModel());
        part.setUnit(dto.getUnit());
        part.setDrawingNo(dto.getDrawingNo());
        part.setMaterial(dto.getMaterial());
        part.setApplicableEquipment(dto.getApplicableEquipment());
        part.setRemark(dto.getRemark());
        sparePartMapper.updateById(part);
    }

    @Transactional
    public void delete(Long id) {
        getById(id);
        sparePartMapper.deleteById(id);
    }

    /** 下拉搜索（检修/抢修选备件时调用） */
    public Result<?> search(String keyword, int limit) {
        LambdaQueryWrapper<SparePart> wrapper = new LambdaQueryWrapper<>();
        if (keyword != null && !keyword.isBlank()) {
            wrapper.and(w -> w
                .like(SparePart::getName, keyword)
                .or()
                .like(SparePart::getCode, keyword)
                .or()
                .like(SparePart::getSpec, keyword)
            );
        }
        wrapper.orderByDesc(SparePart::getCreatedAt)
               .last("LIMIT " + Math.min(limit, 50));
        return Result.ok(sparePartMapper.selectList(wrapper));
    }

    private String generateCode() {
        String today = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String prefix = "SP-" + today + "-";
        LambdaQueryWrapper<SparePart> wrapper = new LambdaQueryWrapper<SparePart>()
                .likeRight(SparePart::getCode, prefix)
                .orderByDesc(SparePart::getCode)
                .last("LIMIT 1");
        SparePart last = sparePartMapper.selectOne(wrapper);
        int seq = 1;
        if (last != null) {
            String lastCode = last.getCode();
            try {
                seq = Integer.parseInt(lastCode.substring(lastCode.lastIndexOf('-') + 1)) + 1;
            } catch (NumberFormatException ignored) {
            }
        }
        return prefix + String.format("%03d", seq);
    }
}
