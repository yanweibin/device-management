import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { Table, Button, Space, Card, Input, InputNumber, Modal, Popconfirm, message, Tag, AutoComplete } from 'antd'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { inspectionApi, INSPECTION_ITEM_TYPE } from '../../api/inspection'
import { useAuth } from '../../contexts/AuthContext'

export default function StandardConfig({ checkItemType = INSPECTION_ITEM_TYPE }) {
  const { hasPermission } = useAuth()
  const canConfig = hasPermission('inspection:config')
  const [messageApi, contextHolder] = message.useMessage()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [expandedKeys, setExpandedKeys] = useState([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({ equipmentName: '', part: '', material: '', standardValue: undefined, qualifiedThreshold: 30, remark: '' })
  const [submitting, setSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await inspectionApi.listStandards(checkItemType)
      setData(res.data || [])
    } catch { setData([]) }
    setLoading(false)
  }, [checkItemType])

  useEffect(() => { loadData() }, [loadData])

  // 树形分组：风机名称（一级分组）→ 部位（二级，即标准值记录本身）
  const treeData = useMemo(() => {
    const map = {}
    data.forEach(s => {
      ;(map[s.equipmentName] = map[s.equipmentName] || []).push(s)
    })
    return Object.entries(map).map(([name, items]) => ({
      id: `grp:${name}`,
      equipmentName: name,
      isGroup: true,
      children: items.map(it => ({ ...it, isGroup: false }))
    }))
  }, [data])

  // 数据加载后默认展开所有风机分组
  useEffect(() => {
    setExpandedKeys(treeData.map(t => t.id))
  }, [treeData])

  // 现有风机名 / 部位名，供录入时自动提示
  const equipmentOptions = useMemo(() =>
    [...new Set(data.map(s => s.equipmentName))].map(n => ({ value: n })), [data])
  const partOptions = useMemo(() => {
    const base = ['叶片', '蜗壳', '衬板', '耐磨复合衬板', '中盘', '左板', '右板']
    return [...new Set([...base, ...data.map(s => s.part)])].map(n => ({ value: n }))
  }, [data])

  const openCreate = () => {
    setEditingId(null)
    setForm({ equipmentName: '', part: '', material: '', standardValue: undefined, qualifiedThreshold: 30, remark: '' })
    setModalOpen(true)
  }

  const openEdit = (record) => {
    setEditingId(record.id)
    setForm({
      equipmentName: record.equipmentName,
      part: record.part,
      material: record.material || '',
      standardValue: record.standardValue,
      qualifiedThreshold: record.qualifiedThreshold ?? 30,
      remark: record.remark || ''
    })
    setModalOpen(true)
  }

  const handleSave = async () => {
    if (!form.equipmentName || !form.part) {
      messageApi.warning('请填写风机名称和部位')
      return
    }
    const payload = { ...form, checkItemType }
    setSubmitting(true)
    try {
      if (editingId) {
        await inspectionApi.updateStandard(editingId, payload)
        messageApi.success('更新成功')
      } else {
        await inspectionApi.createStandard(payload)
        messageApi.success('新增成功')
      }
      setModalOpen(false)
      loadData()
    } catch (e) {
      messageApi.error(e?.message || '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await inspectionApi.deleteStandard(id)
      messageApi.success('删除成功')
      loadData()
    } catch { messageApi.error('删除失败') }
  }

  const columns = [
    {
      title: '风机名称 / 部位', dataIndex: 'equipmentName', width: 230,
      render: (v, record) => record.isGroup
        ? (
          <span style={{ fontWeight: 600 }}>
            {v}
            <Tag color="blue" style={{ marginLeft: 8 }}>{record.children?.length || 0} 个部位</Tag>
          </span>
        )
        : <span style={{ paddingLeft: 4 }}>{record.part}</span>
    },
    { title: '材质', dataIndex: 'material', ellipsis: true, render: (v, r) => r.isGroup ? '' : (v || '—') },
    { title: '标准值(mm)', dataIndex: 'standardValue', width: 110, align: 'right', render: (v, r) => r.isGroup ? '' : (v ?? '—') },
    {
      title: '不合格阈值(%)', dataIndex: 'qualifiedThreshold', width: 120, align: 'right',
      render: (v, r) => r.isGroup ? '' : `${v ?? 30}%`
    },
    { title: '备注', dataIndex: 'remark', ellipsis: true, render: (v, r) => r.isGroup ? '' : (v || '—') },
    {
      title: '操作', width: 120,
      render: (_, record) => record.isGroup ? null : (
        <Space size="small">
          {canConfig && <Button type="link" size="small" onClick={() => openEdit(record)}>编辑</Button>}
          {canConfig && (
            <Popconfirm title="确定删除该标准值？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" danger size="small">删除</Button>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <Card
        title="五大风机测厚 · 标准值配置"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
            {canConfig && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增标准值</Button>}
          </Space>
        }
        style={{ borderRadius: 8 }}
      >
        <p style={{ color: '#888', marginBottom: 16 }}>
          标准值按<b>风机名称（一级分组）→ 部位（二级分组）</b>展示；用于录入时自动带出。「不合格阈值」表示磨损量超过标准值 × 该百分比时判定不合格。
        </p>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={treeData}
          loading={loading}
          scroll={{ x: 900 }}
          pagination={false}
          expandable={{
            expandedRowKeys: expandedKeys,
            onExpandedRowsChange: setExpandedKeys,
            rowExpandable: record => record.isGroup
          }}
        />
      </Card>

      <Modal
        title={editingId ? '编辑标准值' : '新增标准值'}
        open={modalOpen}
        centered
        confirmLoading={submitting}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
      >
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>风机名称 <span style={{ color: 'red' }}>*</span></div>
        <AutoComplete
          options={equipmentOptions}
          value={form.equipmentName}
          onChange={v => setForm(f => ({ ...f, equipmentName: v }))}
          placeholder="如 高温风机（可输入新风机名）"
          style={{ width: '100%', marginBottom: 12 }}
        />
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>部位 <span style={{ color: 'red' }}>*</span></div>
        <AutoComplete
          options={partOptions}
          value={form.part}
          onChange={v => setForm(f => ({ ...f, part: v }))}
          placeholder="如 叶片 / 蜗壳 / 衬板 / 中盘"
          style={{ width: '100%', marginBottom: 12 }}
        />
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>材质</div>
        <Input placeholder="如 STRENX7700E / 耐磨板 / Q345" value={form.material} onChange={e => setForm(f => ({ ...f, material: e.target.value }))} style={{ marginBottom: 12 }} />
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>标准值(mm)</div>
        <InputNumber style={{ width: '100%', marginBottom: 12 }} min={0} value={form.standardValue} onChange={v => setForm(f => ({ ...f, standardValue: v }))} />
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>不合格阈值(%)</div>
        <InputNumber style={{ width: '100%', marginBottom: 12 }} min={0} max={100} value={form.qualifiedThreshold} onChange={v => setForm(f => ({ ...f, qualifiedThreshold: v }))} />
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>备注</div>
        <Input placeholder="备注" value={form.remark} onChange={e => setForm(f => ({ ...f, remark: e.target.value }))} />
      </Modal>
      {contextHolder}
    </div>
  )
}
