import React, { useEffect, useState, useMemo } from 'react'
import { Modal, Table, Button, Space, App, Tag } from 'antd'
import { SyncOutlined } from '@ant-design/icons'
import { genericEquipmentApi } from '../../api'

/**
 * 参数同步预览弹窗
 * 展示通用设备参数与继承设备参数的对比，支持选择性同步
 */
export default function SyncPreviewModal({ visible, genericRecord, onCancel, onSuccess }) {
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [dataSource, setDataSource] = useState([])
  const [selectedRowKeys, setSelectedRowKeys] = useState([])

  useEffect(() => {
    if (visible && genericRecord?.id) {
      loadPreview()
    } else {
      setDataSource([])
      setSelectedRowKeys([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, genericRecord?.id])

  /** 加载同步预览数据 */
  const loadPreview = async () => {
    setLoading(true)
    try {
      const res = await genericEquipmentApi.syncPreview(genericRecord.id)
      const list = res.data || []
      setDataSource(list)
      // 默认仅勾选有变更且未被覆盖的项
      setSelectedRowKeys(
        list
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => item.isDifferent && !item.isManuallyOverridden)
          .map(({ idx }) => idx)
      )
    } catch (error) {
      message.error('加载同步预览失败')
      setDataSource([])
    } finally {
      setLoading(false)
    }
  }

  /** 全选/取消全选可同步的项 */
  const handleSelectAll = () => {
    const syncableKeys = dataSource
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => !item.isManuallyOverridden)
      .map(({ idx }) => idx)

    if (selectedRowKeys.length === syncableKeys.length) {
      setSelectedRowKeys([])
    } else {
      setSelectedRowKeys(syncableKeys)
    }
  }

  /** 仅勾选有变更的项 */
  const handleSelectChanged = () => {
    const keys = dataSource
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item.isDifferent && !item.isManuallyOverridden)
      .map(({ idx }) => idx)
    setSelectedRowKeys(keys)
  }

  /** 执行同步 */
  const handleSyncAll = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请选择需要同步的设备参数')
      return
    }

    // 提取选中的唯一设备ID
    const selectedEquipmentIds = [...new Set(
      selectedRowKeys.map(idx => dataSource[idx]?.equipmentId).filter(Boolean)
    )]

    if (selectedEquipmentIds.length === 0) {
      message.warning('未找到有效的设备ID')
      return
    }

    setSyncing(true)
    try {
      const res = await genericEquipmentApi.syncExecute(genericRecord.id, selectedEquipmentIds)
      const result = res.data || {}
      message.success(
        `同步完成：成功更新 ${result.totalUpdated || 0} 条参数，跳过 ${result.totalSkipped || 0} 条已覆盖参数`
      )
      onSuccess?.()
    } catch (error) {
      message.error('同步失败：' + (error?.message || '未知错误'))
    } finally {
      setSyncing(false)
    }
  }

  /** 表格列定义 */
  const columns = useMemo(() => [
    {
      title: '设备名称',
      dataIndex: 'equipmentName',
      width: 180,
      ellipsis: true,
    },
    {
      title: '参数名',
      dataIndex: 'paramKey',
      width: 120,
    },
    {
      title: '通用设备当前值',
      dataIndex: 'currentValue',
      width: 180,
      ellipsis: true,
      render: (text, record) => {
        if (record.isManuallyOverridden) return <Tag>—</Tag>
        if (record.isDifferent) return <span style={{ color: '#1677ff', fontWeight: 500 }}>{text || '-'}</span>
        return text || '-'
      },
    },
    {
      title: '引用设备继承值',
      dataIndex: 'inheritedValue',
      width: 180,
      ellipsis: true,
      render: (text, record) => {
        if (record.isManuallyOverridden) return <span style={{ color: '#fa8c16' }}>{text || '-'}</span>
        if (record.isDifferent) return <span style={{ color: '#ff4d4f' }}>{text || '-'}</span>
        return text || '-'
      },
    },
    {
      title: '状态',
      key: 'status',
      width: 110,
      render: (_, record) => {
        if (record.isManuallyOverridden) {
          return <Tag color="orange">已手动覆盖</Tag>
        }
        if (record.isDifferent) {
          return <Tag color="red">有变更</Tag>
        }
        return <Tag color="green">无变更</Tag>
      },
    },
  ], [])

  /** 行选择配置 */
  const rowSelection = {
    selectedRowKeys,
    onChange: setSelectedRowKeys,
    getCheckboxProps: (record) => ({
      disabled: record.isManuallyOverridden,
    }),
  }

  /** 统计信息 */
  const stats = useMemo(() => {
    const total = dataSource.length
    const changed = dataSource.filter(d => d.isDifferent && !d.isManuallyOverridden).length
    const overridden = dataSource.filter(d => d.isManuallyOverridden).length
    const unchanged = total - changed - overridden
    return { total, changed, overridden, unchanged }
  }, [dataSource])

  return (
    <Modal
      title={
        <Space>
          <span>参数同步预览</span>
          <Tag color="blue">{genericRecord?.name || ''}</Tag>
        </Space>
      }
      open={visible}
      onCancel={onCancel}
      width={960}
      destroyOnHidden
      footer={
        <Space style={{ justifyContent: 'space-between', width: '100%' }}>
          <Space size={4}>
            <Tag>共 {stats.total} 项</Tag>
            {stats.changed > 0 && <Tag color="red">变更 {stats.changed}</Tag>}
            {stats.unchanged > 0 && <Tag color="green">不变 {stats.unchanged}</Tag>}
            {stats.overridden > 0 && <Tag color="orange">已覆盖 {stats.overridden}</Tag>}
          </Space>
          <Space>
            <Button onClick={handleSelectAll}>
              {selectedRowKeys.length === dataSource.filter(d => !d.isManuallyOverridden).length
                ? '取消全选' : '全选'}
            </Button>
            <Button onClick={handleSelectChanged}>仅勾选变更</Button>
            <Button onClick={onCancel}>取消</Button>
            <Button
              type="primary"
              icon={<SyncOutlined />}
              loading={syncing}
              onClick={handleSyncAll}
              disabled={selectedRowKeys.length === 0}
            >
              同步选中 ({selectedRowKeys.length})
            </Button>
          </Space>
        </Space>
      }
    >
      <Table
        rowKey={(_, idx) => idx}
        columns={columns}
        dataSource={dataSource}
        loading={loading}
        rowSelection={rowSelection}
        scroll={{ y: 420 }}
        pagination={false}
        size="small"
        locale={{ emptyText: '没有找到需要同步的参数' }}
      />
    </Modal>
  )
}
