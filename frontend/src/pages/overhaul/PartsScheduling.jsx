import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal, Table, Button, DatePicker, InputNumber, Input, Select, TreeSelect, Radio, Tag, Space, App, Segmented, Empty, AutoComplete } from 'antd'
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { fieldOptionApi } from '../../api/index'
import { overhaulApi } from '../../api/overhaul'
import { sparePartApi } from '../../api/spareParts'
import { useAuth } from '../../contexts/AuthContext'

// 将设备树转为 TreeSelect treeData
const toTreeData = (nodes) => (nodes || []).map(n => ({
  value: n.id,
  title: `${n.code || ''} ${n.name}`,
  children: n.children?.length ? toTreeData(n.children) : undefined,
}))

// 在树中查找指定节点，返回其 children 数组（即该节点的子设备子树）
const getSubtreeByRootId = (nodes, rootId) => {
  for (const n of nodes || []) {
    if (n.id === rootId) return n.children || []
    if (n.children?.length) {
      const found = getSubtreeByRootId(n.children, rootId)
      if (found) return found
    }
  }
  return null
}

// 状态映射
const STATUS_MAP = {
  pending: { label: '未到货', color: 'default' },
  delivered: { label: '已到货', color: 'success' },
}

// 来源映射
const SOURCE_MAP = {
  equipment: { label: '设备清单', color: 'blue' },
  manual: { label: '手动输入', color: 'orange' },
}

export default function PartsScheduling({ open, onClose, itemId, onSaved, equipmentTreeRef, itemDeviceId = null }) {
  const { hasPermission } = useAuth()
  const canUpdate = hasPermission('overhaul:update')
  const canDelete = hasPermission('overhaul:delete')
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [saving, setSaving] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)

  // 添加备件子模态框状态
  const [addMode, setAddMode] = useState('equipment')
  const [selectedPart, setSelectedPart] = useState(null)
  const [manualName, setManualName] = useState('')
  const [sparePartId, setSparePartId] = useState(null)
  const [sparePartOptions, setSparePartOptions] = useState([])
  const [qty, setQty] = useState(1)
  const [unit, setUnit] = useState('')
  const [partType, setPartType] = useState('replace') // replace | repair
  const [scheduledDate, setScheduledDate] = useState(null)
  const [unitOptions, setUnitOptions] = useState([])

  // 从API加载备品备件数据
  useEffect(() => {
    if (open && itemId) {
      overhaulApi.getSpareParts(itemId)
        .then(res => {
          setData((res.data || []).map(p => ({
            ...p,
            scheduledDate: p.scheduledDate || null,
            actualDate: p.actualDate || null,
          })))
        })
        .catch(() => setData([]))
    }
  }, [open, itemId])

  // 加载单位选项（从字段库）
  useEffect(() => {
    if (open) {
      fieldOptionApi.getOptionsByField('equipment.quantity_unit')
        .then(res => {
          setUnitOptions((res.data || []).map(o => ({
            value: o.value || o.label,
            label: o.label,
          })))
        })
        .catch(() => { setUnitOptions([]) })
    }
  }, [open])

  // 重置添加子模态框
  const resetAddForm = () => {
    setAddMode('equipment')
    setSelectedPart(null)
    setManualName('')
    setSparePartId(null)
    setSparePartOptions([])
    setQty(1)
    setUnit('')
    setPartType('replace')
    setScheduledDate(null)
  }

  const openAddModal = () => {
    resetAddForm()
    setAddModalOpen(true)
  }

  // 在树中按 id 查找设备名称
  const findNameInTree = (nodes, id) => {
    for (const n of nodes || []) {
      if (n.id === id) return n.name
      if (n.children?.length) {
        const found = findNameInTree(n.children, id)
        if (found) return found
      }
    }
    return ''
  }

  // 添加备件
  const handleAddPart = () => {
    if (addMode === 'equipment' && !selectedPart) {
      message.warning('请选择设备')
      return
    }
    if (addMode === 'manual' && !manualName.trim()) {
      message.warning('请输入备件名称')
      return
    }
    if (!unit.trim()) {
      message.warning('请输入单位')
      return
    }

    let newItem = {
      qty: qty || 1,
      unit: unit,
      scheduledDate: scheduledDate ? scheduledDate.format('YYYY-MM-DD') : null,
      actualDate: null,
      status: 'pending', // 状态默认 'pending'（未到货）
      type: addMode === 'equipment' ? partType : null,
    }

    if (addMode === 'equipment') {
      newItem = {
        ...newItem,
        name: findNameInTree(equipmentTreeRef?.current, selectedPart) || '',
        equipmentId: selectedPart,
        modelId: null,
        source: 'equipment',
      }
    } else {
      newItem = {
        ...newItem,
        name: manualName.trim(),
        equipmentId: null,
        modelId: null,
        source: 'manual',
        sparePartId: sparePartId || null,
      }
    }

    setData(prev => [...prev, newItem])
    setAddModalOpen(false)
    message.success('备件已添加')
  }

  // 删除备件
  const handleDelete = (index) => {
    setData(prev => prev.filter((_, i) => i !== index))
  }

  // 更新行数据（行内编辑用）
  const updateRow = (rowIndex, field, value) => {
    setData(prev => {
      const next = [...prev]
      next[rowIndex] = { ...next[rowIndex], [field]: value }
      // 自动切换：实际到货时间与状态联动
      if (field === 'actualDate') {
        next[rowIndex].status = value ? 'delivered' : 'pending'
      }
      return next
    })
  }

  // 保存到API
  const handleSave = async () => {
    if (!itemId) {
      message.error('项目ID缺失，无法保存')
      return
    }
    setSaving(true)
    try {
      await overhaulApi.saveSpareParts(itemId, data)
      message.success('备品备件已保存')
      if (onSaved) onSaved()
      onClose()
    } catch {
      message.error('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    {
      title: '备件名称',
      dataIndex: 'name',
      width: 160,
      render: (v, record) => {
        if (record.source === 'equipment' && record.equipmentId) {
          return <a onClick={() => navigate(`/equipment/${record.equipmentId}`)} style={{ color: '#1677ff', cursor: 'pointer' }} onMouseEnter={e => e.target.style.textDecoration = 'underline'} onMouseLeave={e => e.target.style.textDecoration = 'none'}>{v || '-'}</a>
        }
        return v || '-'
      },
    },
    {
      title: '来源',
      dataIndex: 'source',
      width: 95,
      render: (v) => {
        const s = SOURCE_MAP[v] || { label: v || '-', color: 'default' }
        return <Tag color={s.color}>{s.label}</Tag>
      },
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 80,
      render: (v, _, rowIndex) => (
        <Segmented
          size="small"
          value={v || 'replace'}
          onChange={(val) => updateRow(rowIndex, 'type', val)}
          options={[
            { value: 'replace', label: '更换' },
            { value: 'repair', label: '检修' },
          ]}
        />
      ),
    },
    {
      title: '数量',
      dataIndex: 'qty',
      width: 70,
    },
    {
      title: '单位',
      dataIndex: 'unit',
      width: 65,
    },
    {
      title: '计划到货日期',
      dataIndex: 'scheduledDate',
      width: 130,
      render: (v) => v || '-',
    },
    {
      title: '实际到货日期',
      dataIndex: 'actualDate',
      width: 140,
      render: (v, _, rowIndex) => (
        <DatePicker
          size="small"
          value={v ? dayjs(v) : null}
          onChange={(d) => updateRow(rowIndex, 'actualDate', d ? d.format('YYYY-MM-DD') : null)}
          style={{ width: 125 }}
          allowClear
          placeholder="选择日期"
        />
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v, _, rowIndex) => (
        <Select
          size="small"
          value={v}
          onChange={(val) => updateRow(rowIndex, 'status', val)}
          style={{ width: 85 }}
          options={Object.entries(STATUS_MAP).map(([k, s]) => ({ value: k, label: s.label }))}
        />
      ),
    },
    ...(canDelete ? [{
      title: '操作',
      width: 55,
      render: (_, __, rowIndex) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => handleDelete(rowIndex)}
        />
      ),
    }] : []),
  ]

  return (
    <>
      <Modal
        title="备品备件"
        open={open}
        onCancel={onClose}
        onOk={handleSave}
        okText="保存"
        cancelText="取消"
        width={1100}
        destroyOnHidden
        confirmLoading={saving}
        footer={canUpdate ? undefined : <Button onClick={onClose}>关闭</Button>}
      >
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 500 }}>备品备件清单（{data.length} 项）</span>
          {canUpdate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openAddModal}>
              添加备件
            </Button>
          )}
        </div>

        <Table
          rowKey={(record) => record.id || record.sparePartName || record.name}
          dataSource={data}
          columns={columns}
          pagination={false}
          size="small"
          scroll={{ y: 360 }}
          locale={{ emptyText: '暂无备品备件，请点击"添加备件"按钮' }}
        />
      </Modal>

      {/* 添加备件子模态框 */}
      <Modal
        title="添加备件"
        open={addModalOpen}
        onCancel={() => setAddModalOpen(false)}
        onOk={handleAddPart}
        okText="确认添加"
        cancelText="取消"
        width={520}
        destroyOnHidden
      >
        <div style={{ marginBottom: 16 }}>
          <Radio.Group
            value={addMode}
            onChange={(e) => setAddMode(e.target.value)}
            optionType="button"
            buttonStyle="solid"
          >
            <Radio.Button value="equipment">从设备清单选择</Radio.Button>
            <Radio.Button value="manual">手动输入</Radio.Button>
          </Radio.Group>
        </div>

        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          {addMode === 'equipment' && (
            <>
              <div>
                <div style={{ marginBottom: 4, fontSize: 13, color: '#666' }}>选择设备</div>
                {itemDeviceId && (
                  <div style={{ marginBottom: 8, fontSize: 12, color: '#1677ff' }}>
                    🔒 仅显示当前检修项目关联设备的子设备
                  </div>
                )}
                {(() => {
                  const fullTree = equipmentTreeRef?.current || []
                  const subDeviceTree = itemDeviceId
                    ? (getSubtreeByRootId(fullTree, itemDeviceId) || [])
                    : null

                  // 当 itemDeviceId 指定但无子设备时，提示用户
                  if (itemDeviceId && (!subDeviceTree || subDeviceTree.length === 0)) {
                    return (
                      <Empty
                        description={'该设备没有子设备，请使用"手动输入"方式添加备件'}
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    )
                  }

                  return (
                    <TreeSelect
                      placeholder={itemDeviceId ? '从该设备的子设备中选择' : '请从设备清单中选择备件'}
                      value={selectedPart}
                      onChange={setSelectedPart}
                      treeData={toTreeData(itemDeviceId ? subDeviceTree : fullTree)}
                      showSearch
                      treeNodeFilterProp="title"
                      filterTreeNode={(input, node) =>
                        (node?.title || '').toLowerCase().includes(input.toLowerCase())
                      }
                      style={{ width: '100%' }}
                      dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}
                      allowClear
                    />
                  )
                })()}
              </div>
              <div>
                <div style={{ marginBottom: 4, fontSize: 13, color: '#666' }}>配件类型</div>
                <Segmented
                  value={partType}
                  onChange={setPartType}
                  options={[
                    { value: 'replace', label: '更换件' },
                    { value: 'repair', label: '检修件' },
                  ]}
                />
              </div>
            </>
          )}

          {addMode === 'manual' && (
            <div>
              <div style={{ marginBottom: 4, fontSize: 13, color: '#666' }}>备件名称（可从目录搜索选择）</div>
              <AutoComplete
                placeholder="输入关键词搜索备件目录，或直接输入名称"
                value={manualName}
                onChange={setManualName}
                onSearch={(kw) => {
                  if (!kw || kw.length < 1) { setSparePartOptions([]); return }
                  sparePartApi.search(kw, 10).then(res => {
                    const list = res.data || []
                    setSparePartOptions(list.map(p => ({
                      value: p.name,
                      label: `${p.code} ${p.name} ${p.spec || ''} ${p.model || ''}`,
                      sparePartId: p.id,
                      spareUnit: p.unit,
                    })))
                  }).catch(() => setSparePartOptions([]))
                }}
                onSelect={(value, option) => {
                  setManualName(value)
                  setSparePartId(option.sparePartId)
                  if (option.spareUnit && !unit) setUnit(option.spareUnit)
                }}
                options={sparePartOptions}
                style={{ width: '100%' }}
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ marginBottom: 4, fontSize: 13, color: '#666' }}>数量</div>
              <InputNumber
                min={1}
                value={qty}
                onChange={setQty}
                style={{ width: '100%' }}
                placeholder="数量"
              />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ marginBottom: 4, fontSize: 13, color: '#666' }}>单位</div>
              <Select
                placeholder="选择单位"
                value={unit || undefined}
                onChange={setUnit}
                options={unitOptions}
                showSearch
                allowClear
                style={{ width: '100%' }}
                filterOption={(input, option) =>
                  (option?.label || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </div>
          </div>

          <div>
            <div style={{ marginBottom: 4, fontSize: 13, color: '#666' }}>计划到货日期</div>
            <DatePicker
              value={scheduledDate}
              onChange={setScheduledDate}
              style={{ width: '100%' }}
              placeholder="选择计划到货日期"
            />
          </div>
        </Space>
      </Modal>
    </>
  )
}
