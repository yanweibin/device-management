package com.device.service;

import com.device.dto.CraneUsageDTO;
import com.device.entity.CraneUsageSession;
import com.device.entity.CraneUsageSettlementPeriod;
import com.device.mapper.CraneUsageSessionMapper;
import com.device.mapper.CraneUsageSettlementPeriodMapper;
import com.device.mapper.CraneUsageSettlementPeriodSessionMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * 吊车使用记录结算时段计算回归测试
 */
@ExtendWith(MockitoExtension.class)
class CraneUsageSettlementPeriodServiceTest {

    @Mock
    private CraneUsageSettlementPeriodMapper periodMapper;

    @Mock
    private CraneUsageSettlementPeriodSessionMapper linkMapper;

    @Mock
    private CraneUsageSessionMapper sessionMapper;

    @InjectMocks
    private CraneUsageSettlementPeriodService service;

    private static final Long RECORD_ID = 1L;

    @BeforeEach
    void setUp() {
        when(periodMapper.selectByRecordId(any())).thenReturn(Collections.emptyList());
    }

    private CraneUsageSession session(Long id, String start, String end) {
        CraneUsageSession s = new CraneUsageSession();
        s.setId(id);
        s.setRecordId(RECORD_ID);
        s.setStartTime(LocalTime.parse(start));
        s.setEndTime(LocalTime.parse(end));
        s.setOperator("operator" + id);
        s.setContent("content" + id);
        return s;
    }

    private CraneUsageSession session(Long id, String start, String end, String startPhoto, String endPhoto) {
        CraneUsageSession s = session(id, start, end);
        s.setStartPhotoUrl(startPhoto);
        s.setEndPhotoUrl(endPhoto);
        return s;
    }

    private List<CraneUsageSettlementPeriod> captureInsertedPeriods() {
        ArgumentCaptor<CraneUsageSettlementPeriod> captor = ArgumentCaptor.forClass(CraneUsageSettlementPeriod.class);
        verify(periodMapper, atLeast(0)).insert(captor.capture());
        return captor.getAllValues();
    }

    @Test
    void singleSession_generatesOnePeriod() {
        List<CraneUsageSession> sessions = List.of(
                session(1L, "08:00", "09:00", "start.jpg", "end.jpg")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(1);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(8, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(9, 0));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("1.00"));
        assertThat(periods.get(0).getStartPhotoUrl()).isEqualTo("start.jpg");
        assertThat(periods.get(0).getEndPhotoUrl()).isEqualTo("end.jpg");
        assertThat(periods.get(0).getIncludedSessionCount()).isEqualTo(1);
    }

    @Test
    void consecutiveSessions_mergeIntoOnePeriod() {
        // 8:00-9:00 与 9:30-10:40 合并为 8:00-10:40，累计 2.67h
        List<CraneUsageSession> sessions = List.of(
                session(1L, "08:00", "09:00"),
                session(2L, "09:30", "10:40")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(1);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(8, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(10, 40));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("2.67"));
        assertThat(periods.get(0).getIncludedSessionCount()).isEqualTo(2);
    }

    @Test
    void gapLargerThanTwoHours_splitsIntoTwoPeriods() {
        List<CraneUsageSession> sessions = List.of(
                session(1L, "08:00", "09:00"),
                session(2L, "11:30", "12:30")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(2);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(8, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(9, 0));
        assertThat(periods.get(1).getStartTime()).isEqualTo(LocalTime.of(11, 30));
        assertThat(periods.get(1).getEndTime()).isEqualTo(LocalTime.of(12, 30));
    }

    @Test
    void lunchBreak_splitPeriodsAcrossLunch() {
        // 12:00-12:30 与 13:30-14:30：间隙 12:30-13:30 全程在午休内
        // 午休是硬分割线 → 应拆分为 2 个结算时段
        List<CraneUsageSession> sessions = List.of(
                session(1L, "12:00", "12:30"),
                session(2L, "13:30", "14:30")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(2);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(12, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(12, 30));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("0.50"));
        assertThat(periods.get(1).getStartTime()).isEqualTo(LocalTime.of(13, 30));
        assertThat(periods.get(1).getEndTime()).isEqualTo(LocalTime.of(14, 30));
        assertThat(periods.get(1).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("1.00"));
    }

    @Test
    void afternoonSessions_lunchOverlapInGap_splitIntoTwoPeriods() {
        // Bug 回归: Session 1: 12:13-13:15, Session 2: 13:42-17:45
        // 间隙 13:15-13:42，其中 13:15-13:30 与午休重叠
        // 午休是硬分割线 → 应拆分为 2 个结算时段
        List<CraneUsageSession> sessions = List.of(
                session(1L, "12:13", "13:15"),
                session(2L, "13:42", "17:45")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(2);
        // Period 1: 12:13-13:15 = 62min = 1.03h
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(12, 13));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(13, 15));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("1.03"));
        assertThat(periods.get(0).getIncludedSessionCount()).isEqualTo(1);
        // Period 2: 13:42-17:45 = 243min = 4.05h
        assertThat(periods.get(1).getStartTime()).isEqualTo(LocalTime.of(13, 42));
        assertThat(periods.get(1).getEndTime()).isEqualTo(LocalTime.of(17, 45));
        assertThat(periods.get(1).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("4.05"));
        assertThat(periods.get(1).getIncludedSessionCount()).isEqualTo(1);
    }

    @Test
    void crossLunchSessionParticipatesInAmMerge() {
        // 11:30-12:30 开始时间 < 12:00 归入上午，与 10:00-11:00 合并
        List<CraneUsageSession> sessions = List.of(
                session(1L, "10:00", "11:00"),
                session(2L, "11:30", "12:30")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(1);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(10, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(12, 30));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("2.50"));
    }

    @Test
    void halfDayBoundary_pmSessionDoesNotMergeWithAm() {
        List<CraneUsageSession> sessions = List.of(
                session(1L, "10:00", "11:00"),
                session(2L, "12:00", "13:00")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(2);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(10, 0));
        assertThat(periods.get(1).getStartTime()).isEqualTo(LocalTime.of(12, 0));
    }

    @Test
    void missingPhotos_preservePeriodsWithoutError() {
        List<CraneUsageSession> sessions = List.of(
                session(1L, "08:00", "09:00", null, null)
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(1);
        assertThat(periods.get(0).getStartPhotoUrl()).isNull();
        assertThat(periods.get(0).getEndPhotoUrl()).isNull();
    }

    @Test
    void photoBinding_usesFirstStartAndLastEndPhotos() {
        List<CraneUsageSession> sessions = List.of(
                session(1L, "08:00", "09:00", "s1.jpg", "e1.jpg"),
                session(2L, "09:30", "10:40", "s2.jpg", "e2.jpg")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods.get(0).getStartPhotoUrl()).isEqualTo("s1.jpg");
        assertThat(periods.get(0).getEndPhotoUrl()).isEqualTo("e2.jpg");
    }

    @Test
    void emptySessions_generatesNoPeriods() {
        List<CraneUsageSession> sessions = Collections.emptyList();

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        verify(periodMapper, never()).insert(any(CraneUsageSettlementPeriod.class));
    }

    @Test
    void nullSessions_generatesNoPeriods() {
        service.generateAndSave(RECORD_ID, null, Collections.emptyMap());

        verify(periodMapper, never()).insert(any(CraneUsageSettlementPeriod.class));
    }

    @Test
    void threeSessions_mixedGaps_lunchSplitsFirstThenMergeRemaining() {
        // 12:00-12:30, 13:30-14:30, 15:00-16:00
        // Gap1 12:30-13:30 全在午休 → 强制分拆为 Period1 (12:00-12:30)
        // Gap2 14:30-15:00 不在午休 → Period2 合并 13:30-14:30 + 15:00-16:00
        List<CraneUsageSession> sessions = List.of(
                session(1L, "12:00", "12:30"),
                session(2L, "13:30", "14:30"),
                session(3L, "15:00", "16:00")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(2);
        // Period 1: 12:00-12:30
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(12, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(12, 30));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("0.50"));
        // Period 2: 13:30-16:00 (合并 session 2+3)
        assertThat(periods.get(1).getStartTime()).isEqualTo(LocalTime.of(13, 30));
        assertThat(periods.get(1).getEndTime()).isEqualTo(LocalTime.of(16, 0));
        assertThat(periods.get(1).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("2.50"));
        assertThat(periods.get(1).getIncludedSessionCount()).isEqualTo(2);
    }

    @Test
    void gapStartsBeforeLunchEndsAfterLunch_splitAcrossLunch() {
        // 12:00-13:00, 14:00-14:30
        // Gap: 13:00-14:00，其中 13:00-13:30 与午休重叠
        // 午休是硬分割线 → 拆分为 2 个结算时段
        List<CraneUsageSession> sessions = List.of(
                session(1L, "12:00", "13:00"),
                session(2L, "14:00", "14:30")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(2);
        // Period 1: 12:00-13:00
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(12, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(13, 0));
        assertThat(periods.get(0).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("1.00"));
        // Period 2: 14:00-14:30
        assertThat(periods.get(1).getStartTime()).isEqualTo(LocalTime.of(14, 0));
        assertThat(periods.get(1).getEndTime()).isEqualTo(LocalTime.of(14, 30));
        assertThat(periods.get(1).getTotalDurationHours()).isEqualByComparingTo(new BigDecimal("0.50"));
    }

    @Test
    void overlappingSessions_extendsEndTime() {
        List<CraneUsageSession> sessions = List.of(
                session(1L, "08:00", "10:00"),
                session(2L, "09:00", "09:30")
        );

        service.generateAndSave(RECORD_ID, sessions, Collections.emptyMap());

        List<CraneUsageSettlementPeriod> periods = captureInsertedPeriods();
        assertThat(periods).hasSize(1);
        assertThat(periods.get(0).getStartTime()).isEqualTo(LocalTime.of(8, 0));
        assertThat(periods.get(0).getEndTime()).isEqualTo(LocalTime.of(10, 0));
    }

    @Test
    void deleteByRecordId_deletesLinksThenPeriods() {
        CraneUsageSettlementPeriod period = new CraneUsageSettlementPeriod();
        period.setId(100L);
        when(periodMapper.selectByRecordId(RECORD_ID)).thenReturn(List.of(period));

        service.deleteByRecordId(RECORD_ID);

        verify(linkMapper).deleteByPeriodId(100L);
        verify(periodMapper).deleteByRecordId(RECORD_ID);
    }
}
