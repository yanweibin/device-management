import React, { useEffect, useState, useCallback } from 'react'
import {
  Table, Button, Space, Input, Select, message, Modal, Form, Typography, Popconfirm
} from 'antd'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined
} from '@ant-design/icons'
import { sparePartApi } from '../../api/spareParts'
import { useAuth } from '../../contexts/AuthContext'

const { Title } = Typography

export default function SparePartsPage() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('spare_parts:create')
  const canUpdate = hasPermission('spare_parts:update')
  const canDelete = hasPermission('spare_parts:delete')
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState(undefined)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form] = Form.useForm()

  const fetchData = useCallback(() => {
    setLoading(true)
    sparePartApi.list({ page, pageSize, keyword, category })
      .then(res => {
        setData(res.data?.records || [])
        setTotal(res.data?.total || 0)
      })
      .catch(err => message.error('加载失败: ' + (err.message || '未知错误')))
      .finally(() => setLoading(false))
  }, [page, pageSize, keyword, category])

  useEffect(() => { fetchData() }, [fetchData])

  const handleAdd = () => {
    setEditingId(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (record) => {
    setEditingId(record.id)
    form.setFieldsValue(record)
    setModalOpen(true)
  }

  const handleDelete = (id) => {
    sparePartApi.delete(id)
      .then(() => { message.success('已删除'); fetchData() })
      .catch(err => message.error('删除失败: ' + (err.message || '未知错误')))
  }

  const handleSubmit = () => {
    form.validateFields().then(values => {
      const apiCall = editingId
        ? sparePartApi.update(editingId, values)
        : sparePartApi.create(values)
      apiCall
        .then(() => { message.success(editingId ? '已更新' : '已创建'); setModalOpen(false); fetchData() })
        .catch(err => message.error('保存失败: ' + (err.message || '未知错误')))
    })
  }

  const columns = [
    { title: '备件编码', dataIndex: 'code', width: 150 },
    { title: '备件名称', dataIndex: 'name', width: 180, ellipsis: true },
    { title: '分类', dataIndex: 'category', width: 100 },
    { title: '规格型号', dataIndex: 'spec', width: 160, ellipsis: true },
    { title: '型号', dataIndex: 'model', width: 120, ellipsis: true },
    { title: '单位', dataIndex: 'unit', width: 60 },
    { title: '适用设备', dataIndex: 'applicableEquipment', width: 140, ellipsis: true },
    { title: '图号', dataIndex: 'drawingNo', width: 100 },
    {
      title: '操作', width: 140, fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          {canUpdate && (
            <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>编辑</Button>
          )}
          {canDelete && (
            <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          )}
          {!canUpdate && !canDelete && <span style={{ color: '#bbb' }}>—</span>}
        </Space>
      )
    }
  ]

  return (
    <div style={{ padding: '16px 24px' }}>
      <Title level={4} style={{ marginBottom: 16 }}>备件目录</Title>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Space wrap>
          <Input.Search
            placeholder="搜索编码/名称/规格/型号"
            allowClear
            style={{ width: 280 }}
            onSearch={v => { setKeyword(v); setPage(1) }}
            enterButton={<><SearchOutlined /> 搜索</>}
          />
          <Select
            placeholder="分类筛选"
            allowClear
            style={{ width: 140 }}
            value={category}
            onChange={v => { setCategory(v); setPage(1) }}
            options={[
              { label: '机械备件', value: '机械备件' },
              { label: '电气备件', value: '电气备件' },
              { label: '液压备件', value: '液压备件' },
              { label: '气动备件', value: '气动备件' },
              { label: '密封件', value: '密封件' },
              { label: '轴承', value: '轴承' },
              { label: '紧固件', value: '紧固件' },
              { label: '传动件', value: '传动件' },
              { label: '管道管件', value: '管道管件' },
              { label: '仪表仪器', value: '仪表仪器' },
              { label: '其他', value: '其他' },
            ]}
          />
        </Space>
        {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新增备件</Button>}
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        scroll={{ x: 1100 }}
        pagination={{
          current: page, pageSize, total,
          showSizeChanger: true, showTotal: t => `共 ${t} 条`,
          onChange: (p, ps) => { setPage(p); setPageSize(ps) }
        }}
      />

      <Modal
        title={editingId ? '编辑备件' : '新增备件'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmit}
        width={560}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="备件名称" rules={[{ required: true, message: '请输入备件名称' }]}>
            <Input placeholder="如：深沟球轴承" />
          </Form.Item>
          <Form.Item name="category" label="分类">
            <Select placeholder="选择分类" allowClear options={[
              { label: '机械备件', value: '机械备件' }, { label: '电气备件', value: '电气备件' },
              { label: '液压备件', value: '液压备件' }, { label: '气动备件', value: '气动备件' },
              { label: '密封件', value: '密封件' }, { label: '轴承', value: '轴承' },
              { label: '紧固件', value: '紧固件' }, { label: '传动件', value: '传动件' },
              { label: '管道管件', value: '管道管件' }, { label: '仪表仪器', value: '仪表仪器' },
              { label: '其他', value: '其他' },
            ]} />
          </Form.Item>
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="spec" label="规格型号" style={{ width: 240 }}>
              <Input placeholder="如：6205-2RS" />
            </Form.Item>
            <Form.Item name="model" label="型号" style={{ width: 240 }}>
              <Input placeholder="如：SKF 6205" />
            </Form.Item>
          </Space>
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="unit" label="单位" style={{ width: 120 }}>
              <Input placeholder="个/台/套" />
            </Form.Item>
            <Form.Item name="drawingNo" label="图号" style={{ width: 160 }}>
              <Input placeholder="图纸编号" />
            </Form.Item>
            <Form.Item name="material" label="材质" style={{ width: 200 }}>
              <Input placeholder="如：GCr15" />
            </Form.Item>
          </Space>
          <Form.Item name="applicableEquipment" label="适用设备类型">
            <Input placeholder="如：提升机、风机" />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} placeholder="补充说明" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
