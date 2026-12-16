import React, { useState, useEffect } from 'react'
import {
  Card, Button, Table, Tag, Space, Modal, Form, Input, DatePicker,
  Popconfirm, App, Tooltip, Badge, Select, Row, Col, Statistic, Typography
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined, EyeOutlined,
  CalendarOutlined, ProjectOutlined, ToolOutlined, SearchOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'
import { useAuth } from '../../contexts/AuthContext'

const { RangePicker } = DatePicker
const { Text } = Typography

// 状态映射（大检修计划使用独立的英文状态值，与 maintenance.status 字段库不同）
const STATUS_COLOR_MAP = {
  ongoing: 'processing',
  completed: 'success',
  planned: 'default',
}
const STATUS_LABEL_MAP = {
  ongoing: '进行中',
  completed: '已完成',
  planned: '计划中',
}
const STATUS_OPTIONS = Object.entries(STATUS_LABEL_MAP).map(([value, label]) => ({ value, label }))

export default function OverhaulPlanList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('overhaul:create')
  const canUpdate = hasPermission('overhaul:update')
  const canDelete = hasPermission('overhaul:delete')
  const { message } = App.useApp()
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState(null)
  const [form] = Form.useForm()
  const navigate = useNavigate()

  // ─── 筛选与分页状态 ──────────────────────────────────────────────────────
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateRange, setDateRange] = useState(null)

  // 分页
  const [current, setCurrent] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [total, setTotal] = useState(0)

  const loadPlans = async (page = current, size = pageSize) => {
    setLoading(true)
    try {
      const params = {
        page,
        pageSize: size,
        keyword: keyword || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        startDateFrom: dateRange?.[0] ? dateRange[0].format('YYYY-MM-DD') : undefined,
        startDateTo: dateRange?.[1] ? dateRange[1].format('YYYY-MM-DD') : undefined,
      }
      const res = await overhaulApi.listPlans(params)
      setPlans(res.data || [])
      setTotal(res.total || 0)
      setCurrent(page)
      setPageSize(size)
    } catch {
      message.error('加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadPlans(1, pageSize) }, [])

  // 搜索触发
  const handleSearch = () => { loadPlans(1, pageSize) }

  // 重置
  const handleReset = () => {
    setKeyword('')
    setStatusFilter('all')
    setDateRange(null)
    loadPlans(1, pageSize)
  }

  const totalOngoing = plans.filter(p => p.status === 'ongoing').length

  const handleAdd = () => {
    setEditingPlan(null)
    form.resetFields()
    form.setFieldsValue({ status: 'ongoing' })
    setModalOpen(true)
  }

  const handleEdit = (record) => {
    setEditingPlan(record)
    form.setFieldsValue({
      planName: record.planName,
      dateRange: [dayjs(record.startDate), dayjs(record.endDate)],
      status: record.status,
      remark: record.remark,
    })
    setModalOpen(true)
  }

  const handleDelete = async (id) => {
    try {
      await overhaulApi.deletePlan(id)
      message.success('已删除')
      loadPlans()
    } catch {
      message.error('删除失败')
    }
  }

  const handleSubmit = async () => {
    const values = await form.validateFields()
    const [start, end] = values.dateRange
    const payload = {
      planName: values.planName,
      startDate: start.format('YYYY-MM-DD'),
      endDate: end.format('YYYY-MM-DD'),
      status: values.status,
      remark: values.remark,
    }
    try {
      if (editingPlan) {
        await overhaulApi.updatePlan(editingPlan.id, payload)
        message.success('更新成功')
      } else {
        await overhaulApi.createPlan(payload)
        message.success('创建成功')
      }
      setModalOpen(false)
      loadPlans()
    } catch {
      message.error('保存失败')
    }
  }

  const columns = [
    {
      title: '计划名称',
      dataIndex: 'planName',
      render: (text, record) => (
        <Button type="link" onClick={() => navigate(`/overhaul/${record.id}`)}>
          {text}
        </Button>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v) => {
        const color = STATUS_COLOR_MAP[v] || 'default'
        return <Badge status={color} text={STATUS_LABEL_MAP[v] || v} />
      }
    },
    {
      title: '停窑日期',
      dataIndex: 'startDate',
      width: 120,
      render: (v) => v || '-'
    },
    {
      title: '计划复产',
      dataIndex: 'endDate',
      width: 120,
      render: (v) => v || '-'
    },
    {
      title: '持续天数',
      width: 90,
      render: (_, r) => {
        if (!r.startDate || !r.endDate) return '-'
        const days = dayjs(r.endDate).diff(dayjs(r.startDate), 'day') + 1
        if (isNaN(days) || days < 0) return '-'
        return <Tag color="blue">{days} 天</Tag>
      }
    },
    {
      title: '检修项目数',
      dataIndex: 'itemCount',
      width: 100,
      render: (v) => <Tag color="orange">{v || 0} 项</Tag>
    },
    {
      title: '备注',
      dataIndex: 'remark',
      ellipsis: true,
      render: (v) => v || '-'
    },
    {
      title: '操作',
      width: 160,
      render: (_, record) => (
        <Space>
          <Tooltip title="查看详情/甘特图">
            <Button
              type="primary" size="small" icon={<EyeOutlined />}
              onClick={() => navigate(`/overhaul/${record.id}`)}
            />
          </Tooltip>
          {canUpdate && (
            <Tooltip title="编辑">
              <Button size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm
              title="确定删除该计划及其所有检修项目和日报吗？"
              onConfirm={() => handleDelete(record.id)}
              okText="确定" cancelText="取消"
            >
              <Tooltip title="删除">
                <Button danger size="small" icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      )
    },
  ]

  return (
    <div style={{ padding: '0 4px' }}>
      {/* 统计卡片 */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card variant="borderless" style={{ background: '#e6f7ff', borderRadius: 8 }}>
            <Statistic title="历次大检修" value={total} prefix={<CalendarOutlined />} suffix="次" />
          </Card>
        </Col>
        <Col span={6}>
          <Card variant="borderless" style={{ background: '#fff7e6', borderRadius: 8 }}>
            <Statistic title="进行中" value={totalOngoing} prefix={<ToolOutlined />} suffix="次" valueStyle={{ color: '#fa8c16' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card variant="borderless" style={{ background: '#f6ffed', borderRadius: 8 }}>
            <Statistic title="当前页" value={plans.length} prefix={<SearchOutlined />} suffix="条" valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
      </Row>

      <Card
        title={<><ProjectOutlined /> 检修计划管理</>}
        extra={canCreate && (
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
            新建检修计划
          </Button>
        )}
        styles={{ body: { padding: '12px 0' } }}
      >
        {/* 筛选栏 */}
        <div style={{ padding: '0 12px 12px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderBottom: '1px solid #f0f0f0', marginBottom: 12 }}>
          <Input.Search
            placeholder="搜索计划名称"
            allowClear
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            onSearch={handleSearch}
            style={{ width: 220 }}
            size="small"
          />
          <Select
            placeholder="状态"
            allowClear
            value={statusFilter}
            onChange={v => setStatusFilter(v || 'all')}
            style={{ width: 120 }}
            size="small"
            options={[
              { value: 'all', label: '全部状态' },
              ...STATUS_OPTIONS,
            ]}
          />
          <RangePicker
            placeholder={['停窑开始', '停窑截止']}
            value={dateRange}
            onChange={v => setDateRange(v)}
            size="small"
            style={{ width: 260 }}
          />
          <Button type="primary" size="small" onClick={handleSearch}>搜索</Button>
          <Button size="small" onClick={handleReset}>重置</Button>
          <Text type="secondary" style={{ fontSize: 12, marginLeft: 'auto' }}>
            共 {total} 条
          </Text>
        </div>

        <Table
          rowKey="id"
          loading={loading}
          dataSource={plans}
          columns={columns}
          pagination={{
            current,
            pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t, range) => `第 ${range[0]}-${range[1]} 条，共 ${t} 条`,
            pageSizeOptions: ['10', '20', '50', '100'],
            onChange: (page, size) => loadPlans(page, size),
          }}
          onRow={(record) => ({
            style: { cursor: 'pointer' },
          })}
        />
      </Card>

      <Modal
        title={editingPlan ? '编辑检修计划' : '新建检修计划'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        okText="保存" cancelText="取消"
        width={560}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="planName" label="计划名称" rules={[{ required: true, message: '请输入计划名称' }]}>
            <Input placeholder="如：2026年春节停窑大检修" />
          </Form.Item>
          <Form.Item name="dateRange" label="停窑 ~ 计划复产日期" rules={[{ required: true, message: '请选择日期范围' }]}>
            <RangePicker style={{ width: '100%' }} placeholder={['停窑日期', '计划复产日期']} />
          </Form.Item>
          <Form.Item name="status" label="状态" rules={[{ required: true }]}>
            <Select options={STATUS_OPTIONS} />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} placeholder="可选" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
