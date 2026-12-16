import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Select, DatePicker, Row, Col,
  Modal, Popconfirm, message, Tooltip, Upload, Dropdown, Image
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, UploadOutlined, DeleteOutlined, DownloadOutlined,
  EditOutlined, SettingOutlined, EyeOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { inspectionApi, INSPECTION_ITEM_TYPE } from '../../api/inspection'
import { uploadApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { useAuth } from '../../contexts/AuthContext'
import dayjs from 'dayjs'

const PART_OPTIONS = ['叶片', '耐磨复合衬板', '蜗壳']
const DEFAULT_POINT_COLUMNS = ['测点1', '测点2', '测点3']
const DEFAULT_THRESHOLD = 30
// 无材质部位（如蜗壳只有原始厚度+被测数据，无材质字段）
const NO_MATERIAL_PARTS = ['蜗壳']
// 各部位的位置列 placeholder 提示：蜗壳是单一测量对象，不编号
const POSITION_PLACEHOLDERS = {
  '叶片': '叶片1',
  '耐磨复合衬板': '衬板1',
  '蜗壳': '蜗壳'
}
const getPositionPlaceholder = (part) => POSITION_PLACEHOLDERS[part] || `${part || ''}1`

// 矩阵布局：row-position = 行(部位-位置) × 列(测点)；col-part = 行(位置) × 列(部位)
// col-part 由模板固定决定（如窑头排风机），不是用户可切换的选项
const LAYOUT_ROW_POSITION = 'row-position'
const LAYOUT_COL_PART = 'col-part'
// col-part 布局下每个单元格对应的统一测点名
const COL_PART_MEASURE_POINT = '厚度'

// 把后端的「一行一点」转成「一行一位置（含 N 个测点）」的录入矩阵
// measurePoints: 测点列名列表（可自定义），不匹配的测点名兜底放进第一列
// 行只含 part/positionNo/points（实测值），材质与标准值按测点级见 pointsToMeta
function pointsToRows(points, measurePoints = DEFAULT_POINT_COLUMNS) {
  const cols = measurePoints.length ? measurePoints : DEFAULT_POINT_COLUMNS
  const map = new Map()
  const blank = () => {
    const o = {}
    cols.forEach(c => { o[c] = undefined })
    return o
  }
  ;(points || []).forEach(p => {
    const k = `${p.part || ''}||${p.positionNo || ''}`
    if (!map.has(k)) {
      map.set(k, {
        key: `p-${k}-${map.size}`,
        part: p.part,
        positionNo: p.positionNo,
        points: blank()
      })
    }
    const row = map.get(k)
    // 兼容非标准测点名（导入数据）：不匹配的放进第一列
    const slot = cols.includes(p.measurePoint) ? p.measurePoint : cols[0]
    row.points[slot] = p.actualValue
  })
  return Array.from(map.values())
}

// 从点列表提取测点级元数据（材质/标准值），键 = 部位||测点，每个测点取首个非空值
function pointsToMeta(points, measurePoints = DEFAULT_POINT_COLUMNS) {
  const cols = measurePoints.length ? measurePoints : DEFAULT_POINT_COLUMNS
  const meta = {}
  ;(points || []).forEach(p => {
    const mp = cols.includes(p.measurePoint) ? p.measurePoint : cols[0]
    const key = `${p.part || ''}||${mp}`
    if (!meta[key]) meta[key] = { material: '', standardValue: undefined }
    if (!meta[key].material && p.material) meta[key].material = p.material
    if ((meta[key].standardValue === undefined || meta[key].standardValue === null) && p.standardValue != null) {
      meta[key].standardValue = p.standardValue
    }
  })
  return meta
}

// 按部位分组计算 rowSpan：同部位连续行合并（仅第一行渲染）
function buildPartSpans(rows) {  const map = {}
  rows.forEach((r, i) => {
    if (i > 0 && rows[i - 1].part === r.part) {
      map[i] = 0
    } else {
      let span = 1
      for (let j = i + 1; j < rows.length; j++) {
        if (rows[j].part === r.part) span++
        else break
      }
      map[i] = span
    }
  })
  return map
}

// ===== col-part 布局（行=位置，列=部位 / 测点）=====
// 由模板区块构建渲染结构。列有两种来源：
//   区块给定了 measurePoints（如蜗壳 测点1/2/3）→ 列为测点名，部位固定取该区块第一个部位
//   未给定                                        → 列为部位名（主体区块），单元格测点统一为「厚度」
// 行 = 位置（各部位位置去重后的并集，保持首次出现顺序）
// extraPoints 可选：记录中已存在但模板未覆盖的 (部位, 位置)，补进行列表，避免历史数据少行
function buildColPartBlocks(blocks, extraPoints) {
  return (blocks || []).map(b => {
    const parts = b.parts || []
    const pointColumns = (b.measurePoints || []).filter(Boolean)
    const columns = pointColumns.length
      ? pointColumns.map(mp => ({
        key: mp,
        label: mp,
        part: parts[0]?.part,
        measurePoint: mp,
        // 测点为列时同一部位的标准厚度被所有测点共用
        standardValue: parts[0]?.standardValue ?? null
      }))
      : parts.map(p => ({
        key: p.part,
        label: p.part,
        part: p.part,
        measurePoint: COL_PART_MEASURE_POINT,
        standardValue: p.standardValue
      }))
    const rowNames = []
    parts.forEach(p => (p.positions || []).forEach(pos => {
      if (pos && !rowNames.includes(pos)) rowNames.push(pos)
    }))
    ;(extraPoints || []).forEach(p => {
      if (!p || !columns.some(c => c.part === p.part)) return
      const pos = p.positionNo
      if (pos && !rowNames.includes(pos)) rowNames.push(pos)
    })
    return { blockName: b.blockName || null, materialNote: b.materialNote || null, columns, rowNames }
  })
}

// 测点列表 → col-part 单元格值映射，键 = 部位||测点||位置（即一个测点的完整身份）
function pointsToColValues(points) {
  const values = {}
  ;(points || []).forEach(p => {
    values[`${p.part || ''}||${p.measurePoint || ''}||${p.positionNo || ''}`] = p.actualValue
  })
  return values
}

// col-part 单元格值键（与 pointsToColValues 保持一致的三段式）
const colCellKey = (column, position) =>
  `${column?.part || ''}||${column?.measurePoint || ''}||${position || ''}`

export default function InspectionLedgerList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('inspection:create')
  const canUpdate = hasPermission('inspection:update')
  const canDelete = hasPermission('inspection:delete')
  const canExport = hasPermission('inspection:export')
  const canConfig = hasPermission('inspection:config')
  const navigate = useNavigate()
  const [messageApi, contextHolder] = message.useMessage()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [total, setTotal] = useState(0)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20 })
  const [filters, setFilters] = useState({ batchName: '', equipmentName: undefined, part: undefined, qualified: undefined, dateRange: null })
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [standards, setStandards] = useState([])
  const [equipmentNames, setEquipmentNames] = useState([])

  // 录入弹窗状态
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [header, setHeader] = useState({ batchName: '', equipmentName: undefined, inspectDate: null, inspector: '', reviewer: '', remark: '' })
  // rows: 一行一位置，含 N 个测点的实测值（材质/标准值在 pointMeta 按测点级维护）
  // [{ key, part, positionNo, points: { '测点1': v, '测点2': v, ... } }]
  const [rows, setRows] = useState([])
  // 测点列名列表（可自定义名称、可增删列）
  const [pointColumns, setPointColumns] = useState(DEFAULT_POINT_COLUMNS)
  // 手写单照片 URL 列表
  const [photos, setPhotos] = useState([])
  // 测点级元数据：键 = 部位||测点，值 = { material, standardValue }（每个测点独立厚度）
  const [pointMeta, setPointMeta] = useState({})
  const [submitting, setSubmitting] = useState(false)
  // 当前录入弹窗的布局：由模板决定，row-position 为默认矩阵，col-part 为「部位为列」
  const [layout, setLayout] = useState(LAYOUT_ROW_POSITION)
  // col-part 区块数据：{ blocks:[{ blockName, materialNote, columns, rowNames }], values:{ '部位||位置': 实测值 } }
  const [colPart, setColPart] = useState(null)
  // 模板缓存（按设备名）：openEdit / openView 需要按模板决定布局，避免重复请求
  const templateCacheRef = useRef({})

  // 查看明细
  const [viewRecord, setViewRecord] = useState(null)
  const [viewOpen, setViewOpen] = useState(false)
  // 查看弹窗的 col-part 区块（含只读实测值）
  const [viewColPart, setViewColPart] = useState(null)

  const standardMap = useMemo(() => {
    const m = {}
    standards.forEach(s => { m[`${s.equipmentName}|${s.part}`] = s })
    return m
  }, [standards])

  // 部位筛选选项：固定选项 + 标准值配置里出现过的部位（如窑头排风机的 叶片衬板a/中盘…）
  const partFilterOptions = useMemo(() => {
    const set = new Set(PART_OPTIONS)
    standards.forEach(s => { if (s.part) set.add(s.part) })
    return Array.from(set).map(p => ({ label: p, value: p }))
  }, [standards])

  const loadStandards = useCallback(async () => {
    try {
      const [s, n] = await Promise.all([inspectionApi.listStandards(INSPECTION_ITEM_TYPE), inspectionApi.equipmentNames(INSPECTION_ITEM_TYPE)])
      setStandards(s.data || [])
      setEquipmentNames(n.data || [])
    } catch { /* ignore */ }
  }, [])

  // 按设备名取测点模板（带缓存）。模板决定矩阵布局：row-position 默认矩阵 / col-part 部位为列
  const fetchTemplate = useCallback(async (equipmentName) => {
    if (!equipmentName) return null
    if (Object.prototype.hasOwnProperty.call(templateCacheRef.current, equipmentName)) {
      return templateCacheRef.current[equipmentName]
    }
    let tpl = null
    try {
      const res = await inspectionApi.listTemplate(equipmentName, INSPECTION_ITEM_TYPE)
      tpl = res?.data || null
    } catch { tpl = null }
    templateCacheRef.current[equipmentName] = tpl
    return tpl
  }, [])

  const loadData = useCallback(async (page = 1, pageSize = 20) => {
    setLoading(true)
    try {
      const params = { page, pageSize, checkItemType: INSPECTION_ITEM_TYPE }
      if (filters.batchName) params.batchName = filters.batchName
      if (filters.equipmentName) params.equipmentName = filters.equipmentName
      if (filters.part) params.part = filters.part
      if (filters.qualified !== undefined) params.qualified = filters.qualified
      if (filters.dateRange && filters.dateRange.length === 2) {
        params.startDate = filters.dateRange[0].format('YYYY-MM-DD')
        params.endDate = filters.dateRange[1].format('YYYY-MM-DD')
      }
      const res = await inspectionApi.listRecords(params)
      setData(res.data || [])
      setTotal(res.total || 0)
    } catch {
      setData([])
    }
    setLoading(false)
  }, [filters])

  useEffect(() => { loadData(pagination.page, pagination.pageSize) }, [loadData])
  useEffect(() => { loadStandards() }, [loadStandards])

  const handleTableChange = (pag) => {
    setPagination({ page: pag.current, pageSize: pag.pageSize })
    loadData(pag.current, pag.pageSize)
  }

  // ===== 按部位分组排序：保证同部位相邻，rowSpan 才能正确合并 =====
  // 组间按「部位首次出现顺序」，组内保持插入顺序（稳定排序）——新增行追加到所属部位组末尾
  const sortedRows = useMemo(() => {
    const order = {}
    rows.forEach(r => {
      if (order[r.part] === undefined) order[r.part] = Object.keys(order).length
    })
    return [...rows].sort((a, b) => order[a.part] - order[b.part])
  }, [rows])

  // ===== 部位合并行（仅第一行渲染 Select） =====
  const partRowSpans = useMemo(() => {
    const map = {}
    sortedRows.forEach((r, i) => {
      if (i > 0 && sortedRows[i - 1].part === r.part) {
        map[i] = 0
      } else {
        let span = 1
        for (let j = i + 1; j < sortedRows.length; j++) {
          if (sortedRows[j].part === r.part) span++
          else break
        }
        map[i] = span
      }
    })
    return map
  }, [sortedRows])

  // 已填实测值的测点总数（工具条统计用）
  const filledPointCount = useMemo(() =>
    sortedRows.reduce((sum, r) =>
      sum + pointColumns.filter(pt => {
        const v = r.points?.[pt]
        return v !== '' && v !== undefined && v !== null
      }).length, 0),
  [sortedRows, pointColumns])

  // ===== 标准值 / 磨损量计算 =====
  const getStandard = (equipmentName, part) => standardMap[`${equipmentName}|${part}`] || null

  const computeWear = (standardValue, actualValue) => {
    const s = Number(standardValue)
    const a = Number(actualValue)
    if (Number.isFinite(s) && Number.isFinite(a)) return Math.round((s - a) * 100) / 100
    return null
  }

  // ===== 测点级标准值/材质（每个测点独立厚度） =====
  const pointMetaKey = (part, mp) => `${part || ''}||${mp}`
  const getPointMeta = (part, mp) => pointMeta[pointMetaKey(part, mp)]
  const getPointStandard = (part, mp) => getPointMeta(part, mp)?.standardValue
  const updatePointMeta = (part, mp, field, value) => {
    const key = pointMetaKey(part, mp)
    setPointMeta(m => ({ ...m, [key]: { ...(m[key] || { material: '', standardValue: undefined }), [field]: value } }))
  }
  // 确保某部位下所有测点都有默认元数据（从部位级标准配置继承材质/标准值）
  // equipmentName 可选：套用模板时 header 尚未更新，需显式传入
  // measurePoints 可选：套用模板时 pointColumns 尚未更新，需显式传入
  const ensurePointMeta = (part, equipmentName, measurePoints) => {
    const eq = equipmentName || header.equipmentName
    const std = eq ? getStandard(eq, part) : null
    const pts = measurePoints || pointColumns
    setPointMeta(m => {
      const next = { ...m }
      pts.forEach(mp => {
        const key = pointMetaKey(part, mp)
        if (!next[key]) {
          next[key] = { material: std?.material || '', standardValue: std?.standardValue ?? undefined }
        }
      })
      return next
    })
  }

  // ===== 录入/编辑弹窗 =====
  const openCreate = () => {
    setEditingId(null)
    setHeader({ batchName: '', equipmentName: undefined, inspectDate: null, inspector: '', reviewer: '', remark: '' })
    setRows([])
    setPointColumns([...DEFAULT_POINT_COLUMNS])
    setPhotos([])
    setPointMeta({})
    setLayout(LAYOUT_ROW_POSITION)
    setColPart(null)
    setModalOpen(true)
  }

  const openEdit = async (record) => {
    // 先取模板再开弹窗，避免布局切换时闪烁
    const tpl = await fetchTemplate(record.equipmentName)
    setEditingId(record.id)
    setHeader({
      batchName: record.batchName || '',
      equipmentName: record.equipmentName,
      inspectDate: record.inspectDate ? dayjs(record.inspectDate) : null,
      inspector: record.inspector || '',
      reviewer: record.reviewer || '',
      remark: record.remark || ''
    })
    setPhotos(record.photos || [])
    if (tpl?.layout === LAYOUT_COL_PART) {
      setLayout(LAYOUT_COL_PART)
      setColPart({
        blocks: buildColPartBlocks(tpl.blocks, record.points),
        values: pointsToColValues(record.points)
      })
      setRows([])
      setPointMeta({})
    } else {
      setLayout(LAYOUT_ROW_POSITION)
      setColPart(null)
      const cols = record.measurePoints?.length ? record.measurePoints : DEFAULT_POINT_COLUMNS
      setPointColumns([...cols])
      setRows(pointsToRows(record.points || [], cols))
      setPointMeta(pointsToMeta(record.points || [], cols))
    }
    setModalOpen(true)
  }

  const openView = async (record) => {
    // 先取模板再开弹窗，避免先渲染矩阵再切成「部位为列」
    const tpl = await fetchTemplate(record.equipmentName)
    setViewRecord(record)
    setViewColPart(tpl?.layout === LAYOUT_COL_PART
      ? { blocks: buildColPartBlocks(tpl.blocks, record.points), values: pointsToColValues(record.points) }
      : null)
    setViewOpen(true)
  }

  // ===== 查看明细：矩阵呈现（行=部位-位置，列=测点列） =====
  const viewMeasurePoints = useMemo(
    () => (viewRecord?.measurePoints?.length ? viewRecord.measurePoints : DEFAULT_POINT_COLUMNS),
    [viewRecord]
  )
  const viewPointMeta = useMemo(
    () => (viewRecord ? pointsToMeta(viewRecord.points || [], viewMeasurePoints) : {}),
    [viewRecord, viewMeasurePoints]
  )
  const viewPointStandard = (part, mp) => viewPointMeta[`${part || ''}||${mp}`]?.standardValue
  const viewRows = useMemo(() => {
    if (!viewRecord) return []
    const rows = pointsToRows(viewRecord.points || [], viewMeasurePoints)
    const order = {}
    rows.forEach(r => { if (order[r.part] === undefined) order[r.part] = Object.keys(order).length })
    return [...rows].sort((a, b) => order[a.part] - order[b.part])
  }, [viewRecord, viewMeasurePoints])
  const viewPartSpans = useMemo(() => {
    const map = {}
    viewRows.forEach((r, i) => {
      if (i > 0 && viewRows[i - 1].part === r.part) {
        map[i] = 0
      } else {
        let span = 1
        for (let j = i + 1; j < viewRows.length; j++) {
          if (viewRows[j].part === r.part) span++
          else break
        }
        map[i] = span
      }
    })
    return map
  }, [viewRows])

  const viewColumns = [
    {
      title: '部位', dataIndex: 'part', width: 90,
      onCell: (_, index) => ({ rowSpan: viewPartSpans[index] || 0, className: 'col-part' }),
      render: v => v || '—'
    },
    { title: '位置', dataIndex: 'positionNo', width: 100, render: v => v || '—' },
    {
      title: '标准值(mm)', width: 92, align: 'right',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => {
        const sv = viewMeasurePoints.map(pt => viewPointStandard(r.part, pt)).find(v => v !== undefined && v !== null && v !== '')
        return (sv !== undefined && sv !== null && sv !== '') ? sv : <span style={{ color: '#bfbfbf' }}>—</span>
      }
    },
    {
      title: '实测值(mm)',
      children: viewMeasurePoints.map(pt => ({
        title: pt, width: 84, align: 'right',
        render: (_, r) => (r.points?.[pt] ?? '—')
      }))
    },
    {
      title: '平均磨损(mm)', width: 96, align: 'right',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => {
        const wears = viewMeasurePoints
          .map(pt => computeWear(viewPointStandard(r.part, pt), r.points?.[pt]))
          .filter(w => w !== null)
        if (wears.length === 0) return <span style={{ color: '#bfbfbf' }}>—</span>
        const avg = wears.reduce((a, b) => a + b, 0) / wears.length
        return <span style={{ color: avg > 0 ? '#cf1322' : '#52c41a', fontWeight: 500 }}>{avg.toFixed(2)}</span>
      }
    },
    {
      title: '合格', width: 72, align: 'center',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => {
        const std = viewRecord?.equipmentName && r.part ? getStandard(viewRecord.equipmentName, r.part) : null
        const threshold = std?.qualifiedThreshold ?? DEFAULT_THRESHOLD
        let hasValue = false
        let bad = false
        for (const pt of viewMeasurePoints) {
          const a = Number(r.points?.[pt])
          if (!Number.isFinite(a)) continue
          hasValue = true
          const stdVal = Number(viewPointStandard(r.part, pt))
          if (!Number.isFinite(stdVal) || stdVal <= 0) continue
          const wear = stdVal - a
          const limit = stdVal * Number(threshold) / 100
          if (wear > limit) bad = true
        }
        if (!hasValue) return <span style={{ color: '#bfbfbf' }}>—</span>
        return bad ? <Tag color="red">不合格</Tag> : <Tag color="green">合格</Tag>
      }
    }
  ]

  const blankPoints = () => {
    const o = {}
    pointColumns.forEach(c => { o[c] = undefined })
    return o
  }

  const addRow = (part = '叶片') => {
    const key = `row-${Date.now()}-${Math.random()}`
    setRows(r => [...r, {
      key,
      part,
      positionNo: '',
      points: blankPoints()
    }])
    ensurePointMeta(part)
    return key
  }

  // 套用测点模板：根据后端模板（部位 + 位置列表 + 测点列名 + 布局）生成录入结构
  const applyTemplate = async (equipmentName) => {
    if (!equipmentName) return
    try {
      const tpl = await fetchTemplate(equipmentName)
      if (!tpl || !tpl.parts || tpl.parts.length === 0) return // 无模板，静默

      // 布局一：部位为列（行=位置，列=部位），每个单元格一个厚度值
      if (tpl.layout === LAYOUT_COL_PART) {
        const blocks = buildColPartBlocks(tpl.blocks)
        setLayout(LAYOUT_COL_PART)
        setColPart({ blocks, values: {} })
        setRows([])
        setPointMeta({})
        const cellCount = blocks.reduce((n, b) => n + b.columns.length * b.rowNames.length, 0)
        messageApi.success(`已套用「${equipmentName}」固定模板（部位为列），共 ${cellCount} 个检测位`)
        return
      }

      // 布局二（默认）：行=部位-位置，列=测点
      setLayout(LAYOUT_ROW_POSITION)
      setColPart(null)

      // 设备级测点列名（模板指定，如 测点1/测点2/测点3 或 测点1/测点2/中盘（25））
      const measurePoints = tpl.measurePoints?.length ? tpl.measurePoints : DEFAULT_POINT_COLUMNS
      setPointColumns([...measurePoints])
      // 用模板测点列初始化空白 points（此时 pointColumns state 尚未更新，需用本地列）
      const blank = () => {
        const o = {}
        measurePoints.forEach(c => { o[c] = undefined })
        return o
      }
      const newRows = []
      tpl.parts.forEach(p => {
        (p.positions || []).forEach(pos => {
          newRows.push({
            key: `tpl-${p.part}-${pos}-${Date.now()}-${Math.random()}`,
            part: p.part,
            positionNo: pos,
            points: blank()
          })
        })
      })
      setRows(newRows)
      // 重置测点级元数据，按模板标准值（优先）+ 标准值配置材质 逐部位初始化
      const newMeta = {}
      tpl.parts.forEach(p => {
        const std = getStandard(equipmentName, p.part)
        const standardValue = p.standardValue != null ? p.standardValue : std?.standardValue
        measurePoints.forEach(mp => {
          newMeta[pointMetaKey(p.part, mp)] = {
            material: std?.material || '',
            standardValue: standardValue ?? undefined
          }
        })
      })
      setPointMeta(newMeta)
      messageApi.success(`已套用「${equipmentName}」测点模板，共 ${newRows.length} 行`)
    } catch (e) {
      // 无模板或接口异常时静默，不影响手动录入
    }
  }

  const updateRow = (key, patch) => {
    setRows(rs => rs.map(r => {
      if (r.key !== key) return r
      const next = { ...r, ...patch }
      if (patch.points) next.points = { ...r.points, ...patch.points }
      return next
    }))
    if (patch.part !== undefined && header.equipmentName) {
      ensurePointMeta(patch.part)
    }
  }

  const removeRow = (key) => setRows(rs => rs.filter(r => r.key !== key))

  // ===== 位置列键盘导航：Enter/Tab 跳到下一行位置列，光标落在文字末尾 =====
  const positionRefs = useRef({})
  const focusPosition = (key) => {
    const ref = positionRefs.current[key]
    if (!ref) return
    ref.focus()
    const input = ref.input || ref
    try {
      const len = input.value ? input.value.length : 0
      input.setSelectionRange(len, len)
    } catch { /* ignore */ }
  }
  const focusNextPosition = (currentKey, { autoAdd = false } = {}) => {
    const idx = sortedRows.findIndex(r => r.key === currentKey)
    if (idx < 0) return
    const current = sortedRows[idx]
    const next = sortedRows[idx + 1]
    // 下一行不存在，或下一行是不同部位 → 回车自动新增一行（同部位）
    if (!next || next.part !== current.part) {
      if (autoAdd) {
        const newKey = addRow(current.part)
        // 等待新行渲染后聚焦其位置列
        setTimeout(() => focusPosition(newKey), 0)
      }
      return
    }
    focusPosition(next.key)
  }

  // ===== 实测值单元格键盘导航：回车下移一行（同测点列），Shift+回车上移 =====
  // 模板固定，末行不回绕、不自动增行
  const pointInputRefs = useRef({})
  const focusPointCell = (rowKey, pt) => {
    const ref = pointInputRefs.current[`${rowKey}|${pt}`]
    if (!ref) return
    ref.focus()
    const input = ref.input || ref
    try {
      const len = input.value ? String(input.value).length : 0
      input.setSelectionRange(len, len)
    } catch { /* ignore */ }
  }
  const focusSiblingPointCell = (currentKey, pt, dir) => {
    const idx = sortedRows.findIndex(r => r.key === currentKey)
    if (idx < 0) return
    const next = sortedRows[idx + dir]
    if (!next) return
    focusPointCell(next.key, pt)
  }

  // ===== 照片上传：统一采集（点击 / 拖拽 / Ctrl+V 粘贴） =====
  const photoZone = useFileIntake({
    accept: 'image/*',
    acceptTypes: ['image/'],
    maxSize: 10 * 1024 * 1024,
    typeErrorMsg: '仅支持上传图片',
    successMsg: '照片上传成功',
    onUploaded: (results) => setPhotos(ps => [...ps, ...results.map(r => r.url)]),
  })
  const handlePhotoUpload = (file) => { photoZone.intake([file]); return false }

  const removePhoto = (url) => {
    setPhotos(ps => ps.filter(p => p !== url))
  }

  const handleSave = async () => {
    if (!header.equipmentName) {
      messageApi.warning('请选择风机名称')
      return
    }
    const toNum = v => (v === '' || v === undefined || v === null ? null : v)
    const common = {
      checkItemType: INSPECTION_ITEM_TYPE,
      batchName: header.batchName || null,
      equipmentName: header.equipmentName,
      inspectDate: header.inspectDate ? header.inspectDate.format('YYYY-MM-DD') : null,
      inspector: header.inspector || null,
      reviewer: header.reviewer || null,
      remark: header.remark || null,
      photos
    }

    let payload
    if (layout === LAYOUT_COL_PART && colPart) {
      // 每个 (部位, 测点, 位置) 对应一个厚度值
      const points = []
      colPart.blocks.forEach(b => {
        b.columns.forEach(c => {
          b.rowNames.forEach(pos => {
            const v = colPart.values[colCellKey(c, pos)]
            if (v === '' || v === undefined || v === null) return
            const cfg = getStandard(header.equipmentName, c.part)
            points.push({
              part: c.part,
              positionNo: pos,
              measurePoint: c.measurePoint,
              material: cfg?.material || b.materialNote || null,
              // 蜗壳Q345 等标准厚度留空的列，如实存 null
              standardValue: c.standardValue != null ? c.standardValue : null,
              actualValue: toNum(v)
            })
          })
        })
      })
      if (points.length === 0) {
        messageApi.warning('请至少填写一个实测厚度')
        return
      }
      payload = { ...common, measurePoints: [COL_PART_MEASURE_POINT], points }
    } else {
      const validRows = rows.filter(r => r.part && r.positionNo)
      if (validRows.length === 0) {
        messageApi.warning('请至少添加一行（部位 + 位置）')
        return
      }
      const hasAnyValue = validRows.some(r =>
        pointColumns.some(pt => {
          const v = r.points?.[pt]
          return v !== '' && v !== undefined && v !== null
        })
      )
      if (!hasAnyValue) {
        messageApi.warning('请至少填写一个测点的实测值')
        return
      }
      const points = []
      validRows.forEach(r => {
        pointColumns.forEach(pt => {
          const v = r.points?.[pt]
          if (v !== '' && v !== undefined && v !== null) {
            const meta = getPointMeta(r.part, pt)
            points.push({
              part: r.part,
              positionNo: r.positionNo,
              measurePoint: pt,
              material: meta?.material || null,
              standardValue: toNum(meta?.standardValue),
              actualValue: toNum(v)
            })
          }
        })
      })
      payload = { ...common, measurePoints: pointColumns, points }
    }
    const pointCount = payload.points.length

    setSubmitting(true)
    try {
      if (editingId) {
        await inspectionApi.updateRecord(editingId, payload)
        messageApi.success('更新成功')
      } else {
        await inspectionApi.createRecord(payload)
        messageApi.success(`成功录入 ${pointCount} 个测点`)
      }
      setModalOpen(false)
      loadData(pagination.page, pagination.pageSize)
    } catch (e) {
      messageApi.error(e?.message || '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await inspectionApi.deleteRecord(id)
      messageApi.success('删除成功')
      loadData(pagination.page, pagination.pageSize)
    } catch { messageApi.error('删除失败') }
  }

  const handleBatchDelete = async () => {
    try {
      await inspectionApi.deleteRecords(selectedRowKeys)
      messageApi.success(`已删除 ${selectedRowKeys.length} 条`)
      setSelectedRowKeys([])
      loadData(pagination.page, pagination.pageSize)
    } catch { messageApi.error('批量删除失败') }
  }

  const handleImport = async (file) => {
    // 统一校验：仅 Excel，单文件 ≤ 20MB
    const ext = (file.name || '').slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!['.xlsx', '.xls'].includes(ext)) {
      messageApi.error('仅支持 .xlsx / .xls 格式文件')
      return false
    }
    if (file.size > 20 * 1024 * 1024) {
      messageApi.error('文件不能超过 20MB')
      return false
    }
    try {
      const res = await inspectionApi.importExcel(file)
      messageApi.success(`导入完成：新增 ${res.data?.recordCount || 0} 条测量记录、${res.data?.pointCount || 0} 个测点`)
      loadData(1, pagination.pageSize)
      loadStandards()
    } catch (e) {
      messageApi.error(e?.message || '导入失败')
    }
    return false
  }

  const handleExport = async (record) => {
    try {
      const blob = await inspectionApi.exportRecord(record.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const filename = [record.equipmentName, record.batchName, record.inspectDate ? dayjs(record.inspectDate).format('YYYYMMDD') : '']
        .filter(Boolean).join('_')
      a.download = `${filename}.xlsx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      messageApi.success('导出成功')
    } catch (e) {
      messageApi.error(e?.message || '导出失败')
    }
  }

  // ===== 列表列 =====
  const columns = [
    { title: '检修批次', dataIndex: 'batchName', width: 150, render: v => v || '—' },
    { title: '风机名称', dataIndex: 'equipmentName', width: 130, render: v => <Tag color="blue">{v}</Tag> },
    { title: '检测日期', dataIndex: 'inspectDate', width: 110, render: v => v || '—' },
    { title: '检测人', dataIndex: 'inspector', width: 90, render: v => v || '—' },
    { title: '审阅人', dataIndex: 'reviewer', width: 90, render: v => v || '—' },
    { title: '测点数', dataIndex: 'pointCount', width: 80, align: 'right', render: v => v ?? '—' },
    {
      title: '不合格数', dataIndex: 'unqualifiedCount', width: 90, align: 'right',
      render: v => v > 0 ? <Tag color="red">{v}</Tag> : (v ?? '—')
    },
    {
      title: '平均磨损(mm)', dataIndex: 'avgWear', width: 110, align: 'right',
      render: v => v === null || v === undefined ? '—' : <span style={{ color: Number(v) > 0 ? '#cf1322' : '#52c41a' }}>{v}</span>
    },
    {
      title: '操作', width: 200, fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openView(record)}>查看</Button>
          {canUpdate && <Button type="link" size="small" onClick={() => openEdit(record)}>编辑</Button>}
          {canExport && <Button type="link" size="small" icon={<DownloadOutlined />} onClick={() => handleExport(record)}>导出</Button>}
          {canDelete && (
            <Popconfirm title="确定删除该条测量记录及其全部测点？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" danger size="small">删除</Button>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  // ===== 录入矩阵列：行=部位-位置，列=测点1/2/3，部位合并 =====
  const detailColumns = [
    {
      title: '部位', dataIndex: 'part', width: 90,
      onCell: (_, index) => ({ rowSpan: partRowSpans[index] || 0, className: 'col-part' }),
      render: (v, r) => (
        <Select
          size="small" variant="borderless" style={{ width: '100%' }} value={r.part}
          onChange={val => updateRow(r.key, { part: val })}
          options={PART_OPTIONS.map(p => ({ label: p, value: p }))}
        />
      )
    },
    {
      title: '位置', dataIndex: 'positionNo', width: 100,
      render: (_, r) => (
        <Input
          size="small" variant="borderless" value={r.positionNo} placeholder={getPositionPlaceholder(r.part)}
          ref={ref => { positionRefs.current[r.key] = ref }}
          onChange={e => updateRow(r.key, { positionNo: e.target.value })}
          onPressEnter={() => focusNextPosition(r.key, { autoAdd: true })}
          onKeyDown={e => {
            if (e.key === 'Tab') {
              e.preventDefault()
              focusNextPosition(r.key)
            }
          }}
        />
      )
    },
    {
      title: '标准值(mm)', width: 92, align: 'right',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => {
        // 同部位各测点标准值一致（模板配置）；取该行首个非空值展示
        const sv = pointColumns.map(pt => getPointStandard(r.part, pt)).find(v => v !== undefined && v !== null && v !== '')
        return (sv !== undefined && sv !== null && sv !== '') ? sv : <span style={{ color: '#bfbfbf' }}>—</span>
      }
    },
    {
      title: '实测值(mm)',
      children: pointColumns.map(pt => ({
        title: pt, width: 84, align: 'right',
        render: (_, r) => (
          <Input
            size="small" variant="borderless" type="number" style={{ textAlign: 'right' }}
            placeholder="—" value={r.points?.[pt]}
            ref={ref => { pointInputRefs.current[`${r.key}|${pt}`] = ref }}
            onChange={e => updateRow(r.key, { points: { [pt]: e.target.value } })}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                focusSiblingPointCell(r.key, pt, e.shiftKey ? -1 : 1)
              }
            }}
          />
        )
      }))
    },
    {
      title: '平均磨损(mm)', width: 96, align: 'right',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => {
        const wears = pointColumns
          .map(pt => computeWear(getPointStandard(r.part, pt), r.points?.[pt]))
          .filter(w => w !== null)
        if (wears.length === 0) return <span style={{ color: '#bfbfbf' }}>—</span>
        const avg = wears.reduce((a, b) => a + b, 0) / wears.length
        return <span style={{ color: avg > 0 ? '#cf1322' : '#52c41a', fontWeight: 500 }}>{avg.toFixed(2)}</span>
      }
    },
    {
      title: '合格', width: 72, align: 'center',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => {
        const std = header.equipmentName && r.part ? getStandard(header.equipmentName, r.part) : null
        const threshold = std?.qualifiedThreshold ?? DEFAULT_THRESHOLD
        let hasValue = false
        let bad = false
        for (const pt of pointColumns) {
          const a = Number(r.points?.[pt])
          if (!Number.isFinite(a)) continue
          hasValue = true
          const stdVal = Number(getPointStandard(r.part, pt))
          if (!Number.isFinite(stdVal) || stdVal <= 0) continue
          const wear = stdVal - a
          const limit = stdVal * Number(threshold) / 100
          if (wear > limit) bad = true
        }
        if (!hasValue) return <span style={{ color: '#bfbfbf' }}>—</span>
        return bad ? <Tag color="red">不合格</Tag> : <Tag color="green">合格</Tag>
      }
    },
    {
      title: '', width: 44, align: 'center',
      render: (_, r) => (
        <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={() => removeRow(r.key)} />
      )
    }
  ]

  // ===== col-part 布局（行=位置，列=部位）=====
  const isColPart = layout === LAYOUT_COL_PART && !!colPart

  // 当前布局下已填的检测位数（工具条统计）
  const colPartFilledCount = useMemo(() => {
    if (!colPart) return 0
    return Object.values(colPart.values).filter(v => v !== '' && v !== undefined && v !== null).length
  }, [colPart])

  const updateColPartCell = (column, position, value) => {
    setColPart(cp => (cp ? { ...cp, values: { ...cp.values, [colCellKey(column, position)]: value } } : cp))
  }

  // ===== col-part 键盘导航：Enter 下移一行（同列），到末尾则接下一个区块首行；Shift+Enter 上移 =====
  // 键 = 区块序号|列序号|行序号
  const colPartRefs = useRef({})
  const focusColPartCell = (bIdx, cIdx, rIdx) => {
    const ref = colPartRefs.current[`${bIdx}|${cIdx}|${rIdx}`]
    if (!ref) return false
    ref.focus()
    const input = ref.input || ref
    try {
      const len = input.value ? String(input.value).length : 0
      input.setSelectionRange(len, len)
    } catch { /* ignore */ }
    return true
  }
  const moveColPartFocus = (bIdx, cIdx, rIdx, dir) => {
    const blocks = colPart?.blocks || []
    const rowCount = blocks[bIdx]?.rowNames?.length || 0
    const nextRow = rIdx + dir
    if (nextRow >= 0 && nextRow < rowCount && focusColPartCell(bIdx, cIdx, nextRow)) return
    // 本区块越界 → 沿同方向找相邻区块；列号超出该区块列数时夹取到最后一列
    for (let nb = bIdx + dir; nb >= 0 && nb < blocks.length; nb += dir) {
      const rows = blocks[nb].rowNames?.length || 0
      const cols = blocks[nb].columns?.length || 0
      if (!rows || !cols) continue
      if (focusColPartCell(nb, Math.min(cIdx, cols - 1), dir > 0 ? 0 : rows - 1)) return
    }
  }

  // 渲染一个区块：材质说明横条 + 两级表头 + 位置行 + 平均厚度/磨损量统计行
  // 列可能是「部位」（主体）或「测点」（蜗壳，由区块级 measurePoints 决定）
  // blockIdx 用于键盘导航时定位同列下一个单元格
  const renderColPartBlock = (block, values, editable, blockIdx = 0) => {
    const colCount = block.columns.length
    const isPointColumns = block.columns.some(c => c.measurePoint !== COL_PART_MEASURE_POINT)
    // 测点为列时，该区块所有列共用同一部位的同一标准厚度，只需在一级表头标注一次
    const sharedStandard = isPointColumns ? (block.columns[0]?.standardValue ?? null) : null
    // 某列的平均厚度 = 该列所有非空实测值的算术平均
    const avgOf = (column) => {
      const nums = block.rowNames
        .map(pos => Number(values[colCellKey(column, pos)]))
        .filter(v => Number.isFinite(v) && v > 0)
      if (nums.length === 0) return null
      return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100
    }
    return (
      <div className="col-part-block">
        <table className="col-part-matrix">
          <colgroup>
            <col style={{ width: 140 }} />
            {block.columns.map(c => <col key={c.key} />)}
          </colgroup>
          <thead>
            {block.materialNote && (
              <tr>
                <th className="material-note" colSpan={colCount + 1}>材质：{block.materialNote}</th>
              </tr>
            )}
            <tr>
              <th className="corner">主检测位置 / 部位</th>
              {isPointColumns ? (
                <th colSpan={colCount}>
                  {block.columns[0]?.part || ''}
                  {sharedStandard != null ? `（标准厚度 ${sharedStandard}）` : ''}
                </th>
              ) : (
                block.columns.map(c => <th key={c.key}>{c.label}</th>)
              )}
            </tr>
            <tr>
              <th className="corner">厚度(mm)</th>
              {isPointColumns
                ? block.columns.map(c => <th key={c.key} className="standard-cell">{c.label}</th>)
                : block.columns.map(c => (
                  <th key={c.key} className="standard-cell">
                    {c.standardValue != null ? c.standardValue : '—'}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {block.rowNames.map((pos, rIdx) => (
              <tr key={pos}>
                <td className="row-label">{pos}</td>
                {block.columns.map((c, cIdx) => (
                  <td key={c.key}>
                    {editable ? (
                      <Input
                        size="small" variant="borderless" type="number" inputMode="decimal"
                        style={{ textAlign: 'right' }}
                        value={values[colCellKey(c, pos)]}
                        placeholder="—"
                        ref={ref => { colPartRefs.current[`${blockIdx}|${cIdx}|${rIdx}`] = ref }}
                        onChange={e => updateColPartCell(c, pos, e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            moveColPartFocus(blockIdx, cIdx, rIdx, e.shiftKey ? -1 : 1)
                          }
                        }}
                      />
                    ) : (
                      <span>{values[colCellKey(c, pos)] ?? '—'}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="stat-row">
              <td className="row-label">平均厚度</td>
              {block.columns.map(c => {
                const avg = avgOf(c)
                return <td key={c.key}>{avg != null ? avg.toFixed(2) : '—'}</td>
              })}
            </tr>
            <tr className="stat-row">
              <td className="row-label">磨损量</td>
              {block.columns.map(c => {
                const avg = avgOf(c)
                if (avg == null || c.standardValue == null) return <td key={c.key}>—</td>
                const wear = Math.round((Number(c.standardValue) - avg) * 100) / 100
                return (
                  <td key={c.key} style={{ color: wear > 0 ? '#cf1322' : '#52c41a', fontWeight: 500 }}>
                    {wear.toFixed(2)}
                  </td>
                )
              })}
            </tr>
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="page-container">
      <style>{`
        .inspection-matrix .ant-table { font-size: 13px; }
        .inspection-matrix .ant-table-thead > tr > th {
          background: #f7f8fa !important;
          font-weight: 600;
          color: #4a4a4a;
          text-align: center !important;
          padding: 8px 6px !important;
          white-space: nowrap;
        }
        .inspection-matrix .ant-table-tbody > tr > td {
          padding: 5px 6px !important;
        }
        .inspection-matrix .ant-input,
        .inspection-matrix .ant-select .ant-select-selector {
          border: none !important;
          box-shadow: none !important;
          background: transparent !important;
        }
        .inspection-matrix .ant-select .ant-select-selector { padding: 0 !important; }
        .inspection-matrix .ant-input { padding: 0 !important; }
        .inspection-matrix .ant-table-tbody > tr:hover > td { background: #f5faff !important; }
        .inspection-matrix td.col-readonly { background: #fafafa; }
        .inspection-matrix input[type=number]::-webkit-outer-spin-button,
        .inspection-matrix input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        /* 斑马纹 */
        .inspection-matrix .ant-table-tbody > tr:nth-child(even) > td { background: #fbfcfe; }
        .inspection-matrix .ant-table-tbody > tr:nth-child(even) > td.col-readonly { background: #f4f4f5; }
        .inspection-matrix .ant-table-tbody > tr:hover > td { background: #eef6ff !important; }
        /* 部位分组列：左色条 + 浅蓝底 + 垂直居中 */
        .inspection-matrix td.col-part {
          border-left: 3px solid #91caff;
          vertical-align: middle !important;
          background: #f0f7ff;
          font-weight: 600;
        }
        /* 表头信息字段标签 */
        .field-label { margin-bottom: 4px; font-size: 13px; color: #666; }
        /* 矩阵工具条 */
        .matrix-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          margin: 18px 0 10px;
          padding: 8px 12px;
          background: #fafbfc;
          border: 1px solid #eef0f3;
          border-radius: 6px;
        }
        .matrix-title { display: flex; align-items: center; flex-wrap: wrap; }
        .matrix-title-main { font-weight: 600; font-size: 14px; margin-right: 8px; }
        .matrix-title-sub { font-size: 12px; color: #999; }
        /* 手写单照片 */
        .photo-item { position: relative; display: inline-block; }
        .photo-remove { position: absolute; top: -8px; right: -8px; background: #fff; border-radius: 50%; box-shadow: 0 1px 4px rgba(0,0,0,0.15); }
        .photo-uploader {
          width: 96px; height: 96px; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 4px;
          border: 1px dashed #d9d9d9; border-radius: 6px; cursor: pointer;
          background: #fafafa; transition: border-color .2s;
        }
        .photo-uploader:hover { border-color: #1677ff; }
        /* 文字统一居中（覆盖列 align 的 inline 样式） */
        .inspection-matrix .ant-table-tbody > tr > td { text-align: center !important; }
        .inspection-matrix .ant-input { text-align: center !important; }
        .inspection-matrix .ant-select .ant-select-selection-item { text-align: center !important; }
        .inspection-matrix .ant-select .ant-select-selection-placeholder { text-align: center !important; }
        /* ===== col-part 布局（行=位置，列=部位 / 测点）===== */
        /* 所有区块等宽：表格固定 990px，标签列 140px（colgroup 指定），数据列均分剩余 850px
           主体 5 列 → 每列 170px；蜗壳 3 列 → 每列约 283px，两者数据区总宽一致 */
        .col-part-matrix {
          width: 990px;
          table-layout: fixed;
          border-collapse: collapse;
          font-size: 13px;
        }
        .col-part-matrix th,
        .col-part-matrix td {
          border: 1px solid #e4e7ec;
          padding: 6px 8px;
          text-align: center;
          word-break: break-all;
        }
        .col-part-matrix th.corner,
        .col-part-matrix td.row-label {
          background: #f0f2f5;
          font-weight: 600;
          color: #4a4a4a;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .col-part-matrix thead th { background: #f7f8fa; font-weight: 600; color: #4a4a4a; }
        .col-part-matrix thead th.corner { background: #f0f2f5; }
        .col-part-matrix thead th.standard-cell { color: #1677ff; font-variant-numeric: tabular-nums; }
        .col-part-matrix th.material-note {
          background: #fffbe6;
          color: #8c6d1f;
          font-weight: 600;
          text-align: left;
          padding-left: 12px;
          letter-spacing: .3px;
        }
        .col-part-matrix tbody tr:nth-child(even) > td:not(.row-label) { background: #fbfcfe; }
        .col-part-matrix td:focus-within {
          background: #e6f4ff !important;
          box-shadow: inset 0 0 0 1px #1677ff;
        }
        .col-part-matrix tr.stat-row > td {
          background: #f5f7fa !important;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }
        .col-part-matrix tr.stat-row > td.row-label { background: #e9edf2 !important; }
        .col-part-matrix .ant-input {
          border: none !important; box-shadow: none !important;
          background: transparent !important; padding: 0 !important;
        }
        .col-part-matrix input[type=number]::-webkit-outer-spin-button,
        .col-part-matrix input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      `}</style>
      <Card style={{ borderRadius: 8 }}>
        <Row gutter={12} style={{ marginBottom: 16 }} align="middle">
          <Col flex="auto">
            <Space wrap>
              <Input
                placeholder="检修批次"
                allowClear
                style={{ width: 150 }}
                value={filters.batchName}
                onChange={e => setFilters(f => ({ ...f, batchName: e.target.value }))}
                onPressEnter={() => { setPagination(p => ({ ...p, page: 1 })); loadData(1, pagination.pageSize) }}
              />
              <Select
                placeholder="风机名称" allowClear showSearch style={{ width: 150 }}
                value={filters.equipmentName}
                onChange={v => setFilters(f => ({ ...f, equipmentName: v }))}
                options={equipmentNames.map(n => ({ label: n, value: n }))}
              />
              <Select
                placeholder="部位" allowClear style={{ width: 130 }}
                value={filters.part}
                onChange={v => setFilters(f => ({ ...f, part: v }))}
                options={partFilterOptions}
              />
              <Select
                placeholder="是否合格" allowClear style={{ width: 120 }}
                value={filters.qualified}
                onChange={v => setFilters(f => ({ ...f, qualified: v }))}
                options={[{ label: '含不合格测点', value: 0 }, { label: '含合格测点', value: 1 }]}
              />
              <DatePicker.RangePicker
                value={filters.dateRange}
                onChange={v => setFilters(f => ({ ...f, dateRange: v }))}
                style={{ width: 240 }}
              />
            </Space>
          </Col>
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={() => {
                setFilters({ batchName: '', equipmentName: undefined, part: undefined, qualified: undefined, dateRange: null })
                setPagination({ page: 1, pageSize: 20 })
                setTimeout(() => loadData(1, 20), 0)
              }}>重置</Button>
              {canCreate && (
                <Upload beforeUpload={handleImport} showUploadList={false} accept=".xlsx,.xls">
                  <Button icon={<UploadOutlined />}>Excel导入</Button>
                </Upload>
              )}
              {canConfig && (
                <Button icon={<SettingOutlined />} onClick={() => navigate('/inspection/config')}>配置与看板</Button>
              )}
              {canCreate && (
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建测量</Button>
              )}
            </Space>
          </Col>
        </Row>

        {canDelete && selectedRowKeys.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <Space>
              <span>已选 {selectedRowKeys.length} 条</span>
              <Popconfirm title={`确定删除选中的 ${selectedRowKeys.length} 条记录及其测点？`} onConfirm={handleBatchDelete}>
                <Button danger size="small" icon={<DeleteOutlined />}>批量删除</Button>
              </Popconfirm>
            </Space>
          </div>
        )}

        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 1200 }}
          size="middle"
          rowSelection={canDelete ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
          onChange={handleTableChange}
          pagination={{
            current: pagination.page,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showTotal: t => `共 ${t} 条测量记录`
          }}
          locale={{ emptyText: '暂无测量记录，点击"新建测量"录入，或"Excel导入"批量导入' }}
        />
      </Card>

      {/* 录入/编辑弹窗（矩阵式） */}
      <Modal
        title={editingId ? '编辑测量记录' : '新建五大风机测厚'}
        open={modalOpen}
        width={1080}
        centered
        confirmLoading={submitting}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText={editingId ? '保存' : '保存全部'}
        cancelText="取消"
      >
        {/* 表头信息 */}
        <Row gutter={16}>
          <Col span={6}>
            <div className="field-label">检修批次</div>
            <Input placeholder="如 2026春节检修" value={header.batchName} onChange={e => setHeader(h => ({ ...h, batchName: e.target.value }))} />
          </Col>
          <Col span={6}>
            <div className="field-label">风机名称 <span style={{ color: 'red' }}>*</span></div>
            <Select
              placeholder="选择风机" showSearch style={{ width: '100%' }}
              value={header.equipmentName}
              onChange={v => {
                setHeader(h => ({ ...h, equipmentName: v }))
                // 新建时选择设备自动套用测点模板（编辑时不动已有行）
                if (!editingId && v) applyTemplate(v)
              }}
              options={equipmentNames.map(n => ({ label: n, value: n }))}
            />
          </Col>
          <Col span={6}>
            <div className="field-label">检测日期</div>
            <DatePicker style={{ width: '100%' }} value={header.inspectDate} onChange={v => setHeader(h => ({ ...h, inspectDate: v }))} />
          </Col>
          <Col span={6}>
            <div className="field-label">检测人</div>
            <Input placeholder="检测人" value={header.inspector} onChange={e => setHeader(h => ({ ...h, inspector: e.target.value }))} />
          </Col>
        </Row>
        <Row gutter={16} style={{ marginTop: 10 }}>
          <Col span={6}>
            <div className="field-label">审阅人</div>
            <Input placeholder="审阅人" value={header.reviewer} onChange={e => setHeader(h => ({ ...h, reviewer: e.target.value }))} />
          </Col>
          <Col span={18}>
            <div className="field-label">备注</div>
            <Input placeholder="备注" value={header.remark} onChange={e => setHeader(h => ({ ...h, remark: e.target.value }))} />
          </Col>
        </Row>

        {/* 手写单照片 */}
        <Row gutter={16} style={{ marginTop: 10 }}>
          <Col span={24}>
            <div className="field-label">手写单照片（可多张，支持拖拽 / 双击 / Ctrl+V 粘贴）</div>
            <div
              {...photoZone.getRootProps()}
              style={{ border: `1px dashed ${photoZone.dragging ? '#1677ff' : 'transparent'}`, borderRadius: 6, padding: 4, background: photoZone.dragging ? '#e6f7ff' : 'transparent' }}
            >
              <input {...photoZone.getInputProps()} style={{ display: 'none' }} />
              <Space size={8} wrap align="start">
              {photos.map((url, i) => (
                <div key={`${url}-${i}`} className="photo-item">
                  <Image
                    src={url}
                    width={96}
                    height={96}
                    style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #e8e8e8' }}
                  />
                  <Button
                    type="text" danger size="small" icon={<DeleteOutlined />}
                    className="photo-remove"
                    onClick={() => removePhoto(url)}
                  />
                </div>
              ))}
              <Upload beforeUpload={handlePhotoUpload} showUploadList={false} accept="image/*">
                <div className="photo-uploader">
                  <PlusOutlined style={{ fontSize: 22, color: '#999' }} />
                  <div style={{ fontSize: 12, color: '#999' }}>上传照片</div>
                </div>
              </Upload>
              </Space>
            </div>
          </Col>
        </Row>

        {isColPart ? (
          <>
            {/* 部位为列布局（模板固定）：材质说明横条 + 两级表头 + 位置行 + 统计行 */}
            <div className="matrix-toolbar">
              <div className="matrix-title">
                <span className="matrix-title-main">测点明细</span>
                <span className="matrix-title-sub" style={{ marginLeft: 8 }}>
                  行 = 叶片 / 位置，列 = 部位（固定模板）
                </span>
                <Tag style={{ marginLeft: 8 }}>已填 {colPartFilledCount} 点</Tag>
                <span style={{ marginLeft: 8, fontSize: 12, color: '#8c8c8c' }}>
                  回车跳到下一行 · Shift+回车回上一行
                </span>
              </div>
            </div>
            {colPart.blocks.map((b, bi) => (
              <div key={b.blockName || 'main'} style={{ marginBottom: 16 }}>
                {renderColPartBlock(b, colPart.values, true, bi)}
              </div>
            ))}
          </>
        ) : (
          <>
            {/* 矩阵工具条 */}
            <div className="matrix-toolbar">
              <div className="matrix-title">
                <span className="matrix-title-main">测点明细</span>
                <span className="matrix-title-sub" style={{ marginLeft: 8 }}>
                  行 = 部位-位置，列 = 测点（随模板自动生成）
                </span>
                {sortedRows.length > 0 && (
                  <Tag style={{ marginLeft: 8 }}>{sortedRows.length} 行 · 已填 {filledPointCount} 点</Tag>
                )}
                <span style={{ marginLeft: 8, fontSize: 12, color: '#8c8c8c' }}>
                  实测值内回车跳到下一行 · Shift+回车回上一行
                </span>
              </div>
              <Space size={8} wrap>
                <Dropdown
                  menu={{
                    items: [
                      { key: '叶片', label: '叶片（空白）' },
                      { key: '耐磨复合衬板', label: '耐磨复合衬板（空白）' },
                      { key: '蜗壳', label: '蜗壳（空白）' }
                    ],
                    onClick: ({ key }) => addRow(key)
                  }}
                >
                  <Button size="small" type="primary" icon={<PlusOutlined />}>添加部位</Button>
                </Dropdown>
              </Space>
            </div>

            <Table
              rowKey="key"
              size="small"
              className="inspection-matrix"
              dataSource={sortedRows}
              pagination={false}
              scroll={{ x: 494 + pointColumns.length * 84 + 40, y: 360 }}
              columns={detailColumns}
              bordered
              locale={{ emptyText: editingId ? '该记录暂无测点' : '请先在上方选择「风机名称」，系统将自动套用该风机的固定测点模板' }}
            />
          </>
        )}
      </Modal>

      {/* 查看明细弹窗 */}
      <Modal
        title={`测点明细 · ${viewRecord?.equipmentName || ''}`}
        open={viewOpen}
        width={1080}
        centered
        footer={null}
        onCancel={() => setViewOpen(false)}
      >
        <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 12 }}>
          <span style={{ fontSize: 13 }}>
            检修批次：<b>{viewRecord?.batchName || '—'}</b>　
            检测日期：{viewRecord?.inspectDate || '—'}　
            检测人：{viewRecord?.inspector || '—'}　
            审阅人：{viewRecord?.reviewer || '—'}
          </span>
          {viewRecord?.remark && <span style={{ fontSize: 13, color: '#666' }}>备注：{viewRecord.remark}</span>}
          {viewRecord?.photos?.length > 0 && (
            <div>
              <div className="field-label" style={{ marginTop: 4 }}>手写单照片</div>
              <Space size={8} wrap>
                {viewRecord.photos.map((url, i) => (
                  <Image
                    key={`${url}-${i}`}
                    src={url}
                    width={100}
                    height={100}
                    style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #e8e8e8' }}
                  />
                ))}
              </Space>
            </div>
          )}
        </Space>
        {viewColPart ? (
          viewColPart.blocks.map(b => (
            <div key={b.blockName || 'main'} style={{ marginBottom: 16 }}>
              {renderColPartBlock(b, viewColPart.values, false)}
            </div>
          ))
        ) : (
          <Table
            rowKey="key"
            size="small"
            className="inspection-matrix"
            dataSource={viewRows}
            pagination={false}
            scroll={{ x: 450 + viewMeasurePoints.length * 84 + 40, y: 360 }}
            columns={viewColumns}
            bordered
            locale={{ emptyText: '暂无测点' }}
          />
        )}
      </Modal>

      {contextHolder}
    </div>
  )
}