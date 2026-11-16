/**
 * 吊车使用记录「结算时段」共享常量
 *
 * 规则：
 * - 午休 12:00–13:30 不计入 2 小时间隔判断
 * - 上午 00:00–12:00，下午 12:00–24:00（开始时间 >= 12:00 归下午）
 * - 同一半天内相邻时段间隔 <= 2 小时合并，> 2 小时拆分
 */

/** 午休时段 */
export const LUNCH_BREAK = {
  start: '12:00',
  end: '13:30',
}

/** 半天分界 */
export const HALF_DAY = {
  amEnd: '12:00',
  pmStart: '13:30',
}

/** 同一半天内最大合并间隔（分钟） */
export const MAX_MERGE_GAP_MINUTES = 120

/** 默认结算规则配置 */
export const DEFAULT_SETTLEMENT_CONFIG = {
  lunchStart: LUNCH_BREAK.start,
  lunchEnd: LUNCH_BREAK.end,
  amEnd: HALF_DAY.amEnd,
  pmStart: HALF_DAY.pmStart,
  maxGapMinutes: MAX_MERGE_GAP_MINUTES,
}
