import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Select, DatePicker, Row, Col,
  Modal, Popconfirm, message, Tooltip, Statistic
} from 'antd'
import {
  PlusOutlined, SearchOutlined, ThunderboltOutlined,
  DeleteOutlined, EditOutlined, ReloadOutlined,
  ClockCircleOutlined, CheckCircleOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { emergencyRepairApi } from '../../api/emergencyRepair'
import { equipmentApi } from '../../api/index'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import EmergencyRepairForm from './EmergencyRepairForm'
import dayjs from 'dayjs'
import { useAuth } from '../../contexts/AuthContext'

const STATUS_LABELS = { pending: '待处理', in_progress: '处理中', completed: '已完成' }
const STATUS_COLORS = { pending: 'red', in_progress: 'processing', completed: 'green' }

export default function EmergencyRepairList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('emergency_repair:create')
  const canUpdate = hasPermission('emergency_repair:update')
  const canDelete = hasPermission('emergency_repair:delete')
  const navigate = useNavigate()
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [total, setTotal] = useState(0)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20 })
  const [filters, setFilters] = useState({ keyword: '', status: undefined, workshop: undefined, dateRange: null })
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [stats, setStats] = useState(null)
  const [messageApi, contextHolder] = message.useMessage()
  const [submitting, setSubmitting] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const formRef = useRef()

  // 车间选项
  const workshopOptions = getOptions('maintenance.workshop') || []

  // 加载列表
  const loadData = useCallback(async (page = 1, pageSize = 20) => {
    setLoading(true)
    try {
      const params = { page, pageSize }
      if (filters.keyword) params.keyword = filters.keyword
      if (filters.status) params.status = filters.status
      if (filters.workshop) params.workshop = filters.workshop
      if (filters.dateRange && filters.dateRange.length === 2) {
        params.startDate = filters.dateRange[0].format('YYYY-MM-DD')
        params.endDate = filters.dateRange[1].format('YYYY-MM-DD')
      }
      const res = await emergencyRepairApi.listRecords(params)
      setData(res.data || [])
      setTotal(res.total || 0)
    } catch {
      setData([])
    }
    setLoading(false)
  }, [filters])

  // 加载统计
  const loadStats = useCallback(async () => {
    try {
      const res = await emergencyRepairApi.getStats({})
      setStats(res.data)
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { loadData(pagination.page, pagination.pageSize) }, [loadData])
  useEffect(() => { loadStats() }, [loadStats])

  const handleSearch = () => {
    setPagination(prev => ({ ...prev, page: 1 }))
    loadData(1, pagination.pageSize)
  }

  const handleTableChange = (pag) => {
    setPagination({ page: pag.current, pageSize: pag.pageSize })
    loadData(pag.current, pag.pageSize)
  }

  // 打开新建弹窗
  const handleCreate = () => {
    setEditingId(null)
    setModalOpen(true)
  }

  // 打开编辑弹窗
  const handleEdit = (record) => {
    setEditingId(record.id)
    setModalOpen(true)
  }

  // 提交表单
  const handleSubmit = async (values) => {
    try {
      setSubmitting(true)
      if (editingId) {
        await emergencyRepairApi.updateRecord(editingId, values)
        messageApi.success('更新成功')
      } else {
        await emergencyRepairApi.createRecord(values)
        messageApi.success('创建成功')
      }
      setModalOpen(false)
      loadData(pagination.page, pagination.pageSize)
      loadStats()
    } catch (e) {
      messageApi.error(e?.message || '操作失败')
    } finally {
      setSubmitting(false)
    }
  }

  // 删除
  const handleDelete = async (id) => {
    try {
      await emergencyRepairApi.deleteRecord(id)
      messageApi.success('删除成功')
      loadData(pagination.page, pagination.pageSize)
      loadStats()
    } catch { messageApi.error('删除失败') }
  }

  // 格式化时间
  const fmtTime = (t) => t ? dayjs(t).format('YYYY-MM-DD HH:mm') : '—'

  const columns = [
    {
      title: '抢修编号',
      dataIndex: 'recordNo',
      width: 170,
      render: (text) => <Tag color="orange" style={{ fontFamily: 'monospace' }}>{text}</Tag>
    },
    {
      title: '关联设备',
      width: 160,
      ellipsis: true,
      render: (_, r) => {
        if (r.equipmentName) {
          return (
            <Button type="link" size="small" style={{ padding: 0 }}
              onClick={() => navigate(`/equipment/${r.equipmentId}`)}>
              {r.equipmentName}
            </Button>
          )
        }
        return '—'
      }
    },
    {
      title: '子设备',
      width: 200,
      ellipsis: true,
      render: (_, r) => {
        const list = r.subEquipmentList || []
        if (list.length === 0) return '—'
        return (
          <Tooltip title={list.map(s => s.equipmentName).join('、')}>
            <span>{list.map(s => s.equipmentName).join('、')}</span>
          </Tooltip>
        )
      }
    },
    {
      title: '故障描述',
      dataIndex: 'faultDescription',
      ellipsis: true,
      render: (v) => <span title={v}>{v?.length > 30 ? v.substring(0, 30) + '...' : v}</span>
    },
    {
      title: '抢修时间',
      width: 160,
      render: (_, r) => `${fmtTime(r.repairStartTime)}${r.repairEndTime ? ' ~ ' + dayjs(r.repairEndTime).format('HH:mm') : ''}`
    },
    {
      title: '配件',
      dataIndex: 'partCount',
      width: 60,
      render: (v) => v > 0 ? <Tag>{v}</Tag> : '—'
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v) => <Tag color={STATUS_COLORS[v] || 'default'}>{STATUS_LABELS[v] || v}</Tag>
    },
    {
      title: '检修方式',
      dataIndex: 'repairMethod',
      width: 90,
      render: (v) => v === 'outside' ? <Tag color="volcano">外协检修</Tag> : <Tag>自行检修</Tag>
    },
    {
      title: '操作',
      width: 130,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          {canUpdate && <Button type="link" size="small" onClick={() => handleEdit(record)}>编辑</Button>}
          {canDelete && (
            <Popconfirm title="确定删除该记录？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" danger size="small">删除</Button>
            </Popconfirm>
          )}
          {!canUpdate && !canDelete && <span style={{ color: '#bbb' }}>—</span>}
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      {/* 统计卡片 */}
      {stats && (
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <Card size="small">
              <Statistic title="总抢修次数" value={stats.totalCount || 0} prefix={<ThunderboltOutlined />} />
            </Card>
          </Col>
          <Col span={6}>
            <Card size="small">
              <Statistic title="已完成" value={stats.byStatus?.completed || 0}
                valueStyle={{ color: '#52c41a' }} prefix={<CheckCircleOutlined />} />
            </Card>
          </Col>
          <Col span={6}>
            <Card size="small">
              <Statistic title="待处理" value={stats.byStatus?.pending || 0}
                valueStyle={{ color: '#cf1322' }} prefix={<ClockCircleOutlined />} />
            </Card>
          </Col>
          <Col span={6}>
            <Card size="small">
              <Statistic title="平均抢修时长(h)" value={stats.avgRepairDuration || 0}
                precision={1} prefix={<ClockCircleOutlined />} />
            </Card>
          </Col>
        </Row>
      )}

      {/* 筛选 + 列表 */}
      <Card style={{ borderRadius: 8 }}>
        <Row gutter={12} style={{ marginBottom: 16 }} align="middle">
          <Col flex="auto">
            <Space wrap>
              <Input.Search
                placeholder="搜索编号/故障描述"
                allowClear
                style={{ width: 240 }}
                value={filters.keyword}
                onChange={(e) => setFilters(f => ({ ...f, keyword: e.target.value }))}
                onSearch={handleSearch}
              />
              <Select
                placeholder="状态"
                allowClear
                style={{ width: 120 }}
                value={filters.status}
                onChange={(v) => setFilters(f => ({ ...f, status: v }))}
                options={[
                  { label: '待处理', value: 'pending' },
                  { label: '处理中', value: 'in_progress' },
                  { label: '已完成', value: 'completed' }
                ]}
              />
              <Select
                placeholder="车间"
                allowClear
                style={{ width: 140 }}
                value={filters.workshop}
                onChange={(v) => setFilters(f => ({ ...f, workshop: v }))}
                options={workshopOptions}
              />
              <DatePicker.RangePicker
                value={filters.dateRange}
                onChange={(v) => setFilters(f => ({ ...f, dateRange: v }))}
                style={{ width: 240 }}
              />
            </Space>
          </Col>
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={() => {
                setFilters({ keyword: '', status: undefined, workshop: undefined, dateRange: null })
                setPagination({ page: 1, pageSize: 20 })
                setTimeout(() => loadData(1, 20), 0)
              }}>重置</Button>
              {canCreate && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>新建抢修记录</Button>
              )}
            </Space>
          </Col>
        </Row>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 1200 }}
          size="middle"
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
          }}
          onChange={handleTableChange}
          pagination={{
            current: pagination.page,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条抢修记录`
          }}
          locale={{ emptyText: '暂无抢修记录，点击右上角"新建抢修记录"开始录入' }}
        />
      </Card>

      {/* 居中弹窗表单 */}
      <Modal
        title={editingId ? '编辑抢修记录' : '新建抢修记录'}
        open={modalOpen}
        width={800}
        centered
        destroyOnHidden
        confirmLoading={submitting}
        onOk={() => formRef.current?.submit()}
        onCancel={() => setModalOpen(false)}
        okText={editingId ? '保存修改' : '创建记录'}
        cancelText="取消"
        wrapClassName="emergency-repair-modal"
      >
        <EmergencyRepairForm
          ref={formRef}
          recordId={editingId}
          onSubmit={handleSubmit}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
      {contextHolder}
    </div>
  )
}
