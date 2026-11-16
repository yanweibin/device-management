import React, { useState, useEffect } from 'react'
import { Table, Card, Input, Button, Tag, Row, Col, Tooltip } from 'antd'
import { SearchOutlined, ReloadOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { overhaulApi } from '../../api/overhaul'

export default function SparePartsOverview() {
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')

  const load = async () => {
    setLoading(true)
    try { const res = await overhaulApi.getSparePartsOverview(); setData(res.data || []) }
    catch { setData([]) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const filtered = keyword ? data.filter(r =>
    (r.partName || '').includes(keyword) || (r.spec || '').includes(keyword) ||
    (r.planName || '').includes(keyword) || (r.deviceName || '').includes(keyword)
  ) : data

  const columns = [
    { title: '所属计划', dataIndex: 'planName', width: 180, ellipsis: true },
    { title: '设备名称', dataIndex: 'deviceName', width: 140, ellipsis: true },
    { title: '配件名称', dataIndex: 'partName', width: 140 },
    { title: '规格型号', dataIndex: 'spec', width: 120, ellipsis: true },
    { title: '单位', dataIndex: 'unit', width: 60 },
    { title: '数量', dataIndex: 'quantity', width: 80 },
    { title: '状态', dataIndex: 'status', width: 100,
      render: v => <Tag color={v === 'delivered' ? 'green' : 'orange'}>{v || '-'}</Tag> },
  ]

  return (
    <div style={{ padding: 16 }}>
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={12} align="middle">
          <Col flex="auto">
            <Input allowClear placeholder="搜索配件名称 / 规格 / 计划 / 设备" value={keyword}
              onChange={e => setKeyword(e.target.value)} prefix={<SearchOutlined />} />
          </Col>
          <Col><Button icon={<ReloadOutlined />} onClick={load} /></Col>
        </Row>
      </Card>
      <Table columns={columns} dataSource={filtered} rowKey="id"
        size="small" bordered loading={loading} pagination={{ pageSize: 20 }} />
    </div>
  )
}
