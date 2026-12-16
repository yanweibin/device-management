import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Card, Row, Col, Statistic, Segmented, Select, Table, Tag, Button,
  Tooltip, Empty, Spin, Space, message
} from 'antd'
import {
  BarChartOutlined, DownloadOutlined, ReloadOutlined, TeamOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { craneUsageApi } from '../../api/craneUsage'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { calcRecordSettlement, formatMoney, resolveCranePrice } from '../../utils/cranePricing'
import { useAuth } from '../../contexts/AuthContext'

/** 从分组树中平铺收集所有记录 */
function collectRecords(nodes) {
  const out = []
  ;(nodes || []).forEach((yearNode) => {
    yearNode.children?.forEach((monthNode) => {
      monthNode.children?.forEach((dayNode) => {
        dayNode.children?.forEach((plateNode) => {
          ;(plateNode.records || []).forEach((r) => out.push(r))
        })
      })
    })
  })
  return out
}

/** 周期桶 key（用于分组与排序） */
function bucketKey(dateStr, mode) {
  const d = dayjs(dateStr)
  const y = d.year()
  const m = d.month() + 1
  if (mode === 'year') return `${y}`
  if (mode === 'month') return `${y}-${String(m).padStart(2, '0')}`
  return `${y}-Q${Math.ceil(m / 3)}`
}

/** 周期桶展示标签 */
function bucketLabel(key, mode) {
  if (mode === 'year') return `${key}年`
  if (mode === 'month') return `${Number(key.split('-')[1])}月`
  return key.split('-')[1] // Q1..Q4
}

const CSV_HEADERS = ['统计周期', '部门', '记录数', '结算时长(h)', '部门费用(元)', '周期总费用(元)', '部门占比(%)']

function csvCell(v) {
  const s = v == null ? '' : String(v)
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"'
  return s
}

/** 生成并下载 CSV（UTF-8 BOM 保证 Excel 打开中文不乱码） */
function downloadCsv(filename, rows) {
  const lines = [CSV_HEADERS.join(','), ...rows.map((r) => CSV_HEADERS.map((h) => csvCell(r[h])).join(','))]
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const BAR_COLORS = ['#1677ff', '#52c41a', '#722ed1', '#fa8c16', '#eb2f96', '#13c2c2', '#faad14', '#2f54eb']

export default function CraneUsageCostStats() {
  const { hasPermission } = useAuth()
  const canExport = hasPermission('crane_usage:export')
  const { getOptions } = useFieldOptions()
  const [messageApi, contextHolder] = message.useMessage()
  const [loading, setLoading] = useState(false)
  const [year, setYear] = useState(new Date().getFullYear())
  const [mode, setMode] = useState('month') // month | quarter | year
  const [records, setRecords] = useState([]) // 含费用的记录 [{...record, settlement}]

  const workshopOptions = getOptions('maintenance.workshop') || []
  const workshopMap = useMemo(
    () => Object.fromEntries(workshopOptions.map((o) => [o.value, o.label])),
    [workshopOptions]
  )
  const workshopLabel = useCallback((v) => (v ? (workshopMap[v] || v) : '未指定'), [workshopMap])

  const yearOptions = useMemo(() => {
    const cur = new Date().getFullYear()
    return Array.from({ length: 11 }, (_, i) => ({ value: cur - 5 + i, label: `${cur - 5 + i}年` }))
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await craneUsageApi.grouped({ year })
      const rawRecords = collectRecords(res.data || [])
      let items = []
      if (rawRecords.length > 0) {
        const ids = rawRecords.map((r) => r.id)
        let settlementMap = {}
        try {
          const batchRes = await craneUsageApi.getSettlementPeriodsBatch(ids)
          settlementMap = batchRes.data || {}
        } catch {
          settlementMap = {}
        }
        items = rawRecords.map((r) => {
          const settlement = calcRecordSettlement(r, settlementMap[r.id])
          return { ...r, settlement }
        })
      }
      setRecords(items)
    } catch {
      setRecords([])
    }
    setLoading(false)
  }, [year])

  useEffect(() => { loadData() }, [loadData])

  // ===== 聚合：按周期桶 =====
  const buckets = useMemo(() => {
    const map = new Map()
    records.forEach((r) => {
      if (!r.useDate) return
      const key = bucketKey(r.useDate, mode)
      if (!map.has(key)) {
        map.set(key, { key, label: bucketLabel(key, mode), records: [], totalAmount: 0, totalHours: 0, byWorkshop: new Map() })
      }
      const b = map.get(key)
      b.records.push(r)
      b.totalAmount += r.settlement.amount
      b.totalHours += r.settlement.totalDurationHours
      ;(r.settlement.allocations || []).forEach((a) => {
        b.byWorkshop.set(a.workshop, (b.byWorkshop.get(a.workshop) || 0) + a.amount)
      })
    })
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key))
  }, [records, mode])

  // ===== 部门费用占比（整个视图聚合） =====
  const workshopStats = useMemo(() => {
    const map = new Map()
    buckets.forEach((b) => {
      b.byWorkshop.forEach((amt, ws) => map.set(ws, (map.get(ws) || 0) + amt))
    })
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0)
    return Array.from(map.entries())
      .map(([ws, amount]) => ({ workshop: ws, amount: Math.round(amount * 100) / 100, proportion: total > 0 ? amount / total : 0 }))
      .sort((a, b) => b.amount - a.amount)
  }, [buckets])

  const grandTotal = buckets.reduce((s, b) => s + b.totalAmount, 0)
  const grandHours = buckets.reduce((s, b) => s + b.totalHours, 0)

  // ===== 周期明细表列 =====
  const bucketColumns = [
    { title: '统计周期', dataIndex: 'label', width: 120, render: (v, r) => <b>{v}</b> },
    { title: '记录数', dataIndex: 'records', width: 90, render: (_, r) => `${r.records.length} 条` },
    { title: '结算时长', width: 110, render: (_, r) => r.totalHours.toFixed(2) + 'h' },
    {
      title: '总费用', width: 140,
      render: (_, r) => <b style={{ color: '#fa541c' }}>{formatMoney(r.totalAmount)}</b>,
    },
    {
      title: '部门费用', render: (_, r) => {
        const entries = Array.from(r.byWorkshop.entries())
        if (entries.length === 0) return <span style={{ color: '#bbb' }}>—</span>
        return (
          <Space size={[8, 4]} wrap>
            {entries.map(([ws, amt]) => (
              <Tag key={ws} color="blue" style={{ marginRight: 0 }}>
                {workshopLabel(ws)} {formatMoney(amt)}
              </Tag>
            ))}
          </Space>
        )
      },
    },
  ]

  // ===== 下钻：周期内每笔记录明细 =====
  const recordColumns = [
    { title: '使用日期', dataIndex: 'useDate', width: 110, render: (v) => (v ? String(v).slice(0, 10) : '—') },
    { title: '车牌号', dataIndex: 'plateNo', width: 110, render: (v) => v || '—' },
    {
      title: '计价车型', width: 150,
      render: (_, r) => {
        if (!r.settlement.matched) {
          return <Tooltip title={r.settlement.priceInfo.reason}><Tag color="warning">待确认</Tag></Tooltip>
        }
        const p = r.settlement.priceInfo
        return (
          <span>
            {p.type} · {p.specLabel}
            {p.approximate && <Tag color="orange" style={{ marginLeft: 4 }}>近似</Tag>}
          </span>
        )
      },
    },
    { title: '结算时长', width: 100, render: (_, r) => r.settlement.totalDurationHours.toFixed(2) + 'h' },
    {
      title: '结算金额', width: 120,
      render: (_, r) => r.settlement.matched
        ? <b style={{ color: '#fa541c' }}>{formatMoney(r.settlement.amount)}</b>
        : <span style={{ color: '#faad14' }}>待确认</span>,
    },
    {
      title: '部门分摊', render: (_, r) => {
        const al = r.settlement.allocations || []
        if (al.length === 0) return <span style={{ color: '#bbb' }}>—</span>
        return (
          <Space size={[8, 4]} wrap>
            {al.map((a) => (
              <Tag key={a.workshop} style={{ marginRight: 0 }}>
                {workshopLabel(a.workshop)} {formatMoney(a.amount)}
              </Tag>
            ))}
          </Space>
        )
      },
    },
  ]

  // ===== 导出 CSV（部门 × 周期 明细） =====
  const handleExport = () => {
    if (buckets.length === 0) {
      messageApi.warning('暂无数据可导出')
      return
    }
    const rows = []
    buckets.forEach((b) => {
      const entries = Array.from(b.byWorkshop.entries())
      if (entries.length === 0) {
        rows.push({ '统计周期': b.label, '部门': '未指定', '记录数': b.records.length, '结算时长(h)': b.totalHours.toFixed(2), '部门费用(元)': '0.00', '周期总费用(元)': b.totalAmount.toFixed(2), '部门占比(%)': '0.0' })
      } else {
        entries.forEach(([ws, amt]) => {
          rows.push({
            '统计周期': b.label,
            '部门': workshopLabel(ws),
            '记录数': b.records.length,
            '结算时长(h)': b.totalHours.toFixed(2),
            '部门费用(元)': (Math.round(amt * 100) / 100).toFixed(2),
            '周期总费用(元)': b.totalAmount.toFixed(2),
            '部门占比(%)': b.totalAmount > 0 ? ((amt / b.totalAmount) * 100).toFixed(1) : '0.0',
          })
        })
      }
    })
    const modeName = mode === 'year' ? '年度' : mode === 'quarter' ? '季度' : '月度'
    downloadCsv(`吊车费用统计_${year}年_${modeName}.csv`, rows)
    messageApi.success('已导出统计报表')
  }

  const statBoxStyle = {
    padding: '14px 16px',
    background: '#fafafa',
    border: '1px solid #f0f0f0',
    borderRadius: 8,
  }

  return (
    <div className="page-container">
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col>
            <span style={{ color: '#666' }}>统计年份</span>
          </Col>
          <Col>
            <Select
              value={year}
              onChange={(v) => setYear(v)}
              options={yearOptions}
              style={{ width: 110 }}
            />
          </Col>
          <Col>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { label: '按月', value: 'month' },
                { label: '按季度', value: 'quarter' },
                { label: '按年度', value: 'year' },
              ]}
            />
          </Col>
          <Col flex="auto" />
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
              {canExport && <Button type="primary" icon={<DownloadOutlined />} onClick={handleExport}>导出报表</Button>}
            </Space>
          </Col>
        </Row>
      </Card>

      <Spin spinning={loading}>
        {/* 汇总卡片 */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <div style={statBoxStyle}>
              <Statistic
                title="总费用"
                value={grandTotal}
                precision={2}
                prefix="¥"
                valueStyle={{ color: '#fa541c' }}
              />
            </div>
          </Col>
          <Col span={6}>
            <div style={statBoxStyle}>
              <Statistic title="结算总时长" value={grandHours} precision={2} suffix="h" valueStyle={{ color: '#1677ff' }} />
            </div>
          </Col>
          <Col span={6}>
            <div style={statBoxStyle}>
              <Statistic title="记录条数" value={records.length} suffix="条" valueStyle={{ color: '#52c41a' }} />
            </div>
          </Col>
          <Col span={6}>
            <div style={statBoxStyle}>
              <Statistic
                title="使用部门"
                value={workshopStats.length}
                suffix="个"
                prefix={<TeamOutlined style={{ fontSize: 18, color: '#722ed1' }} />}
                valueStyle={{ color: '#722ed1' }}
              />
            </div>
          </Col>
        </Row>

        {/* 部门费用占比 */}
        <Card
          size="small"
          title={<span><BarChartOutlined style={{ marginRight: 6, color: '#1677ff' }} />各部门费用占比</span>}
          style={{ marginBottom: 16 }}
        >
          {workshopStats.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {workshopStats.map((w, i) => (
                <div key={w.workshop} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ width: 130, flexShrink: 0, color: '#333', fontSize: 13 }}>
                    {workshopLabel(w.workshop)}
                  </span>
                  <div style={{ flex: 1, background: '#f0f0f0', borderRadius: 4, height: 16, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.max((w.proportion * 100), 0.5)}%`,
                        background: BAR_COLORS[i % BAR_COLORS.length],
                        height: '100%',
                        borderRadius: 4,
                        transition: 'width .3s',
                      }}
                    />
                  </div>
                  <span style={{ width: 100, textAlign: 'right', color: '#fa541c', fontWeight: 600 }}>
                    {formatMoney(w.amount)}
                  </span>
                  <span style={{ width: 56, textAlign: 'right', color: '#888', fontSize: 12 }}>
                    {(w.proportion * 100).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 周期明细 */}
        <Card
          size="small"
          title={`各周期费用明细（${mode === 'year' ? '按年度' : mode === 'quarter' ? '按季度' : '按月'}）`}
        >
          <Table
            rowKey="key"
            columns={bucketColumns}
            dataSource={buckets}
            pagination={false}
            size="small"
            bordered
            locale={{ emptyText: '暂无数据' }}
            expandable={{
              expandedRowRender: (b) => (
                <Table
                  rowKey="id"
                  columns={recordColumns}
                  dataSource={b.records}
                  pagination={false}
                  size="small"
                  bordered
                  locale={{ emptyText: '暂无记录' }}
                />
              ),
            }}
          />
        </Card>
      </Spin>
      {contextHolder}
    </div>
  )
}
