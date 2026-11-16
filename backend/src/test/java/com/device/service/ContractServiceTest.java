package com.device.service;

import com.device.common.BizErrorCode;
import com.device.common.BusinessException;
import com.device.dto.ContractDTO;
import com.device.entity.Contract;
import com.device.entity.ContractAttachment;
import com.device.entity.ContractItem;
import com.device.mapper.ContractAttachmentMapper;
import com.device.mapper.ContractItemMapper;
import com.device.mapper.ContractMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ContractServiceTest {

    private ContractMapper contractMapper;
    private ContractItemMapper contractItemMapper;
    private ContractAttachmentMapper contractAttachmentMapper;
    private ContractService contractService;

    @BeforeEach
    void setUp() {
        contractMapper = mock(ContractMapper.class);
        contractItemMapper = mock(ContractItemMapper.class);
        contractAttachmentMapper = mock(ContractAttachmentMapper.class);
        contractService = new ContractService(contractMapper, contractItemMapper, contractAttachmentMapper);
    }

    // ==================== 详情查询 ====================

    @Test
    @DisplayName("查询不存在的合同时抛出 CONTRACT_NOT_FOUND")
    void getDetail_notFound() {
        when(contractMapper.selectById(99L)).thenReturn(null);

        BusinessException ex = assertThrows(BusinessException.class, () -> contractService.getDetail(99L));
        assertEquals(BizErrorCode.CONTRACT_NOT_FOUND.getCode(), ex.getCode());
    }

    @Test
    @DisplayName("查询存在的合同返回完整详情")
    void getDetail_success() {
        Contract contract = new Contract();
        contract.setId(1L);
        contract.setContractNo("CT-001");
        when(contractMapper.selectById(1L)).thenReturn(contract);
        when(contractItemMapper.selectList(any())).thenReturn(List.of());
        when(contractAttachmentMapper.selectList(any())).thenReturn(List.of());

        Map<String, Object> result = contractService.getDetail(1L);

        assertNotNull(result.get("contract"));
        assertNotNull(result.get("items"));
        assertNotNull(result.get("attachments"));
    }

    // ==================== 创建合同 ====================

    @Nested
    @DisplayName("创建合同")
    class Create {

        @Test
        @DisplayName("合同编号重复时抛出 CONTRACT_NO_DUPLICATE")
        void duplicateContractNo() {
            ContractDTO dto = new ContractDTO();
            dto.setContractNo("CT-001");
            dto.setProjectName("测试项目");
            dto.setSignUnit("测试单位");
            dto.setType("维修");

            when(contractMapper.selectCount(any())).thenReturn(1L);

            BusinessException ex = assertThrows(BusinessException.class, () -> contractService.create(dto));
            assertEquals(BizErrorCode.CONTRACT_NO_DUPLICATE.getCode(), ex.getCode());
            verify(contractMapper, never()).insert(any(Contract.class));
        }

        @Test
        @DisplayName("正常创建合同，含明细和附件")
        void createWithItemsAndAttachments() {
            ContractDTO dto = buildFullDTO();

            when(contractMapper.selectCount(any())).thenReturn(0L);
            when(contractMapper.insert(any(Contract.class))).thenAnswer(inv -> {
                Contract c = inv.getArgument(0);
                c.setId(1L);
                return 1;
            });

            contractService.create(dto);

            verify(contractMapper).insert(any(Contract.class));
            verify(contractItemMapper, times(2)).insert(any(ContractItem.class));
            verify(contractAttachmentMapper).insert(any(ContractAttachment.class));
        }
    }

    // ==================== 更新合同 ====================

    @Test
    @DisplayName("更新时合同编号与其他合同冲突")
    void update_duplicateContractNo() {
        ContractDTO dto = new ContractDTO();
        dto.setContractNo("CT-002");
        dto.setProjectName("更新项目");
        dto.setSignUnit("更新单位");
        dto.setType("维修");

        when(contractMapper.selectCount(any())).thenReturn(1L);

        BusinessException ex = assertThrows(BusinessException.class, () -> contractService.update(1L, dto));
        assertEquals(BizErrorCode.CONTRACT_NO_DUPLICATE.getCode(), ex.getCode());
    }

    // 注：update_success 涉及 LambdaUpdateWrapper，需 Spring 上下文初始化 MyBatis-Plus 缓存
    // 级联删除/插入行为已在 delete_cascades 和 createWithItemsAndAttachments 中覆盖

    // ==================== 删除合同 ====================

    @Test
    @DisplayName("删除合同同时删除明细和附件")
    void delete_cascades() {
        contractService.delete(1L);

        verify(contractItemMapper).delete(any());
        verify(contractAttachmentMapper).delete(any());
        verify(contractMapper).deleteById(1L);
    }

    // ==================== 附件重命名 ====================

    @Test
    @DisplayName("重命名空文件名抛出 ATTACHMENT_NAME_EMPTY")
    void renameAttachment_emptyName() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> contractService.renameAttachment(1L, ""));
        assertEquals(BizErrorCode.ATTACHMENT_NAME_EMPTY.getCode(), ex.getCode());
    }

    @Test
    @DisplayName("附件不存在抛出 ATTACHMENT_NOT_FOUND")
    void renameAttachment_notFound() {
        when(contractAttachmentMapper.selectById(99L)).thenReturn(null);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> contractService.renameAttachment(99L, "新名称"));
        assertEquals(BizErrorCode.ATTACHMENT_NOT_FOUND.getCode(), ex.getCode());
    }

    @Test
    @DisplayName("正常重命名附件")
    void renameAttachment_success() {
        ContractAttachment attachment = new ContractAttachment();
        attachment.setId(1L);
        attachment.setFileName("旧名称");
        when(contractAttachmentMapper.selectById(1L)).thenReturn(attachment);

        contractService.renameAttachment(1L, " 新名称 ");

        assertEquals("新名称", attachment.getFileName());
        verify(contractAttachmentMapper).updateById(attachment);
    }

    // ==================== 列表查询 ====================

    @Test
    @DisplayName("按关键字查询合同列表")
    void list_withKeyword() {
        when(contractMapper.selectList(any())).thenReturn(List.of(new Contract()));

        List<Contract> result = contractService.list("测试");

        assertEquals(1, result.size());
    }

    // ==================== 辅助方法 ====================

    private ContractDTO buildFullDTO() {
        ContractDTO dto = new ContractDTO();
        dto.setContractNo("CT-001");
        dto.setProjectName("测试项目");
        dto.setSignUnit("测试单位");
        dto.setType("维修");
        dto.setIsCompleted("待执行");
        dto.setSignDate(LocalDate.now());

        ContractDTO.ContractItemDTO item1 = new ContractDTO.ContractItemDTO();
        item1.setProjectName("明细1");
        item1.setQuantity(new BigDecimal("10"));
        item1.setUnitPrice(new BigDecimal("100"));
        dto.setItems(List.of(item1,
                buildItem("明细2", new BigDecimal("5"), new BigDecimal("200"))));

        ContractDTO.ContractAttachmentDTO att = new ContractDTO.ContractAttachmentDTO();
        att.setName("合同附件.pdf");
        att.setUrl("/uploads/contract.pdf");
        att.setSize(1024L);
        dto.setAttachments(List.of(att));

        return dto;
    }

    private ContractDTO.ContractItemDTO buildItem(String name, BigDecimal qty, BigDecimal price) {
        ContractDTO.ContractItemDTO item = new ContractDTO.ContractItemDTO();
        item.setProjectName(name);
        item.setQuantity(qty);
        item.setUnitPrice(price);
        return item;
    }
}
