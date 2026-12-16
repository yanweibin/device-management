package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.device.common.BizErrorCode;
import com.device.common.BusinessException;
import com.device.dto.ContractDTO;
import com.device.entity.Contract;
import com.device.entity.ContractAttachment;
import com.device.entity.ContractItem;
import com.device.mapper.ContractAttachmentMapper;
import com.device.mapper.ContractItemMapper;
import com.device.mapper.ContractMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class ContractService {

    private final ContractMapper contractMapper;
    private final ContractItemMapper contractItemMapper;
    private final ContractAttachmentMapper contractAttachmentMapper;

    public Map<String, Object> getDetail(Long id) {
        Contract contract = contractMapper.selectById(id);
        if (contract == null) {
            throw new BusinessException(BizErrorCode.CONTRACT_NOT_FOUND);
        }
        List<ContractItem> items = contractItemMapper.selectList(
            new LambdaQueryWrapper<ContractItem>()
                .eq(ContractItem::getContractId, id)
                .orderByAsc(ContractItem::getSortOrder)
                .orderByAsc(ContractItem::getId)
        );
        List<ContractAttachment> attachments = contractAttachmentMapper.selectList(
            new LambdaQueryWrapper<ContractAttachment>()
                .eq(ContractAttachment::getContractId, id)
                .orderByAsc(ContractAttachment::getId)
        );
        Map<String, Object> result = new HashMap<>();
        result.put("contract", contract);
        result.put("items", items);
        result.put("attachments", attachments);
        return result;
    }

    public List<Contract> list(String keyword) {
        LambdaQueryWrapper<Contract> wrapper = new LambdaQueryWrapper<Contract>()
                .like(keyword != null && !keyword.isEmpty(), Contract::getContractNo, keyword)
                .or()
                .like(keyword != null && !keyword.isEmpty(), Contract::getProjectName, keyword)
                .orderByDesc(Contract::getCreatedAt);
        return contractMapper.selectList(wrapper);
    }

    @Transactional
    public void create(ContractDTO dto) {
        log.info("合同创建 type={}, isCompleted={}", dto.getType(), dto.getIsCompleted());
        // 检查合同编号是否已存在
        if (dto.getContractNo() != null && !dto.getContractNo().isEmpty()) {
            Long duplicateCount = contractMapper.selectCount(
                new LambdaQueryWrapper<Contract>()
                    .eq(Contract::getContractNo, dto.getContractNo())
            );
            if (duplicateCount > 0) {
                throw new BusinessException(BizErrorCode.CONTRACT_NO_DUPLICATE, "合同编号 " + dto.getContractNo() + " 已存在");
            }
        }
        // 插入合同主表
        Contract contract = new Contract();
        contract.setContractNo(dto.getContractNo());
        contract.setProjectName(dto.getProjectName());
        contract.setRepairContent(dto.getRepairContent());
        contract.setSignUnit(dto.getSignUnit());
        contract.setType(dto.getType());
        contract.setIsCompleted(dto.getIsCompleted());
        contract.setSignDate(dto.getSignDate());
        contract.setRemark(dto.getRemark());
        contract.setAmount(dto.getTotalAmount());
        contract.setContactName(dto.getContactName());
        contract.setContactPhone(dto.getContactPhone());
        contract.setContactIdCard(dto.getContactIdCard());
        contractMapper.insert(contract);

        // 插入明细
        if (dto.getItems() != null && !dto.getItems().isEmpty()) {
            for (ContractDTO.ContractItemDTO itemDto : dto.getItems()) {
                ContractItem item = new ContractItem();
                item.setContractId(contract.getId());
                item.setProjectName(itemDto.getProjectName());
                item.setUnit(itemDto.getUnit());
                item.setQuantity(itemDto.getQuantity());
                item.setUnitPrice(itemDto.getUnitPrice());
                item.setProjectContent(itemDto.getProjectContent());
                item.setRemark(itemDto.getRemark());
                item.setAmount(itemDto.getAmount());
                contractItemMapper.insert(item);
            }
        }

        // 插入附件
        if (dto.getAttachments() != null && !dto.getAttachments().isEmpty()) {
            for (ContractDTO.ContractAttachmentDTO attDto : dto.getAttachments()) {
                ContractAttachment attachment = new ContractAttachment();
                attachment.setContractId(contract.getId());
                attachment.setFileName(attDto.getName());
                attachment.setFileUrl(attDto.getUrl());
                attachment.setFileSize(attDto.getSize());
                contractAttachmentMapper.insert(attachment);
            }
        }
    }

    @Transactional
    public void update(Long id, ContractDTO dto) {
        log.info("合同更新 id={}, type={}, isCompleted={}", id, dto.getType(), dto.getIsCompleted());
        // 检查合同编号是否与其他合同重复
        if (dto.getContractNo() != null && !dto.getContractNo().isEmpty()) {
            Long duplicateCount = contractMapper.selectCount(
                new LambdaQueryWrapper<Contract>()
                    .eq(Contract::getContractNo, dto.getContractNo())
                    .ne(Contract::getId, id)
            );
            if (duplicateCount > 0) {
                throw new BusinessException(BizErrorCode.CONTRACT_NO_DUPLICATE, "合同编号 " + dto.getContractNo() + " 已存在");
            }
        }
        // 使用 LambdaUpdateWrapper 强制更新所有字段（包括 null），避免 MyBatis Plus NOT_NULL 策略跳过空值
        LambdaUpdateWrapper<Contract> wrapper = new LambdaUpdateWrapper<>();
        wrapper.eq(Contract::getId, id)
               .set(Contract::getContractNo, dto.getContractNo())
               .set(Contract::getProjectName, dto.getProjectName())
               .set(Contract::getRepairContent, dto.getRepairContent())
               .set(Contract::getSignUnit, dto.getSignUnit())
               .set(Contract::getType, dto.getType())
               .set(Contract::getIsCompleted, dto.getIsCompleted())
               .set(Contract::getSignDate, dto.getSignDate())
               .set(Contract::getRemark, dto.getRemark())
               .set(Contract::getAmount, dto.getTotalAmount())
               .set(Contract::getContactName, dto.getContactName())
               .set(Contract::getContactPhone, dto.getContactPhone())
               .set(Contract::getContactIdCard, dto.getContactIdCard());
        contractMapper.update(null, wrapper);

        // 删除旧明细，插入新明细
        contractItemMapper.delete(new LambdaQueryWrapper<ContractItem>()
                .eq(ContractItem::getContractId, id));
        if (dto.getItems() != null && !dto.getItems().isEmpty()) {
            for (ContractDTO.ContractItemDTO itemDto : dto.getItems()) {
                ContractItem item = new ContractItem();
                item.setContractId(id);
                item.setProjectName(itemDto.getProjectName());
                item.setUnit(itemDto.getUnit());
                item.setQuantity(itemDto.getQuantity());
                item.setUnitPrice(itemDto.getUnitPrice());
                item.setProjectContent(itemDto.getProjectContent());
                item.setRemark(itemDto.getRemark());
                item.setAmount(itemDto.getAmount());
                contractItemMapper.insert(item);
            }
        }

        // 删除旧附件，插入新附件
        contractAttachmentMapper.delete(new LambdaQueryWrapper<ContractAttachment>()
                .eq(ContractAttachment::getContractId, id));
        if (dto.getAttachments() != null && !dto.getAttachments().isEmpty()) {
            for (ContractDTO.ContractAttachmentDTO attDto : dto.getAttachments()) {
                ContractAttachment attachment = new ContractAttachment();
                attachment.setContractId(id);
                attachment.setFileName(attDto.getName());
                attachment.setFileUrl(attDto.getUrl());
                attachment.setFileSize(attDto.getSize());
                attachment.setCategory(attDto.getCategory());
                contractAttachmentMapper.insert(attachment);
            }
        }
    }

    @Transactional
    public void delete(Long id) {
        contractItemMapper.delete(new LambdaQueryWrapper<ContractItem>()
                .eq(ContractItem::getContractId, id));
        contractAttachmentMapper.delete(new LambdaQueryWrapper<ContractAttachment>()
                .eq(ContractAttachment::getContractId, id));
        contractMapper.deleteById(id);
    }

    public void renameAttachment(Long id, String newName) {
        if (newName == null || newName.trim().isEmpty()) {
            throw new BusinessException(BizErrorCode.ATTACHMENT_NAME_EMPTY);
        }
        ContractAttachment attachment = contractAttachmentMapper.selectById(id);
        if (attachment == null) {
            throw new BusinessException(BizErrorCode.ATTACHMENT_NOT_FOUND);
        }
        attachment.setFileName(newName.trim());
        contractAttachmentMapper.updateById(attachment);
    }

    public byte[] exportContractList(String keyword) {
        List<Contract> list = list(keyword);
        try (org.apache.poi.xssf.usermodel.XSSFWorkbook wb = new org.apache.poi.xssf.usermodel.XSSFWorkbook()) {
            org.apache.poi.ss.usermodel.Sheet sheet = wb.createSheet("合同清单");
            org.apache.poi.ss.usermodel.Row header = sheet.createRow(0);
            String[] cols = {"合同编号","项目名称","签约单位","类型","状态","签订日期","金额","备注"};
            for (int i = 0; i < cols.length; i++) header.createCell(i).setCellValue(cols[i]);

            int rowIdx = 1;
            for (Contract c : list) {
                org.apache.poi.ss.usermodel.Row row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(c.getContractNo() != null ? c.getContractNo() : "");
                row.createCell(1).setCellValue(c.getProjectName() != null ? c.getProjectName() : "");
                row.createCell(2).setCellValue(c.getSignUnit() != null ? c.getSignUnit() : "");
                row.createCell(3).setCellValue(c.getType() != null ? c.getType() : "");
                row.createCell(4).setCellValue(c.getIsCompleted() != null ? c.getIsCompleted() : "");
                row.createCell(5).setCellValue(c.getSignDate() != null ? c.getSignDate().toString() : "");
                row.createCell(6).setCellValue(c.getAmount() != null ? c.getAmount().toString() : "");
                row.createCell(7).setCellValue(c.getRemark() != null ? c.getRemark() : "");
            }
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            wb.write(bos);
            return bos.toByteArray();
        } catch (Exception ex) {
            log.error("导出合同清单失败", ex);
            throw new RuntimeException("导出失败");
        }
    }
}
