import dayjs from 'dayjs'

/** 到期预警天数阈值 */
export const WARN_DAYS = 30

/**
 * 根据下次校验日期派生到期状态。
 * @param {string} nextCalibrationDate 'YYYY-MM-DD'
 * @returns {{level:'expired'|'expiring'|'normal'|'none', label:string, color:string}}
 */
export function getCalibrationStatus(nextCalibrationDate) {
  if (!nextCalibrationDate) return { level: 'none', label: '未设置', color: 'default' }
  const today = dayjs().startOf('day')
  const next = dayjs(nextCalibrationDate).startOf('day')
  const days = next.diff(today, 'day')
  if (days < 0) return { level: 'expired', label: `已过期 ${-days} 天`, color: 'red' }
  if (days <= WARN_DAYS) return { level: 'expiring', label: days === 0 ? '今日到期' : `${days} 天后到期`, color: 'gold' }
  return { level: 'normal', label: `${days} 天后到期`, color: 'green' }
}
