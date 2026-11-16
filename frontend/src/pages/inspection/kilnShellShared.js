// ============================================================
// 窑筒体厚度测量 — 共享常量与纯函数
// 供「台账列表页」与「录入/查看 Modal」复用
// ============================================================

export const PAGE_TITLE = '兴业红狮窑筒体厚度测量'
export const SHEET_NAME = '窑筒体厚度测量'

// 草稿 key（录入框未保存内容自动暂存；不含版本号，靠内容比对自愈）
export const DRAFT_KEY_NEW = 'kilnShell.form.v6'

// 节段定义 key（用户改过的 名称/行数/原厚度/期望厚度）。
// 单独一个 key 的原因：草稿在「保存到台账」成功后会被清空，若把自定义厚度也放在草稿里，
// 下次新增就会退回 DEFAULT_SECTIONS 的默认值。这些定义属于本台窑的固有参数，必须独立持久化。
export const SECTION_DEFS_KEY = 'kilnShell.sectionDefs.v1'

// 四个测量点：p1/p2/p3/p4 对应圆周 0° / 90° / 180° / 270° 方位
export const POINT_KEYS = ['p1', 'p2', 'p3', 'p4']
export const POINT_LABELS = ['测量点1', '测量点2', '测量点3', '测量点4']
export const COLUMN_TITLES = ['序号', '筒体', '原厚度mm', ...POINT_LABELS, '期望厚度mm', '磨损量%']

// 校验参数
export const MAX_MEASURE = 200 // 实测值上限 mm
export const OVER_THICK_RATIO = 1.5 // 实测值 > 原厚度 × 1.5 → 标黄提示

// 磨损量预警阈值：磨损量 =（原厚度 − 四点实测平均值），超过**原厚度的 1/3** → 标红
export const WEAR_WARN_RATIO = 1 / 3
export const WEAR_WARN = 100 * WEAR_WARN_RATIO // 33.333…（仅用于比较，不要直接显示）
export const WEAR_WARN_LABEL = '1/3' // 界面文案用

// 期望厚度 = 原厚度 × 2/3（**自动计算，不是可填项**：原厚度一改它就跟着变）
// 与磨损量预警线同一件事的两种说法：磨损量 =（原厚度 − 实测均值），磨损量达原厚 1/3
// ⇔ 实测均值降到原厚 2/3 ⇔ 实测均值已到期望厚度 —— 所以两个比例都要保留，别删任何一个
export const EXPECTED_RATIO = 2 / 3
/** 由原厚度算出期望厚度（保留 1 位小数）；原厚度无效时返回 null */
export const expectedOf = (originalThickness) => {
  const o = Number(originalThickness)
  if (!Number.isFinite(o) || o <= 0) return null
  return Math.round(o * EXPECTED_RATIO * 10) / 10
}
/** 期望厚度的显示文案（整数不带小数点，无效值显示 '—'） */
export const expectedText = (originalThickness) => {
  const v = expectedOf(originalThickness)
  return v === null ? '—' : String(v)
}

export const DEFAULT_NOTES = [
  '监测点定义：每个节段沿筒体圆周均布 4 个测点，测量点1、测量点2、测量点3、测量点4 分别对应 0°、90°、180°、270° 四个方位（以窑尾向窑头方向为正向，顺时针编号）。',
  '纵横方向测量说明：纵向（沿窑体轴线方向）在每个节段的四条母线位置各取一点；横向（沿圆周方向）在同一节段断面内取上述四点。四点实测值取算术平均值作为该组代表值。',
  '磨损量计算：磨损量% =（原厚度 − 实测平均值）÷ 原厚度 × 100%，保留 1 位小数；按已填测点求平均（该组尚未填全时显示为蓝色）。磨损量超过原厚度 1/3 的组整组标红，磨损量为负说明实测平均值反超原厚度。'
].join('\n')

// 默认节段定义（占位值，可在「节段设置」中按实际图纸修正）
// 顺序 = 窑尾 → 窑头，序号 1 → 33 顺序递增；每节固定 3 行（3 组测点）
// 两端命名：第1节（窑尾） / 第33节（窑头）
// 关键部位位置：三档轮带=6、窑大齿=8、二档轮带=19、一档轮带=31
// 命名统一为「第N节（部位）」，N = 该节段的序号
export const DEFAULT_SECTIONS = [
  { name: '第1节（窑尾）', span: 3, originalThickness: 36 },
  { name: '第2节', span: 3, originalThickness: 40 },
  { name: '第3节', span: 3, originalThickness: 40 },
  { name: '第4节', span: 3, originalThickness: 40 },
  { name: '第5节', span: 3, originalThickness: 40 },
  { name: '第6节（三档轮带）', span: 3, originalThickness: 60 },
  { name: '第7节', span: 3, originalThickness: 40 },
  { name: '第8节（窑大齿）', span: 3, originalThickness: 50 },
  { name: '第9节', span: 3, originalThickness: 40 },
  { name: '第10节', span: 3, originalThickness: 40 },
  { name: '第11节', span: 3, originalThickness: 40 },
  { name: '第12节', span: 3, originalThickness: 40 },
  { name: '第13节', span: 3, originalThickness: 40 },
  { name: '第14节', span: 3, originalThickness: 40 },
  { name: '第15节', span: 3, originalThickness: 40 },
  { name: '第16节', span: 3, originalThickness: 40 },
  { name: '第17节', span: 3, originalThickness: 40 },
  { name: '第18节', span: 3, originalThickness: 40 },
  { name: '第19节（二档轮带）', span: 3, originalThickness: 60 },
  { name: '第20节', span: 3, originalThickness: 40 },
  { name: '第21节', span: 3, originalThickness: 40 },
  { name: '第22节', span: 3, originalThickness: 40 },
  { name: '第23节', span: 3, originalThickness: 40 },
  { name: '第24节', span: 3, originalThickness: 40 },
  { name: '第25节', span: 3, originalThickness: 40 },
  { name: '第26节', span: 3, originalThickness: 40 },
  { name: '第27节', span: 3, originalThickness: 40 },
  { name: '第28节', span: 3, originalThickness: 40 },
  { name: '第29节', span: 3, originalThickness: 40 },
  { name: '第30节', span: 3, originalThickness: 40 },
  { name: '第31节（一档轮带）', span: 3, originalThickness: 65 },
  { name: '第32节', span: 3, originalThickness: 40 },
  { name: '第33节（窑头）', span: 3, originalThickness: 36 }
]

export const newGroup = () => ({ p1: '', p2: '', p3: '', p4: '' })

export const isBlank = v => v === '' || v === undefined || v === null

let uidSeed = 0
export const nextSectionId = (prefix = 'seg') => `${prefix}-${Date.now()}-${(uidSeed++)}-${Math.random().toString(36).slice(2, 6)}`

// 节段定义 → 带 groups 的完整节段
export const buildSections = (defs) => defs.map((d, i) => {
  const span = Math.max(1, Number(d.span) || 1)
  const groups = []
  for (let g = 0; g < span; g++) groups.push(newGroup())
  return {
    id: d.id || nextSectionId(),
    name: d.name || `第${i + 1}节`,
    span,
    originalThickness: d.originalThickness,
    groups
  }
})

// 单点实测值归一化：0~200，保留 1 位小数
export const normalizeMeasure = (v) => {
  if (isBlank(v)) return ''
  let n = Number(v)
  if (!Number.isFinite(n)) return ''
  if (n < 0) n = 0
  if (n > MAX_MEASURE) n = MAX_MEASURE
  return String(Math.round(n * 10) / 10)
}

// 一组测点的统计：**填几个算几个**（磨损量边测边出数，不必等四点填全）。
// 一个测点都没填（或填的不是数）才算不出，返回 null。
// used = 实际参与计算的点数 —— 只用于界面提示「该组尚未填全」（显示蓝色），**不再参与任何判定**：
// 「已填组数 / 超阈值组数 / 磨损为负组数」三个统计都按已填点算，与后端完全同口径
// （2026-09-25 用户确认：现场常常一次只测一个测点，若要求四点填全则永远不出预警）。
export const evalGroup = (section, group) => {
  const original = Number(section?.originalThickness)
  const vals = POINT_KEYS.map(k => group?.[k]).filter(v => !isBlank(v)).map(Number)
  if (vals.length === 0 || !vals.every(Number.isFinite)) return { avg: null, wear: null, used: 0 }
  if (!Number.isFinite(original) || original <= 0) return { avg: null, wear: null, used: vals.length }
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length
  const wear = Math.round(((original - avg) / original) * 1000) / 10
  return { avg: Math.round(avg * 100) / 100, wear, used: vals.length }
}

// 该组是否被判定为异常：磨损量超原厚 1/3，或为负（实测均值反超原厚度）。
// **不再要求四点填全**（2026-09-25 口径调整）：只要该组有测点录入、算得出磨损量就参与判定 ——
// 与后端 KilnShellMeasureService.evalGroup（填几个算几个）及 statsOf 的三个统计完全同口径。
// 界面据此把整组数据标红：磨损量数字 + 该组四个测点的数值。
export const isGroupAbnormal = (section, group) => {
  const { wear } = evalGroup(section, group)
  return wear !== null && (wear < 0 || wear > WEAR_WARN)
}

// 整表统计
export const statsOf = (sections) => {
  let total = 0, filled = 0, over = 0, warn = 0, negative = 0
  ;(sections || []).forEach(s => {
    (s.groups || []).forEach(g => {
      total += 1
      // 「已填」= 该组有测点录入（2026-09-25 口径放宽：不再要求四点填全）——
      // 与后端 filledGroupCount 同口径（后端 evalGroup 同样是填几个算几个）。
      if (POINT_KEYS.some(k => !isBlank(g[k]))) filled += 1
      const original = Number(s.originalThickness)
      POINT_KEYS.forEach(k => {
        const n = Number(g[k])
        if (Number.isFinite(n) && Number.isFinite(original) && original > 0 && n > original * OVER_THICK_RATIO) over += 1
      })
      const { wear } = evalGroup(s, g)
      // 判定类统计（超阈值 / 磨损量为负）同样按已填点算 ——
      // 与后端 warnCount / negativeCount、列表页「磨损预警」「异常增厚」保持同一口径。
      if (wear === null) return
      if (wear < 0) negative += 1
      if (wear > WEAR_WARN) warn += 1
    })
  })
  return { total, filled, over, warn, negative }
}

// 两组节段「定义」是否一致（只比 名称/行数/原厚度，不比 id；期望厚度是算出来的，不参与比对）
export const sameDefs = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return b.every((d, i) => {
    const s = a[i]
    if (!s) return false
    return (s.name || '') === (d.name || '')
      && Math.max(1, Number(s.span) || 1) === Math.max(1, Number(d.span) || 1)
      && Number(s.originalThickness) === Number(d.originalThickness)
  })
}

// 草稿里的节段定义是否与代码里的默认定义完全一致
export const sameSectionDefs = (draftSections) => sameDefs(draftSections, DEFAULT_SECTIONS)

// 节段数量是否一致（一致即可按「节段下标 + 组下标」迁移已录实测值）
export const sameSectionCount = (draftSections, base = DEFAULT_SECTIONS) =>
  Array.isArray(draftSections) && Array.isArray(base) && draftSections.length === base.length

// ============================================================
// 已保存的节段定义（跨「保存到台账」保留，供下次新增录入沿用）
// ============================================================

/** 读取已保存的节段定义；无 / 损坏 / 形状不对时返回 null（调用方回落到 DEFAULT_SECTIONS） */
export const loadSavedSectionDefs = () => {
  try {
    const raw = localStorage.getItem(SECTION_DEFS_KEY)
    if (!raw) return null
    const p = JSON.parse(raw)
    if (!Array.isArray(p) || p.length === 0) return null
    if (!p.every(d => d && typeof d === 'object')) return null
    return p.map((d, i) => ({
      name: d.name || `第${i + 1}节`,
      span: Math.max(1, Number(d.span) || 1),
      originalThickness: d.originalThickness
    }))
  } catch {
    return null
  }
}

/** 写入节段定义（只存定义本身，不存 id —— 每次新增由 buildSections 重新分配） */
export const saveSectionDefs = (defs) => {
  try {
    localStorage.setItem(SECTION_DEFS_KEY, JSON.stringify((defs || []).map(d => ({
      name: d.name || '',
      span: Math.max(1, Number(d.span) || 1),
      originalThickness: d.originalThickness
    }))))
  } catch { /* localStorage 不可用时静默 */ }
}

/** 清除已保存的节段定义（「恢复默认」并保存后调用，下次新增回到 DEFAULT_SECTIONS） */
export const clearSavedSectionDefs = () => {
  try { localStorage.removeItem(SECTION_DEFS_KEY) } catch { /* ignore */ }
}

// 全局「底部说明文字」key（与节段定义同属一套全局设置，一起维护、一起恢复默认）
export const NOTES_KEY = 'kilnShell.notes.v1'

export const loadSavedNotes = () => {
  try {
    const v = localStorage.getItem(NOTES_KEY)
    return typeof v === 'string' && v.trim() ? v : null
  } catch { return null }
}

export const saveNotes = (notes) => {
  try { localStorage.setItem(NOTES_KEY, String(notes ?? '')) } catch { /* ignore */ }
}

export const clearSavedNotes = () => {
  try { localStorage.removeItem(NOTES_KEY) } catch { /* ignore */ }
}

/**
 * 读取整套「窑筒体全局设置」：节段定义 + 底部说明文字。
 * 未自定义时回落到代码里的默认值，并告知调用方哪些是被自定义过的。
 */
export const loadGlobalSectionSettings = () => {
  const defs = loadSavedSectionDefs()
  const notes = loadSavedNotes()
  return {
    defs: defs || DEFAULT_SECTIONS,
    notes: notes || DEFAULT_NOTES,
    defsCustomized: !!defs,
    notesCustomized: !!notes
  }
}

/** 整套全局设置是否都等于出厂默认值（用于「恢复默认」的判定与界面标注） */
export const isDefaultGlobalSettings = (defs, notes) =>
  sameDefs(defs, DEFAULT_SECTIONS) && (notes || '') === DEFAULT_NOTES

/**
 * 全局节段定义 → 编辑草稿：id 按**位置**沿用当前表格的 id。
 * 这样保存时 `old = prev.find(p => p.id === d.id)` 能对上，已录的 groups 才能按组序号保留下来
 * （若草稿另起 id，合并会全部落到 `newGroup()`，用户已录的实测值会被清空）。
 */
export const defsToDraft = (defs, currentSections = []) => (defs || []).map((d, i) => ({
  id: currentSections[i]?.id || nextSectionId('draft'),
  name: d.name || `第${i + 1}节`,
  span: Math.max(1, Number(d.span) || 1),
  originalThickness: d.originalThickness
}))

// ============================================================
// 与后端交互的数据形状转换
// ============================================================

/** 表单节段 → 提交给后端的节段数组 */
export const sectionsToRequest = (sections) => (sections || []).map((s, si) => ({
  seq: si + 1,
  name: s.name,
  originalThickness: s.originalThickness === '' || s.originalThickness === undefined ? null : Number(s.originalThickness),
  // 期望厚度不是填写项，统一由原厚度算出来（后端字段保留，值由前端给出，避免历史记录里留着手填的旧值）
  expectedThickness: expectedOf(s.originalThickness),
  groups: (s.groups || []).map(g => ({
    p1: isBlank(g.p1) ? null : Number(g.p1),
    p2: isBlank(g.p2) ? null : Number(g.p2),
    p3: isBlank(g.p3) ? null : Number(g.p3),
    p4: isBlank(g.p4) ? null : Number(g.p4)
  }))
}))

/** 后端返回的节段数组 → 表单节段（补 span / groups 长度） */
export const requestToSections = (rows) => (rows || []).map((r, i) => {
  const groups = (r.groups || []).map(g => ({
    p1: isBlank(g.p1) ? '' : String(g.p1),
    p2: isBlank(g.p2) ? '' : String(g.p2),
    p3: isBlank(g.p3) ? '' : String(g.p3),
    p4: isBlank(g.p4) ? '' : String(g.p4)
  }))
  if (groups.length === 0) groups.push(newGroup())
  return {
    id: nextSectionId('db'),
    name: r.name || `第${i + 1}节`,
    span: groups.length,
    // 期望厚度一律按本条记录自己的原厚度重算，不读后端存的历史值
    // （否则改规则前录入的旧记录会显示出手填时代的旧数字，与原厚度对不上）
    originalThickness: r.originalThickness,
    groups
  }
})

// ============================================================
// 导出 Excel / 打印
// ============================================================

const escapeHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * 生成用于导出/打印的完整 HTML 表格
 * @param sections 表单节段数组
 * @param header   { drafter, measureDate }（measureDate 为 'YYYY-MM-DD' 字符串）
 * @param notes    底部说明文字
 * @param forPrint 是否打印（加 A4 横向样式）
 */
export const buildHtml = ({ sections, header = {}, notes = '', forPrint = false }) => {
  const th = 'border:1px solid #666;padding:4px 6px;text-align:center;background:#f2f2f2;font-weight:bold;'
  const td = 'border:1px solid #666;padding:4px 6px;text-align:center;'
  const tdLeft = 'border:1px solid #666;padding:6px 8px;text-align:left;'
  const full = 'border:1px solid #666;padding:8px;text-align:center;font-size:15pt;font-weight:bold;'

  let body = `<tr><td colspan="9" style="${full}">${PAGE_TITLE}</td></tr>`
  body += `<tr>${COLUMN_TITLES.map(t => `<td style="${th}">${t}</td>`).join('')}</tr>`

  ;(sections || []).forEach((s, si) => {
    const span = Math.max(1, s.span || 1)
    const seq = si + 1
    for (let gi = 0; gi < span; gi++) {
      const g = s.groups?.[gi] || {}
      const { wear } = evalGroup(s, g)
      let row = ''
      if (gi === 0) {
        row += `<td rowspan="${span}" style="${td}">${seq}</td>`
        row += `<td rowspan="${span}" style="${td}">${escapeHtml(s.name)}</td>`
        row += `<td rowspan="${span}" style="${td}">${s.originalThickness ?? ''}</td>`
      }
      POINT_KEYS.forEach(k => { row += `<td style="${td}">${escapeHtml(g[k] ?? '')}</td>` })
      if (gi === 0) row += `<td rowspan="${span}" style="${td}">${expectedText(s.originalThickness).replace('—', '')}</td>`
      row += `<td style="${td}">${wear === null ? '—' : `${wear.toFixed(1)}%`}</td>`
      body += `<tr>${row}</tr>`
    }
  })

  body += `<tr><td colspan="9" style="${tdLeft}">制表人：${escapeHtml(header.drafter || '')}　　　测量时间：${escapeHtml(header.measureDate || '')}</td></tr>`
  body += `<tr><td colspan="9" style="${tdLeft}">${escapeHtml(notes).replace(/\n/g, '<br/>')}</td></tr>`

  const printCss = forPrint ? '<style>@page{size:A4 landscape;margin:10mm;}</style>' : ''

  return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">'
    + '<head><meta charset="utf-8"/>'
    + printCss
    + '<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>'
    + `<x:Name>${SHEET_NAME}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>`
    + '</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->'
    + '</head><body>'
    + '<table border="1" cellspacing="0" cellpadding="0" '
    + 'style="border-collapse:collapse;font-family:微软雅黑,Arial,sans-serif;font-size:10pt;">'
    + body + '</table></body></html>'
}

/** 导出 xls（HTML 表格伪装 Excel，无需后端） */
export const downloadExcel = ({ sections, header, notes, fileName }) => {
  const html = buildHtml({ sections, header, notes, forPrint: false })
  const blob = new Blob([`\ufeff${html}`], { type: 'application/vnd.ms-excel;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName || `窑筒体厚度测量_${(header?.measureDate || '').replace(/-/g, '') || 'unnamed'}.xls`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** 打印（新窗口） */
export const printHtml = ({ sections, header, notes }) => {
  const win = window.open('', '_blank')
  if (!win) return false
  win.document.write(buildHtml({ sections, header, notes, forPrint: true }))
  win.document.close()
  win.focus()
  setTimeout(() => win.print(), 300)
  return true
}
