package com.device.controller;

import com.device.common.Result;
import com.device.dto.PartnerDTO;
import com.device.dto.PartnerContactDTO;
import com.device.entity.Supplier;
import com.device.entity.PartnerContact;
import com.device.mapper.SupplierMapper;
import com.device.mapper.PartnerContactMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/supplier")
@RequiredArgsConstructor
public class SupplierController {

    private final SupplierMapper supplierMapper;
    private final PartnerContactMapper partnerContactMapper;

    /** 查询合作单位列表（缓存，写操作时失效） */
    @GetMapping("/list")
    @Cacheable(value = "suppliers")
    public Result<List<PartnerDTO>> list() {
        List<Supplier> suppliers = supplierMapper.selectList(null);
        List<PartnerDTO> dtos = suppliers.stream().map(supplier -> {
            // 查询该合作单位的所有联系人
            List<PartnerContact> contacts = partnerContactMapper.selectByPartnerId(supplier.getId());
            List<PartnerContactDTO> contactDTOs = contacts.stream().map(c -> {
                PartnerContactDTO dto = new PartnerContactDTO();
                dto.setId(c.getId());
                dto.setName(c.getName());
                dto.setPhone(c.getPhone());
                dto.setIdCard(c.getIdCard());
                return dto;
            }).collect(Collectors.toList());

            // 构建PartnerDTO
            PartnerDTO dto = new PartnerDTO();
            dto.setId(supplier.getId());
            dto.setName(supplier.getName());
            dto.setRemark(supplier.getRemark());
            dto.setContacts(contactDTOs);

            return dto;
        }).collect(Collectors.toList());

        return Result.ok(dtos);
    }

    @GetMapping("/{id}")
    public Result<PartnerDTO> getById(@PathVariable Long id) {
        Supplier supplier = supplierMapper.selectById(id);
        if (supplier == null) {
            return Result.fail("合作单位不存在");
        }

        List<PartnerContact> contacts = partnerContactMapper.selectByPartnerId(id);
        List<PartnerContactDTO> contactDTOs = contacts.stream().map(c -> {
            PartnerContactDTO dto = new PartnerContactDTO();
            dto.setId(c.getId());
            dto.setName(c.getName());
            dto.setPhone(c.getPhone());
            dto.setIdCard(c.getIdCard());
            return dto;
        }).collect(Collectors.toList());

        PartnerDTO dto = new PartnerDTO();
        dto.setId(supplier.getId());
        dto.setName(supplier.getName());
        dto.setRemark(supplier.getRemark());
        dto.setContacts(contactDTOs);

        return Result.ok(dto);
    }

    /** 新增合作单位 — 使 suppliers 缓存失效 */
    @PostMapping
    @CacheEvict(value = "suppliers", allEntries = true)
    public Result<Void> create(@Valid @RequestBody PartnerDTO dto) {
        // 单位名称唯一性校验（去除首尾空格后比较），重复时直接返回并阻止入库
        Result<Void> nameError = checkNameDuplicate(dto.getName(), null);
        if (nameError != null) {
            return nameError;
        }

        // 检查联系人身份证号唯一性
        validateContactsUniqueness(dto.getContacts(), null);

        Supplier supplier = new Supplier();
        supplier.setName(dto.getName().strip());
        supplier.setRemark(dto.getRemark());
        supplierMapper.insert(supplier);

        // 保存联系人
        if (dto.getContacts() != null && !dto.getContacts().isEmpty()) {
            for (PartnerContactDTO contactDTO : dto.getContacts()) {
                PartnerContact contact = new PartnerContact();
                contact.setPartnerId(supplier.getId());
                contact.setName(contactDTO.getName());
                contact.setPhone(contactDTO.getPhone());
                contact.setIdCard(contactDTO.getIdCard());
                partnerContactMapper.insert(contact);
            }
        }

        return Result.ok();
    }

    /** 更新合作单位 — 使 suppliers 缓存失效 */
    @PutMapping("/{id}")
    @CacheEvict(value = "suppliers", allEntries = true)
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody PartnerDTO dto) {
        // 检查联系人身份证号唯一性
        validateContactsUniqueness(dto.getContacts(), id);

        Supplier supplier = supplierMapper.selectById(id);
        if (supplier == null) {
            return Result.fail("合作单位不存在");
        }

        // 单位名称唯一性校验（排除自身）
        Result<Void> nameError = checkNameDuplicate(dto.getName(), id);
        if (nameError != null) {
            return nameError;
        }

        supplier.setName(dto.getName().strip());
        supplier.setRemark(dto.getRemark());
        supplier.setUpdatedAt(LocalDateTime.now());
        supplierMapper.updateById(supplier);

        // 删除原有联系人
        partnerContactMapper.selectByPartnerId(id).forEach(c -> {
            partnerContactMapper.deleteById(c.getId());
        });

        // 保存新联系人
        if (dto.getContacts() != null && !dto.getContacts().isEmpty()) {
            for (PartnerContactDTO contactDTO : dto.getContacts()) {
                PartnerContact contact = new PartnerContact();
                contact.setPartnerId(id);
                contact.setName(contactDTO.getName());
                contact.setPhone(contactDTO.getPhone());
                contact.setIdCard(contactDTO.getIdCard());
                partnerContactMapper.insert(contact);
            }
        }

        return Result.ok();
    }

    /**
     * 单位名称唯一性校验：去除首尾空格后比较。
     *
     * @param rawName   待保存的单位名称
     * @param excludeId 编辑时排除自身 ID，新增时传 null
     * @return 有重复（或名称为空）时返回带明确提示的失败 Result，否则返回 null
     */
    private Result<Void> checkNameDuplicate(String rawName, Long excludeId) {
        String name = rawName == null ? "" : rawName.strip();
        if (name.isEmpty()) {
            return Result.fail(400, "单位名称不能为空");
        }

        boolean duplicated = supplierMapper.selectList(null).stream()
                .filter(s -> excludeId == null || !excludeId.equals(s.getId()))
                .map(Supplier::getName)
                .filter(n -> n != null && !n.strip().isEmpty())
                .anyMatch(n -> n.strip().equals(name));

        if (duplicated) {
            return Result.fail(409, "单位名称「" + name + "」已存在，请勿重复添加");
        }
        return null;
    }

    private void validateContactsUniqueness(List<PartnerContactDTO> contacts, Long partnerId) {
        if (contacts == null || contacts.isEmpty()) {
            return;
        }

        // 检查同表单内的重复
        List<String> idCards = contacts.stream()
                .map(PartnerContactDTO::getIdCard)
                .filter(card -> card != null && !card.isEmpty())
                .collect(Collectors.toList());

        long uniqueCount = idCards.stream().distinct().count();
        if (idCards.size() != uniqueCount) {
            throw new RuntimeException("同一单位下存在重复的身份证号,请修改");
        }

        // 检查数据库中的重复
        if (partnerId != null) {
            for (PartnerContactDTO contactDTO : contacts) {
                if (contactDTO.getIdCard() != null && !contactDTO.getIdCard().isEmpty()) {
                    int count = partnerContactMapper.countDuplicate(partnerId, contactDTO.getIdCard(),
                            contactDTO.getId());
                    if (count > 0) {
                        throw new RuntimeException("同一单位下存在重复的身份证号,请修改");
                    }
                }
            }
        }
    }

    /** 删除合作单位 — 使 suppliers 缓存失效 */
    @DeleteMapping("/{id}")
    @CacheEvict(value = "suppliers", allEntries = true)
    public Result<Void> delete(@PathVariable Long id) {
        supplierMapper.deleteById(id);
        return Result.ok();
    }

    // 根据合作单位ID获取联系人列表（供检修记录页面下拉选择）
    @GetMapping("/{id}/contacts")
    public Result<List<PartnerContactDTO>> getContacts(@PathVariable Long id) {
        List<PartnerContact> contacts = partnerContactMapper.selectByPartnerId(id);
        List<PartnerContactDTO> dtos = contacts.stream().map(c -> {
            PartnerContactDTO dto = new PartnerContactDTO();
            dto.setId(c.getId());
            dto.setName(c.getName());
            dto.setPhone(c.getPhone());
            dto.setIdCard(c.getIdCard());
            return dto;
        }).collect(Collectors.toList());
        return Result.ok(dtos);
    }
}
