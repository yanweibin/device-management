/**
 * 吊车使用结算价格表与计价逻辑（前端常量版）
 *
 * 结算规则（合同约定）：
 *   按实际使用数量 × 单价结算；
 *   超过 8 小时，按 8 小时平均每小时单价增加结算。
 *
 * 车型判定：
 *   备注含「随车吊 / 平板车 / 折臂吊」→ 对应车型；
 *   无备注 / 备注未提车型 → 默认「汽车吊」，从规格中提取吨位匹配档位。
 *
 * 吨位匹配：
 *   就近取档（如 75 吨取 70 吨）；差值相同时取较小档。
 *   随车吊 / 平板车为固定档，不需要吨位。
 *
 * 改价仅需修改本文件后重新构建。
 */

export const CRANE_PRICE_TABLE = [
  { type: '随车吊', specLabel: '12吨', tonnage: 12, prices: { 2: 700, 4: 700, 6: 1400, 8: 1400 } },
  { type: '平板车', specLabel: '13米', tonnage: null, prices: { 2: 1400, 4: 1400, 6: 1400, 8: 1400 } },
  { type: '汽车吊', specLabel: '12吨', tonnage: 12, prices: { 2: 600, 4: 600, 6: 1000, 8: 1000 } },
  { type: '汽车吊', specLabel: '25吨', tonnage: 25, prices: { 2: 700, 4: 700, 6: 1400, 8: 1400 } },
  { type: '汽车吊', specLabel: '35吨', tonnage: 35, prices: { 2: 1000, 4: 1000, 6: 1800, 8: 1800 } },
  { type: '汽车吊', specLabel: '50吨', tonnage: 50, prices: { 2: 1500, 4: 1500, 6: 2500, 8: 2500 } },
  { type: '汽车吊', specLabel: '70吨', tonnage: 70, prices: { 2: 2100, 4: 2100, 6: 3500, 8: 3500 } },
  { type: '汽车吊', specLabel: '100吨', tonnage: 100, prices: { 2: 6600, 4: 6600, 6: 6600, 8: 6600 } },
  { type: '汽车吊', specLabel: '130吨', tonnage: 130, prices: { 2: 8200, 4: 8200, 6: 8200, 8: 8200 } },
  { type: '汽车吊', specLabel: '200吨', tonnage: 200, prices: { 2: 13200, 4: 13200, 6: 13200, 8: 13200 } },
  { type: '汽车吊', specLabel: '300吨', tonnage: 300, prices: { 2: 19000, 4: 19000, 6: 19000, 8: 19000 } },
  { type: '折臂吊', specLabel: '60吨', tonnage: 60, prices: { 2: 6000, 4: 6000, 6: 6000, 8: 6000 } },
  { type: '折臂吊', specLabel: '100吨', tonnage: 100, prices: { 2: 7800, 4: 7800, 6: 7800, 8: 7800 } },
  { type: '折臂吊', specLabel: '160吨', tonnage: 160, prices: { 2: 10000, 4: 10000, 6: 10000, 8: 10000 } },
]

/** 从规格文本中提取吨位数字，如 "25t" / "25吨" / "汽车吊25" → 25 */
export function parseTonnage(spec) {
  if (!spec) return null
  const m = String(spec).match(/(\d+(?:\.\d+)?)/)
  return m ? Number(m[1]) : null
}

/** 根据备注判定车型，默认汽车吊 */
export function detectCraneType(remark) {
  const r = String(remark || '')
  if (r.includes('随车吊')) return '随车吊'
  if (r.includes('平板车') || r.includes('板车')) return '平板车'
  if (r.includes('折臂')) return '折臂吊'
  return '汽车吊'
}

/**
 * 解析记录适用的价格档
 * @returns {{
 *   type: string,          // 车型
 *   specLabel: string,     // 档位标签，如 "25吨"
 *   prices: Object,        // { 2, 4, 6, 8 }
 *   matched: boolean,      // 是否成功匹配价格
 *   approximate: boolean,  // 是否为就近取档（非精确匹配）
 *   reason: string         // 未匹配原因（matched=false 时）
 * }}
 */
export function resolveCranePrice(remark, spec) {
  const type = detectCraneType(remark)
  const items = CRANE_PRICE_TABLE.filter(it => it.type === type)

  // 随车吊 / 平板车：固定档
  if (type === '随车吊' || type === '平板车') {
    const it = items[0]
    return { type, specLabel: it.specLabel, prices: it.prices, matched: true, approximate: false, reason: '' }
  }

  const tonnage = parseTonnage(spec)
  if (tonnage == null) {
    return { type, specLabel: '', prices: null, matched: false, approximate: false, reason: '规格未填写吨位，无法匹配价格' }
  }

  // 精确匹配
  const exact = items.find(it => it.tonnage === tonnage)
  if (exact) {
    return { type, specLabel: exact.specLabel, prices: exact.prices, matched: true, approximate: false, reason: '' }
  }

  // 就近取档（差值相同时取较小档）
  const nearest = items.reduce((best, it) => {
    const d = Math.abs(it.tonnage - tonnage)
    const bd = Math.abs(best.tonnage - tonnage)
    return d < bd || (d === bd && it.tonnage < best.tonnage) ? it : best
  }, items[0])
  return { type, specLabel: nearest.specLabel, prices: nearest.prices, matched: true, approximate: true, reason: '' }
}

/**
 * 按结算规则计算单个时段金额
 * @param {number} hours - 使用时长（小时）
 * @param {Object} prices - { 2, 4, 6, 8 }
 * @returns {{ amount: number, tierLabel: string, overtimeHours: number, avgRate: number }}
 */
export function calcSettlementAmount(hours, prices) {
  const h = Number(hours)
  if (!prices || !isFinite(h) || h <= 0) {
    return { amount: 0, tierLabel: '', overtimeHours: 0, avgRate: 0 }
  }
  if (h <= 2) return { amount: prices[2], tierLabel: '2小时内', overtimeHours: 0, avgRate: 0 }
  if (h <= 4) return { amount: prices[4], tierLabel: '4小时内', overtimeHours: 0, avgRate: 0 }
  if (h <= 6) return { amount: prices[6], tierLabel: '6小时内', overtimeHours: 0, avgRate: 0 }
  if (h <= 8) return { amount: prices[8], tierLabel: '8小时内', overtimeHours: 0, avgRate: 0 }
  // 超过 8 小时：8 小时价 + 超出部分 × 8 小时平均时单价
  const avgRate = prices[8] / 8
  const overtimeHours = Math.round((h - 8) * 100) / 100
  const amount = Math.round((prices[8] + overtimeHours * avgRate) * 100) / 100
  return { amount, tierLabel: `8小时+${overtimeHours}h超时`, overtimeHours, avgRate }
}

/** 金额格式化：¥1,750.00 */
export function formatMoney(v) {
  if (v == null || !isFinite(Number(v))) return '—'
  return '¥' + Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * 计算单条吊车使用记录的结算费用（与「查看汇总栏」「打印」同口径）：
 *   累加各结算时段总时长 → 套一档价格 → 按部门使用时长占比分摊。
 *
 * @param {Object} record - RecordDTO（remark/spec 用于判定车型与吨位）
 * @param {Array} settlementPeriods - 该记录的结算时段列表（含 totalDurationHours / workshopUsage）
 * @returns {{
 *   totalDurationHours: number,
 *   priceInfo: Object,          // resolveCranePrice 结果
 *   matched: boolean,
 *   amount: number,             // 记录总金额（四舍五入到分）
 *   tierLabel: string,          // 套价档位
 *   allocations: Array<{workshop: string, durationHours: number, proportion: number, amount: number}>
 * }}
 */
export function calcRecordSettlement(record, settlementPeriods = []) {
  const periods = settlementPeriods || []
  const totalDurationHours = periods.reduce(
    (sum, p) => sum + (Number(p.totalDurationHours) || 0), 0
  )
  const priceInfo = resolveCranePrice(record?.remark, record?.spec)
  const result = priceInfo.matched
    ? calcSettlementAmount(totalDurationHours, priceInfo.prices)
    : { amount: 0, tierLabel: '' }
  const amount = Math.round(result.amount * 100) / 100

  // 部门金额分摊（尾差调整：最后一个部门取差额，保证加总精确等于总金额）
  const workshopUsage = periods[0]?.workshopUsage || []
  const allocations = workshopUsage.map((w) => {
    const raw = amount * Number(w.proportion)
    return {
      workshop: w.workshop,
      durationHours: w.durationHours,
      proportion: Number(w.proportion),
      amount: Math.round(raw * 100) / 100,
    }
  })
  if (allocations.length > 0) {
    const allocated = allocations.slice(0, -1).reduce((s, a) => s + a.amount, 0)
    allocations[allocations.length - 1].amount =
      Math.round((amount - allocated) * 100) / 100
  }

  return {
    totalDurationHours,
    priceInfo,
    matched: priceInfo.matched,
    amount,
    tierLabel: result.tierLabel,
    allocations,
  }
}

