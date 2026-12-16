import React, { useState, useEffect } from 'react'
import {
  Card, Table, Tag, Typography, App, Button, Select,
  DatePicker, Input, Space, Tooltip
} from 'antd'
import {
  ArrowLeftOutlined, ReloadOutlined,
  EditOutlined, SaveOutlined, CloseOutlined
} from '@ant-design/icons'
import { useParams, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'
import { useAuth } from '../../contexts/AuthContext'

const { Text, Title } = Typography

const STATUS_MAP = {
  pending: { label: '未到货', color: 'default' },
  delivered: { label: '已到货', color: 'success' },
}

const SOURCE_MAP = {
  equipment: { label: '设备清单', color: 'blue' },
  manual: { label: '手动输入', color: 'orange' },
}

const TYPE_MAP = {
  replace: { label: '更换', color: 'red' },
  repair: { label: '检修', color: 'blue' },
}

export default function SparePartsPage() {
  const { hasPermission } = useAuth()
  const canUpdate = hasPermission('overhaul:update')
  const { id } = useParams()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [planName, setPlanName] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editValues, setEditValues] = useState({})

  const loadData = async () => {
    if (!id) return
    setLoading(true)
    try {
      const [partsRes, planRes] = await Promise.all([
        overhaulApi.getPlanSpareParts(id),
        overhaulApi.getPlan(id),
      ])
      setData(partsRes.data || [])
      setPlanName(planRes.data?.planName || '')
    } catch {
      message.error('加载数据失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [id])

  // 开始编辑
  const handleEdit = (record) => {
    setEditingId(record.id)
    setEditValues({ ...record })
  }

  // 取消编辑
  const handleCancel = () => {
    setEditingId(null)
    setEditValues({})
  }

  // 编辑值变化
  const handleChange = (field, value) => {
    setEditValues(prev => {
      const next = { ...prev, [field]: value }
      // 实际到货时间与状态自动联动
      if (field === 'actualDate') {
        next.status = value ? 'delivered' : 'pending'
      }
      return next
    })
  }

  // 保存
  const handleSave = async (recordId) => {
    const vals = editValues
    const payload = {}
    const fields = ['type', 'qty', 'unit', 'scheduledDate', 'actualDate', 'status']
    fields.forEach(f => {
      if (vals[f] !== undefined) payload[f] = vals[f]
    })

    // 清除实际到货时间时，同步回退状态
    if (payload.actualDate === null || payload.actualDate === '') {
      payload.status = 'pending'
    }

    setLoading(true)
    try {
      await overhaulApi.updateSparePart(recordId, payload)
      setData(prev => prev.map(item =>
        item.id === recordId ? { ...item, ...payload } : item
      ))
      message.success('保存成功')
      setEditingId(null)
      setEditValues({})
    } catch {
      message.error('保存失败')
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    {
      title: '项目',
      dataIndex: 'itemId',
      width: 80,
      render: (v) => v,
    },
    {
      title: '备件名称',
      dataIndex: 'name',
      width: 180,
      render: (v) => <Text strong>{v || '-'}</Text>,
    },
    {
      title: '来源',
      dataIndex: 'source',
      width: 100,
      render: (v) => {
        const s = SOURCE_MAP[v] || { label: v || '-', color: 'default' }
        return <Tag color={s.color}>{s.label}</Tag>
      },
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 85,
      render: (v, record) => {
        const isEditing = editingId === record.id
        if (isEditing) {
          return (
            <Select
              size="small"
              value={editValues.type || 'replace'}
              onChange={(val) => handleChange('type', val)}
              style={{ width: 75 }}
              options={Object.entries(TYPE_MAP).map(([k, t]) => ({ value: k, label: t.label }))}
            />
          )
        }
        const t = TYPE_MAP[v] || { label: v || '-', color: 'default' }
        return <Tag color={t.color}>{t.label}</Tag>
      },
    },
    {
      title: '数量',
      dataIndex: 'qty',
      width: 70,
      render: (v, record) => {
        const isEditing = editingId === record.id
        if (isEditing) {
          return (
            <Input
              size="small"
              type="number"
              min={1}
              value={editValues.qty}
              onChange={(e) => handleChange('qty', parseInt(e.target.value, 10) || 1)}
              style={{ width: 60 }}
            />
          )
        }
        return v
      },
    },
    {
      title: '单位',
      dataIndex: 'unit',
      width: 70,
      render: (v, record) => {
        const isEditing = editingId === record.id
        if (isEditing) {
          return (
            <Input
              size="small"
              value={editValues.unit || ''}
              onChange={(e) => handleChange('unit', e.target.value)}
              style={{ width: 60 }}
            />
          )
        }
        return v || '-'
      },
    },
    {
      title: '计划到货',
      dataIndex: 'scheduledDate',
      width: 130,
      render: (v, record) => {
        const isEditing = editingId === record.id
        if (isEditing) {
          return (
            <DatePicker
              size="small"
              value={editValues.scheduledDate ? dayjs(editValues.scheduledDate) : null}
              onChange={(d) => handleChange('scheduledDate', d ? d.format('YYYY-MM-DD') : null)}
              style={{ width: 120 }}
              allowClear
            />
          )
        }
        return v || '-'
      },
    },
    {
      title: '实际到货',
      dataIndex: 'actualDate',
      width: 130,
      render: (v, record) => {
        const isEditing = editingId === record.id
        if (isEditing) {
          return (
            <DatePicker
              size="small"
              value={editValues.actualDate ? dayjs(editValues.actualDate) : null}
              onChange={(d) => handleChange('actualDate', d ? d.format('YYYY-MM-DD') : null)}
              style={{ width: 120 }}
              allowClear
            />
          )
        }
        return v || '-'
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 95,
      render: (v, record) => {
        const isEditing = editingId === record.id
        if (isEditing) {
          return (
            <Select
              size="small"
              value={editValues.status || 'pending'}
              onChange={(val) => handleChange('status', val)}
              style={{ width: 85 }}
              options={Object.entries(STATUS_MAP).map(([k, st]) => ({ value: k, label: st.label }))}
            />
          )
        }
        const s = STATUS_MAP[v] || { label: v || '-', color: 'default' }
        return <Tag color={s.color}>{s.label}</Tag>
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 110,
      fixed: 'right',
      render: (_, record) => {
        const isEditing = editingId === record.id
        if (!canUpdate) return <Text type="secondary">-</Text>
        if (isEditing) {
          return (
            <Space size={4}>
              <Button
                type="primary"
                size="small"
                icon={<SaveOutlined />}
                onClick={() => handleSave(record.id)}
              >保存</Button>
              <Button
                size="small"
                icon={<CloseOutlined />}
                onClick={handleCancel}
              >取消</Button>
            </Space>
          )
        }
        return (
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >编辑</Button>
        )
      },
    },
  ]

  // 按项目分组统计
  const itemGroups = {}
  data.forEach(d => {
    const key = d.itemId
    if (!itemGroups[key]) itemGroups[key] = { itemId: key, count: 0, parts: [] }
    itemGroups[key].count++
    itemGroups[key].parts.push(d)
  })

  return (
    <div>
      <Card style={{ marginBottom: 16, borderRadius: 8 }} styles={{ body: { padding: '12px 20px' } }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/overhaul/${id}`)}>返回</Button>
          <Title level={4} style={{ margin: 0 }}>备品备件总览 - {planName}</Title>
          <Tooltip title="刷新">
            <Button icon={<ReloadOutlined />} onClick={loadData} />
          </Tooltip>
        </Space>
        <div style={{ marginTop: 8 }}>
          <Text type="secondary">
            共 {Object.keys(itemGroups).length} 个项目，{data.length} 条备品备件
          </Text>
        </div>
      </Card>

      <Table
        loading={loading}
        dataSource={data}
        columns={columns}
        rowKey="id"
        size="small"
        pagination={{ pageSize: 50, showSizeChanger: true, showTotal: (t) => `共 ${t} 条` }}
        locale={{ emptyText: '暂无备品备件数据' }}
        scroll={{ x: 1100 }}
      />
    </div>
  )
}
