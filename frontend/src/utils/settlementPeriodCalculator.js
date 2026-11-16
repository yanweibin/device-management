import dayjs from 'dayjs'
import { DEFAULT_SETTLEMENT_CONFIG } from './constants'

/**
 * 将任意时间值统一转换为 dayjs 对象
 *
 * @param {any} value - dayjs 对象或 HH:mm 字符串
 * @returns {dayjs.Dayjs|null}
 */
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

/**
 * 判断会话属于上午还是下午
 *
 * @param {Object} session - 含 startTime 的会话
 * @param {Object} config - 结算配置
 * @returns {'am'|'pm'|null}
 */
function halfDayOf(session, config) {
  if (!session.startTime) return null
  const amEnd = dayjs(config.amEnd, 'HH:mm')
  return session.startTime.isBefore(amEnd) ? 'am' : 'pm'
}

/**
 * 计算两个时间区间重叠的分钟数
 *
 * @param {dayjs.Dayjs} aStart
 * @param {dayjs.Dayjs} aEnd
 * @param {dayjs.Dayjs} bStart
 * @param {dayjs.Dayjs} bEnd
 * @returns {number}
 */
function overlapMinutes(aStart, aEnd, bStart, bEnd) {
  const start = aStart.isAfter(bStart) ? aStart : bStart
  const end = aEnd.isBefore(bEnd) ? aEnd : bEnd
  if (end.isAfter(start)) {
    return end.diff(start, 'minute')
  }
  return 0
}

/**
 * 计算两个时段之间的「有效间隔」（扣除午休重叠部分）
 *
 * @param {dayjs.Dayjs} prevEnd - 前一个时段结束时间
 * @param {dayjs.Dayjs} nextStart - 后一个时段开始时间
 * @param {Object} config - 结算配置
 * @returns {number}
 */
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

/**
 * 获取当前合并时段的最晚结束时间
 *
 * @param {Object} period - 临时 period 对象
 * @returns {dayjs.Dayjs}
 */
function currentPeriodEnd(period) {
  return period.includedSessions.reduce((maxEnd, session) => {
    return session.endTime && session.endTime.isAfter(maxEnd) ? session.endTime : maxEnd
  }, period.includedSessions[0].endTime)
}

/**
 * 将临时合并对象生成为最终结算时段
 *
 * @param {Object} period - 临时 period
 * @param {number} sequenceNo - 全局序号
 * @param {Object} config - 结算配置
 * @returns {Object}
 */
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

/**
 * 按结算规则计算合并后的结算时段
 *
 * @param {Array<Object>} sessions - 原始使用时段列表
 * @param {Object} config - 结算规则配置
 * @returns {{ periods: Array<Object>, warnings: Array<string> }}
 */
export function calculate(sessions, config = DEFAULT_SETTLEMENT_CONFIG) {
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
        // 重叠时段：延展当前 period 的结束时间，不阻断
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

  // 部门占比累加：同一天同一车牌号，同部门跨时段累加
  const workshopMap = {}
  normalized.forEach((s) => {
    const ws = (s.workshop && s.workshop.trim()) || '未指定'
    let dur = Number(s.durationHours)
    if (!Number.isFinite(dur) || dur <= 0) {
      if (s.startTime && s.endTime) {
        const minutes = s.endTime.diff(s.startTime, 'minute')
        dur = Math.round((minutes / 60) * 100) / 100
      } else {
        dur = 0
      }
    }
    workshopMap[ws] = (workshopMap[ws] || 0) + dur
  })
  const totalActualDuration = Object.values(workshopMap).reduce((sum, v) => sum + v, 0)
  const accumulatedWorkshopUsage = Object.entries(workshopMap).map(([workshop, durationHours]) => ({
    workshop,
    durationHours: Math.round(durationHours * 100) / 100,
    proportion: totalActualDuration > 0
      ? Math.round((durationHours / totalActualDuration) * 10000) / 10000
      : 0,
  }))
  periods.forEach((p) => {
    p.workshopUsage = accumulatedWorkshopUsage
  })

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
