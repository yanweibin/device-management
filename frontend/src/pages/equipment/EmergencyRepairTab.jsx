import React, { useEffect, useState, useCallback } from 'react'
import { Table, Tag, Empty, Tooltip } from 'antd'
import { ThunderboltOutlined } from '@ant-design/icons'
import { emergencyRepairApi } from '../../api/emergencyRepair'
import dayjs from 'dayjs'

const STATUS_LABELS = { pending: '待处理', in_progress: '处理中', completed: '已完成' }
const STATUS_COLORS = { pending: 'red', in_progress: 'processing', completed: 'green' }

export default function EmergencyRepairTab({ equipmentId }) {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await emergencyRepairApi.getByEquipment(equipmentId)
      setData(res.data || [])
    } catch {
      setData([])
    }
    setLoading(false)
  }, [equipmentId])

  useEffect(() => { loadData() }, [loadData])

  const fmtTime = (t) => t ? dayjs(t).format('YYYY-MM-DD HH:mm') : '—'

  const columns = [
    {
      title: '抢修编号',
      dataIndex: 'recordNo',
      width: 170,
      render: (text) => <Tag color="orange" style={{ fontFamily: 'monospace' }}>{text}</Tag>
    },
    {
      title: '故障描述',
      dataIndex: 'faultDescription',
      ellipsis: true,
      render: (v) => <span title={v}>{v?.length > 40 ? v.substring(0, 40) + '...' : v}</span>
    },
    {
      title: '子设备',
      width: 180,
      ellipsis: true,
      render: (_, r) => {
        const list = r.subEquipmentList || []
        if (list.length === 0) return '—'
        const text = list.map(s => s.equipmentName).join('、')
        return <Tooltip title={text}><span>{text}</span></Tooltip>
      }
    },
    {
      title: '抢修时间',
      width: 170,
      render: (_, r) => {
        const s = fmtTime(r.repairStartTime)
        const e = r.repairEndTime ? ' ~ ' + dayjs(r.repairEndTime).format('HH:mm') : '（进行中）'
        return `${s}${e}`
      }
    },
    {
      title: '处理结果',
      dataIndex: 'handlingResult',
      ellipsis: true,
      render: (v) => <span title={v}>{v?.length > 25 ? v.substring(0, 25) + '...' : v}</span>
    },
    {
      title: '配件',
      dataIndex: 'partCount',
      width: 60,
      render: (v, record) => {
        const parts = record.parts || []
        return v > 0
          ? <Tag color="blue" style={{ cursor: 'help' }} title={parts.map(p => `${p.partName}${p.partModel ? ' ' + p.partModel : ''}×${p.quantity}`).join(', ')}>{v}</Tag>
          : '—'
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (v) => <Tag color={STATUS_COLORS[v] || 'default'}>{STATUS_LABELS[v] || v}</Tag>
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
        scroll={{ x: 1000 }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <span>
                  该设备暂无抢修记录<br />
                  <span style={{ color: '#999', fontSize: 12 }}>
                    在抢修记录模块中创建关联此设备的记录后，将自动显示
                  </span>
                </span>
              }
            />
          )
        }}
        pagination={{
          pageSize: 15,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条抢修记录`
        }}
        expandable={{
          expandedRowRender: (record) => {
            const parts = record.parts || []
            if (parts.length === 0) return <span style={{ color: '#999' }}>无更换配件记录</span>
            return (
              <div style={{ padding: '0 16px' }}>
                <Table
                  rowKey="id"
                  dataSource={parts}
                  pagination={false}
                  size="small"
                  columns={[
                    { title: '配件名称', dataIndex: 'partName' },
                    { title: '型号', dataIndex: 'partModel', render: (v) => v || '—' },
                    { title: '规格', dataIndex: 'partSpec', render: (v) => v || '—' },
                    { title: '数量', dataIndex: 'quantity', width: 60 },
                    { title: '单位', dataIndex: 'unit', width: 60 },
                    {
                      title: '来源（子设备）',
                      dataIndex: 'subEquipmentName',
                      width: 140,
                      render: (v) => v ? <Tag>{v}</Tag> : '—'
                    },
                    { title: '旧件状态', dataIndex: 'oldPartCondition', render: (v) => v || '—' },
                    { title: '备注', dataIndex: 'remark', ellipsis: true, render: (v) => v || '—' }
                  ]}
                />
              </div>
            )
          },
          rowExpandable: (record) => (record.partCount || 0) > 0
        }}
      />
    </div>
  )
}
