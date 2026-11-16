// ============================================================
// 吊车使用记录 — 直接打印（新窗口 + window.print，无需先下载）
// ============================================================

import { resolveCranePrice, calcSettlementAmount, formatMoney } from '../../utils/cranePricing'

const escapeHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** 后端 LocalTime 序列化可能是 "HH:mm:ss" 或 "HH:mm"，统一取前 5 位 */
const fmtStrTime = (t) => {
  if (!t) return '—'
  const s = String(t)
  return s.length >= 5 ? s.slice(0, 5) : s
}

const fmtHours = (v) => (v == null ? '—' : Number(v).toFixed(2) + 'h')
const fmtDate = (d) => (d ? String(d).slice(0, 10) : '—')

/** 图片地址 → 绝对地址 */
const resolvePhotoUrl = (url) => {
  if (!url) return ''
  if (url.startsWith('http')) return url
  return window.location.origin + url
}

/**
 * 构建单条吊车使用记录的打印 HTML
 * @param {Object} record RecordDTO（useDate/plateNo/spec/workshop/remark/sessions/settlementPeriods）
 * @param {Object} workshopMap { value: label } 使用部门映射
 */
const buildRecordHtml = (record, workshopMap = {}) => {
  const sessions = record.sessions || []
  const periods = record.settlementPeriods || []

  const workshopLabel = (v) => (v ? (workshopMap[v] || v) : '—')

  const totalSettlementHours = periods.reduce((sum, p) => sum + (Number(p.totalDurationHours) || 0), 0)
  const totalUsedHours = sessions.reduce((sum, s) => sum + (Number(s.durationHours) || 0), 0)
  const workshopUsage = periods[0]?.workshopUsage || []

  // ===== 价格结算 =====
  const priceInfo = resolveCranePrice(record.remark, record.spec)
  const settlementResult = priceInfo.matched
    ? calcSettlementAmount(totalSettlementHours, priceInfo.prices)
    : { amount: 0, tierLabel: '' }
  const totalAmount = Math.round(settlementResult.amount * 100) / 100
  const priceLabel = priceInfo.matched
    ? `${priceInfo.type} · ${priceInfo.specLabel}${priceInfo.approximate ? '（就近取档）' : ''}`
    : `${priceInfo.type} · 待确认`
  const workshopAllocations = workshopUsage.map((w) => {
    const raw = totalAmount * Number(w.proportion)
    return {
      workshop: w.workshop,
      durationHours: w.durationHours,
      proportion: Number(w.proportion),
      amount: Math.round(raw * 100) / 100,
    }
  })
  if (workshopAllocations.length > 0) {
    const allocated = workshopAllocations.slice(0, -1).reduce((s, a) => s + a.amount, 0)
    workshopAllocations[workshopAllocations.length - 1].amount =
      Math.round((totalAmount - allocated) * 100) / 100
  }

  const th = 'border:1px solid #666;padding:6px 8px;text-align:center;background:#f2f2f2;font-weight:bold;'
  const td = 'border:1px solid #666;padding:6px 8px;text-align:center;'
  const tdLeft = 'border:1px solid #666;padding:6px 8px;text-align:left;'

  // 基本信息
  let info = `<tr><td style="${th}" width="120">使用日期</td><td style="${td}" width="200">${escapeHtml(fmtDate(record.useDate))}</td>`
  info += `<td style="${th}" width="120">车牌号</td><td style="${td}" width="200">${escapeHtml(record.plateNo || '—')}</td>`
  info += `<td style="${th}" width="120">规格</td><td style="${td}">${escapeHtml(record.spec || '—')}</td></tr>`
  info += `<tr><td style="${th}">使用部门</td><td style="${td}">${escapeHtml(workshopLabel(record.workshop))}</td>`
  info += `<td style="${th}">使用时段</td><td style="${td}">${sessions.length} 段</td>`
  info += `<td style="${th}">结算时段</td><td style="${td}">${periods.length} 段</td></tr>`
  info += `<tr><td style="${th}">合计时长</td><td style="${td}">${fmtHours(totalUsedHours)}</td>`
  info += `<td style="${th}">结算累计</td><td style="${td}">${fmtHours(totalSettlementHours)}</td>`
  info += `<td style="${th}">部门数</td><td style="${td}">${new Set(sessions.map((s) => s.workshop).filter(Boolean)).size} 个</td></tr>`
  if (workshopUsage.length > 0) {
    info += `<tr><td style="${th}">部门占比</td><td colspan="5" style="${tdLeft}">${escapeHtml(workshopUsage.map((w) => `${workshopLabel(w.workshop)} ${Number(w.durationHours).toFixed(2)}h`).join(' / '))}</td></tr>`
  }
  info += `<tr><td style="${th}">备注</td><td colspan="5" style="${tdLeft}">${escapeHtml(record.remark || '—')}</td></tr>`

  // 使用时段明细
  let sessionRows = sessions.map((s, i) => {
    const startPhoto = resolvePhotoUrl(s.startPhotoUrl)
    const endPhoto = resolvePhotoUrl(s.endPhotoUrl)
    const photoCell = (url) => url
      ? `<img src="${url}" style="width:56px;height:56px;object-fit:cover;border-radius:3px;" />`
      : '—'
    return `<tr>`
      + `<td style="${td}">${i + 1}</td>`
      + `<td style="${tdLeft}">${escapeHtml(s.operator || '—')}</td>`
      + `<td style="${tdLeft}">${escapeHtml(workshopLabel(s.workshop))}</td>`
      + `<td style="${tdLeft}">${escapeHtml(s.content || '—')}</td>`
      + `<td style="${td}">${fmtStrTime(s.startTime)}</td>`
      + `<td style="${td}">${fmtStrTime(s.endTime)}</td>`
      + `<td style="${td}">${fmtHours(s.durationHours)}</td>`
      + `<td style="${td}">${photoCell(startPhoto)}</td>`
      + `<td style="${td}">${photoCell(endPhoto)}</td>`
      + `</tr>`
  }).join('')

  // 结算时段
  let periodRows = periods.map((p) => `<tr>`
    + `<td style="${td}">${p.sequenceNo != null ? '#' + p.sequenceNo : '—'}</td>`
    + `<td style="${td}">${fmtStrTime(p.startTime)}</td>`
    + `<td style="${td}">${fmtStrTime(p.endTime)}</td>`
    + `<td style="${td}">${fmtHours(p.totalDurationHours)}</td>`
    + `<td style="${td}">${p.includedSessionCount > 0 ? p.includedSessionCount + ' 段' : '—'}</td>`
    + `</tr>`).join('')

  // 价格结算 HTML
  const money = priceInfo.matched ? formatMoney(totalAmount) : '待确认'
  const tdMoney = 'border:1px solid #666;padding:6px 8px;text-align:center;font-weight:bold;color:#c00;'
  const priceRows = `<tr><td style="${th}" width="130">计价车型</td><td style="${tdLeft}">${escapeHtml(priceLabel)}</td>`
    + `<td style="${th}" width="130">结算总时长</td><td style="${td}">${fmtHours(totalSettlementHours)}</td></tr>`
    + `<tr><td style="${th}">套价档位</td><td style="${tdLeft}">${escapeHtml(settlementResult.tierLabel || '—')}</td>`
    + `<td style="${th}">预计结算金额</td><td style="${tdMoney}">${escapeHtml(money)}</td></tr>`

  let settlementHtml = `<div class="section">价格结算</div>`
    + `<table border="1" cellspacing="0" cellpadding="0">${priceRows}</table>`

  if (workshopAllocations.length > 0) {
    const allocRows = workshopAllocations.map((w) => `<tr>`
      + `<td style="${tdLeft}">${escapeHtml(workshopLabel(w.workshop))}</td>`
      + `<td style="${td}">${fmtHours(w.durationHours)}</td>`
      + `<td style="${td}">${(w.proportion * 100).toFixed(1)}%</td>`
      + `<td style="${tdMoney}">${escapeHtml(formatMoney(w.amount))}</td>`
      + `</tr>`).join('')
    const allocTotal = `<tr><td style="${tdLeft}"><b>合计</b></td>`
      + `<td style="${td}">${fmtHours(totalSettlementHours)}</td>`
      + `<td style="${td}">100.0%</td>`
      + `<td style="${tdMoney}">${escapeHtml(money)}</td></tr>`
    settlementHtml += `<div class="section">部门金额分摊（按使用时长占比）</div>`
      + `<table border="1" cellspacing="0" cellpadding="0">`
      + `<thead><tr><th style="${th}">部门</th><th style="${th}">时长</th><th style="${th}">占比</th><th style="${th}">金额</th></tr></thead>`
      + `<tbody>${allocRows}${allocTotal}</tbody></table>`
  }

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"/>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: '微软雅黑', 'PingFang SC', Arial, sans-serif; color: #1a1a1a; font-size: 12px; margin: 0; }
  h1 { font-size: 18px; text-align: center; margin: 0 0 4px; }
  .sub { text-align: center; color: #666; font-size: 12px; margin-bottom: 16px; }
  table { border-collapse: collapse; width: 100%; }
  table.info { margin-bottom: 4px; }
  .section { font-size: 14px; font-weight: bold; margin: 16px 0 8px; padding-left: 8px; border-left: 4px solid #1677ff; }
  .tip { color: #888; font-size: 11px; margin-top: 16px; }
</style></head><body>
  <h1>吊车使用记录</h1>
  <div class="sub">车牌号：${escapeHtml(record.plateNo || '—')}　·　使用日期：${escapeHtml(fmtDate(record.useDate))}</div>
  <table class="info">${info}</table>
  ${settlementHtml}
  <div class="section">使用时段明细（${sessions.length} 段）</div>
  <table border="1" cellspacing="0" cellpadding="0">
    <thead><tr>
      <th style="${th}" width="32">#</th>
      <th style="${th}">负责人</th>
      <th style="${th}">使用部门</th>
      <th style="${th}">使用内容</th>
      <th style="${th}" width="52">开始</th>
      <th style="${th}" width="52">结束</th>
      <th style="${th}" width="60">时长</th>
      <th style="${th}" width="64">开始照片</th>
      <th style="${th}" width="64">结束照片</th>
    </tr></thead>
    <tbody>${sessionRows || '<tr><td colspan="9" style="' + td + '">暂无使用时段</td></tr>'}</tbody>
  </table>
  <div class="section">结算时段（${periods.length} 段）</div>
  <table border="1" cellspacing="0" cellpadding="0">
    <thead><tr>
      <th style="${th}" width="60">序号</th>
      <th style="${th}">开始</th>
      <th style="${th}">结束</th>
      <th style="${th}">累计时长</th>
      <th style="${th}">包含时段</th>
    </tr></thead>
    <tbody>${periodRows || '<tr><td colspan="5" style="' + td + '">暂无结算时段</td></tr>'}</tbody>
  </table>
  <div class="tip">打印时间：${new Date().toLocaleString('zh-CN')}</div>
</body></html>`
}

/**
 * 打印单条吊车使用记录（新窗口，等图片加载完成后自动触发打印）
 * @returns {boolean} 是否成功打开打印窗口
 */
export const printRecord = (record, workshopMap) => {
  const win = window.open('', '_blank')
  if (!win) return false
  win.document.write(buildRecordHtml(record, workshopMap))
  win.document.close()
  win.focus()

  // 等待所有图片加载完成后再打印，避免打印出空白图片
  const images = win.document.querySelectorAll('img')
  let pending = images.length
  let settled = false
  const done = () => {
    if (settled) return
    settled = true
    setTimeout(() => win.print(), 120)
  }
  const tryDone = () => { if (pending <= 0) done() }

  if (images.length === 0) {
    done()
  } else {
    images.forEach((img) => {
      if (img.complete) {
        pending -= 1
      } else {
        img.onload = () => { pending -= 1; tryDone() }
        img.onerror = () => { pending -= 1; tryDone() }
      }
    })
    tryDone()
    // 兜底：3000ms 内图片仍未加载完成也强制打印
    setTimeout(done, 3000)
  }
  return true
}
