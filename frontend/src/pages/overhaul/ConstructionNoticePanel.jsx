import React, { useState, useEffect, useRef, useContext } from 'react'
import { Table, Input, Select, DatePicker, InputNumber, Button, Tag, Popconfirm, App, Space, Tooltip, Modal, Descriptions, Typography } from 'antd'
import { PlusOutlined, FileTextOutlined, DeleteOutlined, SaveOutlined, UndoOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'
import { supplierApi, fieldOptionApi } from '../../api/index'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

const REQUIRED_FIELDS = ['fileNo', 'projectName', 'workshop', 'constructionContent', 'periodStart', 'periodEnd']

/** 可编辑单元格（模块级定义，避免父组件重渲染时组件类型变化导致输入框失焦） */
const EditableCell = ({ value, onChange, type, options, error, ...rest }) => {
  const style = error ? { background: '#fff2f0', borderColor: '#ff4d4f' } : {}
  if (type === 'select') {
    return <Select value={value || undefined} onChange={onChange} options={options} style={{ width: '100%', ...style }} allowClear showSearch
      filterOption={(i, o) => (o?.label || '').toLowerCase().includes(i.toLowerCase())} variant="borderless" status={error ? 'error' : undefined} />
  }
  if (type === 'date') {
    return <DatePicker value={value ? dayjs(value) : null} onChange={d => onChange(d ? d.format('YYYY-MM-DD') : null)}
      style={{ width: '100%', ...style }} variant="borderless" allowClear status={error ? 'error' : undefined} />
  }
  if (type === 'number') {
    return <InputNumber value={value} onChange={onChange} style={{ width: '100%', ...style }} variant="borderless" min={1} status={error ? 'error' : undefined} />
  }
  if (type === 'textarea') {
    return <Input.TextArea value={value} onChange={e => onChange(e.target.value)} autoSize={{ minRows: 1, maxRows: 4 }}
      variant="borderless" style={error ? { background: '#fff2f0' } : {}} status={error ? 'error' : undefined} />
  }
  return <Input value={value} onChange={e => onChange(e.target.value)} variant="borderless" style={style} status={error ? 'error' : undefined} />
}

export default function ConstructionNoticePanel({ planId, noticeMap, onRefresh, onEditNotice }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('notices:create')
  const canUpdate = hasPermission('notices:update')
  const canDelete = hasPermission('notices:delete')
  const canExport = hasPermission('notices:export')
  const { message } = App.useApp()
  const [dataSource, setDataSource] = useState([])
  const [loading, setLoading] = useState(false)
  const [workshopOptions, setWorkshopOptions] = useState([])
  const [supplierOptions, setSupplierOptions] = useState([])
  const [items, setItems] = useState([])
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [selectedItemId, setSelectedItemId] = useState(null)
  const [adding, setAdding] = useState(false)
  const [contactsMap, setContactsMap] = useState({})
  const [expandedRows, setExpandedRows] = useState(new Set())
  const [dirtyData, setDirtyData] = useState({}) // { [key]: { field: value, ... } }
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({}) // { [key]: [field, ...] }

  // 合并原始数据和脏数据
  const getMergedData = (record) => {
    const dirty = dirtyData[record.key] || {}
    return { ...record, ...dirty }
  }

  // 获取字段的实际值
  const getFieldValue = (record, field) => {
    const dirty = dirtyData[record.key] || {}
    if (field in dirty) return dirty[field]
    return record[field]
  }

  const hasDirty = Object.keys(dirtyData).length > 0

  useEffect(() => {
    if (!planId) return
    setLoading(true)
    overhaulApi.getConstructionNotices(planId).then(res => {
      const list = (res.data || []).map((n, i) => ({ ...n, key: n.id, _rowNum: i + 1 }))
      setDataSource(list)
      setDirtyData({})
      setErrors({})
    }).catch(() => setDataSource([])).finally(() => setLoading(false))
  }, [planId, noticeMap])

  useEffect(() => {
    fieldOptionApi.getOptionsByField('maintenance.workshop').then(res =>
      setWorkshopOptions((res.data || []).map(o => ({ value: o.label, label: o.label })))
    ).catch(() => [])
    supplierApi.list().then(res =>
      setSupplierOptions((res.data || []).map(s => ({ value: s.id, label: s.name })))
    ).catch(() => [])
    if (planId) {
      overhaulApi.listItems(planId).then(res => setItems(res.data || [])).catch(() => [])
    }
  }, [planId])

  const handleAddFromItem = async () => {
    if (!selectedItemId) return
    setAdding(true)
    try {
      const item = items.find(i => i.id === selectedItemId)
      const res = await overhaulApi.saveConstructionNotice(planId, {
        itemId: selectedItemId,
        projectName: item?.workContent || item?.deviceName || '',
        workshop: item?.workshop || '',
        supervisorQuality: '宗 建 平 18057992768',
        supervisorSafetyAdmin: '阎 生 跃 15207856052',
        dispatch: '生产调度中心、设备保全科、安保科、烧成车间、施工单位',
        reportTo: '总经理、施工单位',
        copies: 5,
      })
      const newRow = { ...res.data, key: res.data.id, _rowNum: dataSource.length + 1 }
      setDataSource(prev => [...prev, newRow])
      message.success('已新增')
      setAddModalOpen(false)
      setSelectedItemId(null)
      if (onRefresh) onRefresh()
    } catch (e) { message.error('新增失败') }
    finally { setAdding(false) }
  }

  const existingItemIds = new Set(dataSource.map(n => n.itemId).filter(Boolean))
  const availableItems = items.filter(i => !existingItemIds.has(i.id))

  const handleDelete = async (id) => {
    await overhaulApi.deleteConstructionNotice(id)
    setDataSource(prev => prev.filter(r => r.id !== id).map((r, i) => ({ ...r, _rowNum: i + 1 })))
    setDirtyData(prev => { const n = { ...prev }; delete n[id]; return n })
    if (onRefresh) onRefresh()
  }

  // 本地编辑，暂存到 dirtyData
  const handleEditCell = (recordKey, field, value) => {
    setDirtyData(prev => {
      const recordDirty = { ...(prev[recordKey] || {}) }
      recordDirty[field] = value
      return { ...prev, [recordKey]: recordDirty }
    })
    // 清除该字段的错误
    setErrors(prev => {
      if (!prev[recordKey]) return prev
      const e = { ...prev }
      e[recordKey] = e[recordKey].filter(f => f !== field)
      if (e[recordKey].length === 0) delete e[recordKey]
      return e
    })
  }

  // 放弃单行修改
  const discardRow = (recordKey) => {
    setDirtyData(prev => { const n = { ...prev }; delete n[recordKey]; return n })
    setErrors(prev => { const n = { ...prev }; delete n[recordKey]; return n })
  }

  // 保存全部
  const handleSaveAll = async () => {
    // 前端校验
    const newErrors = {}
    const dirtyKeys = Object.keys(dirtyData)
    let hasError = false

    for (const key of dirtyKeys) {
      const record = dataSource.find(r => r.key === Number(key))
      if (!record) continue
      const merged = getMergedData(record)
      const rowErrors = []
      for (const field of REQUIRED_FIELDS) {
        const val = merged[field]
        if (val === null || val === undefined || val === '' || val === 0) {
          rowErrors.push(field)
          hasError = true
        }
      }
      // contractorId is also required
      if (!merged.contractorId) {
        rowErrors.push('contractorId')
        hasError = true
      }
      if (rowErrors.length > 0) newErrors[key] = rowErrors
    }

    if (hasError) {
      setErrors(newErrors)
      const rowNums = Object.keys(newErrors).map(k => {
        const r = dataSource.find(d => d.key === Number(k))
        return r ? `第${r._rowNum}行` : `#${k}`
      }).join('、')
      message.warning(`${rowNums} 存在必填字段未填写，请完善后再保存`)
      return
    }

    setErrors({})
    setSaving(true)
    const failedKeys = []

    for (const key of dirtyKeys) {
      const record = dataSource.find(r => r.key === Number(key))
      if (!record) continue
      const changes = dirtyData[key]
      try {
        await overhaulApi.saveConstructionNotice(planId, { id: Number(key), ...changes })
      } catch {
        failedKeys.push(key)
      }
    }

    if (failedKeys.length === 0) {
      // 全部成功：用脏数据更新 dataSource
      setDataSource(prev => prev.map(r => {
        const dirty = dirtyData[r.key]
        return dirty ? { ...r, ...dirty } : r
      }))
      setDirtyData({})
      message.success('保存成功')
      if (onRefresh) onRefresh()
    } else {
      const failedData = {}
      for (const k of failedKeys) {
        failedData[k] = dirtyData[k]
      }
      setDirtyData(prev => ({ ...prev, ...failedData }))
      const rowNums = failedKeys.map(k => {
        const r = dataSource.find(d => d.key === Number(k))
        return r ? `第${r._rowNum}行` : `#${k}`
      }).join('、')
      message.error(`${rowNums} 保存失败，已保留修改内容，请重试`)
    }
    setSaving(false)
  }

  // 放弃全部修改
  const discardAll = () => {
    setDirtyData({})
    setErrors({})
  }

  // 加载初始联系人
  useEffect(() => {
    dataSource.forEach(row => {
      if (row.contractorId && !contactsMap[row.contractorId]) {
        supplierApi.getContacts(row.contractorId).then(res => {
          const contacts = (res.data || []).map(c => ({ value: `${c.name} ${c.phone}`, label: `${c.name} ${c.phone}` }))
          setContactsMap(prev => ({ ...prev, [row.contractorId]: contacts }))
        }).catch(() => {})
      }
    })
  }, [dataSource.length])

  const getContactOptions = (record) => {
    const merged = getMergedData(record)
    return contactsMap[merged.contractorId] || []
  }

  const supplierName = (id) => {
    if (!id) return ''
    const s = supplierOptions.find(o => o.value === id)
    return s?.label || ''
  }

  const rowErrorFields = (record) => errors[record.key] || []

  // 关键列（始终可见）
  const columns = [
    { title: '序号', dataIndex: '_rowNum', width: 50 },
    {
      title: '文件号', dataIndex: 'fileNo',
      render: (v, r) => {
        const val = getFieldValue(r, 'fileNo')
        const err = rowErrorFields(r).includes('fileNo')
        return <Text style={err ? { color: '#ff4d4f' } : {}}>{val || <Text type="secondary">-</Text>}</Text>
      },
    },
    {
      title: '车间 / 工程名称', key: 'info',
      render: (_, r) => {
        const merged = getMergedData(r)
        const pnErr = rowErrorFields(r).includes('projectName')
        const wsErr = rowErrorFields(r).includes('workshop')
        return (
          <div>
            <Text strong style={{ fontSize: 13, ...(pnErr ? { color: '#ff4d4f' } : {}) }}>
              {merged.projectName || <Text type="secondary">-</Text>}
            </Text>
            <div>
              <Text type="secondary" style={{ fontSize: 12, ...(wsErr ? { color: '#ff4d4f' } : {}) }}>
                车间：{merged.workshop || '-'}
              </Text>
            </div>
          </div>
        )
      },
    },
    {
      title: '施工单位', dataIndex: 'contractorId',
      render: (v, r) => {
        const val = getFieldValue(r, 'contractorId')
        return <Text>{supplierName(val) || '-'}</Text>
      },
    },
    {
      title: '施工内容', dataIndex: 'constructionContent',
      render: (v, r) => {
        const val = getFieldValue(r, 'constructionContent')
        const err = rowErrorFields(r).includes('constructionContent')
        return <Text style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', ...(err ? { color: '#ff4d4f' } : {}) }}>{val || <Text type="secondary">-</Text>}</Text>
      },
    },
    {
      title: '施工期限', dataIndex: 'periodStart',
      render: (_, r) => {
        const merged = getMergedData(r)
        const sErr = rowErrorFields(r).includes('periodStart')
        const eErr = rowErrorFields(r).includes('periodEnd')
        if (merged.periodStart && merged.periodEnd) {
          return <Text style={sErr || eErr ? { color: '#ff4d4f' } : {}}>{merged.periodStart} 至 {merged.periodEnd}</Text>
        }
        return <Text type="secondary">-</Text>
      },
    },
    {
      title: '操作', width: 130,
      render: (_, record) => {
        const dirty = !!dirtyData[record.key]
        return (
          <Space size={4}>
            {canUpdate && dirty && (
              <Tooltip title="放弃本行修改">
                <Button size="small" type="text" danger icon={<UndoOutlined />} onClick={() => discardRow(record.key)} />
              </Tooltip>
            )}
            {canExport && (
              <Tooltip title="导出Word"><Button size="small" type="text" icon={<FileTextOutlined />}
                onClick={async () => {
                  try {
                    const res = await overhaulApi.exportConstructionNotice(record.id)
                    const url = window.URL.createObjectURL(new Blob([res]))
                    const a = document.createElement('a'); a.href = url
                    const fname = (record.contractorName ? record.contractorName + '_' : '')
                      + (record.projectName ? record.projectName + '_' : '')
                      + (record.createdDate ? record.createdDate + '_' : '') + '施工通知单.docx'
                    a.download = fname; a.click()
                    window.URL.revokeObjectURL(url)
                  } catch { message.error('导出失败') }
                }} /></Tooltip>
            )}
            {canDelete && (
              <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
                <Tooltip title="删除"><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Tooltip>
              </Popconfirm>
            )}
          </Space>
        )
      },
    },
  ]

  // 展开行：显示详细信息
  const expandedRowRender = (record) => {
    const rk = record.key
    const rowErrors = errors[rk] || []
    const err = (f) => rowErrors.includes(f)
    const m = (f, v) => handleEditCell(rk, f, v)
    const val = (f) => getFieldValue(record, f)
    const merged = getMergedData(record)

    return (
      <Descriptions bordered size="small" column={3} style={{ margin: '8px 0' }}>
        <Descriptions.Item label="文件号" span={1}>
          <EditableCell value={val('fileNo')} type="text" onChange={v => m('fileNo', v)} error={err('fileNo')} />
        </Descriptions.Item>
        <Descriptions.Item label="车间" span={1}>
          <Select value={val('workshop') || undefined} onChange={v => m('workshop', v)}
            options={workshopOptions} style={{ width: '100%' }} variant="borderless" allowClear showSearch
            filterOption={(i, o) => (o?.label || '').toLowerCase().includes(i.toLowerCase())} status={err('workshop') ? 'error' : undefined} />
        </Descriptions.Item>
        <Descriptions.Item label="施工单位" span={1}>
          <Select value={val('contractorId') || undefined} onChange={v => m('contractorId', v)}
            options={supplierOptions} style={{ width: '100%' }} variant="borderless" allowClear showSearch
            filterOption={(i, o) => (o?.label || '').toLowerCase().includes(i.toLowerCase())} status={err('contractorId') ? 'error' : undefined}
            onSelect={(v) => {
              if (v && !contactsMap[v]) {
                supplierApi.getContacts(v).then(res => {
                  const contacts = (res.data || []).map(c => ({ value: `${c.name} ${c.phone}`, label: `${c.name} ${c.phone}` }))
                  setContactsMap(prev => ({ ...prev, [v]: contacts }))
                }).catch(() => {})
              }
            }} />
        </Descriptions.Item>
        <Descriptions.Item label="工程名称" span={3}>
          <EditableCell value={val('projectName')} type="textarea" onChange={v => m('projectName', v)} error={err('projectName')} />
        </Descriptions.Item>
        <Descriptions.Item label="施工内容" span={3}>
          <EditableCell value={val('constructionContent')} type="textarea" onChange={v => m('constructionContent', v)} error={err('constructionContent')} />
        </Descriptions.Item>
        <Descriptions.Item label={<>施工期限<br/><Text type="secondary" style={{fontSize:11}}>开始</Text></>} span={1}>
          <EditableCell value={val('periodStart')} type="date" onChange={v => m('periodStart', v)} error={err('periodStart')} />
        </Descriptions.Item>
        <Descriptions.Item label={<>施工期限<br/><Text type="secondary" style={{fontSize:11}}>结束</Text></>} span={1}>
          <EditableCell value={val('periodEnd')} type="date" onChange={v => m('periodEnd', v)} error={err('periodEnd')} />
        </Descriptions.Item>
        <Descriptions.Item label="发送份数" span={1}>
          <EditableCell value={val('copies')} type="number" onChange={v => m('copies', v)} />
        </Descriptions.Item>
        <Descriptions.Item label="安装单位负责人" span={1}>
          <Select value={val('supervisorInstall') || undefined} onChange={v => m('supervisorInstall', v)}
            options={getContactOptions(record)} style={{ width: '100%' }} variant="borderless" allowClear showSearch
            filterOption={(i, o) => (o?.label || '').toLowerCase().includes(i.toLowerCase())} placeholder="选择" />
        </Descriptions.Item>
        <Descriptions.Item label="施工单位安全员" span={1}>
          <Select value={val('supervisorSafety') || undefined} onChange={v => m('supervisorSafety', v)}
            options={getContactOptions(record)} style={{ width: '100%' }} variant="borderless" allowClear showSearch
            filterOption={(i, o) => (o?.label || '').toLowerCase().includes(i.toLowerCase())} placeholder="选择" />
        </Descriptions.Item>
        <Descriptions.Item label="现场项目负责人" span={1}>
          <Select value={val('supervisorSite') || undefined} onChange={v => m('supervisorSite', v)}
            options={getContactOptions(record)} style={{ width: '100%' }} variant="borderless" allowClear showSearch
            filterOption={(i, o) => (o?.label || '').toLowerCase().includes(i.toLowerCase())} placeholder="选择" />
        </Descriptions.Item>
        <Descriptions.Item label="质量监督负责人" span={1}>
          <EditableCell value={val('supervisorQuality')} type="text" onChange={v => m('supervisorQuality', v)} />
        </Descriptions.Item>
        <Descriptions.Item label="安全监督负责人" span={1}>
          <EditableCell value={val('supervisorSafetyAdmin')} type="text" onChange={v => m('supervisorSafetyAdmin', v)} />
        </Descriptions.Item>
        <Descriptions.Item label="制作日期" span={1}>
          <EditableCell value={val('createdDate')} type="date" onChange={v => m('createdDate', v)} />
        </Descriptions.Item>
        <Descriptions.Item label="派送" span={3}>
          <EditableCell value={val('dispatch')} type="textarea" onChange={v => m('dispatch', v)} />
        </Descriptions.Item>
        <Descriptions.Item label="送报" span={3}>
          <EditableCell value={val('reportTo')} type="textarea" onChange={v => m('reportTo', v)} />
        </Descriptions.Item>
        <Descriptions.Item label="末尾日期" span={1}>
          <EditableCell value={val('endDate')} type="text" onChange={v => m('endDate', v)} />
        </Descriptions.Item>
      </Descriptions>
    )
  }

  return (
    <div>
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Tag color="blue">{dataSource.length} 条记录</Tag>
          {canUpdate && hasDirty && (
            <>
              <Tag color="orange">{Object.keys(dirtyData).length} 行已修改</Tag>
              <Button type="primary" size="small" icon={<SaveOutlined />} onClick={handleSaveAll} loading={saving}>
                保存全部
              </Button>
              <Button size="small" icon={<UndoOutlined />} onClick={discardAll}>
                放弃修改
              </Button>
            </>
          )}
          <Button size="small" onClick={() => setExpandedRows(expandedRows.size === 0 ? new Set(dataSource.map(r => r.key)) : new Set())}>
            {expandedRows.size === 0 ? '展开全部' : '收起全部'}
          </Button>
        </Space>
        {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={() => setAddModalOpen(true)}>新增行</Button>}
      </div>
      <Table
        columns={columns}
        dataSource={dataSource}
        loading={loading}
        size="small"
        expandable={{
          expandedRowRender,
          rowExpandable: () => true,
          expandedRowKeys: [...expandedRows],
          onExpandedRowsChange: (keys) => setExpandedRows(new Set(keys)),
        }}
        rowClassName={(record) => errors[record.key]?.length > 0 ? 'ant-table-row-error' : ''}
        pagination={false}
        bordered
        style={{ overflowX: 'auto' }}
        onRow={(record) => dirtyData[record.key] ? { style: { background: '#fffbe6' } } : {}}
      />
      <style>{'.ant-table-row-error td { border-color: #ff4d4f !important; }'}</style>
      <Modal
        title="选择检修项目新增通知单"
        open={addModalOpen}
        onOk={handleAddFromItem}
        onCancel={() => { setAddModalOpen(false); setSelectedItemId(null) }}
        confirmLoading={adding}
        okText="确定"
      >
        <Select
          showSearch
          placeholder="请选择检修项目"
          style={{ width: '100%' }}
          value={selectedItemId}
          onChange={setSelectedItemId}
          filterOption={(input, option) => (option?.label || '').toLowerCase().includes(input.toLowerCase())}
          options={availableItems.map(item => ({
            value: item.id,
            label: `${item.deviceName || ''} - ${item.workContent || ''}`.trim(),
          }))}
          notFoundContent={availableItems.length === 0 ? '所有项目已开具通知单' : '无匹配项目'}
        />
      </Modal>
    </div>
  )
}
