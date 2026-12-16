import React, { useEffect, useState, useMemo } from 'react'
import { 
  Card, Table, Button, Space, Tag, Modal, Form, Input, 
  InputNumber, Switch, message, Tooltip, Row, Col, Typography, TreeSelect
} from 'antd'
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  ExclamationCircleOutlined, CaretRightOutlined, CaretDownOutlined,
  ExpandOutlined, CompressOutlined
} from '@ant-design/icons'
import { fieldOptionApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'

// 层级颜色配置（循环使用）
const LEVEL_COLORS = ['#1890ff', '#52c41a', '#faad16', '#f5222d', '#722ed1', '#13c2c2']

// 控制类型映射
const CONTROL_TYPE_MAP = {
  select: { label: '下拉', color: 'blue' },
  radio: { label: '单选', color: 'green' },
  checkbox: { label: '多选', color: 'orange' },
  cascader: { label: '级联', color: 'purple' },
  input: { label: '输入', color: 'default' },
  text: { label: '文本', color: 'default' }
}

// 构建选项完整路径（面包屑）
const buildOptionPath = (record, allOptions) => {
  const parts = []
  let current = record
  const visited = new Set()
  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    parts.unshift(current.label)
    if (current.parentId) {
      current = allOptions.find(o => o.id === current.parentId)
    } else {
      break
    }
  }
  return parts.join(' / ')
}

// 获取某个节点的所有后代ID（用于防止循环引用）
const getDescendantIds = (options, parentId) => {
  const ids = new Set()
  const childrenMap = {}
  for (const o of options) {
    if (o.parentId) {
      if (!childrenMap[o.parentId]) childrenMap[o.parentId] = []
      childrenMap[o.parentId].push(o.id)
    }
  }
  const collect = (id) => {
    const children = childrenMap[id] || []
    for (const childId of children) {
      ids.add(childId)
      collect(childId)
    }
  }
  collect(parentId)
  return ids
}

// 从扁平选项列表构建 TreeSelect treeData
const buildTreeDataForSelect = (options, excludeIds = new Set()) => {
  const nodeMap = {}
  const roots = []

  for (const o of options) {
    if (excludeIds.has(o.id)) continue
    nodeMap[o.id] = {
      value: o.id,
      title: o.label,
      key: String(o.id),
      children: []
    }
  }

  for (const o of options) {
    if (excludeIds.has(o.id)) continue
    const node = nodeMap[o.id]
    if (o.parentId && nodeMap[o.parentId]) {
      nodeMap[o.parentId].children.push(node)
    } else if (o.parentId == null) {
      roots.push(node)
    }
    // 如果 parentId 对应的节点被排除了，这个节点成为新的根
    else if (o.parentId && excludeIds.has(o.parentId)) {
      roots.push(node)
    }
  }

  // 清理空的 children 数组
  const cleanTree = (nodes) => {
    for (const node of nodes) {
      if (node.children && node.children.length === 0) {
        delete node.children
      } else if (node.children) {
        cleanTree(node.children)
      }
    }
  }
  cleanTree(roots)
  return roots
}

// 按层级排序（深度优先前序遍历），使列表展示遵循父子顺序
const sortHierarchically = (options) => {
  const childrenMap = {}
  const roots = []
  for (const o of options) {
    if (o.parentId) {
      if (!childrenMap[o.parentId]) childrenMap[o.parentId] = []
      childrenMap[o.parentId].push(o)
    } else {
      roots.push(o)
    }
  }
  // 每一层按 sortOrder 排序
  roots.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
  for (const key of Object.keys(childrenMap)) {
    childrenMap[key].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
  }

  const result = []
  const traverse = (node, depth) => {
    result.push({ ...node, _depth: depth })
    const children = childrenMap[node.id] || []
    for (let i = 0; i < children.length; i++) {
      traverse(children[i], depth + 1)
    }
  }
  for (const root of roots) {
    traverse(root, 0)
  }
  return result
}

// 计算树连接线字符
const getTreeConnector = (record, allOptions, allSortedOptions) => {
  if (!allSortedOptions || allSortedOptions.length === 0) return ''
  const sorted = allSortedOptions
  const idx = sorted.findIndex(o => o.id === record.id)
  if (idx < 0) return ''

  // 检查当前行之后是否还有同级的兄弟节点（用于决定用 ├ 还是 └）
  const currentDepth = record._depth ?? record.depth ?? 0
  let hasNextSibling = false
  for (let i = idx + 1; i < sorted.length; i++) {
    const d = sorted[i]._depth ?? sorted[i].depth ?? 0
    if (d < currentDepth) break
    if (d === currentDepth) { hasNextSibling = true; break }
  }

  const connector = hasNextSibling ? '├─ ' : '└─ '
  return connector
}

/**
 * 字段管理页面
 * 管理系统中所有下拉选择字段的选项值
 */
export default function FieldManagement() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('field_management:create')
  const canUpdate = hasPermission('field_management:update')
  const canDelete = hasPermission('field_management:delete')
  const { refresh } = useFieldOptions()
  const [modules, setModules] = useState([])
  const [fields, setFields] = useState([])
  const [options, setOptions] = useState([])
  const [activeModule, setActiveModule] = useState(null)
  const [activeField, setActiveField] = useState(null)
  const [loading, setLoading] = useState(false)
  
  // 弹窗状态
  const [optionModalOpen, setOptionModalOpen] = useState(false)
  const [editingOption, setEditingOption] = useState(null)
  const [optionForm] = Form.useForm()
  
  // 删除确认
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deletingOption, setDeletingOption] = useState(null)
  const [deleteRefCount, setDeleteRefCount] = useState(0)

  // 折叠/展开状态（存储已折叠的节点ID集合）
  const [collapsedIds, setCollapsedIds] = useState(new Set())

  // 切换字段时重置折叠状态
  useEffect(() => {
    setCollapsedIds(new Set())
  }, [activeField])

  // 加载模块列表
  useEffect(() => {
    loadModules()
  }, [])

  // 加载字段列表
  useEffect(() => {
    if (activeModule) {
      loadFields(activeModule)
    }
  }, [activeModule])

  // 加载选项列表
  useEffect(() => {
    if (activeField) {
      loadOptions(activeField)
    }
  }, [activeField])

  const loadModules = async () => {
    try {
      const res = await fieldOptionApi.getModules()
      setModules(res.data || [])
      if (res.data && res.data.length > 0) {
        setActiveModule(res.data[0].code)
      }
    } catch {
      message.error('加载模块列表失败')
    }
  }

  const loadFields = async (moduleCode) => {
    try {
      const res = await fieldOptionApi.getFieldsByModule(moduleCode)
      setFields(res.data || [])
      if (res.data && res.data.length > 0) {
        setActiveField(res.data[0].code)
      } else {
        setActiveField(null)
        setOptions([])
      }
    } catch {
      message.error('加载字段列表失败')
    }
  }

  const loadOptions = async (fieldCode) => {
    setLoading(true)
    try {
      const res = await fieldOptionApi.getOptionsWithRefCount(fieldCode)
      setOptions(res.data || [])
    } catch {
      message.error('加载选项列表失败')
    } finally {
      setLoading(false)
    }
  }

  // 打开新增选项弹窗
  const openAddModal = () => {
    setEditingOption(null)
    optionForm.resetFields()
    optionForm.setFieldsValue({
      isEnabled: true,
      sortOrder: options.length + 1
    })
    setOptionModalOpen(true)
  }

  // 打开编辑选项弹窗
  const openEditModal = (record) => {
    setEditingOption(record)
    optionForm.setFieldsValue({
      label: record.label,
      value: record.value,
      sortOrder: record.sortOrder,
      isEnabled: record.isEnabled,
      remark: record.remark,
      parentId: record.parentId || undefined,
      depth: record.depth || 0
    })
    setOptionModalOpen(true)
  }

  // 保存选项
  const handleSaveOption = async () => {
    try {
      const values = await optionForm.validateFields()

      // 自动计算层级深度
      if (values.parentId) {
        const parent = options.find(o => o.id === values.parentId)
        values.depth = (parent?.depth || 0) + 1
      } else {
        values.depth = 0
      }

      if (editingOption) {
        // 编辑
        await fieldOptionApi.updateOption(editingOption.id, {
          ...editingOption,
          ...values
        })
        message.success('更新成功')
      } else {
        // 新增
        await fieldOptionApi.addOption(activeField, values)
        message.success('添加成功')
      }

      setOptionModalOpen(false)
      loadOptions(activeField)
      refresh()
    } catch (err) {
      if (err.message) {
        message.error(err.message)
      }
    }
  }

  // 删除选项
  const handleDeleteOption = async (record, force = false) => {
    try {
      const res = await fieldOptionApi.deleteOption(record.id, force)
      
      if (!res.data.canDelete && res.data.refCount > 0) {
        // 有引用，需要确认
        setDeletingOption(record)
        setDeleteRefCount(res.data.refCount)
        setDeleteConfirmOpen(true)
        return
      }
      
      message.success('删除成功')
      loadOptions(activeField)
      refresh()
    } catch {
      message.error('删除失败')
    }
  }

  // 确认强制删除
  const confirmForceDelete = async () => {
    if (deletingOption) {
      await handleDeleteOption(deletingOption, true)
      setDeleteConfirmOpen(false)
      setDeletingOption(null)
    }
  }

  // 获取当前字段信息
  const currentField = fields.find(f => f.code === activeField)

  // 按层级排序后的选项（用于表格展示）
  const sortedOptions = useMemo(() => {
    if (!options || options.length === 0) return []
    return sortHierarchically(options)
  }, [options])

  // 构建 parentId → childrenIds 映射
  const childrenMap = useMemo(() => {
    const map = {}
    for (const o of options) {
      if (o.parentId) {
        if (!map[o.parentId]) map[o.parentId] = []
        map[o.parentId].push(o.id)
      }
    }
    return map
  }, [options])

  // 递归获取某节点的所有后代ID
  const getAllDescendantIds = (parentId) => {
    const ids = new Set()
    const stack = [parentId]
    while (stack.length > 0) {
      const id = stack.pop()
      const children = childrenMap[id] || []
      for (const childId of children) {
        ids.add(childId)
        stack.push(childId)
      }
    }
    return ids
  }

  // 所有被折叠隐藏的节点ID（即所有折叠节点的后代）
  const hiddenIds = useMemo(() => {
    const ids = new Set()
    for (const collapsedId of collapsedIds) {
      const descendants = getAllDescendantIds(collapsedId)
      for (const d of descendants) ids.add(d)
    }
    return ids
  }, [collapsedIds, childrenMap])

  // 可见选项（排序后排除隐藏项）
  const visibleOptions = useMemo(() => {
    if (hiddenIds.size === 0) return sortedOptions
    return sortedOptions.filter(o => !hiddenIds.has(o.id))
  }, [sortedOptions, hiddenIds])

  // 切换折叠/展开
  const toggleCollapse = (id) => {
    setCollapsedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  // 全部折叠（折叠所有有子节点的节点）
  const collapseAll = () => {
    const ids = new Set()
    for (const o of options) {
      if (childrenMap[o.id] && childrenMap[o.id].length > 0) {
        ids.add(o.id)
      }
    }
    setCollapsedIds(ids)
  }

  // 全部展开
  const expandAll = () => {
    setCollapsedIds(new Set())
  }

  // 判断节点是否有子节点
  const hasChildren = (id) => childrenMap[id] && childrenMap[id].length > 0

  // 表格列定义
  const columns = [
    {
      title: '排序',
      dataIndex: 'sortOrder',
      width: 56,
      align: 'center',
      render: (val) => <span style={{ color: '#888', fontSize: 12 }}>{val || 0}</span>
    },
    {
      title: '选项标签',
      dataIndex: 'label',
      width: 300,
      fixed: 'left',
      render: (text, record) => {
        const depth = record._depth ?? record.depth ?? 0
        const dotColor = LEVEL_COLORS[depth % LEVEL_COLORS.length]
        const path = buildOptionPath(record, options)
        const connector = getTreeConnector(record, options, visibleOptions)
        const nodeHasChildren = hasChildren(record.id)
        const isCollapsed = collapsedIds.has(record.id)

        return (
          <Tooltip
            title={
              <div>
                <div style={{ fontWeight: 500, marginBottom: 4 }}>{path}</div>
                {record.remark && <div style={{ color: '#ccc', fontSize: 12 }}>备注：{record.remark}</div>}
              </div>
            }
            placement="topLeft"
          >
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                paddingLeft: depth * 22,
                flex: 1,
                minWidth: 0,
                overflow: 'hidden'
              }}>
                {/* 折叠/展开按钮 */}
                {nodeHasChildren ? (
                  <span
                    onClick={(e) => { e.stopPropagation(); toggleCollapse(record.id); }}
                    style={{
                      cursor: 'pointer',
                      color: '#1890ff',
                      fontSize: 11,
                      marginRight: 2,
                      flexShrink: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      width: 14,
                      justifyContent: 'center',
                      userSelect: 'none'
                    }}
                  >
                    {isCollapsed ? <CaretRightOutlined /> : <CaretDownOutlined />}
                  </span>
                ) : (
                  <span style={{ width: 14, flexShrink: 0 }} />
                )}
                {/* 树连接线 */}
                {depth > 0 && (
                  <span style={{
                    color: '#bbb',
                    fontFamily: 'monospace',
                    fontSize: 12,
                    marginRight: 2,
                    flexShrink: 0,
                    lineHeight: 1
                  }}>
                    {connector}
                  </span>
                )}
                {/* 层级圆点 */}
                <span style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: dotColor,
                  marginRight: 8,
                  flexShrink: 0,
                  display: 'inline-block'
                }} />
                <span style={{
                  fontWeight: depth === 0 ? 600 : 400,
                  color: !record.isEnabled ? '#999' : 'inherit',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {text}
                </span>
                {nodeHasChildren && (
                  <span style={{ color: '#bbb', fontSize: 11, marginLeft: 6, flexShrink: 0 }}>
                    ({childrenMap[record.id].length})
                  </span>
                )}
              </div>
              <div style={{ flexShrink: 0, display: 'flex', gap: 4, marginLeft: 6 }}>
                {record.isDefault && (
                  <Tag color="blue" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>默认</Tag>
                )}
                {!record.isEnabled && (
                  <Tag color="red" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>禁用</Tag>
                )}
              </div>
            </div>
          </Tooltip>
        )
      }
    },
    {
      title: '层级',
      dataIndex: 'depth',
      width: 60,
      align: 'center',
      render: (val) => {
        const depth = val || 0
        const color = ['default', 'blue', 'green', 'orange', 'purple', 'cyan'][depth] || 'default'
        return <Tag color={color} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>L{depth + 1}</Tag>
      }
    },
    {
      title: '完整路径',
      dataIndex: 'parentId',
      width: 180,
      ellipsis: true,
      render: (val, record) => {
        const path = buildOptionPath(record, options)
        return (
          <Tooltip title={path}>
            <span style={{ fontSize: 11, color: '#595959' }}>{path}</span>
          </Tooltip>
        )
      }
    },
    {
      title: '选项值',
      dataIndex: 'value',
      width: 140,
      ellipsis: true,
      render: (val) => <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#595959' }}>{val}</span>
    },
    {
      title: '引用',
      dataIndex: 'refCount',
      width: 64,
      align: 'center',
      render: (val) => (
        val > 0 ? (
          <Tag color="orange" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>{val}</Tag>
        ) : (
          <span style={{ fontSize: 11, color: '#bbb' }}>0</span>
        )
      )
    },
    {
      title: '备注',
      dataIndex: 'remark',
      ellipsis: true,
      render: (val) => val ? (
        <Tooltip title={val}>
          <span style={{ fontSize: 12, color: '#888' }}>{val}</span>
        </Tooltip>
      ) : (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>-</Typography.Text>
      )
    },
    {
      title: '操作',
      width: 80,
      fixed: 'right',
      align: 'center',
      render: (_, record) => (
        <Space size={4}>
          {canUpdate && (
            <Tooltip title="编辑">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined style={{ fontSize: 14 }} />}
                onClick={() => openEditModal(record)}
              />
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="删除">
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined style={{ fontSize: 14 }} />}
                onClick={() => handleDeleteOption(record)}
              />
            </Tooltip>
          )}
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <Card title="字段管理" variant="borderless">
        <Row gutter={16}>
          {/* 左侧模块选择 */}
          <Col span={4}>
            <div style={{ marginBottom: 16, fontWeight: 'bold' }}>模块</div>
            <div style={{ borderRight: '1px solid #f0f0f0', paddingRight: 12 }}>
              {modules.map(module => (
                <div
                  key={module.code}
                  onClick={() => setActiveModule(module.code)}
                  style={{
                    padding: '10px 12px',
                    cursor: 'pointer',
                    background: activeModule === module.code ? '#e6f7ff' : 'transparent',
                    borderLeft: activeModule === module.code ? '3px solid #1890ff' : '3px solid transparent',
                    marginBottom: 4,
                    borderRadius: '0 4px 4px 0',
                    transition: 'all 0.2s',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                    <div style={{ fontWeight: 500, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {module.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{module.code}</div>
                  </div>
                  {activeModule === module.code && (
                    <div style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      backgroundColor: '#1890ff',
                      marginLeft: 8,
                      flexShrink: 0
                    }} />
                  )}
                </div>
              ))}
            </div>
          </Col>

          {/* 中间字段选择 */}
          <Col span={5}>
            <div style={{ marginBottom: 16, fontWeight: 'bold' }}>字段</div>
            <div style={{ borderRight: '1px solid #f0f0f0', paddingRight: 12 }}>
              {fields.map(field => {
                const typeInfo = CONTROL_TYPE_MAP[field.controlType] || { label: field.controlType, color: 'default' }
                return (
                  <div
                    key={field.code}
                    onClick={() => setActiveField(field.code)}
                    style={{
                      padding: '10px 12px',
                      cursor: 'pointer',
                      background: activeField === field.code ? '#e6f7ff' : 'transparent',
                      borderLeft: activeField === field.code ? '3px solid #1890ff' : '3px solid transparent',
                      marginBottom: 4,
                      borderRadius: '0 4px 4px 0',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 2
                    }}>
                      <span style={{
                        fontWeight: 500,
                        fontSize: 14,
                        flex: 1,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}>
                        {field.name}
                      </span>
                      <Tag
                        color={typeInfo.color}
                        style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0, marginLeft: 6, flexShrink: 0 }}
                      >
                        {typeInfo.label}
                      </Tag>
                    </div>
                    <div style={{ fontSize: 11, color: '#888' }}>{field.code}</div>
                    {field.description && (
                      <div style={{ fontSize: 11, color: '#aaa', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {field.description}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Col>

          {/* 右侧选项列表 */}
          <Col span={15}>
            <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontWeight: 'bold', fontSize: 16 }}>{currentField?.name}</span>
                <span style={{ color: '#888', marginLeft: 8 }}>{currentField?.code}</span>
                {currentField?.description && (
                  <div style={{ color: '#888', fontSize: 12, marginTop: 4 }}>{currentField.description}</div>
                )}
              </div>
              <Space>
                {collapsedIds.size > 0 ? (
                  <Tooltip title="全部展开">
                    <Button
                      size="small"
                      icon={<ExpandOutlined />}
                      onClick={expandAll}
                    >
                      展开全部
                    </Button>
                  </Tooltip>
                ) : (
                  <Tooltip title="全部折叠">
                    <Button
                      size="small"
                      icon={<CompressOutlined />}
                      onClick={collapseAll}
                      disabled={options.every(o => !(childrenMap[o.id] && childrenMap[o.id].length > 0))}
                    >
                      折叠全部
                    </Button>
                  </Tooltip>
                )}
                {canCreate && (
                  <Button type="primary" icon={<PlusOutlined />} onClick={openAddModal}>
                    新增选项
                  </Button>
                )}
              </Space>
            </div>
            
            <Table
              rowKey="id"
              size="small"
              columns={columns}
              dataSource={visibleOptions}
              loading={loading}
              pagination={false}
              scroll={{ x: 1200 }}
            />
          </Col>
        </Row>
      </Card>

      {/* 新增/编辑选项弹窗 */}
      <Modal
        title={editingOption ? '编辑选项' : '新增选项'}
        open={optionModalOpen}
        onOk={handleSaveOption}
        onCancel={() => setOptionModalOpen(false)}
        okText="保存"
        cancelText="取消"
      >
        <Form form={optionForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="label"
            label="选项标签"
            rules={[{ required: true, message: '请输入选项标签' }]}
          >
            <Input placeholder="如：主机、在用" />
          </Form.Item>
          
          <Form.Item
            name="value"
            label="选项值"
            rules={[{ required: true, message: '请输入选项值' }]}
            tooltip="存储到数据库的值，通常与标签相同或为其英文/拼音"
          >
            <Input placeholder="如：host、in_use" disabled={!!editingOption} />
          </Form.Item>
          
          <Form.Item
            name="sortOrder"
            label="排序号"
            rules={[{ required: true, message: '请输入排序号' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          
          <Form.Item
            name="isEnabled"
            label="是否启用"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          {/* 所有字段都支持层级关系（父选项） */}
          <Form.Item
            name="parentId"
            label="父选项"
            tooltip="不选择则为一级选项。支持选择任意层级的节点作为父级，构建深层嵌套的分类体系"
          >
            <TreeSelect
              allowClear
              showSearch
              treeDefaultExpandAll
              placeholder="选择父选项（可选，不选择则为一级选项）"
              treeData={buildTreeDataForSelect(
                options,
                editingOption ? new Set([editingOption.id, ...getDescendantIds(options, editingOption.id)]) : new Set()
              )}
              filterTreeNode={(input, node) =>
                node.title?.toLowerCase().includes(input.toLowerCase())
              }
              dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}
            />
          </Form.Item>
          <Form.Item
            name="depth"
            label="层级深度"
            hidden
          >
            <InputNumber min={0} max={10} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item
            name="remark"
            label="备注"
          >
            <Input.TextArea rows={2} placeholder="可选" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 删除确认弹窗 */}
      <Modal
        title={
          <Space>
            <ExclamationCircleOutlined style={{ color: '#faad14' }} />
            <span>确认删除</span>
          </Space>
        }
        open={deleteConfirmOpen}
        onOk={confirmForceDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
        okText="确认删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <p>此选项已被 <strong>{deleteRefCount}</strong> 条记录引用。</p>
        <p>删除后，引用此选项的记录该字段将被清空。确定要删除吗？</p>
      </Modal>
    </div>
  )
}
