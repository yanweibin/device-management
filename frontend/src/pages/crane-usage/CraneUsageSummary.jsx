import React from 'react'
import { Card, Descriptions, Table, Tag, Row, Col, Statistic, Empty, Divider, Tooltip } from 'antd'
import { ProfileOutlined, FieldTimeOutlined, ClockCircleOutlined, TeamOutlined, PayCircleOutlined } from '@ant-design/icons'
import { resolveCranePrice, calcSettlementAmount, formatMoney } from '../../utils/cranePricing'

/** 后端 LocalTime 序列化可能是 "HH:mm:ss" 或 "HH:mm"，统一取前 5 位 */
const fmtStrTime = (t) => {
  if (!t) return '—'
  const s = String(t)
  return s.length >= 5 ? s.slice(0, 5) : s
}

const fmtHours = (v) => (v == null ? '—' : Number(v).toFixed(2) + 'h')

const fmtDate = (d) => (d ? String(d).slice(0, 10) : '—')

const wrapStyle = { whiteSpace: 'normal', wordBreak: 'break-all' }

/**
 * 吊车使用记录 —— 汇总信息栏（仅查看态使用）
 *
 * @param {Object} props
 * @param {Object} props.record - 后端返回的 RecordDTO（含基本信息 / sessions / settlementPeriods）
 * @param {Object} props.workshopMap - { value: label } 使用部门映射
 */
export default function CraneUsageSummary({ record, workshopMap }) {
  if (!record) return null

  const sessions = record.sessions || []
  const periods = record.settlementPeriods || []

  // 结算累计时长（各结算时段累计）
  const totalSettlementHours = periods.reduce(
    (sum, p) => sum + (Number(p.totalDurationHours) || 0), 0
  )
  // 使用时段累计时长
  const totalUsedHours = sessions.reduce(
    (sum, s) => sum + (Number(s.durationHours) || 0), 0
  )

  const workshopLabel = (v) => (v ? (workshopMap?.[v] || v) : '—')

  const sessionColumns = [
    { title: '#', width: 44, render: (_, __, i) => i + 1 },
    {
      title: '负责人', dataIndex: 'operator', width: 100,
      render: (v) => v || '—', onCell: () => ({ style: wrapStyle }),
    },
    {
      title: '使用部门', dataIndex: 'workshop', width: 110,
      render: (v) => workshopLabel(v), onCell: () => ({ style: wrapStyle }),
    },
    {
      title: '使用内容', dataIndex: 'content',
      render: (v) => v || '—', onCell: () => ({ style: wrapStyle }),
    },
    { title: '开始', dataIndex: 'startTime', width: 70, render: fmtStrTime },
    { title: '结束', dataIndex: 'endTime', width: 70, render: fmtStrTime },
    {
      title: '时长', dataIndex: 'durationHours', width: 88,
      render: (v) => (v == null ? '—' : <Tag color="blue">{fmtHours(v)}</Tag>),
    },
  ]

  const periodColumns = [
    { title: '序号', dataIndex: 'sequenceNo', width: 64, render: (v) => (v != null ? `#${v}` : '—') },
    { title: '开始', dataIndex: 'startTime', width: 80, render: fmtStrTime },
    { title: '结束', dataIndex: 'endTime', width: 80, render: fmtStrTime },
    {
      title: '累计时长', dataIndex: 'totalDurationHours', width: 104,
      render: (v) => (v == null ? '—' : <b>{fmtHours(v)}</b>),
    },
    {
      title: '包含时段', dataIndex: 'includedSessionCount', width: 90,
      render: (v) => (v > 0 ? `${v} 段` : '—'),
    },
  ]

  // 部门使用时长占比（各结算时段一致，取第一个）
  const workshopUsage = periods[0]?.workshopUsage || []

  // ===== 结算金额计价（同日同车牌：累加各结算时段总时长后套一档价格） =====
  const priceInfo = resolveCranePrice(record.remark, record.spec)
  const settlementResult = priceInfo.matched
    ? calcSettlementAmount(totalSettlementHours, priceInfo.prices)
    : { amount: 0, tierLabel: '' }
  const totalAmount = Math.round(settlementResult.amount * 100) / 100
  const priceLabel = priceInfo.matched
    ? `${priceInfo.type} · ${priceInfo.specLabel}${priceInfo.approximate ? '（就近取档）' : ''}`
    : `${priceInfo.type} · ${priceInfo.reason}`

  // ===== 部门金额分摊（总金额 × 部门时长占比） =====
  // 尾差调整：最后一个部门取差额，保证各部门金额加总精确等于总金额
  const workshopAllocations = workshopUsage.map((w, i) => {
    const raw = totalAmount * Number(w.proportion)
    return {
      workshop: w.workshop,
      durationHours: w.durationHours,
      proportion: Number(w.proportion),
      amount: Math.round(raw * 100) / 100,
      _last: i === workshopUsage.length - 1,
    }
  })
  if (workshopAllocations.length > 0) {
    const allocated = workshopAllocations.slice(0, -1).reduce((s, a) => s + a.amount, 0)
    workshopAllocations[workshopAllocations.length - 1].amount =
      Math.round((totalAmount - allocated) * 100) / 100
  }

  const statBoxStyle = {
    padding: '14px 16px',
    background: '#fafafa',
    border: '1px solid #f0f0f0',
    borderRadius: 8,
  }

  return (
    <Card
      size="small"
      title={<span><ProfileOutlined style={{ marginRight: 6, color: '#1677ff' }} />汇总信息</span>}
      style={{ marginBottom: 16 }}
    >
      {/* 统计摘要 */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <div style={statBoxStyle}>
            <Statistic
              title="使用时段"
              value={sessions.length}
              suffix="段"
              prefix={<FieldTimeOutlined style={{ fontSize: 18, color: '#1677ff' }} />}
              valueStyle={{ color: '#1677ff' }}
            />
            <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
              合计时长 {fmtHours(totalUsedHours)}
            </div>
          </div>
        </Col>
        <Col span={8}>
          <div style={statBoxStyle}>
            <Statistic
              title="结算时段"
              value={periods.length}
              suffix="段"
              prefix={<ClockCircleOutlined style={{ fontSize: 18, color: '#52c41a' }} />}
              valueStyle={{ color: '#52c41a' }}
            />
            <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
              结算累计 {fmtHours(totalSettlementHours)}
              {priceInfo.matched && totalAmount > 0 && (
                <> · 金额 <span style={{ color: '#fa541c', fontWeight: 600 }}>{formatMoney(totalAmount)}</span></>
              )}
            </div>
          </div>
        </Col>
        <Col span={8}>
          <div style={statBoxStyle}>
            <Statistic
              title="使用部门"
              value={new Set(sessions.map((s) => s.workshop).filter(Boolean)).size}
              suffix="个"
              prefix={<TeamOutlined style={{ fontSize: 18, color: '#722ed1' }} />}
              valueStyle={{ color: '#722ed1' }}
            />
            <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
              {workshopUsage.length > 0
                ? workshopUsage.map((w) => `${workshopLabel(w.workshop)} ${Number(w.durationHours).toFixed(2)}h`).join(' / ')
                : '—'}
            </div>
          </div>
        </Col>
      </Row>

      {/* 基本信息 */}
      <Descriptions
        size="small"
        bordered
        column={{ xs: 1, sm: 2, md: 3 }}
        style={{ marginBottom: 16 }}
      >
        <Descriptions.Item label="使用日期">{fmtDate(record.useDate)}</Descriptions.Item>
        <Descriptions.Item label="车牌号">{record.plateNo || '—'}</Descriptions.Item>
        <Descriptions.Item label="规格">{record.spec || '—'}</Descriptions.Item>
        <Descriptions.Item label="计价车型">
          {priceInfo.matched ? (
            <span>
              {priceLabel}
              {priceInfo.approximate && (
                <Tooltip title={`规格「${record.spec}」无对应档位，按就近原则取 ${priceInfo.specLabel} 价格`}>
                  <Tag color="orange" style={{ marginLeft: 6 }}>近似</Tag>
                </Tooltip>
              )}
            </span>
          ) : (
            <Tooltip title={priceInfo.reason}><Tag color="warning">待确认</Tag></Tooltip>
          )}
        </Descriptions.Item>
        <Descriptions.Item label="使用部门">{workshopLabel(record.workshop)}</Descriptions.Item>
        <Descriptions.Item label="备注">{record.remark || '—'}</Descriptions.Item>
      </Descriptions>

      {/* 使用时段 */}
      <Divider orientation="left" plain style={{ margin: '12px 0' }}>
        <FieldTimeOutlined style={{ marginRight: 6 }} />使用时段（{sessions.length} 段）
      </Divider>
      <Table
        rowKey="id"
        columns={sessionColumns}
        dataSource={sessions}
        pagination={false}
        size="small"
        bordered
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无使用时段" /> }}
      />

      {/* 结算时段 */}
      <Divider orientation="left" plain style={{ margin: '16px 0 12px' }}>
        <ClockCircleOutlined style={{ marginRight: 6 }} />结算时段（{periods.length} 段）
      </Divider>
      <Table
        rowKey={(r) => r.id ?? r.sequenceNo}
        columns={periodColumns}
        dataSource={periods}
        pagination={false}
        size="small"
        bordered
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无结算时段" /> }}
      />

      {/* 结算金额合计 */}
      {periods.length > 0 && (
        <div style={{
          marginTop: 12,
          padding: '10px 14px',
          background: '#fff7e6',
          border: '1px solid #ffd591',
          borderRadius: 6,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}>
          <PayCircleOutlined style={{ color: '#fa541c', fontSize: 18 }} />
          <span style={{ fontSize: 13, color: '#555' }}>
            预计结算金额（{priceLabel}，结算总时长 {fmtHours(totalSettlementHours)} 累加套档计价）
          </span>
          {priceInfo.matched ? (
            <>
              {settlementResult.tierLabel && <Tag color="orange">{settlementResult.tierLabel}</Tag>}
              <span style={{ fontSize: 18, fontWeight: 700, color: '#fa541c' }}>
                {formatMoney(totalAmount)}
              </span>
            </>
          ) : (
            <Tooltip title={priceInfo.reason}>
              <Tag color="warning">待确认</Tag>
            </Tooltip>
          )}
          <span style={{ fontSize: 12, color: '#999' }}>
            规则：同日同车牌所有结算时段总时长套档计价，超过 8 小时按 8 小时平均时单价（{priceInfo.matched ? formatMoney(priceInfo.prices[8] / 8) + '/h' : '—'}）加收
          </span>
        </div>
      )}

      {/* 部门金额分摊 */}
      {priceInfo.matched && workshopAllocations.length > 0 && totalAmount > 0 && (
        <div style={{
          marginTop: 8,
          padding: '10px 14px',
          background: '#f0f5ff',
          border: '1px solid #d6e4ff',
          borderRadius: 6,
        }}>
          <div style={{ fontSize: 13, color: '#333', fontWeight: 500, marginBottom: 6 }}>
            <TeamOutlined style={{ marginRight: 6, color: '#722ed1' }} />部门吊车使用金额分摊（按使用时长占比）
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 24px' }}>
            {workshopAllocations.map((item, idx) => (
              <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <span style={{ fontWeight: 500, color: '#333' }}>{workshopLabel(item.workshop)}</span>
                <span style={{ color: '#888' }}>
                  {Number(item.durationHours).toFixed(2)}h · {(item.proportion * 100).toFixed(1)}%
                </span>
                <span style={{ color: '#fa541c', fontWeight: 600 }}>{formatMoney(item.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}
