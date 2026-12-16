import React, { useEffect, useState } from 'react'
import { Card, Table, Button, Space, InputNumber, Select, Modal, Form, App, Popconfirm, Tag, Typography } from 'antd'
import { PlusOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons'
import { inspectionCycleConfigApi } from '../../api'
import { ActionIcon, ConfirmActionIcon } from '../special-equipment/ActionIcon'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

/**
 * 特种设备定检周期配置页
 * 按「特种设备类别」统一配置定检周期（年，保留1位小数），该类别下所有特种设备自动继承。
 */
export default function InspectionCycleConfigPage() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('inspection_cycle_config:create')
  const canUpdate = hasPermission('inspection_cycle_config:update')
  const canDelete = hasPermission('inspection_cycle_config:delete')
  const { message } = App.useApp()
  const { getOptions } = useFieldOptions()
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form] = Form.useForm()

  const categoryOptions = getOptions('special_equipment.category')

  const load = async () => {
    setLoading(true)
    try {
      const res = await inspectionCycleConfigApi.list()
      setList(Array.isArray(res.data) ? res.data : (res.data?.records || res.data?.list || []))
    } catch {
      message.error('加载定检周期配置失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openAdd = () => {
    setEditingId(null)
    form.resetFields()
    setModalOpen(true)
  }

  const openEdit = (record) => {
    setEditingId(record.id)
    form.setFieldsValue({ category: record.category, cycleYears: record.cycleYears })
    setModalOpen(true)
  }

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      await inspectionCycleConfigApi.save({ category: values.category, cycleYears: values.cycleYears })
      message.success('已保存')
      setModalOpen(false)
      load()
    } catch (e) {
      if (e?.errorFields) return
      message.error('保存失败：' + (e?.message || '未知错误'))
    }
  }

  const handleDelete = async (id) => {
    try {
      await inspectionCycleConfigApi.delete(id)
      message.success('已删除')
      load()
    } catch (e) {
      message.error('删除失败：' + (e?.message || '未知错误'))
    }
  }

  const columns = [
    {
      title: '特种设备类别',
      dataIndex: 'category',
      width: 200,
      render: v => v ? <Tag color="blue">{v}</Tag> : '-'
    },
    {
      title: '定检周期(年)',
      dataIndex: 'cycleYears',
      width: 140,
      render: v => v != null ? <Text strong>{String(v)}</Text> : '-'
    },
    {
      title: '继承说明',
      render: () => <Text type="secondary">该类别下所有特种设备自动继承此周期，无需逐台录入</Text>
    },
    {
      title: '操作',
      width: 88,
      render: (_, r) => (
        <Space size={2}>
          {canUpdate && <ActionIcon icon={<EditOutlined />} label="修改配置" onClick={() => openEdit(r)} />}
          {canDelete && (
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除配置"
              title="确认删除该配置？" onConfirm={() => handleDelete(r.id)} />
          )}
        </Space>
      )
    }
  ]

  return (
    <Card
      title="特种设备定检周期配置"
      extra={canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增配置</Button>}
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
        按「特种设备类别」统一维护定检周期（单位：年，保留1位小数）。特种设备台账选择类别后自动继承周期，并结合「上次定期检验日期」自动计算「下次定期检验日期」。
      </Text>
      <Table rowKey="id" columns={columns} dataSource={list} loading={loading} pagination={false} size="middle" />

      <Modal
        title={editingId ? '编辑定检周期' : '新增定检周期'}
        open={modalOpen}
        onOk={handleOk}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="category" label="特种设备类别" rules={[{ required: true, message: '请选择特种设备类别' }]}>
            <Select
              placeholder="请选择特种设备类别"
              options={categoryOptions}
              disabled={!!editingId}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item
            name="cycleYears"
            label="定检周期(年)"
            tooltip="保留1位小数，如 1.0 / 1.5 / 3.0"
            rules={[{ required: true, message: '请输入定检周期' }]}
          >
            <InputNumber min={0.1} max={99.9} step={0.1} precision={1} style={{ width: '100%' }} placeholder="如：1.0、1.5、3.0" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
