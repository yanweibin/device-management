import React, { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Table, Spin, Typography, Empty } from 'antd'
import {
  ToolOutlined, ThunderboltOutlined, AppstoreAddOutlined,
  FileTextOutlined, WarningOutlined
} from '@ant-design/icons'
import { dashboardApi, overhaulApi, contractApi } from '../api'
import { useAuth } from '../contexts/AuthContext'

const { Title } = Typography

export default function Dashboard() {
  const { hasPermission } = useAuth()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    total: 0, active: 0, inactive: 0, plans: [], contracts: [], canOverhaul: false, canContract: false
  })

  useEffect(() => {
    const canOverhaul = hasPermission('overhaul:view')
    const canContract = hasPermission('contract:view')
    Promise.all([
      dashboardApi.stats(),
      canOverhaul ? overhaulApi.listPlans({ page: 1, pageSize: 5 }) : Promise.resolve(null),
      canContract ? contractApi.list() : Promise.resolve(null),
    ]).then(([statsRes, plansRes, contractsRes]) => {
      const s = statsRes?.data || {}
      const total = s.totalEquipment || 0
      const active = s.activeEquipment || 0
      const planList = Array.isArray(plansRes?.data)
        ? plansRes.data
        : (plansRes?.data?.records || [])
      const contractList = Array.isArray(contractsRes?.data) ? contractsRes.data : []
      setStats({
        total,
        active,
        inactive: Math.max(0, total - active),
        plans: planList.slice(0, 5),
        contracts: contractList.slice(0, 5),
        canOverhaul,
        canContract,
      })
    }).catch(() => {
      // 统计接口异常时保持空数据，不阻塞页面
    }).finally(() => setLoading(false))
  }, [hasPermission])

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
            {stats.canOverhaul ? (
              <Table rowKey="id" columns={planCols} dataSource={stats.plans} pagination={false} size="small" />
            ) : (
              <Empty description="当前账号无检修管理查看权限" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '24px 0' }} />
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Card title={<><FileTextOutlined /> 最近合同</>} bodyStyle={{ padding: '0 16px' }}>
            {stats.canContract ? (
              <Table rowKey="id" columns={contractCols} dataSource={stats.contracts} pagination={false} size="small" />
            ) : (
              <Empty description="当前账号无合同管理查看权限" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '24px 0' }} />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  )
}
