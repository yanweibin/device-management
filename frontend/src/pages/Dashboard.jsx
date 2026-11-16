import React, { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Table, Spin, Typography } from 'antd'
import {
  ToolOutlined, ThunderboltOutlined, AppstoreAddOutlined,
  FileTextOutlined, WarningOutlined
} from '@ant-design/icons'
import { equipmentApi, overhaulApi } from '../api'
import { contractApi } from '../api'

const { Title } = Typography

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({})

  useEffect(() => {
    Promise.all([
      equipmentApi.page({ page: 1, pageSize: 1, includeAllLevels: true }),
      equipmentApi.page({ page: 1, pageSize: 1, statusFilter: '1', includeAllLevels: true }),
      equipmentApi.page({ page: 1, pageSize: 1, statusFilter: '0', includeAllLevels: true }),
      overhaulApi.listPlans({ page: 1, pageSize: 5 }),
      contractApi.list({ page: 1, pageSize: 5 }),
    ]).then(([all, active, inactive, plansRes, contractsRes]) => {
      setStats({
        total: all.data?.total || 0,
        active: active.data?.total || 0,
        inactive: inactive.data?.total || 0,
        plans: plansRes.data?.records || [],
        contracts: contractsRes.data?.records || [],
      })
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return <div style={{ padding: 80, textAlign: 'center' }}><Spin size="large" /></div>

  const planCols = [
    { title: '计划名称', dataIndex: 'planName', ellipsis: true },
    { title: '开始日期', dataIndex: 'startDate', width: 110 },
    { title: '状态', dataIndex: 'status', width: 80 },
  ]

  const contractCols = [
    { title: '合同编号', dataIndex: 'contractNo', width: 160 },
    { title: '项目名称', dataIndex: 'projectName', ellipsis: true },
    { title: '状态', dataIndex: 'isCompleted', width: 80 },
  ]

  return (
    <div style={{ padding: '16px 24px' }}>
      <Title level={4} style={{ marginBottom: 20 }}>数据看板</Title>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card><Statistic title="设备总数" value={stats.total} prefix={<AppstoreAddOutlined />} valueStyle={{ color: '#378ADD' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="在用设备" value={stats.active} prefix={<ToolOutlined />} valueStyle={{ color: '#1D9E75' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="停用设备" value={stats.inactive} prefix={<WarningOutlined />} valueStyle={{ color: '#EF9F27' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="在用率" value={stats.total > 0 ? Math.round(stats.active / stats.total * 100) : 0} suffix="%" prefix={<ThunderboltOutlined />} valueStyle={{ color: '#7F77DD' }} /></Card>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={12}>
          <Card title={<><ToolOutlined /> 最近检修计划</>} bodyStyle={{ padding: '0 16px' }}>
            <Table rowKey="id" columns={planCols} dataSource={stats.plans} pagination={false} size="small" />
          </Card>
        </Col>
        <Col span={12}>
          <Card title={<><FileTextOutlined /> 最近合同</>} bodyStyle={{ padding: '0 16px' }}>
            <Table rowKey="id" columns={contractCols} dataSource={stats.contracts} pagination={false} size="small" />
          </Card>
        </Col>
      </Row>
    </div>
  )
}
