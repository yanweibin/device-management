package com.device.service;

import com.device.dto.CraneUsageDTO;
import com.device.entity.CraneUsageRecord;
import com.device.entity.CraneUsageSession;
import com.device.mapper.CraneUsageRecordMapper;
import com.device.mapper.CraneUsageSessionMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * CraneUsageService 单元测试
 * 覆盖：新增/更新/删除/详情时正确调用结算时段服务
 */
class CraneUsageServiceTest {

    private CraneUsageRecordMapper recordMapper;
    private CraneUsageSessionMapper sessionMapper;
    private CraneUsageSettlementPeriodService settlementPeriodService;
    private CraneUsageService craneUsageService;

    @BeforeEach
    void setUp() {
        recordMapper = mock(CraneUsageRecordMapper.class);
        sessionMapper = mock(CraneUsageSessionMapper.class);
        settlementPeriodService = mock(CraneUsageSettlementPeriodService.class);
        craneUsageService = new CraneUsageService(recordMapper, sessionMapper, settlementPeriodService);
    }

    private CraneUsageDTO.SessionDTO sessionDto(String start, String end) {
        CraneUsageDTO.SessionDTO dto = new CraneUsageDTO.SessionDTO();
        dto.setStartTime(LocalTime.parse(start));
        dto.setEndTime(LocalTime.parse(end));
        dto.setOperator("test");
        return dto;
    }

    @Test
    @DisplayName("新增记录时保存 sessions 并调用结算时段生成")
    void testCreateRecordCallsSettlementGeneration() {
        CraneUsageDTO.CreateRequest req = new CraneUsageDTO.CreateRequest();
        req.setUseDate(LocalDate.now());
        req.setPlateNo("沪A12345");
        req.setWorkshop("车间A");
        req.setSessions(List.of(sessionDto("08:00", "09:00")));

        when(recordMapper.insert(any(CraneUsageRecord.class))).thenAnswer(inv -> {
            CraneUsageRecord record = inv.getArgument(0);
            record.setId(1L);
            return 1;
        });

        Long id = craneUsageService.createRecord(req);

        assertEquals(1L, id);
        verify(recordMapper).insert(any(CraneUsageRecord.class));
        verify(sessionMapper).insert(any(CraneUsageSession.class));
        verify(settlementPeriodService).generateAndSave(eq(1L), anyList(), anyMap());
    }

    @Test
    @DisplayName("更新记录时先删除旧 sessions 再重新生成结算时段")
    void testUpdateRecordCallsSettlementGeneration() {
        CraneUsageDTO.CreateRequest req = new CraneUsageDTO.CreateRequest();
        req.setUseDate(LocalDate.now());
        req.setPlateNo("沪A12345");
        req.setWorkshop("车间A");
        req.setSessions(List.of(sessionDto("09:00", "10:00")));

        CraneUsageRecord existing = new CraneUsageRecord();
        existing.setId(1L);
        when(recordMapper.selectById(1L)).thenReturn(existing);

        craneUsageService.updateRecord(1L, req);

        verify(sessionMapper).delete(any());
        verify(sessionMapper).insert(any(CraneUsageSession.class));
        verify(settlementPeriodService).generateAndSave(eq(1L), anyList(), anyMap());
    }

    @Test
    @DisplayName("删除记录时先删除结算时段再删除 sessions 和 record")
    void testDeleteRecordCallsSettlementCleanup() {
        CraneUsageRecord existing = new CraneUsageRecord();
        existing.setId(1L);
        when(recordMapper.selectById(1L)).thenReturn(existing);

        craneUsageService.deleteRecord(1L);

        InOrder inOrder = inOrder(settlementPeriodService, sessionMapper, recordMapper);
        inOrder.verify(settlementPeriodService).deleteByRecordId(1L);
        inOrder.verify(sessionMapper).delete(any());
        inOrder.verify(recordMapper).deleteById(1L);
    }

    @Test
    @DisplayName("详情接口返回结算时段列表")
    void testGetRecordDetailIncludesSettlementPeriods() {
        CraneUsageRecord record = new CraneUsageRecord();
        record.setId(1L);
        record.setUseDate(LocalDate.now());
        record.setPlateNo("沪A12345");

        when(recordMapper.selectById(1L)).thenReturn(record);
        when(sessionMapper.selectList(any())).thenReturn(Collections.emptyList());

        CraneUsageDTO.SettlementPeriodDTO period = new CraneUsageDTO.SettlementPeriodDTO();
        period.setSequenceNo(1);
        period.setStartTime(LocalTime.of(8, 0));
        period.setEndTime(LocalTime.of(9, 0));
        period.setTotalDurationHours(new BigDecimal("1.00"));
        when(settlementPeriodService.getByRecordId(1L)).thenReturn(List.of(period));

        CraneUsageDTO.RecordDTO detail = craneUsageService.getRecordDetail(1L);

        assertNotNull(detail);
        assertEquals(1, detail.getSettlementPeriods().size());
        assertEquals(LocalTime.of(8, 0), detail.getSettlementPeriods().get(0).getStartTime());
        verify(settlementPeriodService).getByRecordId(1L);
    }
}
