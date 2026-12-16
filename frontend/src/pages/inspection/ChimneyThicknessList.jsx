import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, InputNumber, DatePicker, Row, Col,
  Modal, Popconfirm, message, Upload, Image
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, DeleteOutlined, DownloadOutlined,
  EditOutlined, EyeOutlined, SettingOutlined
} from '@ant-design/icons'
import { inspectionApi, CHIMNEY_ITEM_TYPE, CHIMNEY_EQUIPMENT_NAME } from '../../api/inspection'
import { uploadApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { useAuth } from '../../contexts/AuthContext'
import dayjs from 'dayjs'

// 减薄量 = 原厚度 - 测量数值
const computeReduce = (original, measured) => {
  const o = Number(original)
  const m = Number(measured)
  if (Number.isFinite(o) && Number.isFinite(m)) return Math.round((o - m) * 100) / 100
  return null
}

const toNum = v => (v === '' || v === undefined || v === null ? null : v)

// 录入明细表格中可填写的列，按 Tab 水平推进的顺序排列
const EDITABLE_COLUMNS = ['point', 'elevation', 'originalThickness', 'measuredValue']

export default function ChimneyThicknessList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('inspection:create')
  const canUpdate = hasPermission('inspection:update')
  const canDelete = hasPermission('inspection:delete')
  const canExport = hasPermission('inspection:export')
  const canConfig = hasPermission('inspection:config')
  const [messageApi, contextHolder] = message.useMessage()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [total, setTotal] = useState(0)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20 })
  const [dateRange, setDateRange] = useState(null)

  // 录入/编辑弹窗
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [header, setHeader] = useState({ inspectDate: null, inspector: '', remark: '' })
  // rows: [{ key, point, elevation, originalThickness, measuredValue }]
  const [rows, setRows] = useState([])
  const [submitting, setSubmitting] = useState(false)
  // 检测图片 URL 列表
  const [photos, setPhotos] = useState([])

  // 查看弹窗
  const [viewRecord, setViewRecord] = useState(null)
  const [viewOpen, setViewOpen] = useState(false)

  // ===== 标准测点配置（固定检测点/标高/原厚度，录入时一键生成） =====
  const [stdModalOpen, setStdModalOpen] = useState(false)
  const [standards, setStandards] = useState([])
  const [stdLoading, setStdLoading] = useState(false)
  const [stdEditOpen, setStdEditOpen] = useState(false)
  const [stdEditingId, setStdEditingId] = useState(null)
  const [stdForm, setStdForm] = useState({ part: '', positionNo: '', standardValue: undefined })
  const [stdSubmitting, setStdSubmitting] = useState(false)

  const loadData = useCallback(async (page = 1, pageSize = 20) => {
    setLoading(true)
    try {
      const params = { page, pageSize, checkItemType: CHIMNEY_ITEM_TYPE }
      if (dateRange && dateRange.length === 2) {
        params.startDate = dateRange[0].format('YYYY-MM-DD')
        params.endDate = dateRange[1].format('YYYY-MM-DD')
      }
      const res = await inspectionApi.listRecords(params)
      setData(res.data || [])
      setTotal(res.total || 0)
    } catch {
      setData([])
      setTotal(0)
    }
    setLoading(false)
  }, [dateRange])

  useEffect(() => { loadData(pagination.page, pagination.pageSize) }, [loadData])

  const handleTableChange = (pag) => {
    setPagination({ page: pag.current, pageSize: pag.pageSize })
    loadData(pag.current, pag.pageSize)
  }

  // ===== 录入/编辑 =====
  const blankRow = () => ({
    key: `row-${Date.now()}-${Math.random()}`,
    point: '',
    elevation: '',
    originalThickness: undefined,
    measuredValue: undefined
  })

  const openCreate = () => {
    setEditingId(null)
    setHeader({ inspectDate: dayjs(), inspector: sessionStorage.getItem('currentUser') || '', remark: '' })
    setRows([blankRow()])
    setPhotos([])
    setModalOpen(true)
  }

  const openEdit = (record) => {
    setEditingId(record.id)
    setHeader({
      inspectDate: record.inspectDate ? dayjs(record.inspectDate) : null,
      inspector: record.inspector || '',
      remark: record.remark || ''
    })
    const rs = (record.points || []).map(p => ({
      key: `row-${p.id || Math.random()}`,
      point: p.part || '',
      elevation: p.positionNo || '',
      originalThickness: p.standardValue,
      measuredValue: p.actualValue
    }))
    setRows(rs.length ? rs : [blankRow()])
    setPhotos(record.photos || [])
    setModalOpen(true)
  }

  const openView = (record) => {
    setViewRecord(record)
    setViewOpen(true)
  }

  const addRow = () => {
    const row = blankRow()
    setRows(rs => [...rs, row])
    return row.key
  }

  const updateRow = (key, patch) => {
    setRows(rs => rs.map(r => (r.key === key ? { ...r, ...patch } : r)))
  }

  const removeRow = (key) => setRows(rs => rs.filter(r => r.key !== key))

  // ===== 标准测点配置 =====
  const loadStandards = useCallback(async () => {
    setStdLoading(true)
    try {
      const res = await inspectionApi.listStandards(CHIMNEY_ITEM_TYPE)
      setStandards(res.data || [])
    } catch { setStandards([]) }
    setStdLoading(false)
  }, [])

  const openStdModal = () => {
    setStdModalOpen(true)
    loadStandards()
  }

  const openStdCreate = () => {
    setStdEditingId(null)
    setStdForm({ part: '', positionNo: '', standardValue: undefined })
    setStdEditOpen(true)
  }

  const openStdEdit = (s) => {
    setStdEditingId(s.id)
    setStdForm({ part: s.part || '', positionNo: s.positionNo || '', standardValue: s.standardValue })
    setStdEditOpen(true)
  }

  const handleStdSave = async () => {
    if (!(stdForm.part || '').trim()) {
      messageApi.warning('请填写检测点')
      return
    }
    if (stdForm.standardValue === undefined || stdForm.standardValue === null || stdForm.standardValue === '') {
      messageApi.warning('请填写原厚度')
      return
    }
    const payload = {
      checkItemType: CHIMNEY_ITEM_TYPE,
      equipmentName: CHIMNEY_EQUIPMENT_NAME,
      part: stdForm.part.trim(),
      positionNo: (stdForm.positionNo || '').trim() || null,
      standardValue: stdForm.standardValue
    }
    setStdSubmitting(true)
    try {
      if (stdEditingId) {
        await inspectionApi.updateStandard(stdEditingId, payload)
        messageApi.success('更新成功')
      } else {
        await inspectionApi.createStandard(payload)
        messageApi.success('新增成功')
      }
      setStdEditOpen(false)
      loadStandards()
    } catch (e) {
      messageApi.error(e?.message || '保存失败')
    } finally {
      setStdSubmitting(false)
    }
  }

  const handleStdDelete = async (id) => {
    try {
      await inspectionApi.deleteStandard(id)
      messageApi.success('删除成功')
      loadStandards()
    } catch { messageApi.error('删除失败') }
  }

  // 录入弹窗：一键生成固定标准测点（检测点/标高/原厚度带出，测量数值留空）
  const generateStandardRows = async () => {
    try {
      const res = await inspectionApi.listStandards(CHIMNEY_ITEM_TYPE)
      const list = res.data || []
      if (list.length === 0) {
        messageApi.warning('尚未配置标准测点，请先在「标准测点配置」维护')
        return
      }
      const generated = list.map(s => ({
        key: `std-${s.id}-${Math.random()}`,
        point: s.part || '',
        elevation: s.positionNo || '',
        originalThickness: s.standardValue,
        measuredValue: undefined
      }))
      setRows(generated)
    } catch (e) {
      messageApi.error(e?.message || '加载标准测点失败')
    }
  }

  // ===== 检测图片上传：统一采集（点击 / 拖拽 / Ctrl+V 粘贴） =====
  const { getRootProps, getInputProps, intake, dragging: photoDragging } = useFileIntake({
    accept: 'image/*',
    acceptTypes: ['image/'],
    maxSize: 10 * 1024 * 1024,
    typeErrorMsg: '仅支持上传图片',
    successMsg: '图片上传成功',
    onUploaded: (results) => setPhotos(ps => [...ps, ...results.map(r => r.url)]),
  })

  // 点击上传（保留 Upload 按钮外观，走统一采集）
  const handlePhotoUpload = (file) => { intake([file]); return false }

  // 弹窗打开期间监听 document 级 paste，任意位置 Ctrl+V 粘贴图片均可上传
  const intakeRef = useRef(intake)
  useEffect(() => { intakeRef.current = intake })
  useEffect(() => {
    if (!modalOpen) return undefined
    const onPaste = (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.kind === 'file' && item.type?.startsWith('image/')) {
          e.preventDefault()
          const file = item.getAsFile()
          if (file) intakeRef.current([file])
          break
        }
      }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [modalOpen])

  const removePhoto = (url) => setPhotos(ps => ps.filter(p => p !== url))

  // ===== 键盘导航：可填写单元格之间的移动与自动新增行 =====
  // 保存每个可填写单元格的原生 input 引用：`${rowKey}:${column}` -> ref
  const cellRefs = useRef({})

  // 聚焦目标单元格，并将输入光标定位到文本末尾
  const focusCell = (key, column) => {
    const ref = cellRefs.current[`${key}:${column}`]
    if (!ref) return
    ref.focus()
    const input = ref.input || ref
    try {
      const len = input.value ? input.value.length : 0
      input.setSelectionRange(len, len)
    } catch { /* type=number 等场景 setSelectionRange 可能抛错，忽略 */ }
  }

  // 判断一行是否为空（所有可填写字段均无值），用于防止空白行堆积
  const isRowEmpty = (row) => EDITABLE_COLUMNS.every(col => {
    const v = row[col]
    return v === '' || v === undefined || v === null
  })

  // 返回同一行内当前列的下一可填写列；已是本行最后一列则返回 null
  const nextColumn = (column) => {
    const idx = EDITABLE_COLUMNS.indexOf(column)
    return (idx >= 0 && idx < EDITABLE_COLUMNS.length - 1) ? EDITABLE_COLUMNS[idx + 1] : null
  }

  // Tab：水平推进到下一个单元格（同行右移；行尾 → 下一行首列；最后一行行尾 → 停止）
  const handleTab = (key, column, e) => {
    e.preventDefault()
    const idx = rows.findIndex(r => r.key === key)
    if (idx < 0) return
    const nextCol = nextColumn(column)
    if (nextCol) {
      focusCell(key, nextCol)
      return
    }
    const nextRow = rows[idx + 1]
    if (nextRow) {
      focusCell(nextRow.key, EDITABLE_COLUMNS[0])
    }
  }

  // Enter：垂直推进到下一行同列；最后一行时若非空则自动新增一行并聚焦同列
  const handleEnter = (key, column, e) => {
    e.preventDefault()
    const idx = rows.findIndex(r => r.key === key)
    if (idx < 0) return
    const nextRow = rows[idx + 1]
    if (nextRow) {
      focusCell(nextRow.key, column)
      return
    }
    // 已是最后一行：仅当当前行有内容时才新增，防止连续回车产生多个空白行
    if (isRowEmpty(rows[idx])) return
    const newKey = addRow()
    // 等待新行渲染完成后再聚焦
    setTimeout(() => focusCell(newKey, column), 0)
  }

  const handleSave = async () => {
    if (!header.inspectDate) {
      messageApi.warning('请选择检测时间')
      return
    }
    const validRows = rows.filter(r => (r.point || '').trim())
    if (validRows.length === 0) {
      messageApi.warning('请至少填写一行检测点')
      return
    }

    const points = validRows.map(r => ({
      part: r.point.trim(),
      positionNo: (r.elevation || '').trim() || null,
      standardValue: toNum(r.originalThickness),
      actualValue: toNum(r.measuredValue)
    }))

    const payload = {
      checkItemType: CHIMNEY_ITEM_TYPE,
      equipmentName: CHIMNEY_EQUIPMENT_NAME,
      inspectDate: header.inspectDate.format('YYYY-MM-DD'),
      inspector: header.inspector || null,
      remark: header.remark || null,
      measurePoints: ['测点'],
      photos,
      points
    }

    setSubmitting(true)
    try {
      if (editingId) {
        await inspectionApi.updateRecord(editingId, payload)
        messageApi.success('更新成功')
      } else {
        await inspectionApi.createRecord(payload)
        messageApi.success(`成功录入 ${points.length} 个检测点`)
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

  const handleExport = async (record) => {
    try {
      const blob = await inspectionApi.exportRecord(record.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const filename = ['烟囱厚度检测', record.inspectDate ? dayjs(record.inspectDate).format('YYYYMMDD') : '']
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
    { title: '检测时间', dataIndex: 'inspectDate', width: 130, render: v => v || '—' },
    { title: '检测人', dataIndex: 'inspector', width: 100, render: v => v || '—' },
    { title: '检测点数', dataIndex: 'pointCount', width: 100, align: 'right', render: v => v ?? '—' },
    {
      title: '最大减薄量(mm)', dataIndex: 'maxWear', width: 130, align: 'right',
      render: v => v === null || v === undefined
        ? '—'
        : <span style={{ color: Number(v) > 0 ? '#cf1322' : '#52c41a', fontWeight: 500 }}>{v}</span>
    },
    {
      title: '操作', width: 210, fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openView(record)}>查看</Button>
          {canUpdate && <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>编辑</Button>}
          {canExport && <Button type="link" size="small" icon={<DownloadOutlined />} onClick={() => handleExport(record)}>导出</Button>}
          {canDelete && (
            <Popconfirm title="确定删除该条检测记录及其全部检测点？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" danger size="small">删除</Button>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  // ===== 明细表格列（录入/编辑 + 查看共用渲染逻辑） =====
  const renderReduceCell = (r) => {
    const reduce = computeReduce(r.originalThickness ?? r.standardValue, r.measuredValue ?? r.actualValue)
    if (reduce === null) return <span style={{ color: '#bfbfbf' }}>—</span>
    return <span style={{ color: reduce > 0 ? '#cf1322' : '#52c41a', fontWeight: 500 }}>{reduce.toFixed(2)}</span>
  }

  // 录入/编辑明细列
  const detailColumns = [
    {
      title: '序号', width: 60, align: 'center',
      render: (_, __, index) => index + 1
    },
    {
      title: '检测点', dataIndex: 'point', width: 220,
      render: (_, r) => (
        <Input
          size="small" variant="borderless" value={r.point} placeholder="如 窑尾烟囱东侧"
          ref={ref => { cellRefs.current[`${r.key}:point`] = ref }}
          onChange={e => updateRow(r.key, { point: e.target.value })}
          onKeyDown={e => { if (e.key === 'Tab') handleTab(r.key, 'point', e) }}
          onPressEnter={e => handleEnter(r.key, 'point', e)}
        />
      )
    },
    {
      title: '标高（楼层）', dataIndex: 'elevation', width: 150,
      render: (_, r) => (
        <Input
          size="small" variant="borderless" value={r.elevation} placeholder="如 +10m / 5楼平台"
          ref={ref => { cellRefs.current[`${r.key}:elevation`] = ref }}
          onChange={e => updateRow(r.key, { elevation: e.target.value })}
          onKeyDown={e => { if (e.key === 'Tab') handleTab(r.key, 'elevation', e) }}
          onPressEnter={e => handleEnter(r.key, 'elevation', e)}
        />
      )
    },
    {
      title: '原厚度(mm)', dataIndex: 'originalThickness', width: 120, align: 'right',
      render: (_, r) => (
        <Input
          size="small" variant="borderless" type="number" style={{ textAlign: 'right' }}
          value={r.originalThickness} placeholder="—"
          ref={ref => { cellRefs.current[`${r.key}:originalThickness`] = ref }}
          onChange={e => updateRow(r.key, { originalThickness: e.target.value })}
          onKeyDown={e => { if (e.key === 'Tab') handleTab(r.key, 'originalThickness', e) }}
          onPressEnter={e => handleEnter(r.key, 'originalThickness', e)}
        />
      )
    },
    {
      title: '测量数值(mm)', dataIndex: 'measuredValue', width: 120, align: 'right',
      render: (_, r) => (
        <Input
          size="small" variant="borderless" type="number" style={{ textAlign: 'right' }}
          value={r.measuredValue} placeholder="—"
          ref={ref => { cellRefs.current[`${r.key}:measuredValue`] = ref }}
          onChange={e => updateRow(r.key, { measuredValue: e.target.value })}
          onKeyDown={e => { if (e.key === 'Tab') handleTab(r.key, 'measuredValue', e) }}
          onPressEnter={e => handleEnter(r.key, 'measuredValue', e)}
        />
      )
    },
    {
      title: '减薄量(mm)', width: 110, align: 'right',
      onCell: () => ({ className: 'col-readonly' }),
      render: (_, r) => renderReduceCell(r)
    },
    {
      title: '', width: 50, align: 'center',
      render: (_, r) => (
        (canUpdate || canCreate) && <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={() => removeRow(r.key)} />
      )
    }
  ]

  // 查看明细列（只读）
  const viewColumns = [
    { title: '序号', width: 60, align: 'center', render: (_, __, index) => index + 1 },
    { title: '检测点', dataIndex: 'part', width: 220, render: v => v || '—' },
    { title: '标高（楼层）', dataIndex: 'positionNo', width: 150, render: v => v || '—' },
    { title: '原厚度(mm)', dataIndex: 'standardValue', width: 120, align: 'right', render: v => v ?? '—' },
    { title: '测量数值(mm)', dataIndex: 'actualValue', width: 120, align: 'right', render: v => v ?? '—' },
    {
      title: '减薄量(mm)', width: 110, align: 'right',
      render: (_, r) => {
        const reduce = computeReduce(r.standardValue, r.actualValue)
        if (reduce === null) return <span style={{ color: '#bfbfbf' }}>—</span>
        return <span style={{ color: reduce > 0 ? '#cf1322' : '#52c41a', fontWeight: 500 }}>{reduce.toFixed(2)}</span>
      }
    }
  ]

  const filledCount = useMemo(
    () => rows.filter(r => (r.point || '').trim()).length,
    [rows]
  )

  return (
    <div className="page-container">
      <style>{`
        .chimney-matrix .ant-table { font-size: 13px; }
        .chimney-matrix .ant-table-thead > tr > th {
          background: #f7f8fa !important;
          font-weight: 600;
          color: #4a4a4a;
          text-align: center !important;
          padding: 8px 6px !important;
          white-space: nowrap;
        }
        .chimney-matrix .ant-table-tbody > tr > td { padding: 5px 6px !important; }
        .chimney-matrix .ant-input { border: none !important; box-shadow: none !important; background: transparent !important; padding: 0 !important; }
        .chimney-matrix .ant-table-tbody > tr:hover > td { background: #f5faff !important; }
        .chimney-matrix td.col-readonly { background: #fafafa; }
        .chimney-matrix input[type=number]::-webkit-outer-spin-button,
        .chimney-matrix input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .chimney-matrix .ant-table-tbody > tr:nth-child(even) > td { background: #fbfcfe; }
        .chimney-matrix .ant-table-tbody > tr:nth-child(even) > td.col-readonly { background: #f4f4f5; }
        .chimney-matrix .ant-table-tbody > tr:hover > td { background: #eef6ff !important; }
        .chimney-matrix .ant-table-tbody > tr > td { text-align: center !important; }
        .chimney-matrix .ant-input { text-align: center !important; }
        .field-label { margin-bottom: 4px; font-size: 13px; color: #666; }
        .photo-item { position: relative; display: inline-block; }
        .photo-remove { position: absolute; top: -8px; right: -8px; background: #fff; border-radius: 50%; box-shadow: 0 1px 4px rgba(0,0,0,0.15); }
        .photo-uploader {
          width: 96px; height: 96px; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 4px;
          border: 1px dashed #d9d9d9; border-radius: 6px; cursor: pointer;
          background: #fafafa; transition: border-color .2s;
        }
        .photo-uploader:hover { border-color: #1677ff; }
      `}</style>

      <Card style={{ borderRadius: 8 }}>
        <Row gutter={12} style={{ marginBottom: 16 }} align="middle">
          <Col flex="auto">
            <Space wrap>
              <DatePicker.RangePicker
                value={dateRange}
                onChange={v => { setDateRange(v); setPagination(p => ({ ...p, page: 1 })) }}
                style={{ width: 240 }}
              />
            </Space>
          </Col>
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={() => {
                setDateRange(null)
                setPagination({ page: 1, pageSize: 20 })
                setTimeout(() => loadData(1, 20), 0)
              }}>重置</Button>
              {canConfig && <Button icon={<SettingOutlined />} onClick={openStdModal}>标准测点配置</Button>}
              {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建检测</Button>}
            </Space>
          </Col>
        </Row>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 900 }}
          size="middle"
          onChange={handleTableChange}
          pagination={{
            current: pagination.page,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showTotal: t => `共 ${t} 条检测记录`
          }}
          locale={{ emptyText: '暂无检测记录，点击「新建检测」录入' }}
        />
      </Card>

      {/* 录入/编辑弹窗 */}
      <Modal
        title={editingId ? '编辑烟囱厚度检测记录' : '新建烟囱厚度检测记录'}
        open={modalOpen}
        width={980}
        centered
        confirmLoading={submitting}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText={editingId ? '保存' : '保存全部'}
        cancelText="取消"
      >
        <Row gutter={16}>
          <Col span={8}>
            <div className="field-label">检测时间 <span style={{ color: 'red' }}>*</span></div>
            <DatePicker style={{ width: '100%' }} value={header.inspectDate} onChange={v => setHeader(h => ({ ...h, inspectDate: v }))} />
          </Col>
          <Col span={8}>
            <div className="field-label">检测人</div>
            <Input placeholder="检测人" value={header.inspector} onChange={e => setHeader(h => ({ ...h, inspector: e.target.value }))} />
          </Col>
          <Col span={8}>
            <div className="field-label">备注</div>
            <Input placeholder="备注" value={header.remark} onChange={e => setHeader(h => ({ ...h, remark: e.target.value }))} />
          </Col>
        </Row>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0 10px' }}>
          <Space>
            <span style={{ fontWeight: 600, fontSize: 14 }}>检测明细</span>
            {filledCount > 0 && <Tag>{filledCount} 个检测点</Tag>}
          </Space>
          <Space size={8}>
            {(canUpdate || canCreate) && (
              <>
                <Button size="small" icon={<SettingOutlined />} onClick={generateStandardRows}>一键生成标准测点</Button>
                <Button size="small" type="primary" ghost icon={<PlusOutlined />} onClick={addRow}>添加一行</Button>
              </>
            )}
          </Space>
        </div>

        <Table
          rowKey="key"
          size="small"
          className="chimney-matrix"
          dataSource={rows}
          pagination={false}
          scroll={{ y: 400 }}
          columns={detailColumns}
          bordered
          locale={{ emptyText: '点击「添加一行」录入检测点' }}
        />

        {/* 检测图片（支持点击 / 拖拽 / Ctrl+V 粘贴） */}
        <Row gutter={16} style={{ marginTop: 16 }}>
          <Col span={24}>
            <div className="field-label">检测图片（可多张，支持点击、拖拽、Ctrl+V 粘贴上传）</div>
            <div
              onDragOver={getRootProps().onDragOver}
              onDragEnter={getRootProps().onDragEnter}
              onDragLeave={getRootProps().onDragLeave}
              onDrop={getRootProps().onDrop}
              onDoubleClick={getRootProps().onDoubleClick}
              style={{
                border: `1px dashed ${photoDragging ? '#1677ff' : '#d9d9d9'}`,
                borderRadius: 6,
                padding: 8,
                background: photoDragging ? '#e6f7ff' : '#fafafa',
                minHeight: 96,
                transition: 'border-color .2s, background .2s'
              }}
            >
              <input {...getInputProps()} style={{ display: 'none' }} />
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
                    <div style={{ fontSize: 12, color: '#999' }}>点击上传</div>
                  </div>
                </Upload>
              </Space>
            </div>
          </Col>
        </Row>
      </Modal>

      {/* 查看弹窗 */}
      <Modal
        title="烟囱厚度检测记录明细"
        open={viewOpen}
        width={980}
        centered
        footer={null}
        onCancel={() => setViewOpen(false)}
      >
        <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 12 }}>
          <span style={{ fontSize: 13 }}>
            检测时间：<b>{viewRecord?.inspectDate || '—'}</b>　
            检测人：{viewRecord?.inspector || '—'}
          </span>
          {viewRecord?.remark && <span style={{ fontSize: 13, color: '#666' }}>备注：{viewRecord.remark}</span>}
        </Space>
        {viewRecord?.photos?.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div className="field-label" style={{ marginBottom: 6 }}>检测图片</div>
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
        <Table
          rowKey="id"
          size="small"
          className="chimney-matrix"
          dataSource={viewRecord?.points || []}
          pagination={false}
          scroll={{ y: 400 }}
          columns={viewColumns}
          bordered
          locale={{ emptyText: '暂无检测点' }}
        />
      </Modal>

      {/* 标准测点配置弹窗 */}
      <Modal
        title="烟囱标准测点配置"
        open={stdModalOpen}
        width={720}
        centered
        footer={null}
        onCancel={() => setStdModalOpen(false)}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ color: '#888', fontSize: 13 }}>检测点 / 标高 / 原厚度为固定值，录入时一键生成，只需填写测量数值</span>
          {canConfig && <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openStdCreate}>新增标准测点</Button>}
        </div>
        <Table
          rowKey="id"
          size="small"
          dataSource={standards}
          loading={stdLoading}
          pagination={false}
          columns={[
            { title: '检测点', dataIndex: 'part', width: 180, render: v => v || '—' },
            { title: '标高（楼层）', dataIndex: 'positionNo', width: 160, render: v => v || '—' },
            { title: '原厚度(mm)', dataIndex: 'standardValue', width: 110, align: 'right', render: v => v ?? '—' },
            {
              title: '操作', width: 130,
              render: (_, s) => (
                <Space size="small">
                  {canConfig && <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openStdEdit(s)}>编辑</Button>}
                  {canConfig && (
                    <Popconfirm title="确定删除该标准测点？" onConfirm={() => handleStdDelete(s.id)}>
                      <Button type="link" danger size="small">删除</Button>
                    </Popconfirm>
                  )}
                </Space>
              )
            }
          ]}
          locale={{ emptyText: '暂无标准测点，点击「新增标准测点」添加' }}
        />
      </Modal>

      {/* 标准测点编辑弹窗 */}
      <Modal
        title={stdEditingId ? '编辑标准测点' : '新增标准测点'}
        open={stdEditOpen}
        centered
        confirmLoading={stdSubmitting}
        onOk={handleStdSave}
        onCancel={() => setStdEditOpen(false)}
        okText="保存"
        cancelText="取消"
      >
        <div className="field-label">检测点 <span style={{ color: 'red' }}>*</span></div>
        <Input placeholder="如 C1平台 / 煤磨出风管" value={stdForm.part} onChange={e => setStdForm(f => ({ ...f, part: e.target.value }))} style={{ marginBottom: 12 }} />
        <div className="field-label">标高（楼层）</div>
        <Input placeholder="如 107.8（8FL）" value={stdForm.positionNo} onChange={e => setStdForm(f => ({ ...f, positionNo: e.target.value }))} style={{ marginBottom: 12 }} />
        <div className="field-label">原厚度(mm) <span style={{ color: 'red' }}>*</span></div>
        <InputNumber style={{ width: '100%' }} min={0} value={stdForm.standardValue} onChange={v => setStdForm(f => ({ ...f, standardValue: v }))} />
      </Modal>

      {contextHolder}
    </div>
  )
}
