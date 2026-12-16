import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Card, Tag, Input, Select,
  Modal, message, Image, Tooltip, Popconfirm, Row, Col, Collapse
} from 'antd'
import {
  PlusOutlined, SearchOutlined, ReloadOutlined,
  CalendarOutlined, UploadOutlined, EyeOutlined, EditOutlined,
  DeleteOutlined, DownloadOutlined, PrinterOutlined, BarChartOutlined
} from '@ant-design/icons'
import { craneUsageApi } from '../../api/craneUsage'
import { printRecord } from './craneUsagePrint'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import CraneUsageForm, { SESSION_COLUMN_WIDTHS } from './CraneUsageForm'
import dayjs from 'dayjs'
import { calculate } from '../../utils/settlementPeriodCalculator'
import { DEFAULT_SETTLEMENT_CONFIG } from '../../utils/constants'
import { useAuth } from '../../contexts/AuthContext'

const resolvePhotoUrl = (url) => {
  if (!url) return ''
  if (url.startsWith('http')) return url
  return window.location.origin + url
}

/** 后端分组树 → 四级 Collapse 结构（年 / 月 / 日 / records[]） */
function buildGroupData(nodes) {
  return (nodes || []).map(yearNode => ({
    key: yearNode.key,
    level: yearNode.level,
    label: yearNode.label,
    count: yearNode.count,
    children: (yearNode.children || []).map(monthNode => ({
      key: monthNode.key,
      level: monthNode.level,
      label: monthNode.label,
      count: monthNode.count,
      children: (monthNode.children || []).map(dayNode => ({
        key: dayNode.key,
        level: dayNode.level,
        label: dayNode.label,
        count: dayNode.count,
        records: flattenDayRecords(dayNode)
      }))
    }))
  }))
}

/** 收集分组数据中所有记录的 recordId */
function collectRecordIds(groupData) {
  const ids = []
  groupData.forEach(year => {
    year.children?.forEach(month => {
      month.children?.forEach(day => {
        day.records?.forEach(r => { if (r.recordId) ids.push(r.recordId) })
      })
    })
  })
  return ids
}

/** 将某日下所有车牌的记录平铺为表格数据源 */
function flattenDayRecords(dayNode) {
  const records = []
  ;(dayNode.children || []).forEach(plateNode => {
    ;(plateNode.records || []).forEach(rec => {
      records.push({
        key: 'record-' + rec.id,
        level: 'record',
        recordId: rec.id,
        plateNo: rec.plateNo,
        workshop: rec.workshop,
        spec: rec.spec,
        useDate: rec.useDate,
        sessionCount: (rec.sessions || []).length,
        sessions: (rec.sessions || []).map((s, i) => ({
          key: 'session-' + rec.id + '-' + i,
          level: 'session',
          operator: s.operator,
          content: s.content,
          startTime: s.startTime,
          endTime: s.endTime,
          durationHours: s.durationHours,
          startPhotoUrl: s.startPhotoUrl,
          endPhotoUrl: s.endPhotoUrl,
          workOrderUrl: s.workOrderUrl,
        }))
      })
    })
  })
  return records
}

function PhotoThumb({ url, label }) {
  if (!url) return <span style={{ color: '#bbb', fontSize: 12 }}>{label}—</span>
  return (
    <Tooltip title={label}>
      <span>
        <Image
          src={resolvePhotoUrl(url)}
          width={36}
          height={36}
          style={{ objectFit: 'cover', borderRadius: 4, marginRight: 4 }}
        />
      </span>
    </Tooltip>
  )
}

/** 根据时段明细列宽总和自适应计算 Modal 宽度（含表单边距、滚动条占位） */
function calcModalWidth(columnWidths) {
  const columnTotal = Object.values(columnWidths).reduce((sum, w) => sum + w, 0)
  // Modal body 左右内边距 + Table 容器边距 + 滚动条占位
  const extraReserved = 48 + 16 + 16
  const rawWidth = columnTotal + extraReserved
  // 按 80px 档位向上取整，限制在 [880, 1200]
  return Math.min(1200, Math.max(880, Math.ceil(rawWidth / 80) * 80))
}

export default function CraneUsageList() {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('crane_usage:create')
  const canUpdate = hasPermission('crane_usage:update')
  const canDelete = hasPermission('crane_usage:delete')
  const canExport = hasPermission('crane_usage:export')
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [filters, setFilters] = useState({ keyword: '', workshop: undefined, year: undefined, month: undefined })
  const [modalOpen, setModalOpen] = useState(false)
  const [recordId, setRecordId] = useState(null)
  const [readOnly, setReadOnly] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [messageApi, contextHolder] = message.useMessage()
  const [settlementPeriodsMap, setSettlementPeriodsMap] = useState({})
  const formRef = useRef()

  const workshopOptions = getOptions('maintenance.workshop') || []
  const workshopMap = useMemo(
    () => Object.fromEntries(workshopOptions.map(o => [o.value, o.label])),
    [workshopOptions]
  )
  const workshopLabel = (v) => (v ? (workshopMap[v] || v) : '')

  // 年份选项（当前年及前后5年）
  const currentYear = new Date().getFullYear()
  // 默认展开当月的记录（月份 key 与后端一致，不带前导零）
  const currentMonth = new Date().getMonth() + 1
  const defaultYearKey = `year-${currentYear}`
  const defaultMonthKey = `month-${currentYear}-${currentMonth}`
  const defaultDayPrefix = `day-${currentYear}-${currentMonth}-`
  const yearOptions = Array.from({ length: 11 }, (_, i) => ({ value: currentYear - 5 + i, label: `${currentYear - 5 + i}年` }))
  const monthOptions = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}月` }))

  const modalWidth = useMemo(() => calcModalWidth(SESSION_COLUMN_WIDTHS), [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (filters.keyword) params.keyword = filters.keyword
      if (filters.workshop) params.workshop = filters.workshop
      if (filters.year) params.year = filters.year
      if (filters.month) params.month = filters.month
      const res = await craneUsageApi.grouped(params)
      const groupData = buildGroupData(res.data || [])
      setData(groupData)

      // 批量加载结算时段作业单
      const ids = collectRecordIds(groupData)
      if (ids.length > 0) {
        try {
          const batchRes = await craneUsageApi.getSettlementPeriodsBatch(ids)
          setSettlementPeriodsMap(batchRes.data || {})
        } catch {
          setSettlementPeriodsMap({})
        }
      } else {
        setSettlementPeriodsMap({})
      }
    } catch {
      setData([])
      setSettlementPeriodsMap({})
    }
    setLoading(false)
  }, [filters])

  useEffect(() => { loadData() }, [loadData])

  const handleCreate = () => {
    setRecordId(null)
    setReadOnly(false)
    setModalOpen(true)
  }
  const handleEdit = (id) => {
    setRecordId(id)
    setReadOnly(false)
    setModalOpen(true)
  }
  const handleView = (id) => {
    setRecordId(id)
    setReadOnly(true)
    setModalOpen(true)
  }

  const handleExportAll = async () => {
    try {
      const params = {}
      if (filters.year) params.year = filters.year
      if (filters.month) params.month = filters.month
      const url = craneUsageApi.exportAllRecords(Object.keys(params).length > 0 ? params : undefined)
      const response = await fetch(url)
      if (!response.ok) throw new Error('导出失败')
      const blob = await response.blob()
      const downloadUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = '吊车使用清单.xlsx'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(downloadUrl)
    } catch (e) {
      messageApi.error(e?.message || '导出失败')
    }
  }

  const handleExport = async (id) => {
    try {
      const url = craneUsageApi.exportRecord(id)
      const response = await fetch(url)
      if (!response.ok) throw new Error('导出失败')
      const blob = await response.blob()
      const downloadUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = `吊车使用记录_${id}.xlsx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(downloadUrl)
    } catch (e) {
      messageApi.error(e?.message || '导出失败')
    }
  }

  // 直接打印单条记录（不先下载）
  const handlePrint = async (id) => {
    try {
      const res = await craneUsageApi.getRecord(id)
      const d = res?.data
      if (!d) throw new Error('未找到该记录')
      const ok = printRecord(d, workshopMap)
      if (!ok) messageApi.warning('浏览器拦截了打印窗口，请允许弹出窗口后重试')
    } catch (e) {
      messageApi.error(e?.message || '打印失败')
    }
  }

  const handleSubmit = async (values) => {
    try {
      setSubmitting(true)
      if (recordId) {
        await craneUsageApi.updateRecord(recordId, values)
        messageApi.success('更新成功')
      } else {
        await craneUsageApi.createRecord(values)
        messageApi.success('创建成功')
      }
      setModalOpen(false)
      loadData()
    } catch (e) {
      const backendMsg = e?.response?.data?.message || e?.response?.data
      const detail = backendMsg || e?.message || '操作失败'
      messageApi.error(`保存失败：${detail}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await craneUsageApi.deleteRecord(id)
      messageApi.success('删除成功')
      loadData()
    } catch (e) {
      messageApi.error(e?.message || '删除失败')
    }
  }

  const fmtTime = (t) => (t ? String(t) : '—')

  const fmtPeriodTime = (t) => {
    if (!t) return '—'
    return dayjs.isDayjs(t) ? t.format('HH:mm') : String(t)
  }

  const flattenSettlementPeriods = (records) => {
    const rows = []
    ;(records || []).forEach(record => {
      const sessions = record.sessions || []
      const result = sessions.length > 0
        ? calculate(sessions, DEFAULT_SETTLEMENT_CONFIG)
        : { periods: [], warnings: [] }
      const periods = result.periods

      // 获取该记录的服务端结算时段数据（含 workOrderUrls）
      const serverPeriods = settlementPeriodsMap[record.recordId] || []
      const serverPeriodsBySeq = {}
      serverPeriods.forEach(p => {
        serverPeriodsBySeq[p.sequenceNo] = p
      })

      if (periods.length === 0) {
        const serverP = serverPeriodsBySeq[0]
        rows.push({
          key: `record-${record.recordId}`,
          recordId: record.recordId,
          plateNo: record.plateNo,
          spec: record.spec,
          workshop: record.workshop,
          sequenceNo: null,
          periodStart: null,
          periodEnd: null,
          totalDurationHours: null,
          startPhotoUrl: null,
          endPhotoUrl: null,
          includedSessionCount: 0,
          workOrderUrls: serverP?.workOrderUrls || [],
          periodIndex: 0,
          periodCount: 1,
        })
      } else {
        periods.forEach((p, index) => {
          const serverP = serverPeriodsBySeq[p.sequenceNo]
          rows.push({
            key: `period-${record.recordId}-${index}`,
            recordId: record.recordId,
            plateNo: record.plateNo,
            spec: record.spec,
            workshop: record.workshop,
            sequenceNo: p.sequenceNo,
            periodStart: p.startTime,
            periodEnd: p.endTime,
            totalDurationHours: p.totalDurationHours,
            startPhotoUrl: p.startPhotoUrl,
            endPhotoUrl: p.endPhotoUrl,
            includedSessionCount: p.includedSessionCount,
            workOrderUrls: serverP?.workOrderUrls || [],
            periodIndex: index,
            periodCount: periods.length,
          })
        })
      }
    })
    return rows
  }

  const settlementColumns = [
    {
      title: '车牌号',
      dataIndex: 'plateNo',
      width: 110,
      render: (v) => v || '—',
      onCell: (r) => ({
        rowSpan: r.periodIndex === 0 ? r.periodCount : 0,
        style: { whiteSpace: 'normal', wordBreak: 'break-all' }
      })
    },
    {
      title: '规格',
      dataIndex: 'spec',
      width: 80,
      render: (v) => v || '—',
      onCell: (r) => ({
        rowSpan: r.periodIndex === 0 ? r.periodCount : 0,
        style: { whiteSpace: 'normal', wordBreak: 'break-all' }
      })
    },
    {
      title: '结算时段',
      width: 80,
      render: (_, r) => r.sequenceNo != null ? `#${r.sequenceNo}` : '—'
    },
    {
      title: '使用时段',
      width: 170,
      render: (_, r) => {
        if (!r.periodStart && !r.periodEnd) return '—'
        return `${fmtPeriodTime(r.periodStart)} ~ ${fmtPeriodTime(r.periodEnd)}`
      },
      onCell: () => ({ style: { whiteSpace: 'normal', wordBreak: 'break-all' } })
    },
    {
      title: '累计时长',
      width: 90,
      render: (_, r) => r.totalDurationHours != null
        ? Number(r.totalDurationHours).toFixed(2) + 'h'
        : '—'
    },
    {
      title: '开始照片',
      width: 70,
      render: (_, r) => <PhotoThumb url={r.startPhotoUrl} label="开始" />
    },
    {
      title: '结束照片',
      width: 70,
      render: (_, r) => <PhotoThumb url={r.endPhotoUrl} label="结束" />
    },
    {
      title: '作业单',
      width: 100,
      render: (_, r) => {
        const urls = r.workOrderUrls || []
        if (urls.length === 0) return <span style={{ color: '#bbb' }}>—</span>
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {urls.map((url, i) => (
              <PhotoThumb key={i} url={url} label="作业单" />
            ))}
          </div>
        )
      },
      onCell: (r) => ({
        rowSpan: r.periodIndex === 0 ? r.periodCount : 0
      })
    },
    {
      title: '包含时段',
      width: 80,
      render: (_, r) => r.includedSessionCount > 0 ? `${r.includedSessionCount} 段` : '—'
    },
    {
      title: '操作',
      width: 180,
      render: (_, r) => (
        <Space size="small" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="查看">
            <Button type="text" size="small" icon={<EyeOutlined />} onClick={() => handleView(r.recordId)} />
          </Tooltip>
          {canUpdate && (
            <Tooltip title="修改">
              <Button type="text" size="small" icon={<EditOutlined />} onClick={() => handleEdit(r.recordId)} />
            </Tooltip>
          )}
          <Tooltip title="打印">
            <Button type="text" size="small" icon={<PrinterOutlined />} onClick={() => handlePrint(r.recordId)} />
          </Tooltip>
          {canExport && (
            <Tooltip title="导出">
              <Button type="text" size="small" icon={<DownloadOutlined />} onClick={() => handleExport(r.recordId)} />
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="删除">
              <Popconfirm title="确定删除该记录？" onConfirm={() => handleDelete(r.recordId)}>
                <Button type="text" danger size="small" icon={<DeleteOutlined />} />
              </Popconfirm>
            </Tooltip>
          )}
        </Space>
      ),
      onCell: (r) => ({
        rowSpan: r.periodIndex === 0 ? r.periodCount : 0
      })
    },
  ]

  const renderDayCollapse = (dayNode) => (
    <Collapse
      key={dayNode.key}
      defaultActiveKey={dayNode.key.startsWith(defaultDayPrefix) ? [dayNode.key] : []}
      expandIconPosition="end"
      ghost
      style={{ marginBottom: 4, marginLeft: 16 }}
      items={[{
        key: dayNode.key,
        label: (
          <span style={{ fontWeight: 600, fontSize: 13 }}>
            <CalendarOutlined style={{ marginRight: 6 }} />
            {dayNode.label}（{dayNode.count} 条）
          </span>
        ),
        children: (
          <Table
            rowKey="key"
            columns={settlementColumns}
            dataSource={flattenSettlementPeriods(dayNode.records)}
            pagination={false}
            size="small"
            bordered
            loading={loading}
            locale={{ emptyText: '暂无记录' }}
          />
        )
      }]}
    />
  )

  const renderMonthCollapse = (monthNode) => (
    <Collapse
      key={monthNode.key}
      defaultActiveKey={monthNode.key === defaultMonthKey ? [monthNode.key] : []}
      expandIconPosition="end"
      ghost
      style={{ marginBottom: 8, marginLeft: 16 }}
      items={[{
        key: monthNode.key,
        label: (
          <span style={{ fontWeight: 600 }}>
            <CalendarOutlined style={{ marginRight: 6 }} />
            {monthNode.label}（{monthNode.count} 条）
          </span>
        ),
        children: monthNode.children.map(renderDayCollapse)
      }]}
    />
  )

  const renderYearCollapse = (yearNode) => (
    <Collapse
      key={yearNode.key}
      defaultActiveKey={yearNode.key === defaultYearKey ? [yearNode.key] : []}
      expandIconPosition="end"
      style={{ marginBottom: 12 }}
      items={[{
        key: yearNode.key,
        label: (
          <span style={{ fontWeight: 600 }}>
            <CalendarOutlined style={{ marginRight: 6 }} />
            {yearNode.label}（{yearNode.count} 条）
          </span>
        ),
        children: yearNode.children.map(renderMonthCollapse)
      }]}
    />
  )

  return (
    <div className="page-container">
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col><SearchOutlined style={{ marginRight: 4 }} />全文搜索</Col>
          <Col flex="auto">
            <Input.Search
              placeholder="搜索车牌号 / 使用内容"
              allowClear
              style={{ width: 240 }}
              value={filters.keyword}
              onChange={(e) => setFilters(f => ({ ...f, keyword: e.target.value }))}
              onSearch={() => loadData()}
            />
          </Col>
          <Col>
            <Select
              placeholder="使用部门"
              allowClear
              style={{ width: 150 }}
              value={filters.workshop}
              onChange={(v) => setFilters(f => ({ ...f, workshop: v }))}
              options={workshopOptions}
              showSearch
              filterOption={(input, option) =>
                (option?.label ?? '').toLowerCase().includes((input || '').toLowerCase())}
            />
          </Col>
          <Col>
            <Select
              placeholder="年份"
              allowClear
              style={{ width: 100 }}
              value={filters.year}
              onChange={(v) => setFilters(f => ({ ...f, year: v, month: undefined }))}
              options={yearOptions}
            />
          </Col>
          <Col>
            <Select
              placeholder="月份"
              allowClear
              style={{ width: 90 }}
              value={filters.month}
              onChange={(v) => setFilters(f => ({ ...f, month: v }))}
              options={monthOptions}
              disabled={!filters.year}
            />
          </Col>
          <Col>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={() => loadData()}>搜索</Button>
              <Button icon={<ReloadOutlined />} onClick={() => {
                setFilters({ keyword: '', workshop: undefined, year: undefined, month: undefined })
                setTimeout(() => loadData(), 0)
              }}>重置</Button>
              {canCreate && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>新增吊车使用记录</Button>
              )}
              <Button icon={<BarChartOutlined />} onClick={() => navigate('/crane-usage/cost-stats')}>费用统计</Button>
              {canExport && (
                <Button icon={<DownloadOutlined />} onClick={handleExportAll}>导出全部记录</Button>
              )}
            </Space>
          </Col>
        </Row>
      </Card>

      {data.map(renderYearCollapse)}

      {data.length === 0 && !loading && (
        <Card>
          <div style={{ textAlign: 'center', color: '#999', padding: 32 }}>
            暂无吊车使用记录，点击右上角"新增吊车使用记录"开始录入
          </div>
        </Card>
      )}

      <Modal
        title={readOnly ? '查看吊车使用记录' : (recordId ? '修改吊车使用记录' : '新增吊车使用记录')}
        open={modalOpen}
        width={modalWidth}
        centered
        destroyOnHidden
        maskClosable={false}
        keyboard={false}
        confirmLoading={submitting}
        onOk={readOnly ? () => setModalOpen(false) : () => formRef.current?.submit()}
        onCancel={() => setModalOpen(false)}
        okText={readOnly ? '关闭' : (recordId ? '保存修改' : '创建记录')}
        cancelText="取消"
        footer={(_, { OkBtn, CancelBtn }) => (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            {recordId && (
              <Space>
                <Button
                  icon={<PrinterOutlined />}
                  onClick={() => handlePrint(recordId)}
                >
                  打印
                </Button>
                <Button
                  icon={<DownloadOutlined />}
                  onClick={async () => {
                    try {
                      const url = craneUsageApi.exportRecord(recordId)
                      const response = await fetch(url)
                      if (!response.ok) throw new Error('导出失败')
                      const blob = await response.blob()
                      const downloadUrl = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = downloadUrl
                      a.download = `吊车使用记录_${recordId}.xlsx`
                      document.body.appendChild(a)
                      a.click()
                      document.body.removeChild(a)
                      URL.revokeObjectURL(downloadUrl)
                    } catch (e) {
                      messageApi.error(e?.message || '导出失败')
                    }
                  }}
                >
                  导出使用记录
                </Button>
              </Space>
            )}
            <Space>
              <CancelBtn />
              <OkBtn />
            </Space>
          </div>
        )}
      >
        <CraneUsageForm
          ref={formRef}
          recordId={recordId}
          readOnly={readOnly}
          onSubmit={handleSubmit}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
      {contextHolder}
    </div>
  )
}
