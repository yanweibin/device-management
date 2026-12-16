import React, { useState } from 'react'
import { Tree, Dropdown, Modal, Form, Input, message, Typography } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, FolderOutlined } from '@ant-design/icons'
import { deviceCategoryApi } from '../api'
import { useAuth } from '../contexts/AuthContext'

const { Text } = Typography

/**
 * 标准类型树面板
 * 封装 antd Tree + 右键菜单，支持新增子节点/编辑/删除操作
 *
 * Props:
 *  - treeData: CategoryTreeNode[] 树数据（含 children 递归结构）
 *  - selectedKeys: string[] 当前选中的节点 key
 *  - onSelect: (selectedKeys) => void 选中回调
 *  - onRefresh: () => void 数据刷新回调
 */
export default function CategoryTreePanel({ treeData, selectedKeys, onSelect, onRefresh }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('device_category:create')
  const canUpdate = hasPermission('device_category:update')
  const canDelete = hasPermission('device_category:delete')
  const [contextMenuNode, setContextMenuNode] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState('add') // 'add' | 'edit'
  const [form] = Form.useForm()

  // 右键菜单项
  const getContextMenuItems = () => {
    const isRoot = !contextMenuNode || contextMenuNode.parentId === null || contextMenuNode.parentId === undefined
    const items = []
    if (canCreate) {
      items.push({
        key: 'add-child',
        label: '添加子类型',
        icon: <PlusOutlined />,
        onClick: () => openModal('add')
      })
    }
    if (canUpdate) {
      items.push({
        key: 'edit',
        label: '编辑',
        icon: <EditOutlined />,
        onClick: () => openModal('edit')
      })
    }
    if (canDelete) {
      if (items.length > 0) items.push({ type: 'divider' })
      items.push({
        key: 'delete',
        label: '删除',
        icon: <DeleteOutlined />,
        danger: true,
        disabled: isRoot && hasChildren(contextMenuNode),
        onClick: () => handleDelete()
      })
    }
    return items
  }

  /** 判断节点是否有子节点 */
  const hasChildren = (node) => {
    return node && node.children && node.children.length > 0
  }

  /** 打开新增/编辑弹窗 */
  const openModal = (mode) => {
    setModalMode(mode)
    if (mode === 'add') {
      form.resetFields()
      form.setFieldsValue({
        parentId: contextMenuNode ? (contextMenuNode.id || contextMenuNode.key) : undefined
      })
    } else if (mode === 'edit' && contextMenuNode) {
      form.setFieldsValue({
        code: contextMenuNode.code,
        name: contextMenuNode.title,
        parentId: contextMenuNode.parentId || undefined
      })
    }
    setModalOpen(true)
  }

  /** 删除节点 */
  const handleDelete = () => {
    if (!contextMenuNode) return

    const nodeName = contextMenuNode.title || contextMenuNode.name
    Modal.confirm({
      title: '确认删除',
      icon: <DeleteOutlined />,
      content: `确定要删除类型「${nodeName}」吗？删除后不可恢复。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deviceCategoryApi.deleteCategory(contextMenuNode.key)
          message.success('删除成功')
          onRefresh()
        } catch {
          message.error('删除失败')
        }
      }
    })
  }

  /** 保存新增/编辑 */
  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      const payload = {
        code: values.code,
        name: values.name,
        parentId: values.parentId || null
      }

      if (modalMode === 'add') {
        await deviceCategoryApi.addCategory(payload)
        message.success('添加成功')
      } else {
        await deviceCategoryApi.updateCategory(contextMenuNode.key, payload)
        message.success('更新成功')
      }
      setModalOpen(false)
      onRefresh()
    } catch (err) {
      if (err.message) {
        message.error(err.message)
      }
    }
  }

  /** 自定义树节点标题渲染 —— 为每个节点包裹右键 Dropdown */
  const renderTitle = (nodeData) => {
    return (
      <Dropdown
        menu={{ items: getContextMenuItems() }}
        trigger={['contextMenu']}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '2px 0',
            userSelect: 'none'
          }}
        >
          <FolderOutlined style={{ color: '#faad14', fontSize: 14 }} />
          <Text style={{ fontSize: 13 }}>{nodeData.title}</Text>
          {nodeData.code && (
            <Text type="secondary" style={{ fontSize: 11 }}>({nodeData.code})</Text>
          )}
        </span>
      </Dropdown>
    )
  }

  /** 处理右键 —— 记录右键节点并显示菜单（Dropdown trigger 自动处理） */
  const handleRightClick = ({ node }) => {
    setContextMenuNode({
      key: node.key,
      title: node.title,
      code: node.code,
      parentId: node.parentId,
      children: node.children
    })
  }

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div style={{
        fontWeight: 600,
        fontSize: 14,
        marginBottom: 12,
        padding: '0 4px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <span>标准类型树</span>
        {canCreate && (
          <Dropdown
            menu={{
              items: [
                {
                  key: 'add-root',
                  label: '添加根类型',
                  icon: <PlusOutlined />,
                  onClick: () => {
                    setContextMenuNode(null)
                    openModal('add')
                  }
                }
              ]
            }}
            trigger={['click']}
          >
            <PlusOutlined style={{ cursor: 'pointer', color: '#1890ff', fontSize: 14 }} />
          </Dropdown>
        )}
      </div>

      {treeData && treeData.length > 0 ? (
        <Tree
          treeData={treeData}
          selectedKeys={selectedKeys}
          onSelect={(keys) => onSelect(keys)}
          onRightClick={handleRightClick}
          titleRender={renderTitle}
          showLine={{ showLeafIcon: false }}
          blockNode
          style={{ fontSize: 13 }}
        />
      ) : (
        <Text type="secondary" style={{ padding: '0 4px', fontSize: 13 }}>暂无类型数据</Text>
      )}

      {/* 新增/编辑弹窗 */}
      <Modal
        title={modalMode === 'add' ? '添加类型' : '编辑类型'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="code"
            label="类型编码"
            rules={[{ required: true, message: '请输入类型编码' }]}
          >
            <Input placeholder="如：PUMP、VALVE" disabled={modalMode === 'edit'} />
          </Form.Item>
          <Form.Item
            name="name"
            label="类型名称"
            rules={[{ required: true, message: '请输入类型名称' }]}
          >
            <Input placeholder="如：泵、阀门" />
          </Form.Item>
          <Form.Item name="parentId" label="父类型" hidden>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
