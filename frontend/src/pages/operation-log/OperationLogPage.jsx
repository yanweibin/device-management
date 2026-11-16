import React, { useEffect, useState, useCallback } from 'react'
import { Table, Select, Input, Typography, Tag, Space } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { operationLogApi } from '../../api/operationLogs'

const { Title } = Typography

const TYPE_COLORS = { CREATE: 'green', UPDATE: 'blue', DELETE: 'red' }
const TYPE_LABELS = { CREATE: '新增', UPDATE: '修改', DELETE: '删除' }

export default function OperationLogPage() {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [username, setUsername] = useState('')
  const [targetType, setTargetType] = useState(undefined)

  const fetchData = useCallback(() => {
    setLoading(true)
    operationLogApi.list({ page, pageSize, username: username || null, targetType })
      .then(res => {
        setData(res.data?.records || [])
        setTotal(res.data?.total || 0)
      })
      .finally(() => setLoading(false))
  }, [page, pageSize, username, targetType])

  useEffect(() => { fetchData() }, [fetchData])

  const columns = [
    { title: '时间', dataIndex: 'createdAt', width: 170, render: v => v ? new Date(v).toLocaleString('zh-CN') : '-' },
    { title: '操作人', dataIndex: 'username', width: 100 },
    { title: '操作', dataIndex: 'operationType', width: 80, render: v => <Tag color={TYPE_COLORS[v]}>{TYPE_LABELS[v] || v}</Tag> },
    { title: '对象类型', dataIndex: 'targetType', width: 100 },
    { title: '对象名称', dataIndex: 'targetName', ellipsis: true },
    { title: '详情', dataIndex: 'details', ellipsis: true },
  ]

  return (
    <div style={{ padding: '16px 24px' }}>
      <Title level={4} style={{ marginBottom: 16 }}>操作日志</Title>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <Input.Search placeholder="操作人" allowClear style={{ width: 160 }} onSearch={v => { setUsername(v); setPage(1) }} enterButton />
        <Select placeholder="对象类型" allowClear style={{ width: 140 }} value={targetType} onChange={v => { setTargetType(v); setPage(1) }}
          options={[
            { label: '设备', value: 'equipment' },
            { label: '合同', value: 'contract' },
            { label: '检修计划', value: 'overhaul_plan' },
            { label: '抢修记录', value: 'emergency_repair' },
          ]}
        />
      </div>
      <Table rowKey="id" columns={columns} dataSource={data} loading={loading}
        pagination={{ current: page, pageSize, total, showSizeChanger: true, showTotal: t => `共 ${t} 条`, onChange: (p, ps) => { setPage(p); setPageSize(ps) } }}
      />
    </div>
  )
}
