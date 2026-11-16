import React, { useEffect, useState, useCallback } from 'react'
import { Table, Tag, Empty, Button } from 'antd'
import { ToolOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { overhaulApi } from '../../api/overhaul'

const PHASE_LABELS = {
  prepare: '准备', working: '执行中', acceptance: '验收', done: '已完成'
}
const PHASE_COLORS = {
  prepare: 'blue', working: 'processing', acceptance: 'orange', done: 'green'
}

export default function MaintenanceRecordTab({ equipmentId }) {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await overhaulApi.getItemsByEquipment(equipmentId)
      setData(res.data || [])
    } catch {
      setData([])
    }
    setLoading(false)
  }, [equipmentId])

  useEffect(() => { loadData() }, [loadData])

  const columns = [
    {
      title: '所属计划',
      dataIndex: 'planName',
      width: 160,
      ellipsis: true,
      render: (text, record) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => navigate(`/overhaul/${record.planId}`)}>
          {text}
        </Button>
      )
    },
    {
      title: '工作内容',
      dataIndex: 'workContent',
      ellipsis: true
    },
    { title: '车间', dataIndex: 'workshop', width: 80, ellipsis: true, render: (v) => v || '—' },
    {
      title: '阶段',
      dataIndex: 'phase',
      width: 80,
      render: (p) => <Tag color={PHASE_COLORS[p] || 'default'}>{PHASE_LABELS[p] || p || '—'}</Tag>
    },
    {
      title: '计划时间',
      width: 170,
      render: (_, r) => {
        const s = r.planStartDate ? r.planStartDate.substring(0, 10) : '—'
        const e = r.planEndDate ? r.planEndDate.substring(0, 10) : '—'
        return `${s} ~ ${e}`
      }
    },
    {
      title: '外协',
      dataIndex: 'isOutsource',
      width: 50,
      render: (v) => v ? <Tag color="warning">是</Tag> : '—'
    },
    {
      title: '施工方',
      dataIndex: 'contractor',
      width: 100,
      ellipsis: true,
      render: (v) => v || '—'
    }
  ]

  return (
    <div style={{ padding: '8px 0' }}>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        size="small"
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <span>
                  该设备暂无检修记录<br />
                  <span style={{ color: '#999', fontSize: 12 }}>
                    在大检修管理模块中创建包含此设备的检修项目后，记录将自动关联显示
                  </span>
                </span>
              }
            />
          )
        }}
        pagination={{
          pageSize: 15,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条检修记录`
        }}
      />
    </div>
  )
}
