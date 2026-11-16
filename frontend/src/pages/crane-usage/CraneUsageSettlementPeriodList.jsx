import React, { useState } from 'react'
import { Table, Alert, Tooltip, Spin } from 'antd'
import CraneUsageSettlementPeriodDetail from './CraneUsageSettlementPeriodDetail'

const resolvePhotoUrl = (url) => {
  if (!url) return ''
  if (url.startsWith('http')) return url
  return window.location.origin + url
}

const fmtTime = (value) => (value ? value.format('HH:mm') : '—')

function PhotoThumb({ url, label }) {
  if (!url) return <span style={{ color: '#bbb', fontSize: 12 }}>{label}—</span>
  const src = resolvePhotoUrl(url)
  return (
    <Tooltip title={label}>
      <img src={src} width={36} height={36} style={{ objectFit: 'cover', borderRadius: 4, cursor: 'pointer', border: '1px solid #e8e8e8' }}
        onClick={() => window.open(src, '_blank')} alt={label} />
    </Tooltip>
  )
}

/**
 * 结算时段列表
 *
 * @param {Object} props
 * @param {Array<Object>} props.periods - 结算时段数组
 * @param {boolean} props.loading - 计算中
 * @param {Array<string>} props.warnings - 照片缺失等提示
 * @param {boolean} props.readOnly - 是否只读
 */
export default function CraneUsageSettlementPeriodList({
  periods = [],
  loading = false,
  warnings = [],
  readOnly = false,
}) {
  const [expandedKeys, setExpandedKeys] = useState([])

  // 累计部门使用情况（从第一个 period 取，所有 period 的 workshopUsage 都一致）
  const workshopUsage = periods[0]?.workshopUsage || []
  const totalUsed = workshopUsage.reduce((sum, w) => sum + (w.durationHours || 0), 0)

  const columns = [
    {
      title: '序号',
      dataIndex: 'sequenceNo',
      width: 60,
    },
    {
      title: '开始时间',
      width: 100,
      render: (_, record) => fmtTime(record.startTime),
    },
    {
      title: '结束时间',
      width: 100,
      render: (_, record) => fmtTime(record.endTime),
    },
    {
      title: '累计时长',
      width: 100,
      render: (_, record) => {
        const value = record.totalDurationHours
        if (value == null) return '—'
        const fixed = typeof value === 'number' ? value.toFixed(2) : Number(value).toFixed(2)
        return `${fixed}h`
      },
    },
    {
      title: '开始照片',
      width: 90,
      render: (_, record) => <PhotoThumb url={record.startPhotoUrl} label="开始" />,
    },
    {
      title: '结束照片',
      width: 90,
      render: (_, record) => <PhotoThumb url={record.endPhotoUrl} label="结束" />,
    },
    {
      title: '包含原时段数',
      dataIndex: 'includedSessionCount',
      width: 110,
    },
  ]

  return (
    <div>
      {workshopUsage.length > 0 && (
        <div style={{
          marginBottom: 12, padding: '8px 12px',
          background: '#f0f5ff', border: '1px solid #d6e4ff', borderRadius: 4,
        }}>
          <div style={{ fontSize: 13, color: '#333', marginBottom: 6, fontWeight: 500 }}>
            各部门使用时长与占比（合计 <span style={{ color: '#1677ff' }}>{totalUsed.toFixed(2)}h</span>）
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
            {workshopUsage.map((item, idx) => (
              <div key={idx} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 13, color: '#555',
              }}>
                <span style={{ fontWeight: 500 }}>{item.workshop}</span>
                <span style={{ color: '#888' }}>{item.durationHours}h</span>
                <span style={{ color: '#1677ff', fontWeight: 600 }}>
                  {(item.proportion * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {warnings.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="照片缺失提示"
          description={
            <ul style={{ marginBottom: 0, paddingLeft: 16 }}>
              {warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          }
          style={{ marginBottom: 12 }}
        />
      )}
      <Spin spinning={loading}>
        <Table
          rowKey="sequenceNo"
          columns={columns}
          dataSource={periods}
          pagination={false}
          size="small"
          bordered
          expandable={{
            expandedRowRender: (record) => (
              <CraneUsageSettlementPeriodDetail sessions={record.includedSessions || []} />
            ),
            expandedRowKeys: expandedKeys,
            onExpand: (expanded, record) => {
              if (expanded) {
                setExpandedKeys([...expandedKeys, record.sequenceNo])
              } else {
                setExpandedKeys(expandedKeys.filter(k => k !== record.sequenceNo))
              }
            },
          }}
          onRow={(record) => ({
            onDoubleClick: () => {
              const key = record.sequenceNo
              if (expandedKeys.includes(key)) {
                setExpandedKeys(expandedKeys.filter(k => k !== key))
              } else {
                setExpandedKeys([...expandedKeys, key])
              }
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: '暂无结算时段，请先添加使用时段并点击「计算结算时段」' }}
        />
      </Spin>
    </div>
  )
}
