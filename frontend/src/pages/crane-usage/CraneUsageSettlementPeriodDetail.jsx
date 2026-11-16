import React from 'react'
import { Table } from 'antd'

const fmtTime = (value) => (value ? value.format('HH:mm') : '—')

/**
 * 结算时段展开后：展示包含的原时段明细
 *
 * @param {Object} props
 * @param {Array<Object>} props.sessions - 该结算时段包含的原时段
 */
export default function CraneUsageSettlementPeriodDetail({ sessions = [] }) {
  const columns = [
    {
      title: '序号',
      width: 60,
      render: (_, __, index) => index + 1,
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
      title: '使用内容',
      dataIndex: 'content',
      width: 180,
      render: (value) => value || '—',
      onCell: () => ({ style: { whiteSpace: 'normal', wordBreak: 'break-all' } }),
    },
    {
      title: '负责人',
      dataIndex: 'operator',
      width: 110,
      render: (value) => value || '—',
      onCell: () => ({ style: { whiteSpace: 'normal', wordBreak: 'break-all' } }),
    },
  ]

  return (
    <Table
      rowKey={(record) => record.key || record.id || `included-${record.startTime || Math.random()}`}
      columns={columns}
      dataSource={sessions}
      pagination={false}
      size="small"
      bordered
      locale={{ emptyText: '无包含时段' }}
    />
  )
}
