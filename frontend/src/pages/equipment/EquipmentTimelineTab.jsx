import React, { useEffect, useState } from 'react'
import { Timeline, Card, Row, Col, Select, Statistic, Empty, Spin } from 'antd'
import {
  PlusCircleOutlined, EditOutlined, FileTextOutlined,
  ToolOutlined, ThunderboltOutlined, AppstoreOutlined,
  CheckCircleOutlined, ExclamationCircleOutlined
} from '@ant-design/icons'
import { equipmentApi } from '../../api'

const eventIcons = {
  CREATE: <PlusCircleOutlined />,
  PARAM_CHANGE: <EditOutlined />,
  DOCUMENT: <FileTextOutlined />,
  MAINTENANCE: <ToolOutlined />,
  EMERGENCY_REPAIR: <ThunderboltOutlined />,
  SPARE_PART: <AppstoreOutlined />,
  STATUS_CHANGE: <ExclamationCircleOutlined />,
}

const eventColors = {
  CREATE: '#1D9E75',
  PARAM_CHANGE: '#7F77DD',
  DOCUMENT: '#378ADD',
  MAINTENANCE: '#EF9F27',
  EMERGENCY_REPAIR: '#E24B4A',
  SPARE_PART: '#639922',
  STATUS_CHANGE: '#D4537E',
}

export default function EquipmentTimelineTab({ equipmentId, onNavigateTab }) {
  const [loading, setLoading] = useState(false)
  const [events, setEvents] = useState([])
  const [stats, setStats] = useState({})
  const [year, setYear] = useState(null)
  const [eventType, setEventType] = useState('all')

  useEffect(() => {
    if (!equipmentId) return
    setLoading(true)
    equipmentApi.getTimeline(equipmentId, { year, eventType })
      .then(res => {
        setEvents(res.data?.events || [])
        setStats(res.data?.stats || {})
      })
      .finally(() => setLoading(false))
  }, [equipmentId, year, eventType])

  const handleEventClick = (event) => {
    if (!event.relatedType || !onNavigateTab) return
    onNavigateTab(event.relatedType)
  }

  const timelineItems = events.map((event, index) => ({
    key: index,
    color: event.color || eventColors[event.eventType] || '#888',
    dot: eventIcons[event.eventType] || <CheckCircleOutlined />,
    children: (
      <div
        style={{ cursor: event.relatedType ? 'pointer' : 'default', padding: '2px 0' }}
        onClick={() => handleEventClick(event)}
      >
        <div style={{ fontWeight: 500, fontSize: 13, marginBottom: 2 }}>{event.title}</div>
        <div style={{ fontSize: 12, color: '#666' }}>{event.description}</div>
        <div style={{ fontSize: 11, color: '#999', marginTop: 2 }}>
          {event.eventTime ? new Date(event.eventTime).toLocaleString('zh-CN') : ''}
        </div>
      </div>
    )
  }))

  const yearOptions = [null, 2026, 2025, 2024, 2023].map(y => ({
    value: y,
    label: y ? y + '年' : '全部年份'
  }))

  const typeOptions = [
    { value: 'all', label: '全部事件' },
    { value: 'MAINTENANCE', label: '计划检修' },
    { value: 'EMERGENCY_REPAIR', label: '抢修记录' },
    { value: 'SPARE_PART', label: '备件消耗' },
    { value: 'PARAM_CHANGE', label: '参数变更' },
    { value: 'DOCUMENT', label: '技术文档' },
    { value: 'CREATE', label: '创建/投用' },
  ]

  return (
    <div style={{ padding: '0 8px' }}>
      <Row gutter={16} style={{ marginBottom: 20 }}>
        <Col span={4}>
          <Card size="small">
            <Statistic title="计划检修" value={stats.totalMaintenance || 0} valueStyle={{ color: '#EF9F27', fontSize: 20 }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="抢修记录" value={stats.totalEmergencyRepair || 0} valueStyle={{ color: '#E24B4A', fontSize: 20 }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="备件消耗" value={stats.totalSpareParts || 0} valueStyle={{ color: '#639922', fontSize: 20 }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="技术文档" value={stats.totalDocuments || 0} valueStyle={{ color: '#378ADD', fontSize: 20 }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="参数变更" value={stats.totalParamChanges || 0} valueStyle={{ color: '#7F77DD', fontSize: 20 }} />
          </Card>
        </Col>
      </Row>

      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <Select
          value={year}
          onChange={setYear}
          options={yearOptions}
          style={{ width: 120 }}
        />
        <Select
          value={eventType}
          onChange={setEventType}
          options={typeOptions}
          style={{ width: 140 }}
        />
      </div>

      <Spin spinning={loading}>
        {events.length > 0 ? (
          <Timeline items={timelineItems} />
        ) : (
          <Empty description="暂无履历数据" />
        )}
      </Spin>
    </div>
  )
}
