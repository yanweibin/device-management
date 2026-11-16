import { describe, it } from 'node:test'
import assert from 'node:assert'
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat.js'

dayjs.extend(customParseFormat)

// 复刻 frontend/src/utils/settlementPeriodCalculator.js 核心逻辑用于回归验证
const DEFAULT_SETTLEMENT_CONFIG = {
  lunchStart: '12:00',
  lunchEnd: '13:30',
  amEnd: '12:00',
  pmStart: '13:30',
  maxGapMinutes: 120,
}

function normalizeTime(value) {
  if (!value) return null
  if (dayjs.isDayjs(value)) return value
  if (typeof value === 'string') {
    const parsed = dayjs(value, 'HH:mm')
    return parsed.isValid() ? parsed : null
  }
  const parsed = dayjs(value)
  return parsed.isValid() ? parsed : null
}

function halfDayOf(session, config) {
  if (!session.startTime) return null
  const amEnd = dayjs(config.amEnd, 'HH:mm')
  return session.startTime.isBefore(amEnd) ? 'am' : 'pm'
}

function overlapMinutes(aStart, aEnd, bStart, bEnd) {
  const start = aStart.isAfter(bStart) ? aStart : bStart
  const end = aEnd.isBefore(bEnd) ? aEnd : bEnd
  if (end.isAfter(start)) {
    return end.diff(start, 'minute')
  }
  return 0
}

function effectiveGap(prevEnd, nextStart, config) {
  const actualGap = nextStart.diff(prevEnd, 'minute')
  if (actualGap <= 0) return 0
  const lunchStart = dayjs(config.lunchStart, 'HH:mm')
  const lunchEnd = dayjs(config.lunchEnd, 'HH:mm')
  const lunchOverlap = overlapMinutes(prevEnd, nextStart, lunchStart, lunchEnd)
  // 午休是硬分割线：间隙含午休则强制分拆，阻止跨午休合并
  if (lunchOverlap > 0) {
    return config.maxGapMinutes + 1
  }
  return actualGap
}

function currentPeriodEnd(period) {
  return period.includedSessions.reduce((maxEnd, session) => {
    return session.endTime && session.endTime.isAfter(maxEnd) ? session.endTime : maxEnd
  }, period.includedSessions[0].endTime)
}

function finalizePeriod(period, sequenceNo, config) {
  const sorted = [...period.includedSessions].sort((a, b) => {
    const startDiff = a.startTime.valueOf() - b.startTime.valueOf()
    if (startDiff !== 0) return startDiff
    return a.endTime.valueOf() - b.endTime.valueOf()
  })

  const startTime = sorted[0].startTime
  const endTime = sorted.reduce((maxEnd, session) => {
    return session.endTime && session.endTime.isAfter(maxEnd) ? session.endTime : maxEnd
  }, sorted[0].endTime)

  const firstSession = sorted[0]
  const lastSession = sorted.reduce((latest, session) => {
    if (!session.endTime) return latest
    if (!latest.endTime) return session
    return session.endTime.isAfter(latest.endTime) ? session : latest
  }, sorted[0])

  const minutes = endTime.diff(startTime, 'minute')

  // 扣除每个相邻 session 间隙中与午休时段重叠的时间
  const lunchStart = dayjs(config.lunchStart, 'HH:mm')
  const lunchEnd = dayjs(config.lunchEnd, 'HH:mm')
  let adjustedMinutes = minutes
  for (let i = 0; i < sorted.length - 1; i++) {
    const gapStart = sorted[i].endTime
    const gapEnd = sorted[i + 1].startTime
    if (gapStart && gapEnd && gapStart.isBefore(gapEnd)) {
      const lunchOverlap = overlapMinutes(gapStart, gapEnd, lunchStart, lunchEnd)
      adjustedMinutes -= lunchOverlap
    }
  }

  const totalDurationHours = Math.round((adjustedMinutes / 60) * 100) / 100

  return {
    ...period,
    sequenceNo,
    startTime,
    endTime,
    totalDurationHours,
    includedSessionCount: sorted.length,
    includedSessions: sorted,
    startPhotoUrl: firstSession.startPhotoUrl,
    endPhotoUrl: lastSession.endPhotoUrl,
  }
}

function calculate(sessions, config = DEFAULT_SETTLEMENT_CONFIG) {
  const warnings = []

  if (!sessions || sessions.length === 0) {
    return { periods: [], warnings }
  }

  const normalized = sessions
    .map((session, index) => ({
      ...session,
      key: session.key || `session-${index}`,
      startTime: normalizeTime(session.startTime),
      endTime: normalizeTime(session.endTime),
    }))
    .filter(
      (session) =>
        session.startTime &&
        session.startTime.isValid() &&
        session.endTime &&
        session.endTime.isValid()
    )

  if (normalized.length === 0) {
    return { periods: [], warnings }
  }

  const morning = normalized.filter((session) => halfDayOf(session, config) === 'am')
  const afternoon = normalized.filter((session) => halfDayOf(session, config) === 'pm')
  const groups = [morning, afternoon]

  const periods = []
  let sequenceNo = 1

  for (const group of groups) {
    if (group.length === 0) continue

    const sorted = [...group].sort((a, b) => {
      const startDiff = a.startTime.valueOf() - b.startTime.valueOf()
      if (startDiff !== 0) return startDiff
      return a.endTime.valueOf() - b.endTime.valueOf()
    })

    let currentPeriod = { includedSessions: [sorted[0]] }

    for (let i = 1; i < sorted.length; i++) {
      const nextSession = sorted[i]
      const currentEnd = currentPeriodEnd(currentPeriod)

      if (nextSession.startTime.isBefore(currentEnd)) {
        currentPeriod.includedSessions.push(nextSession)
      } else {
        const gap = effectiveGap(currentEnd, nextSession.startTime, config)
        if (gap <= config.maxGapMinutes) {
          currentPeriod.includedSessions.push(nextSession)
        } else {
          const finalized = finalizePeriod(currentPeriod, sequenceNo, config)
          periods.push(finalized)
          sequenceNo += 1
          currentPeriod = { includedSessions: [nextSession] }
        }
      }
    }

    const finalized = finalizePeriod(currentPeriod, sequenceNo, config)
    periods.push(finalized)
    sequenceNo += 1
  }

  periods.forEach((period) => {
    if (!period.startPhotoUrl) {
      warnings.push(`结算时段 #${period.sequenceNo} 缺少开始照片`)
    }
    if (!period.endPhotoUrl) {
      warnings.push(`结算时段 #${period.sequenceNo} 缺少结束照片`)
    }
  })

  return { periods, warnings }
}

function session(key, start, end, startPhoto, endPhoto) {
  return {
    key,
    startTime: dayjs(start, 'HH:mm'),
    endTime: dayjs(end, 'HH:mm'),
    startPhotoUrl: startPhoto || null,
    endPhotoUrl: endPhoto || null,
  }
}

describe('frontend settlementPeriodCalculator verification', () => {
  it('single session generates one period', () => {
    const { periods } = calculate([session('s1', '08:00', '09:00', 'start.jpg', 'end.jpg')])
    assert.strictEqual(periods.length, 1)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '08:00')
    assert.strictEqual(periods[0].endTime.format('HH:mm'), '09:00')
    assert.strictEqual(periods[0].totalDurationHours, 1.0)
    assert.strictEqual(periods[0].startPhotoUrl, 'start.jpg')
    assert.strictEqual(periods[0].endPhotoUrl, 'end.jpg')
  })

  it('consecutive sessions merge into one period', () => {
    const { periods } = calculate([
      session('s1', '08:00', '09:00'),
      session('s2', '09:30', '10:40'),
    ])
    assert.strictEqual(periods.length, 1)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '08:00')
    assert.strictEqual(periods[0].endTime.format('HH:mm'), '10:40')
    assert.strictEqual(periods[0].totalDurationHours, 2.67)
    assert.strictEqual(periods[0].includedSessionCount, 2)
  })

  it('gap larger than two hours splits', () => {
    const { periods } = calculate([
      session('s1', '08:00', '09:00'),
      session('s2', '11:30', '12:30'),
    ])
    assert.strictEqual(periods.length, 2)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '08:00')
    assert.strictEqual(periods[1].startTime.format('HH:mm'), '11:30')
  })

  it('lunch break splits periods across noon', () => {
    // 12:00-12:30 与 13:30-14:30 间隙全程在午休 → 拆分为 2 个结算时段
    const { periods } = calculate([
      session('s1', '12:00', '12:30'),
      session('s2', '13:30', '14:30'),
    ])
    assert.strictEqual(periods.length, 2)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '12:00')
    assert.strictEqual(periods[0].endTime.format('HH:mm'), '12:30')
    assert.strictEqual(periods[0].totalDurationHours, 0.5)
    assert.strictEqual(periods[1].startTime.format('HH:mm'), '13:30')
    assert.strictEqual(periods[1].endTime.format('HH:mm'), '14:30')
    assert.strictEqual(periods[1].totalDurationHours, 1.0)
  })

  it('afternoon sessions with lunch overlap in gap split into two periods', () => {
    // Bug 回归: 12:13-13:15 + 13:42-17:45 间隙含午休 → 拆分为 2 个结算时段
    const { periods } = calculate([
      session('s1', '12:13', '13:15'),
      session('s2', '13:42', '17:45'),
    ])
    assert.strictEqual(periods.length, 2)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '12:13')
    assert.strictEqual(periods[0].endTime.format('HH:mm'), '13:15')
    assert.strictEqual(periods[0].totalDurationHours, 1.03)
    assert.strictEqual(periods[1].startTime.format('HH:mm'), '13:42')
    assert.strictEqual(periods[1].endTime.format('HH:mm'), '17:45')
    assert.strictEqual(periods[1].totalDurationHours, 4.05)
  })

  it('cross-lunch session participates in AM merge', () => {
    const { periods } = calculate([
      session('s1', '10:00', '11:00'),
      session('s2', '11:30', '12:30'),
    ])
    assert.strictEqual(periods.length, 1)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '10:00')
    assert.strictEqual(periods[0].endTime.format('HH:mm'), '12:30')
  })

  it('half-day boundary prevents AM/PM merge', () => {
    const { periods } = calculate([
      session('s1', '10:00', '11:00'),
      session('s2', '12:00', '13:00'),
    ])
    assert.strictEqual(periods.length, 2)
    assert.strictEqual(periods[0].startTime.format('HH:mm'), '10:00')
    assert.strictEqual(periods[1].startTime.format('HH:mm'), '12:00')
  })

  it('missing photos generate warnings without errors', () => {
    const { periods, warnings } = calculate([session('s1', '08:00', '09:00')])
    assert.strictEqual(periods.length, 1)
    assert.strictEqual(periods[0].startPhotoUrl, null)
    assert.strictEqual(periods[0].endPhotoUrl, null)
    assert.strictEqual(warnings.length, 2)
  })

  it('photo binding uses first start and last end photos', () => {
    const { periods } = calculate([
      session('s1', '08:00', '09:00', 's1.jpg', 'e1.jpg'),
      session('s2', '09:30', '10:40', 's2.jpg', 'e2.jpg'),
    ])
    assert.strictEqual(periods[0].startPhotoUrl, 's1.jpg')
    assert.strictEqual(periods[0].endPhotoUrl, 'e2.jpg')
  })

  it('empty sessions return empty periods', () => {
    const { periods } = calculate([])
    assert.strictEqual(periods.length, 0)
  })

  it('overlapping sessions extend end time', () => {
    const { periods } = calculate([
      session('s1', '08:00', '10:00'),
      session('s2', '09:00', '09:30'),
    ])
    assert.strictEqual(periods.length, 1)
    assert.strictEqual(periods[0].endTime.format('HH:mm'), '10:00')
  })
})
