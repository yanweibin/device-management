import React, { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Table, Tag, Empty, Spin } from 'antd'
import { WarningOutlined, ProfileOutlined, FireOutlined, ToolOutlined } from '@ant-design/icons'
import { inspectionApi, INSPECTION_ITEM_TYPE } from '../../api/inspection'

export default function WearDashboard({ checkItemType = INSPECTION_ITEM_TYPE }) {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)

  useEffect(() => {
    setLoading(true)
    inspectionApi.dashboard(checkItemType).then(res => {
      setData(res.data)
    }).catch(() => setData(null)).finally(() => setLoading(false))
  }, [checkItemType])

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}><Spin size="large" /></div>
  }
  if (!data) {
    return <Empty description="暂无数据" style={{ marginTop: 80 }} />
  }

  const wearList = data.wearByEquipmentPart || []
  const maxAvgWear = Math.max(1, ...wearList.map(w => Number(w.avgWear) || 0))

  return (
    <div className="page-container">
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <Statistic title="测量记录总数" value={data.totalRecords} prefix={<ProfileOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="测点总数" value={data.totalPoints} prefix={<ToolOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="不合格测点数" value={data.unqualifiedCount} valueStyle={{ color: data.unqualifiedCount > 0 ? '#cf1322' : '#52c41a' }} prefix={<WarningOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="平均磨损量(mm)" value={data.avgWear} precision={2} prefix={<FireOutlined />} />
          </Card>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={14}>
          <Card title="各风机·部位平均磨损量" size="small" style={{ borderRadius: 8 }}>
            {wearList.length === 0 ? (
              <Empty description="暂无磨损量数据" />
            ) : (
              <div>
                {wearList.map((w) => {
                  const avg = Number(w.avgWear) || 0
                  const pct = Math.round(avg / maxAvgWear * 100)
                  return (
                    <div key={`${w.equipmentName}-${w.part}`} style={{ marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 13 }}>
                        <span>{w.equipmentName} · {w.part || '未分类'} <span style={{ color: '#999', fontSize: 12 }}>({w.count} 点)</span></span>
                        <span style={{ fontWeight: 500, color: avg > 0 ? '#cf1322' : '#52c41a' }}>{avg} mm</span>
                      </div>
                      <div style={{ height: 14, background: '#f0f0f0', borderRadius: 4, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: avg > 0 ? '#ff7875' : '#95de64', borderRadius: 4 }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </Col>
        <Col span={10}>
          <Card title="跨批次平均磨损量趋势" size="small" style={{ borderRadius: 8 }}>
            {(data.wearTrend || []).length === 0 ? (
              <Empty description="暂无批次数据" />
            ) : (
              <Table
                rowKey="batchName"
                size="small"
                pagination={false}
                dataSource={data.wearTrend}
                columns={[
                  { title: '批次', dataIndex: 'batchName' },
                  { title: '测点数', dataIndex: 'count', width: 80, align: 'right' },
                  { title: '平均磨损(mm)', dataIndex: 'avgWear', width: 120, align: 'right', render: v => <span style={{ color: Number(v) > 0 ? '#cf1322' : '#52c41a' }}>{v}</span> }
                ]}
              />
            )}
          </Card>
        </Col>
      </Row>

      <Card title="不合格测点明细（磨损量降序）" size="small" style={{ borderRadius: 8 }}>
        <Table
          rowKey="id"
          size="small"
          dataSource={data.unqualifiedList || []}
          pagination={false}
          scroll={{ x: 900 }}
          locale={{ emptyText: '暂无不合格测点' }}
          columns={[
            { title: '风机名称', dataIndex: 'equipmentName', width: 130, render: v => <Tag color="blue">{v}</Tag> },
            { title: '部位', dataIndex: 'part', width: 110 },
            { title: '位置', dataIndex: 'positionNo', width: 90 },
            { title: '测点', dataIndex: 'measurePoint', width: 90 },
            { title: '标准值(mm)', dataIndex: 'standardValue', width: 100, align: 'right' },
            { title: '实测值(mm)', dataIndex: 'actualValue', width: 100, align: 'right' },
            { title: '磨损量(mm)', dataIndex: 'wearValue', width: 100, align: 'right', render: v => <span style={{ color: '#cf1322', fontWeight: 500 }}>{v}</span> },
            { title: '批次', dataIndex: 'batchName', width: 130 }
          ]}
        />
      </Card>
    </div>
  )
}
