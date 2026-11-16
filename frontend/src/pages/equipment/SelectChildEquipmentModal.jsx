import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Modal, Table, Input, Tag, Tooltip, Space, Button, message, Empty, Typography } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { equipmentApi } from '../../api'

const { Text } = Typography

/**
 * 选择子设备模态框
 * - 展示系统中可被添加为子设备的现有设备列表
 * - 排除：当前设备自身、所有子孙设备、所有祖先设备（防止循环嵌套）
 * - 支持搜索、多选
 * - 后端二次校验循环嵌套
 */
export default function SelectChildEquipmentModal({ visible, parentId, parentName, onSuccess, onCancel }) {
  const [loading, setLoading] = useState(false)
  const [dataSource, setDataSource] = useState([])
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [keyword, setKeyword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const searchTimer = useRef(null)

  // 加载可添加的设备列表
  const loadData = useCallback(async (page = 1, pageSize = 10, kw = '') => {
    if (!parentId) return
    setLoading(true)
    try {
      const res = await equipmentApi.availableChildren(parentId, kw || undefined)
      const list = res.data || []
      // 前端分页（后端已过滤了不可选设备）
      const total = list.length
      const start = (page - 1) * pageSize
      const pageData = list.slice(start, start + pageSize)
      setDataSource(pageData)
      setPagination(prev => ({ ...prev, current: page, pageSize, total }))
    } catch {
      message.error('加载设备列表失败')
    } finally {
      setLoading(false)
    }
  }, [parentId])

  // 初始化 & parentId 变化时重新加载
  useEffect(() => {
    if (visible) {
      setSelectedRowKeys([])
      setKeyword('')
      setPagination({ current: 1, pageSize: 10, total: 0 })
      loadData()
    }
  }, [visible, parentId, loadData])

  // 搜索（防抖 300ms）
  const handleSearchChange = useCallback((e) => {
    const val = e.target.value
    setKeyword(val)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      loadData(1, pagination.pageSize, val)
    }, 300)
  }, [loadData, pagination.pageSize])

  // 确认添加
  const handleOk = useCallback(async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请至少选择一个设备')
      return
    }
    setSubmitting(true)
    try {
      const res = await equipmentApi.batchSetParent(parentId, selectedRowKeys)
      const result = res.data || {}
      const successCount = result.successCount || 0
      const skippedCount = result.skippedCount || 0

      if (successCount > 0) {
        message.success(`成功添加 ${successCount} 个子设备${skippedCount > 0 ? `，${skippedCount} 个因已存在父子关系被跳过` : ''}`)
        onSuccess?.()
      } else if (skippedCount > 0) {
        message.warning(`所选设备已存在父子关系，无需重复添加`)
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || '操作失败'
      message.error(msg)
    } finally {
      setSubmitting(false)
    }
  }, [parentId, selectedRowKeys, onSuccess])

  // 分页变化
  const handleTableChange = useCallback((pag) => {
    loadData(pag.current, pag.pageSize, keyword)
  }, [loadData, keyword])

  const columns = [
    {
      title: '设备编号',
      dataIndex: 'code',
      width: 180,
      render: (text) => <Text strong style={{ fontSize: 13 }}>{text}</Text>
    },
    {
      title: '设备名称',
      dataIndex: 'name',
      width: 180,
      ellipsis: true,
      render: (text) => text || <Text type="secondary">-</Text>
    },
    {
      title: '型号',
      dataIndex: 'model',
      width: 140,
      ellipsis: true,
      render: (v) => v || <Text type="secondary">-</Text>
    },
    {
      title: '当前所属父设备',
      dataIndex: 'parentName',
      width: 180,
      ellipsis: true,
      render: (v) => v
        ? <Tooltip title={`当前父设备：${v}`}><Tag color="blue">{v}</Tag></Tooltip>
        : <Tag color="default">无（顶级设备）</Tag>
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (v) => <Tag color={v === 1 ? 'success' : 'default'}>{v === 1 ? '在用' : '停用'}</Tag>
    }
  ]

  return (
    <Modal
      title={<span>为 <Text strong style={{ color: '#1677ff' }}>{parentName}</Text> 添加子设备</span>}
      open={visible}
      onCancel={onCancel}
      onOk={handleOk}
      okText={`确认添加 (${selectedRowKeys.length})`}
      cancelText="取消"
      confirmLoading={submitting}
      width={860}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onCancel} disabled={submitting}>取消</Button>,
        <Button
          key="ok"
          type="primary"
          onClick={handleOk}
          loading={submitting}
          disabled={selectedRowKeys.length === 0}
        >
          确认添加{selectedRowKeys.length > 0 ? ` (${selectedRowKeys.length})` : ''}
        </Button>
      ]}
    >
      {/* 搜索框 */}
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Input
          placeholder="搜索设备编号 / 名称"
          prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
          allowClear
          style={{ flex: 1 }}
          value={keyword}
          onChange={handleSearchChange}
          size="middle"
        />
        <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
          共 {pagination.total} 个可选设备
        </Text>
      </div>

      {/* 设备列表 */}
      <Table
        rowKey="id"
        columns={columns}
        dataSource={dataSource}
        loading={loading}
        size="small"
        rowSelection={{
          selectedRowKeys,
          onChange: (keys) => setSelectedRowKeys(keys),
          type: 'checkbox'
        }}
        pagination={{
          ...pagination,
          showTotal: (total) => `共 ${total} 条`,
          showSizeChanger: false,
          size: 'small'
        }}
        onChange={handleTableChange}
        scroll={{ y: 400 }}
        locale={{ emptyText: <Empty description="没有可添加的设备" /> }}
      />

      {/* 提示信息 */}
      <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
        <Space split={<span style={{ color: '#d9d9d9' }}>|</span>}>
          <span>已自动排除当前设备及其所有子孙设备、祖先设备</span>
          <span>后端会进行二次校验，杜绝循环嵌套</span>
        </Space>
      </div>
    </Modal>
  )
}
