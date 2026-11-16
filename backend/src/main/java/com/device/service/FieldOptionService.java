package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.dto.FieldDefinitionDTO;
import com.device.dto.FieldOptionDTO;
import com.device.entity.FieldDefinition;
import com.device.entity.FieldModule;
import com.device.entity.FieldOption;
import com.device.mapper.FieldDefinitionMapper;
import com.device.mapper.FieldModuleMapper;
import com.device.mapper.FieldOptionMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/**
 * 字段选项管理服务
 */
@Service
@RequiredArgsConstructor
public class FieldOptionService extends ServiceImpl<FieldOptionMapper, FieldOption> {

    private final FieldOptionMapper fieldOptionMapper;
    private final FieldDefinitionMapper fieldDefinitionMapper;
    private final FieldModuleMapper fieldModuleMapper;

    /** 需要以树形结构返回的字段编码集合 */
    private static final Set<String> HIERARCHICAL_FIELD_CODES = Set.of(
            "equipment.process_location"
    );

    /**
     * 获取所有模块列表
     */
    public List<FieldModule> getAllModules() {
        QueryWrapper<FieldModule> wrapper = new QueryWrapper<>();
        wrapper.eq("is_enabled", true);
        wrapper.orderByAsc("sort_order");
        return fieldModuleMapper.selectList(wrapper);
    }

    /**
     * 获取模块下的所有字段定义
     */
    public List<FieldDefinitionDTO> getFieldsByModule(String moduleCode) {
        QueryWrapper<FieldDefinition> wrapper = new QueryWrapper<>();
        wrapper.eq("module_code", moduleCode);
        wrapper.orderByAsc("sort_order");

        List<FieldDefinition> definitions = fieldDefinitionMapper.selectList(wrapper);

        // 获取模块名称
        QueryWrapper<FieldModule> moduleWrapper = new QueryWrapper<>();
        moduleWrapper.eq("code", moduleCode);
        FieldModule module = fieldModuleMapper.selectOne(moduleWrapper);

        return definitions.stream().map(def -> {
            FieldDefinitionDTO dto = new FieldDefinitionDTO();
            dto.setId(def.getId());
            dto.setModuleCode(def.getModuleCode());
            dto.setModuleName(module != null ? module.getName() : def.getModuleCode());
            dto.setCode(def.getCode());
            dto.setName(def.getName());
            dto.setDescription(def.getDescription());
            dto.setControlType(def.getControlType());
            dto.setSortOrder(def.getSortOrder());
            dto.setIsEnabled(def.getEnabled());
            dto.setIsSystem(def.getIsSystem());
            dto.setCreatedAt(def.getCreatedAt());
            dto.setUpdatedAt(def.getUpdatedAt());
            return dto;
        }).collect(Collectors.toList());
    }

    /**
     * 获取字段的所有选项值
     */
    public List<FieldOptionDTO> getOptionsByFieldCode(String fieldCode) {
        QueryWrapper<FieldOption> wrapper = new QueryWrapper<>();
        wrapper.eq("field_code", fieldCode);
        wrapper.eq("is_enabled", true);
        wrapper.orderByAsc("sort_order");
        wrapper.orderByAsc("id");

        List<FieldOption> options = fieldOptionMapper.selectList(wrapper);

        return options.stream().map(opt -> convertToDto(opt)).collect(Collectors.toList());
    }

    /**
     * 将实体转换为DTO
     */
    private FieldOptionDTO convertToDto(FieldOption opt) {
        FieldOptionDTO dto = new FieldOptionDTO();
        dto.setId(opt.getId());
        dto.setFieldCode(opt.getFieldCode());
        dto.setParentId(opt.getParentId());
        dto.setDepth(opt.getDepth());
        dto.setLabel(opt.getLabel());
        dto.setValue(opt.getValue());
        dto.setSortOrder(opt.getSortOrder());
        dto.setIsEnabled(opt.getEnabled());
        dto.setIsDefault(opt.getDefaultOption());
        dto.setRemark(opt.getRemark());
        dto.setCreatedAt(opt.getCreatedAt());
        dto.setUpdatedAt(opt.getUpdatedAt());
        return dto;
    }

    /**
     * 获取字段选项树（用于级联选择）
     */
    public List<FieldOptionDTO> getOptionTree(String fieldCode) {
        List<FieldOption> allOptions = fieldOptionMapper.selectEnabledByFieldCode(fieldCode);
        List<FieldOptionDTO> allDtos = allOptions.stream()
                .map(this::convertToDto)
                .collect(Collectors.toList());
        return buildTree(allDtos);
    }

    /**
     * 构建选项树
     */
    private List<FieldOptionDTO> buildTree(List<FieldOptionDTO> options) {
        Map<Long, FieldOptionDTO> nodeMap = options.stream()
                .collect(Collectors.toMap(FieldOptionDTO::getId, dto -> dto));
        List<FieldOptionDTO> roots = new ArrayList<>();
        for (FieldOptionDTO dto : options) {
            if (dto.getParentId() == null) {
                roots.add(dto);
            } else {
                FieldOptionDTO parent = nodeMap.get(dto.getParentId());
                if (parent != null) {
                    if (parent.getChildren() == null) {
                        parent.setChildren(new ArrayList<>());
                    }
                    parent.getChildren().add(dto);
                }
            }
        }
        return roots;
    }

    /**
     * 获取字段选项（含引用计数）
     */
    public List<FieldOptionDTO> getOptionsWithRefCount(String fieldCode) {
        List<FieldOptionDTO> options = getOptionsByFieldCode(fieldCode);

        // 根据字段编码计算引用计数
        for (FieldOptionDTO option : options) {
            Long refCount = calculateRefCount(fieldCode, option.getValue());
            option.setRefCount(refCount);
        }

        return options;
    }

    /**
     * 计算选项的引用计数
     */
    private Long calculateRefCount(String fieldCode, String value) {
        return switch (fieldCode) {
            case "equipment.category" -> fieldOptionMapper.countEquipmentByCategory(value);
            case "maintenance.workshop" -> fieldOptionMapper.countOverhaulItemByWorkshop(value);
            case "contract.type" -> fieldOptionMapper.countContractByType(value);
            case "contract.completion_status" -> fieldOptionMapper.countContractByCompletionStatus(value);
            default -> 0L;
        };
    }

    /**
     * 新增选项值
     */
    @Transactional
    public FieldOption addOption(FieldOption option) {
        // 检查是否已存在
        QueryWrapper<FieldOption> wrapper = new QueryWrapper<>();
        wrapper.eq("field_code", option.getFieldCode());
        wrapper.eq("value", option.getValue());

        if (fieldOptionMapper.selectCount(wrapper) > 0) {
            throw new RuntimeException("该选项值已存在");
        }

        // 设置默认值
        if (option.getSortOrder() == null) {
            option.setSortOrder(0);
        }
        if (option.getEnabled() == null) {
            option.setEnabled(true);
        }
        if (option.getDefaultOption() == null) {
            option.setDefaultOption(false);
        }

        fieldOptionMapper.insert(option);
        return option;
    }

    /**
     * 更新选项值
     */
    @Transactional
    public void updateOption(FieldOption option) {
        FieldOption existing = fieldOptionMapper.selectById(option.getId());
        if (existing == null) {
            throw new RuntimeException("选项不存在");
        }

        // 如果修改了value，检查是否与其他选项冲突
        if (!existing.getValue().equals(option.getValue())) {
            QueryWrapper<FieldOption> wrapper = new QueryWrapper<>();
            wrapper.eq("field_code", option.getFieldCode());
            wrapper.eq("value", option.getValue());
            wrapper.ne("id", option.getId());

            if (fieldOptionMapper.selectCount(wrapper) > 0) {
                throw new RuntimeException("该选项值已存在");
            }
        }

        fieldOptionMapper.updateById(option);
    }

    /**
     * 删除选项值
     */
    @Transactional
    public Map<String, Object> deleteOption(Long id, boolean force) {
        FieldOption option = fieldOptionMapper.selectById(id);
        if (option == null) {
            throw new RuntimeException("选项不存在");
        }

        // 计算引用计数
        Long refCount = calculateRefCount(option.getFieldCode(), option.getValue());

        Map<String, Object> result = new HashMap<>();
        result.put("refCount", refCount);

        if (refCount > 0 && !force) {
            result.put("canDelete", false);
            result.put("message", String.format("此选项已被 %d 条记录引用，确定要删除吗？删除后，引用此选项的记录该字段将被清空。", refCount));
            return result;
        }

        // 强制删除或没有引用时，执行删除
        if (refCount > 0) {
            // 清空引用数据
            clearReferences(option.getFieldCode(), option.getValue());
        }

        fieldOptionMapper.deleteById(id);
        result.put("canDelete", true);
        result.put("message", "删除成功");

        return result;
    }

    /**
     * 清空引用数据
     */
    private void clearReferences(String fieldCode, String value) {
        // 根据字段编码清空对应的业务数据
        // 这里可以通过调用对应的Service来实现
        // 暂时简化处理，实际项目中应该调用具体的Service方法
    }

    /**
     * 快捷新增选项（用于前端表单中的快捷添加）
     */
    @Transactional
    public FieldOption quickAddOption(String fieldCode, String label) {
        // 生成value（使用label的拼音或简化形式，这里简单处理）
        String value = label.trim();

        // 检查是否已存在相同的label
        QueryWrapper<FieldOption> wrapper = new QueryWrapper<>();
        wrapper.eq("field_code", fieldCode);
        wrapper.eq("label", label);

        FieldOption existing = fieldOptionMapper.selectOne(wrapper);
        if (existing != null) {
            return existing;
        }

        // 获取当前最大排序号
        QueryWrapper<FieldOption> sortWrapper = new QueryWrapper<>();
        sortWrapper.eq("field_code", fieldCode);
        sortWrapper.orderByDesc("sort_order");
        sortWrapper.last("LIMIT 1");
        FieldOption lastOption = fieldOptionMapper.selectOne(sortWrapper);
        int nextSortOrder = (lastOption != null && lastOption.getSortOrder() != null)
                ? lastOption.getSortOrder() + 1 : 1;

        FieldOption option = new FieldOption();
        option.setFieldCode(fieldCode);
        option.setLabel(label);
        option.setValue(value);
        option.setSortOrder(nextSortOrder);
        option.setEnabled(true);
        option.setDefaultOption(false);

        fieldOptionMapper.insert(option);
        return option;
    }

    /**
     * 批量获取多个字段的选项值（用于页面初始化）
     */
    public Map<String, List<FieldOptionDTO>> getOptionsBatch(List<String> fieldCodes) {
        Map<String, List<FieldOptionDTO>> result = new HashMap<>();

        for (String fieldCode : fieldCodes) {
            if (HIERARCHICAL_FIELD_CODES.contains(fieldCode)) {
                result.put(fieldCode, getOptionTree(fieldCode));
            } else {
                result.put(fieldCode, getOptionsByFieldCode(fieldCode));
            }
        }

        return result;
    }

    /**
     * 快速创建枚举字段 + 选项值（参数模板内联创建用）
     * @param code   字段编码，如 equipment.enum_cooling_method
     * @param name   字段名称，如"冷却方式"
     * @param values 枚举值列表，如 ["风冷", "水冷", "油冷"]
     * @return 字段编码
     */
    @Transactional
    public String quickCreateEnumField(String code, String name, List<String> values) {
        // 1. 检查字段定义是否已存在，不存在则创建
        QueryWrapper<FieldDefinition> defWrapper = new QueryWrapper<>();
        defWrapper.eq("code", code);
        FieldDefinition existing = fieldDefinitionMapper.selectOne(defWrapper);
        if (existing == null) {
            FieldDefinition def = new FieldDefinition();
            def.setModuleCode("param_enum");
            def.setCode(code);
            def.setName(name);
            def.setControlType("enum");
            def.setSortOrder(999);
            def.setEnabled(true);
            def.setIsSystem(false);
            fieldDefinitionMapper.insert(def);
        }

        // 2. 检查是否已有选项值，没有则批量创建
        QueryWrapper<FieldOption> optWrapper = new QueryWrapper<>();
        optWrapper.eq("field_code", code);
        if (fieldOptionMapper.selectCount(optWrapper) == 0) {
            for (int i = 0; i < values.size(); i++) {
                String val = values.get(i).trim();
                if (val.isEmpty()) continue;
                FieldOption opt = new FieldOption();
                opt.setFieldCode(code);
                opt.setLabel(val);
                opt.setValue(val);
                opt.setSortOrder(i);
                opt.setDepth(0);
                opt.setEnabled(true);
                opt.setDefaultOption(false);
                fieldOptionMapper.insert(opt);
            }
        }

        return code;
    }
}
