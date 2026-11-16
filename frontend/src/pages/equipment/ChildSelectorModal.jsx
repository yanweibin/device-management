import React, { useState, useEffect, useCallback } from 'react'
import { Modal, Space, Input, Table, Tag, Typography, App } from 'antd'
import { LinkOutlined } from '@ant-design/icons'
import { equipmentApi } from '../../api'

const { Text } = Typography

/**
 * 子设备选择弹窗
 * 用于在设备表单中为当前设备添加子设备
 */
export default function ChildSelectorModal({ open, parentRecord, excludeIds, onConfirm, onCancel, statusOptions = [] }) {
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [list, setList] = useState([])
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [pageSize] = useState(10)
  const [keyword, setKeyword] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [selectedRows, setSelectedRows] = useState([])

  const loadList = useCallback(async (page = 1, kw = keyword) => {
    setLoading(true)
    try {
      const res = await equipmentApi.page({ page, pageSize, keyword: kw || undefined })
      const data = res.data || {}
      setList((data.records || []).filter(r => !excludeIds.has(r.id)))
      setTotal(data.total || 0)
      setCurrent(data.current || 1)
    } catch { message.error('加载设备列表失败') }
    finally { setLoading(false) }
  }, [pageSize, keyword, excludeIds])

  useEffect(() => {
    if (open) { setSelectedRowKeys([]); setSelectedRows([]); setInputValue(''); setKeyword(''); loadList(1, '') }
  }, [open])

  const columns = [
    { title: '设备编号', dataIndex: 'code', width: 130, render: t => <Text strong>{t}</Text> },
    { title: '设备名称', dataIndex: 'name', ellipsis: true, render: t => t || <Text type="secondary">-</Text> },
    {
      title: '当前父设备', dataIndex: 'path', ellipsis: true,
      render: (text, record) => record.parentId
        ? <Text type="secondary" style={{ fontSize: 12 }}>{text || '有父设备'}</Text>
        : <Tag color="blue">顶级设备</Tag>
    },
    { title: '状态', dataIndex: 'status', width: 80, render: v => {
      const option = statusOptions.find(opt => opt.value === String(v))
      const label = option ? option.label : (v === 1 ? '在用' : '停用')
      let color = 'default'
      if (v === 1 || v === '1') color = 'success'
      else if (v === 0 || v === '0') color = 'default'
      return <Tag color={color} style={{ fontSize: 11, padding: '0 5px', lineHeight: '18px' }}>{label}</Tag>
    }}
  ]

  return (
    <Modal
      title={<Space><LinkOutlined /><span>为「{parentRecord?.name || parentRecord?.code}」添加子设备</span></Space>}
      open={open} onCancel={onCancel} width={780}
      okText={`确认添加 (${selectedRowKeys.length})`}
      okButtonProps={{ disabled: selectedRowKeys.length === 0 }}
      onOk={() => onConfirm(selectedRows)} destroyOnHidden
    >
      <div style={{ marginBottom: 12 }}>
        <Input.Search placeholder="搜索设备编号 / 名称" value={inputValue}
          onChange={e => setInputValue(e.target.value)} onSearch={() => { setKeyword(inputValue); loadList(1, inputValue) }}
          onPressEnter={() => { setKeyword(inputValue); loadList(1, inputValue) }} enterButton allowClear
          onClear={() => { setInputValue(''); setKeyword(''); loadList(1, '') }} style={{ width: 320 }} />
        <Text type="secondary" style={{ marginLeft: 12, fontSize: 12 }}>已过滤当前设备及其子孙设备</Text>
      </div>
      <Table rowKey="id" size="small" columns={columns} dataSource={list} loading={loading}
        rowSelection={{ selectedRowKeys, onChange: (keys, rows) => { setSelectedRowKeys(keys); setSelectedRows(rows) } }}
        pagination={{ current, pageSize, total, size: 'small', showTotal: t => `共 ${t} 条`, onChange: page => { setCurrent(page); loadList(page, keyword) } }}
        scroll={{ y: 320 }} />
      {selectedRowKeys.length > 0 && (
        <div style={{ marginTop: 8, padding: '6px 10px', background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 6, fontSize: 12 }}>
          已选择 <Text strong style={{ color: '#52c41a' }}>{selectedRowKeys.length}</Text> 台设备：
          {selectedRows.map(r => <Tag key={r.id} color="green" style={{ margin: '0 4px 2px 0' }}>{r.name || r.code}</Tag>)}
        </div>
      )}
    </Modal>
  )
}
