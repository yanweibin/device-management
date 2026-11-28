package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.dto.EquipmentDTO;
import com.device.dto.EquipmentTreeNode;
import com.device.dto.TimelineEventDTO;
import com.device.dto.UnifiedTreeNode;
import com.device.entity.*;
import com.device.mapper.*;
import com.device.mapper.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class EquipmentService extends ServiceImpl<EquipmentMapper, Equipment> {

    private final EquipmentParamMapper paramMapper;
    private final EquipmentClosureMapper closureMapper;
    private final WorkshopMapper workshopMapper;
    private final FieldOptionMapper fieldOptionMapper;
    private final SupplierMapper supplierMapper;
    private final ContractMapper contractMapper;
    private final EquipmentImageMapper imageMapper;
    private final EquipmentParamTemplateService paramTemplateService;
    private final EquipmentParamHistoryService paramHistoryService;
    private final EquipmentArchiveFolderService archiveFolderService;
    private final OverhaulItemMapper overhaulItemMapper;
    private final EmergencyRepairMapper emergencyRepairMapper;
    private final OverhaulSparePartMapper overhaulSparePartMapper;
    private final EquipmentDocumentGenericMapper documentGenericMapper;
    private final EquipmentParamHistoryMapper paramHistoryMapper;
    private final EquipmentReferenceMapper equipmentReferenceMapper;
    private final OperationLogService operationLogService;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    /**
     * 分页查询设备列表（根据 parentId 过滤，支持无限层级）
     * @param includeAllLevels 为 true 时忽略 parentId 过滤，搜索所有层级设备
     */
    public IPage<EquipmentDTO> pageList(int page, int pageSize,
                                         Long parentId, String keyword, Long workshopId, String searchField,
                                         Map<String, String> fieldFilters, boolean includeAllLevels, Boolean unarchivedOnly) {
        LambdaQueryWrapper<Equipment> wrapper = new LambdaQueryWrapper<Equipment>();

        // parentId 过滤：includeAllLevels=true 时搜索所有层级
        if (!includeAllLevels) {
            wrapper.eq(parentId != null, Equipment::getParentId, parentId)
                   .isNull(parentId == null, Equipment::getParentId);
        }
        wrapper.eq(workshopId != null, Equipment::getWorkshopId, workshopId);

        // 仅未归档设备（批量添加时排除已归档的）
        if (Boolean.TRUE.equals(unarchivedOnly)) {
            wrapper.isNull(Equipment::getArchiveFolderId);
        }

        // 动态多字段筛选（AND 条件）
        if (fieldFilters != null) {
            fieldFilters.forEach((field, value) -> {
                if (!StringUtils.hasText(value)) return;
                switch (field) {
                    case "code":
                        wrapper.like(Equipment::getCode, value);
                        break;
                    case "name":
                        wrapper.like(Equipment::getName, value);
                        break;
                    case "aliases":
                        wrapper.like(Equipment::getAliases, value);
                        break;
                    case "location":
                        wrapper.like(Equipment::getLocation, value);
                        break;
                    case "model":
                        wrapper.like(Equipment::getModel, value);
                        break;
                    case "category":
                        wrapper.like(Equipment::getCategory, value);
                        break;
                    case "processLocation":
                        wrapper.like(Equipment::getProcessLocation, value);
                        break;
                    case "partType":
                        wrapper.like(Equipment::getPartType, value);
                        break;
                    case "status":
                        try {
                            wrapper.eq(Equipment::getStatus, Integer.valueOf(value));
                        } catch (NumberFormatException ignored) {}
                        break;
                    case "manufacturerName":
                        List<Long> matchedSupplierIds = supplierMapper.selectList(
                                new LambdaQueryWrapper<com.device.entity.Supplier>()
                                        .like(com.device.entity.Supplier::getName, value)
                        ).stream().map(com.device.entity.Supplier::getId).collect(Collectors.toList());
                        if (!matchedSupplierIds.isEmpty()) {
                            wrapper.in(Equipment::getManufacturerId, matchedSupplierIds);
                        } else {
                            wrapper.eq(Equipment::getManufacturerId, -1L);
                        }
                        break;
                }
            });
        }

        // 动态字段搜索（keyword）
        if (StringUtils.hasText(keyword)) {
            switch (searchField != null ? searchField : "") {
                case "code":
                    wrapper.like(Equipment::getCode, keyword);
                    break;
                case "name":
                    wrapper.like(Equipment::getName, keyword);
                    break;
                case "aliases":
                    wrapper.like(Equipment::getAliases, keyword);
                    break;
                case "location":
                    wrapper.like(Equipment::getLocation, keyword);
                    break;
                case "model":
                    wrapper.like(Equipment::getModel, keyword);
                    break;
                case "category":
                    wrapper.like(Equipment::getCategory, keyword);
                    break;
                case "partType":
                    wrapper.like(Equipment::getPartType, keyword);
                    break;
                default:
                    // 默认全字段模糊搜索
                    wrapper.and(w -> w
                            .like(Equipment::getCode, keyword)
                            .or().like(Equipment::getName, keyword)
                            .or().like(Equipment::getAliases, keyword)
                            .or().like(Equipment::getLocation, keyword)
                            .or().like(Equipment::getModel, keyword));
            }
        }
        wrapper.orderByDesc(Equipment::getStatus)
               .orderByAsc(Equipment::getCode);

        Page<Equipment> pg = baseMapper.selectPage(new Page<>(page, pageSize), wrapper);

        // 获取所有车间信息用于名称映射（走缓存）
        Map<Long, String> workshopMap = getWorkshopMap();

        // 获取所有合作单位信息用于名称映射（走缓存）
        Map<Long, String> manufacturerMap = getSupplierMap();

        // 获取所有合同信息用于名称映射
        List<Long> contractIds = pg.getRecords().stream()
                .map(Equipment::getContractId)
                .filter(id -> id != null)
                .collect(Collectors.toList());
        Map<Long, String> contractMap = new HashMap<>();
        if (!contractIds.isEmpty()) {
            contractMapper.selectBatchIds(contractIds)
                    .forEach(c -> contractMap.put(c.getId(), c.getContractNo() + " - " + c.getProjectName()));
        }

        // 统计每个设备的子设备数量
        List<Long> ids = pg.getRecords().stream().map(Equipment::getId).collect(Collectors.toList());
        Map<Long, Long> childCountMap = new HashMap<>();
        if (!ids.isEmpty()) {
            baseMapper.selectList(new LambdaQueryWrapper<Equipment>()
                    .in(Equipment::getParentId, ids))
                    .forEach(e -> childCountMap.merge(e.getParentId(), 1L, Long::sum));
        }

        // 批量查询封面图（一次 IN 查询，is_cover=1 优先，否则取第一张外观图）
        Map<Long, String> coverUrlMap = new HashMap<>();
        if (!ids.isEmpty()) {
            // 先查有封面标记的
            List<EquipmentImage> coverImages = imageMapper.selectList(
                    new LambdaQueryWrapper<EquipmentImage>()
                            .in(EquipmentImage::getEquipmentId, ids)
                            .eq(EquipmentImage::getImageType, "appearance")
                            .eq(EquipmentImage::getIsCover, 1));
            coverImages.forEach(img -> coverUrlMap.put(img.getEquipmentId(), img.getFileUrl()));
            // 对没有封面的设备，取第一张外观图
            List<Long> noCoverIds = ids.stream().filter(id -> !coverUrlMap.containsKey(id)).collect(Collectors.toList());
            if (!noCoverIds.isEmpty()) {
                List<EquipmentImage> firstImages = imageMapper.selectList(
                        new LambdaQueryWrapper<EquipmentImage>()
                                .in(EquipmentImage::getEquipmentId, noCoverIds)
                                .eq(EquipmentImage::getImageType, "appearance")
                                .orderByAsc(EquipmentImage::getCreatedAt));
                firstImages.forEach(img -> coverUrlMap.putIfAbsent(img.getEquipmentId(), img.getFileUrl()));
            }
        }

        List<EquipmentDTO> dtoList = pg.getRecords().stream().map(e -> {
            EquipmentDTO dto = new EquipmentDTO();
            copyProperties(e, dto);
            dto.setWorkshopName(workshopMap.get(e.getWorkshopId()));
            dto.setManufacturerName(manufacturerMap.get(e.getManufacturerId()));
            dto.setContractInfo(contractMap.get(e.getContractId()));
            dto.setChildCount(childCountMap.getOrDefault(e.getId(), 0L).intValue());
            dto.setCoverImageUrl(coverUrlMap.get(e.getId()));
            return dto;
        }).collect(Collectors.toList());

        IPage<EquipmentDTO> result = new Page<>();
        ((Page<EquipmentDTO>) result).setRecords(dtoList);
        result.setTotal(pg.getTotal());
        result.setCurrent(pg.getCurrent());
        result.setSize(pg.getSize());
        return result;
    }

    /**
     * 获取设备详情（含参数列表）
     */
    public EquipmentDTO getDetail(Long id) {
        Equipment equipment = getById(id);
        if (equipment == null) return null;

        EquipmentDTO dto = new EquipmentDTO();
        copyProperties(equipment, dto);

        // 加载技术参数
        List<EquipmentParam> params = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getEquipmentId, id)
                        .orderByAsc(EquipmentParam::getSortOrder));
        dto.setParams(params);

        // 车间名称（从字段库中查）
        if (equipment.getWorkshopId() != null) {
            FieldOption fo = fieldOptionMapper.selectById(equipment.getWorkshopId());
            if (fo != null) dto.setWorkshopName(fo.getLabel());
        }

        // 厂家名称
        if (equipment.getManufacturerId() != null) {
            com.device.entity.Supplier supplier = supplierMapper.selectById(equipment.getManufacturerId());
            if (supplier != null) dto.setManufacturerName(supplier.getName());
        }

        // 合同信息
        if (equipment.getContractId() != null) {
            com.device.entity.Contract contract = contractMapper.selectById(equipment.getContractId());
            if (contract != null) dto.setContractInfo(contract.getContractNo() + " - " + contract.getProjectName());
        }

        // 动态计算层级深度（通过闭包表查祖先数量）
        List<Long> ancestorIds = closureMapper.selectAncestorIds(id);
        int depth = ancestorIds.size();
        dto.setLevelDepth(depth + 1);  // 顶级=1, 二级=2, 三级=3 …

        // 溯源顶级设备 ID
        dto.setRootEquipmentId(ancestorIds.isEmpty() ? id : ancestorIds.get(ancestorIds.size() - 1));

        return dto;
    }

    /**
     * 保存设备（含参数）
     */
    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public void saveWithParams(EquipmentDTO dto) {
        // 循环引用检查：不能将设备设置为自己的后代为父设备
        if (dto.getId() != null && dto.getParentId() != null) {
            List<Long> descendantIds = closureMapper.selectDescendantIds(dto.getId());
            if (descendantIds.contains(dto.getParentId())) {
                throw new IllegalArgumentException("不能将设备设置为自己的子设备作为父设备");
            }
        }

        // 转换为 Entity，避免 DTO 额外字段（params/childCount/workshopName）干扰 MyBatis-Plus
        Equipment entity = new Equipment();
        copyProperties(dto, entity);

        // 新增设备时若编号为空，自动生成临时编号（兜底保护，防止前端遗漏）
        if (dto.getId() == null && !StringUtils.hasText(entity.getCode())) {
            String tempCode = generateTempCode(entity.getModel());
            entity.setCode(tempCode);
        }

        if (dto.getId() == null) {
            save(entity);
            dto.setId(entity.getId()); // 回写自增 ID
        } else {
            entity.setId(dto.getId());
            updateById(entity);
        }
        // 更新参数：先查询旧参数用于变更历史记录
        List<EquipmentParam> oldParams = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getEquipmentId, dto.getId()));
        Map<String, String> oldValueMap = oldParams.stream()
                .collect(Collectors.toMap(EquipmentParam::getParamKey, p -> p.getParamValue() != null ? p.getParamValue() : "", (a, b) -> a));

        // 先删后插
        paramMapper.delete(new LambdaQueryWrapper<EquipmentParam>()
                .eq(EquipmentParam::getEquipmentId, dto.getId()));
        if (dto.getParams() != null) {
            for (int i = 0; i < dto.getParams().size(); i++) {
                EquipmentParam p = dto.getParams().get(i);
                p.setEquipmentId(dto.getId());
                p.setOwnerType("equipment");
                p.setOwnerId(dto.getId());
                p.setIsInherited(0);
                p.setSortOrder(i + 1);
                paramMapper.insert(p);
                // 记录参数变更历史
                String oldVal = oldValueMap.get(p.getParamKey());
                paramHistoryService.recordChange(dto.getId(), p.getParamKey(), oldVal, p.getParamValue(), "system");
            }
            // 记录被删除的参数
            Set<String> newKeys = dto.getParams().stream().map(EquipmentParam::getParamKey).collect(Collectors.toSet());
            for (EquipmentParam old : oldParams) {
                if (!newKeys.contains(old.getParamKey())) {
                    paramHistoryService.recordChange(dto.getId(), old.getParamKey(), old.getParamValue(), null, "system");
                }
            }
        } else if (!oldParams.isEmpty()) {
            // 所有参数被清空
            for (EquipmentParam old : oldParams) {
                paramHistoryService.recordChange(dto.getId(), old.getParamKey(), old.getParamValue(), null, "system");
            }
        }
    }

    /**
     * 获取子设备列表（直接子级），含 childCount 用于前端树展开判断
     */
    public List<EquipmentDTO> getChildren(Long parentId) {
        List<Equipment> list = list(new LambdaQueryWrapper<Equipment>()
                .eq(Equipment::getParentId, parentId)
                .orderByAsc(Equipment::getCode));

        if (list.isEmpty()) return new ArrayList<>();

        List<Long> ids = list.stream().map(Equipment::getId).collect(Collectors.toList());

        // 批量查询每个子设备的直接子设备数量
        Map<Long, Integer> childCountMap = new HashMap<>();
        List<Equipment> subChildren = baseMapper.selectList(
                new LambdaQueryWrapper<Equipment>().in(Equipment::getParentId, ids));
        for (Equipment sc : subChildren) {
            childCountMap.merge(sc.getParentId(), 1, Integer::sum);
        }

        // 批量查询通用设备库引用关系，回填引用ID和配件备注
        Map<Long, EquipmentReference> refMap = new HashMap<>();
        List<EquipmentReference> refs = equipmentReferenceMapper.selectList(
                new LambdaQueryWrapper<EquipmentReference>().in(EquipmentReference::getEquipmentId, ids));
        for (EquipmentReference r : refs) {
            refMap.put(r.getEquipmentId(), r);
        }

        return list.stream().map(e -> {
            EquipmentDTO dto = new EquipmentDTO();
            copyProperties(e, dto);
            dto.setChildCount(childCountMap.getOrDefault(e.getId(), 0));
            EquipmentReference ref = refMap.get(e.getId());
            if (ref != null) {
                dto.setReferenceId(ref.getId());
                dto.setReferenceRemark(ref.getRemark());
            }
            return dto;
        }).collect(Collectors.toList());
    }

    private void copyProperties(Equipment src, EquipmentDTO dst) {
        dst.setId(src.getId());
        dst.setCode(src.getCode());
        dst.setName(src.getName());
        dst.setAliases(src.getAliases());
        dst.setCategory(src.getCategory());
        dst.setArchiveFolderId(src.getArchiveFolderId());
        dst.setLocation(src.getLocation());
        dst.setProcessLocation(src.getProcessLocation());
        dst.setPath(src.getPath());
        dst.setParentId(src.getParentId());
        dst.setWorkshopId(src.getWorkshopId());
        dst.setManufacturerId(src.getManufacturerId());
        dst.setModel(src.getModel());
        dst.setQuantityNum(src.getQuantityNum());
        dst.setQuantityUnit(src.getQuantityUnit());
        dst.setUseDate(src.getUseDate());
        dst.setContractId(src.getContractId());
        dst.setStatus(src.getStatus());
        dst.setIsVulnerable(src.getIsVulnerable());
        dst.setPartType(src.getPartType());
        dst.setAddSource(src.getAddSource());
        dst.setAbcClass(src.getAbcClass());
        dst.setAssetCode(src.getAssetCode());
        dst.setCreatedAt(src.getCreatedAt());
        dst.setUpdatedAt(src.getUpdatedAt());
    }

    private void copyProperties(EquipmentDTO src, Equipment dst) {
        dst.setCode(src.getCode());
        dst.setName(src.getName());
        dst.setAliases(src.getAliases());
        dst.setCategory(src.getCategory());
        dst.setArchiveFolderId(src.getArchiveFolderId());
        dst.setLocation(src.getLocation());
        dst.setProcessLocation(src.getProcessLocation());
        dst.setParentId(src.getParentId());
        dst.setWorkshopId(src.getWorkshopId());
        dst.setManufacturerId(src.getManufacturerId());
        dst.setModel(src.getModel());
        dst.setAddSource(src.getAddSource());
        dst.setIsVulnerable(src.getIsVulnerable());
        dst.setPartType(src.getPartType());
        dst.setQuantityNum(src.getQuantityNum());
        dst.setQuantityUnit(src.getQuantityUnit());
        dst.setUseDate(src.getUseDate());
        dst.setContractId(src.getContractId());
        dst.setStatus(src.getStatus());
        dst.setAbcClass(src.getAbcClass());
        dst.setAssetCode(src.getAssetCode());
    }

    // =====================================================
    // 树形结构相关方法（无限层级）
    // =====================================================

    /**
     * 获取混合树（归档文件夹 + 设备）
     */
    @Cacheable(value = "equipmentTree", key = "#workshopId != null ? #workshopId : 'all'")
    public List<UnifiedTreeNode> getTree(Long workshopId) {
        // 1. 查询所有设备并构建设备子树
        List<Equipment> allEquipment = baseMapper.selectTreeData(workshopId);
        Map<Long, String> manufacturerMap = getSupplierMap();

        Map<Long, EquipmentTreeNode> deviceNodeMap = new HashMap<>();
        for (Equipment e : allEquipment) {
            EquipmentTreeNode node = convertToTreeNode(e, manufacturerMap);
            node.setHasChildren(e.getChildCount() != null && e.getChildCount() > 0);
            deviceNodeMap.put(e.getId(), node);
        }

        // 构建设备内部树（parent_id 关系）
        for (EquipmentTreeNode node : deviceNodeMap.values()) {
            if (node.getParentId() != null) {
                EquipmentTreeNode parent = deviceNodeMap.get(node.getParentId());
                if (parent != null) {
                    if (parent.getChildren() == null) parent.setChildren(new ArrayList<>());
                    parent.getChildren().add(node);
                }
            }
        }

        // 2. 查询所有归档文件夹并构建文件夹树
        List<EquipmentArchiveFolder> allFolders = archiveFolderService.listAll();
        Map<Long, UnifiedTreeNode> folderNodeMap = new LinkedHashMap<>();
        for (EquipmentArchiveFolder folder : allFolders) {
            UnifiedTreeNode folderNode = UnifiedTreeNode.folder(folder);
            folderNodeMap.put(folder.getId(), folderNode);
        }
        List<UnifiedTreeNode> folderRoots = new ArrayList<>();
        for (UnifiedTreeNode node : folderNodeMap.values()) {
            EquipmentArchiveFolder folder = findFolderById(allFolders, node.getId());
            if (folder != null && folder.getParentId() != null) {
                UnifiedTreeNode parentFolder = folderNodeMap.get(folder.getParentId());
                if (parentFolder != null) {
                    parentFolder.getChildren().add(node);
                }
            } else {
                folderRoots.add(node);
            }
        }

        // 3. 将设备挂到归档文件夹下
        List<EquipmentTreeNode> unassociatedDevices = new ArrayList<>();
        for (Equipment e : allEquipment) {
            EquipmentTreeNode deviceNode = deviceNodeMap.get(e.getId());
            if (e.getParentId() != null) continue; // 只处理顶级设备

            if (e.getArchiveFolderId() != null) {
                UnifiedTreeNode folderNode = folderNodeMap.get(e.getArchiveFolderId());
                if (folderNode != null) {
                    folderNode.getChildren().add(UnifiedTreeNode.device(deviceNode));
                    folderNode.setHasChildren(true);
                } else {
                    unassociatedDevices.add(deviceNode);
                }
            } else {
                unassociatedDevices.add(deviceNode);
            }
        }

        // 4. "未归档"虚拟文件夹
        List<UnifiedTreeNode> result = new ArrayList<>(folderRoots);
        if (!unassociatedDevices.isEmpty()) {
            UnifiedTreeNode uncategorized = new UnifiedTreeNode();
            uncategorized.setNodeType("folder");
            uncategorized.setId(0L);
            uncategorized.setName("未归档");
            uncategorized.setChildren(new ArrayList<>());
            uncategorized.setHasChildren(true);
            for (EquipmentTreeNode device : unassociatedDevices) {
                uncategorized.getChildren().add(UnifiedTreeNode.device(device));
            }
            result.add(uncategorized);
        }

        // 5. 排序：文件夹按 sortOrder，设备按 code
        sortUnifiedTree(result);

        return result;
    }

    private EquipmentArchiveFolder findFolderById(List<EquipmentArchiveFolder> folders, Long id) {
        return folders.stream().filter(f -> f.getId().equals(id)).findFirst().orElse(null);
    }

    private void sortUnifiedTree(List<UnifiedTreeNode> nodes) {
        nodes.sort((a, b) -> {
            if ("folder".equals(a.getNodeType()) && "device".equals(b.getNodeType())) return -1;
            if ("device".equals(a.getNodeType()) && "folder".equals(b.getNodeType())) return 1;
            if ("device".equals(a.getNodeType())) {
                return (a.getCode() != null ? a.getCode() : "").compareTo(b.getCode() != null ? b.getCode() : "");
            }
            return 0; // folders already sorted by sort_order from DB
        });
        for (UnifiedTreeNode node : nodes) {
            if (node.getChildren() != null && !node.getChildren().isEmpty()) {
                sortUnifiedTree(node.getChildren());
            }
        }
    }

    /**
     * 递归计算树节点的层级深度
     */
    private void computeLevelDepth(EquipmentTreeNode node, int depth) {
        node.setLevelDepth(depth);
        if (node.getChildren() != null) {
            for (EquipmentTreeNode child : node.getChildren()) {
                computeLevelDepth(child, depth + 1);
            }
        }
    }

    /**
     * 获取设备的所有祖先（沿 parent_id 逐级向上，不依赖闭包表）
     * @param id 设备ID
     * @return 祖先设备列表（从直接父节点到顶级祖先）
     *         包含 childCount 字段，用于前端树形展开判断
     */
    public List<EquipmentDTO> getAncestors(Long id) {
        List<EquipmentDTO> ancestors = new ArrayList<>();
        Equipment current = getById(id);
        if (current == null) return ancestors;

        // 沿 parent_id 逐级向上收集父链（直接父 → 顶级祖先）
        Set<Long> visited = new HashSet<>();
        visited.add(id);
        Long parentId = current.getParentId();
        while (parentId != null && visited.add(parentId)) {
            Equipment parent = getById(parentId);
            if (parent == null) break;
            EquipmentDTO dto = new EquipmentDTO();
            copyProperties(parent, dto);
            ancestors.add(dto);
            parentId = parent.getParentId();
        }

        if (ancestors.isEmpty()) return ancestors;

        // 批量统计每个祖先的直接子设备数量（前端展开图标用）
        List<Long> ids = ancestors.stream().map(EquipmentDTO::getId).collect(Collectors.toList());
        Map<Long, Integer> childCountMap = new HashMap<>();
        baseMapper.selectList(new LambdaQueryWrapper<Equipment>()
                .in(Equipment::getParentId, ids))
                .forEach(e -> childCountMap.merge(e.getParentId(), 1, Integer::sum));

        // 层级深度：直接父（i=0）层级最深，顶级祖先层级=1
        int depth = ancestors.size();
        for (EquipmentDTO dto : ancestors) {
            dto.setChildCount(childCountMap.getOrDefault(dto.getId(), 0));
            dto.setLevelDepth(depth--);
        }

        return ancestors;
    }

    /**
     * 获取设备的所有子孙
     * @param id 设备ID
     * @return 子孙设备列表
     */
    public List<EquipmentDTO> getDescendants(Long id) {
        List<Long> descendantIds = closureMapper.selectDescendantIds(id);
        if (descendantIds.isEmpty()) {
            return new ArrayList<>();
        }

        List<Equipment> descendants = list(new LambdaQueryWrapper<Equipment>()
                .in(Equipment::getId, descendantIds)
                .orderByAsc(Equipment::getCode));

        return descendants.stream()
                .map(e -> {
                    EquipmentDTO dto = new EquipmentDTO();
                    copyProperties(e, dto);
                    return dto;
                })
                .collect(Collectors.toList());
    }

    /**
     * 获取设备路径字符串
     * @param id 设备ID
     * @return 路径字符串（如：主机A > 传动系统 > 齿轮箱）
     */
    public String getPathString(Long id) {
        Equipment equipment = getById(id);
        if (equipment == null) {
            return "";
        }

        // 如果数据库中已存储path，直接返回
        if (StringUtils.hasText(equipment.getPath())) {
            return equipment.getPath();
        }

        // 否则通过闭包表动态构建
        List<EquipmentDTO> ancestors = getAncestors(id);
        List<String> pathParts = new ArrayList<>();
        for (EquipmentDTO anc : ancestors) {
            pathParts.add(anc.getName() != null ? anc.getName() : anc.getCode());
        }
        pathParts.add(equipment.getName() != null ? equipment.getName() : equipment.getCode());

        return String.join(" > ", pathParts);
    }

    /**
     * 删除设备及其所有子孙
     * @param id 设备ID
     */
    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public boolean deleteWithDescendants(Long id) {
        // 获取所有子孙设备
        List<Long> descendantIds = closureMapper.selectDescendantIds(id);
        descendantIds.add(id); // 包含自己

        // 删除技术参数
        paramMapper.delete(new LambdaQueryWrapper<EquipmentParam>()
                .in(EquipmentParam::getEquipmentId, descendantIds));

        // 删除闭包表关系
        for (Long eid : descendantIds) {
            closureMapper.delete(new LambdaQueryWrapper<EquipmentClosure>()
                    .eq(EquipmentClosure::getAncestorId, eid)
                    .or()
                    .eq(EquipmentClosure::getDescendantId, eid));
        }

        // 删除设备
        return removeByIds(descendantIds);
    }

    /**
     * 保存设备时维护闭包表
     */
    @Override
    @Transactional
    public boolean save(Equipment entity) {
        boolean result = super.save(entity);

        // 维护闭包表
        if (entity.getId() != null) {
            updateClosureForNewEquipment(entity.getId(), entity.getParentId());
        }

        // 更新路径字段
        updateEquipmentPath(entity.getId());

        return result;
    }

    /**
     * 更新设备时维护闭包表
     */
    @Override
    @Transactional
    public boolean updateById(Equipment entity) {
        Equipment old = getById(entity.getId());
        boolean result = super.updateById(entity);

        // 如果父设备发生变化，需要重建闭包关系
        if (old != null && !Objects.equals(old.getParentId(), entity.getParentId())) {
            // 删除旧的闭包关系
            closureMapper.delete(new LambdaQueryWrapper<EquipmentClosure>()
                    .eq(EquipmentClosure::getDescendantId, entity.getId())
                    .or()
                    .eq(EquipmentClosure::getAncestorId, entity.getId()));

            // 重建闭包关系
            if (entity.getParentId() != null) {
                rebuildClosure(entity.getId(), entity.getParentId());
            } else {
                // 如果变成顶级设备，只需要自引用
                EquipmentClosure self = new EquipmentClosure();
                self.setAncestorId(entity.getId());
                self.setDescendantId(entity.getId());
                self.setDepth(0);
                closureMapper.insert(self);
            }
        }

        // 更新路径字段
        updateEquipmentPath(entity.getId());

        return result;
    }

    /**
     * 为新设备创建闭包关系
     */
    private void updateClosureForNewEquipment(Long equipmentId, Long parentId) {
        // 插入自引用
        EquipmentClosure self = new EquipmentClosure();
        self.setAncestorId(equipmentId);
        self.setDescendantId(equipmentId);
        self.setDepth(0);
        closureMapper.insert(self);

        if (parentId != null) {
            rebuildClosure(equipmentId, parentId);
        }
    }

    /**
     * 重建设备的闭包关系
     */
    private void rebuildClosure(Long equipmentId, Long parentId) {
        // 获取父设备的所有祖先
        List<Long> parentAncestorIds = closureMapper.selectAncestorIds(parentId);

        List<EquipmentClosure> closures = new ArrayList<>();

        // 添加自引用
        EquipmentClosure self = new EquipmentClosure();
        self.setAncestorId(equipmentId);
        self.setDescendantId(equipmentId);
        self.setDepth(0);
        closures.add(self);

        // 添加父设备的祖先关系
        int depth = 1;
        for (int i = parentAncestorIds.size() - 1; i >= 0; i--) {
            Long ancestorId = parentAncestorIds.get(i);
            EquipmentClosure closure = new EquipmentClosure();
            closure.setAncestorId(ancestorId);
            closure.setDescendantId(equipmentId);
            closure.setDepth(depth++);
            closures.add(closure);
        }

        // 添加父设备关系
        EquipmentClosure parent = new EquipmentClosure();
        parent.setAncestorId(parentId);
        parent.setDescendantId(equipmentId);
        parent.setDepth(depth);
        closures.add(parent);

        // 批量插入
        closureMapper.batchInsert(closures);

        // 递归更新子孙设备的闭包关系
        List<Long> childIds = list(new LambdaQueryWrapper<Equipment>()
                .eq(Equipment::getParentId, equipmentId))
                .stream()
                .map(Equipment::getId)
                .collect(Collectors.toList());

        for (Long childId : childIds) {
            rebuildClosure(childId, equipmentId);
        }
    }

    /**
     * 更新设备路径字段
     */
    private void updateEquipmentPath(Long equipmentId) {
        String pathString = getPathString(equipmentId);
        if (StringUtils.hasText(pathString)) {
            baseMapper.update(null, new LambdaUpdateWrapper<Equipment>()
                    .eq(Equipment::getId, equipmentId)
                    .set(Equipment::getPath, pathString));
        }
    }

    /**
     * 批量将设备设置为指定父设备的子设备（添加子设备）
     * 包含循环嵌套校验：不允许将设备的祖先或自身设为子设备
     *
     * @param parentId 父设备ID
     * @param childIds 要添加的子设备ID列表
     * @return 被排除的设备ID列表（原因：已存在父子关系或会形成循环）
     */
    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public List<Long> batchSetParent(Long parentId, List<Long> childIds) {
        if (parentId == null || childIds == null || childIds.isEmpty()) {
            return Collections.emptyList();
        }

        // 获取当前设备的所有子孙设备ID（排除列表基础）
        List<Long> descendantIds = closureMapper.selectDescendantIds(parentId);
        // 获取当前设备的所有祖先设备ID
        List<Long> ancestorIds = closureMapper.selectAncestorIds(parentId);

        // 构建不可选集合：自身 + 子孙 + 祖先（会形成循环）
        Set<Long> excludedIds = new HashSet<>();
        excludedIds.add(parentId);
        excludedIds.addAll(descendantIds);
        excludedIds.addAll(ancestorIds);

        List<Long> skipped = new ArrayList<>();

        for (Long childId : childIds) {
            if (excludedIds.contains(childId)) {
                skipped.add(childId);
                continue;
            }

            Equipment child = getById(childId);
            if (child == null) {
                skipped.add(childId);
                continue;
            }

            // 如果该设备已经是直接子设备，跳过
            if (parentId.equals(child.getParentId())) {
                skipped.add(childId);
                continue;
            }

            // 设置父设备（会通过 updateById 触发闭包表重建）
            Equipment update = new Equipment();
            update.setId(childId);
            update.setParentId(parentId);
            update.setAddSource("equipment_list");
            updateById(update);
        }

        return skipped;
    }

    /**
     * 获取可添加为子设备的设备列表（排除自身、子孙、祖先）
     *
     * @param parentId 父设备ID
     * @param keyword 搜索关键词（可选）
     * @return 可添加的设备列表
     */
    public List<EquipmentDTO> getAvailableChildren(Long parentId, String keyword) {
        // 获取不可选的设备ID集合
        List<Long> descendantIds = closureMapper.selectDescendantIds(parentId);
        List<Long> ancestorIds = closureMapper.selectAncestorIds(parentId);

        Set<Long> excludedIds = new HashSet<>();
        excludedIds.add(parentId);
        excludedIds.addAll(descendantIds);
        excludedIds.addAll(ancestorIds);

        // 查询设备列表
        LambdaQueryWrapper<Equipment> wrapper = new LambdaQueryWrapper<Equipment>()
                .notIn(!excludedIds.isEmpty(), Equipment::getId, excludedIds)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(Equipment::getCode, keyword)
                        .or().like(Equipment::getName, keyword))
                .orderByAsc(Equipment::getCode);

        List<Equipment> list = list(wrapper);

        // 获取父设备名称映射
        List<Long> parentIds = list.stream()
                .map(Equipment::getParentId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());

        Map<Long, String> parentNameMap = new HashMap<>();
        if (!parentIds.isEmpty()) {
            baseMapper.selectBatchIds(parentIds).forEach(e -> {
                parentNameMap.put(e.getId(), e.getName() != null ? e.getName() : e.getCode());
            });
        }

        return list.stream().map(e -> {
            EquipmentDTO dto = new EquipmentDTO();
            copyProperties(e, dto);
            // 当前所属父设备名称
            if (e.getParentId() != null) {
                dto.setParentName(parentNameMap.get(e.getParentId()));
            }
            return dto;
        }).collect(Collectors.toList());
    }

    /**
     * 将Equipment转换为EquipmentTreeNode（包含筛选所需字段）
     */
    private EquipmentTreeNode convertToTreeNode(Equipment equipment, Map<Long, String> manufacturerMap) {
        EquipmentTreeNode node = new EquipmentTreeNode();
        node.setId(equipment.getId());
        node.setCode(equipment.getCode());
        node.setName(equipment.getName());
        node.setAliases(equipment.getAliases());
        node.setProcessLocation(equipment.getProcessLocation());
        node.setModel(equipment.getModel());
        node.setCategory(equipment.getCategory());
        node.setStatus(equipment.getStatus());
        node.setLocation(equipment.getLocation());
        node.setManufacturerName(manufacturerMap.get(equipment.getManufacturerId()));
        node.setPartType(equipment.getPartType());
        node.setParentId(equipment.getParentId());
        return node;
    }

    /**
     * 生成临时设备编号（兜底保护）
     * 优先复用型号编码作为前缀，后缀为时间戳+4位随机数，确保唯一性
     */
    private String generateTempCode(String model) {
        String suffix = System.currentTimeMillis() + "-" + (int) (Math.random() * 9000 + 1000);
        if (StringUtils.hasText(model)) {
            return model + "-" + suffix;
        }
        return "AUTO-" + suffix;
    }

    /**
     * 获取车间 ID→名称 映射（缓存，避免每次分页/详情查询时全量查车间表）
     */
    @Cacheable(value = "workshopMap", key = "'all'")
    public Map<Long, String> getWorkshopMap() {
        return fieldOptionMapper.selectList(
                new LambdaQueryWrapper<FieldOption>()
                    .eq(FieldOption::getFieldCode, "maintenance.workshop")
                    .eq(FieldOption::getEnabled, true)
        ).stream().collect(Collectors.toMap(FieldOption::getId, FieldOption::getLabel));
    }

    /**
     * 获取合作单位 ID→名称 映射（缓存，避免每次分页/详情/树查询时全量查合作单位表）
     */
    @Cacheable(value = "supplierMap", key = "'all'")
    public Map<Long, String> getSupplierMap() {
        return supplierMapper.selectList(null).stream()
                .collect(Collectors.toMap(com.device.entity.Supplier::getId, com.device.entity.Supplier::getName));
    }

    /**
     * 根据设备类别加载参数模板（创建设备时用）
     */
    public List<com.device.dto.EquipmentParamTemplateDTO> getParamTemplatesByCategory(String category) {
        return paramTemplateService.getByCategory(category);
    }

    /**
     * 参数对比：对比两台设备的参数差异
     */
    public Map<String, Object> compareParams(Long equipmentId1, Long equipmentId2) {
        Equipment e1 = getById(equipmentId1);
        Equipment e2 = getById(equipmentId2);
        if (e1 == null || e2 == null) {
            throw new RuntimeException("设备不存在");
        }
        if (!StringUtils.hasText(e1.getCategory()) || !e1.getCategory().equals(e2.getCategory())) {
            throw new RuntimeException("只能对比同类别设备的参数");
        }

        List<EquipmentParam> params1 = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getEquipmentId, equipmentId1)
                        .orderByAsc(EquipmentParam::getSortOrder));
        List<EquipmentParam> params2 = paramMapper.selectList(
                new LambdaQueryWrapper<EquipmentParam>()
                        .eq(EquipmentParam::getEquipmentId, equipmentId2)
                        .orderByAsc(EquipmentParam::getSortOrder));

        Map<String, EquipmentParam> map2 = params2.stream()
                .collect(Collectors.toMap(EquipmentParam::getParamKey, p -> p, (a, b) -> a));

        List<Map<String, Object>> diffList = new ArrayList<>();
        for (EquipmentParam p1 : params1) {
            EquipmentParam p2 = map2.get(p1.getParamKey());
            Map<String, Object> item = new HashMap<>();
            item.put("paramKey", p1.getParamKey());
            item.put("paramGroup", p1.getParamGroup());
            item.put("unit", p1.getUnit());
            item.put("isCritical", p1.getIsCritical());
            item.put("value1", p1.getParamValue());
            item.put("value2", p2 != null ? p2.getParamValue() : null);
            item.put("designValue", p1.getDesignValue());
            item.put("diff", p2 != null && !Objects.equals(p1.getParamValue(), p2.getParamValue()));
            diffList.add(item);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("equipment1", Map.of("id", e1.getId(), "code", e1.getCode(), "name", e1.getName()));
        result.put("equipment2", Map.of("id", e2.getId(), "code", e2.getCode(), "name", e2.getName()));
        result.put("diffList", diffList);
        return result;
    }

    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public void moveToArchiveFolder(Long equipmentId, Long folderId) {
        Equipment equipment = getById(equipmentId);
        if (equipment == null) throw new IllegalArgumentException("设备不存在");
        equipment.setArchiveFolderId(folderId);
        updateById(equipment);
    }

    @Transactional
    @CacheEvict(value = "equipmentTree", allEntries = true)
    public Map<String, Object> batchMoveToArchiveFolder(List<Long> equipmentIds, Long folderId) {
        int success = 0;
        int fail = 0;
        for (Long id : equipmentIds) {
            Equipment equipment = getById(id);
            if (equipment != null) {
                equipment.setArchiveFolderId(folderId);
                updateById(equipment);
                success++;
            } else {
                fail++;
            }
        }
        Map<String, Object> result = new HashMap<>();
        result.put("success", success);
        result.put("fail", fail);
        result.put("total", equipmentIds.size());
        return result;
    }

    /**
     * 获取设备履历时间线（7类事件聚合）
     */
    public Map<String, Object> getTimeline(Long equipmentId, Integer year, String eventType) {
        List<TimelineEventDTO> events = new ArrayList<>();

        // 1. 设备创建事件
        Equipment eq = getById(equipmentId);
        if (eq != null) {
            if (eq.getCreatedAt() != null) {
                events.add(buildEvent("CREATE", eq.getCreatedAt(),
                    "设备" + eq.getCode() + " 登记入库",
                    "设备名称: " + eq.getName() + ", 型号: " + (eq.getModel() != null ? eq.getModel() : "-"),
                    null, null, "#1D9E75"));
            }
            if (eq.getUseDate() != null) {
                events.add(buildEvent("CREATE", eq.getUseDate().atStartOfDay(),
                    "设备投用",
                    "设备" + eq.getCode() + " 正式投用",
                    null, null, "#1D9E75"));
            }
        }

        // 2. 参数变更事件
        LambdaQueryWrapper<EquipmentParamHistory> paramW = new LambdaQueryWrapper<>();
        paramW.eq(EquipmentParamHistory::getOwnerType, "equipment")
              .eq(EquipmentParamHistory::getOwnerId, equipmentId)
              .orderByDesc(EquipmentParamHistory::getChangedAt);
        List<EquipmentParamHistory> paramHistories = paramHistoryMapper.selectList(paramW);
        for (EquipmentParamHistory ph : paramHistories) {
            String desc = ph.getParamKey() + " 变更";
            if (ph.getOldValue() != null && ph.getNewValue() != null) {
                desc += ": " + ph.getOldValue() + " → " + ph.getNewValue();
            }
            events.add(buildEvent("PARAM_CHANGE", ph.getChangedAt(),
                "技术参数变更", desc, ph.getId(), "param-history", "#7F77DD"));
        }

        // 3. 文档上传事件
        LambdaQueryWrapper<EquipmentDocumentGeneric> docW = new LambdaQueryWrapper<>();
        docW.eq(EquipmentDocumentGeneric::getOwnerType, "EQUIPMENT")
            .eq(EquipmentDocumentGeneric::getOwnerId, equipmentId)
            .orderByDesc(EquipmentDocumentGeneric::getCreatedAt);
        List<EquipmentDocumentGeneric> docs = documentGenericMapper.selectList(docW);
        for (EquipmentDocumentGeneric doc : docs) {
            events.add(buildEvent("DOCUMENT", doc.getCreatedAt(),
                "技术文档上传", "上传文档: " + doc.getFileName(),
                doc.getId(), "documents", "#378ADD"));
        }

        // 4. 计划检修事件（直接关联 + subItems JSON 中包含该设备ID）
        String likePattern = "\"equipmentId\":" + equipmentId;
        LambdaQueryWrapper<OverhaulItem> oiW = new LambdaQueryWrapper<>();
        oiW.and(w -> w
                .eq(OverhaulItem::getEquipmentId, equipmentId)
                .or()
                .like(OverhaulItem::getSubItems, likePattern)
            )
            .orderByDesc(OverhaulItem::getPlanStartDate);
        List<OverhaulItem> overhaulItems = overhaulItemMapper.selectList(oiW);
        for (OverhaulItem item : overhaulItems) {
            LocalDateTime itemTime = item.getPlanStartDate() != null
                ? item.getPlanStartDate().atStartOfDay() : item.getCreatedAt();
            String phase = item.getPhase() != null ? item.getPhase() : "未知";
            events.add(buildEvent("MAINTENANCE", itemTime,
                "计划检修 - " + item.getWorkContent(),
                "阶段: " + phase + ", 车间: " + (item.getWorkshop() != null ? item.getWorkshop() : "-"),
                item.getId(), "maintenance", "#EF9F27"));
        }

        // 5. 抢修记录事件
        LambdaQueryWrapper<EmergencyRepair> erW = new LambdaQueryWrapper<>();
        erW.eq(EmergencyRepair::getEquipmentId, equipmentId)
            .orderByDesc(EmergencyRepair::getCreatedAt);
        List<EmergencyRepair> repairs = emergencyRepairMapper.selectList(erW);
        for (EmergencyRepair r : repairs) {
            LocalDateTime repairTime = r.getRepairStartTime() != null
                ? r.getRepairStartTime() : r.getCreatedAt();
            events.add(buildEvent("EMERGENCY_REPAIR", repairTime,
                "抢修 - " + (r.getFaultDescription() != null ? r.getFaultDescription() : "未知故障"),
                "编号: " + r.getRecordNo() + ", 状态: " + (r.getStatus() != null ? r.getStatus() : "-"),
                r.getId(), "emergency-repair", "#E24B4A"));
        }

        // 6. 备件消耗事件
        LambdaQueryWrapper<OverhaulSparePart> spW = new LambdaQueryWrapper<>();
        spW.eq(OverhaulSparePart::getEquipmentId, equipmentId)
            .orderByDesc(OverhaulSparePart::getCreatedAt);
        List<OverhaulSparePart> spareParts = overhaulSparePartMapper.selectList(spW);
        for (OverhaulSparePart sp : spareParts) {
            events.add(buildEvent("SPARE_PART", sp.getCreatedAt(),
                "备件消耗: " + sp.getName(),
                "数量: " + (sp.getQty() != null ? sp.getQty() : "-")
                    + ", 单位: " + (sp.getUnit() != null ? sp.getUnit() : "-")
                    + ", 来源: " + (sp.getSource() != null ? sp.getSource() : "-"),
                sp.getId(), "maintenance", "#639922"));
        }

        // 按时间倒序（过滤空时间）
        events.removeIf(e -> e.getEventTime() == null);
        events.sort((a, b) -> b.getEventTime().compareTo(a.getEventTime()));

        // 筛选
        List<TimelineEventDTO> filtered = events.stream()
            .filter(e -> year == null || e.getEventTime().getYear() == year)
            .filter(e -> eventType == null || "all".equals(eventType) || e.getEventType().equals(eventType))
            .collect(Collectors.toList());

        // 统计
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalMaintenance", events.stream().filter(e -> "MAINTENANCE".equals(e.getEventType())).count());
        stats.put("totalEmergencyRepair", events.stream().filter(e -> "EMERGENCY_REPAIR".equals(e.getEventType())).count());
        stats.put("totalSpareParts", events.stream().filter(e -> "SPARE_PART".equals(e.getEventType())).count());
        stats.put("totalDocuments", events.stream().filter(e -> "DOCUMENT".equals(e.getEventType())).count());
        stats.put("totalParamChanges", events.stream().filter(e -> "PARAM_CHANGE".equals(e.getEventType())).count());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("equipmentId", equipmentId);
        result.put("stats", stats);
        result.put("events", filtered);
        return result;
    }

    private TimelineEventDTO buildEvent(String type, LocalDateTime time, String title, String desc,
                                        Long relatedId, String relatedType, String color) {
        return TimelineEventDTO.builder()
            .eventType(type).eventTime(time).title(title)
            .description(desc).relatedId(relatedId).relatedType(relatedType).color(color)
            .build();
    }

    /** 批量修改设备状态 */
    @Transactional
    public void batchUpdateStatus(List<Long> ids, Integer status) {
        for (Long id : ids) {
            Equipment eq = new Equipment();
            eq.setId(id);
            eq.setStatus(status);
            baseMapper.updateById(eq);
        }
    }

    /** 导出设备清单为Excel */
    public byte[] exportEquipmentList(String keyword, String category) {
        LambdaQueryWrapper<Equipment> wrapper = new LambdaQueryWrapper<>();
        if (keyword != null && !keyword.isBlank()) {
            wrapper.and(w -> w.like(Equipment::getName, keyword).or().like(Equipment::getCode, keyword));
        }
        if (category != null && !category.isBlank()) {
            wrapper.eq(Equipment::getCategory, category);
        }
        wrapper.orderByAsc(Equipment::getCode);
        List<Equipment> list = baseMapper.selectList(wrapper);

        try (org.apache.poi.xssf.usermodel.XSSFWorkbook wb = new org.apache.poi.xssf.usermodel.XSSFWorkbook()) {
            org.apache.poi.ss.usermodel.Sheet sheet = wb.createSheet("设备清单");
            org.apache.poi.ss.usermodel.Row header = sheet.createRow(0);
            String[] cols = {"设备编号","名称","类别","型号","规格","车间","状态","位置","投用日期"};
            for (int i = 0; i < cols.length; i++) header.createCell(i).setCellValue(cols[i]);

            int rowIdx = 1;
            for (Equipment e : list) {
                org.apache.poi.ss.usermodel.Row row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(e.getCode() != null ? e.getCode() : "");
                row.createCell(1).setCellValue(e.getName() != null ? e.getName() : "");
                row.createCell(2).setCellValue(e.getCategory() != null ? e.getCategory() : "");
                row.createCell(3).setCellValue(e.getModel() != null ? e.getModel() : "");
                row.createCell(4).setCellValue(e.getSpec() != null ? e.getSpec() : "");
                row.createCell(5).setCellValue(e.getWorkshopId() != null ? String.valueOf(e.getWorkshopId()) : "");
                row.createCell(6).setCellValue(e.getStatus() != null ? String.valueOf(e.getStatus()) : "");
                row.createCell(7).setCellValue(e.getLocation() != null ? e.getLocation() : "");
                row.createCell(8).setCellValue(e.getUseDate() != null ? e.getUseDate().toString() : "");
            }
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        } catch (Exception ex) {
            log.error("导出设备清单失败", ex);
            throw new RuntimeException("导出失败");
        }
    }

}
