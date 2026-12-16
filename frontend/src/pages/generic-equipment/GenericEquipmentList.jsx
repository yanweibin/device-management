import React, { useEffect, useState, useRef } from 'react'
import {
  Table, Button, Space, Tag, Input, Select, Modal,
  App, Typography, Popconfirm, List, Descriptions, Spin, Upload,
  Alert, Progress
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  SearchOutlined, ReloadOutlined, LinkOutlined,
  SyncOutlined, ExportOutlined, ImportOutlined,
  DownloadOutlined, ExclamationCircleOutlined,
  WarningOutlined
} from '@ant-design/icons'
import { genericEquipmentApi, equipmentReferenceApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import GenericEquipmentForm from './GenericEquipmentForm'
import SyncPreviewModal from './SyncPreviewModal'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

export default function GenericEquipmentList() {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('generic_equipment:create')
  const canUpdate = hasPermission('generic_equipment:update')
  const canDelete = hasPermission('generic_equipment:delete')
  const canExport = hasPermission('generic_equipment:export')
  const canImport = hasPermission('generic_equipment:import')
  const canSync = hasPermission('generic_equipment:sync')
  const [loading, setLoading] = useState(false)
  const [dataSource, setDataSource] = useState([])
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [searchVersion, setSearchVersion] = useState(0)

  // 搜索条件
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState(undefined)
  const [status, setStatus] = useState(undefined)

  // 表单弹窗
  const [formVisible, setFormVisible] = useState(false)
  const [editRecord, setEditRecord] = useState(null)

  // 查看引用设备弹窗
  const [refModalVisible, setRefModalVisible] = useState(false)
  const [refModalData, setRefModalData] = useState([])
  const [refModalLoading, setRefModalLoading] = useState(false)
  const [refModalTitle, setRefModalTitle] = useState('')

  // 参数同步弹窗
  const [syncModalVisible, setSyncModalVisible] = useState(false)
  const [syncRecord, setSyncRecord] = useState(null)

  // Excel 导入弹窗
  const [importModalVisible, setImportModalVisible] = useState(false)
  const [importPreview, setImportPreview] = useState(null)
  const [importLoading, setImportLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const uploadRef = useRef(null)

  // 冗余检测弹窗
  const [dupModalVisible, setDupModalVisible] = useState(false)
  const [dupLoading, setDupLoading] = useState(false)
  const [dupData, setDupData] = useState([])

  // 字段库选项
  const { getOptions } = useFieldOptions()
  const [categoryOptions, setCategoryOptions] = useState([])

  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
  }, [getOptions])

  // 加载分页数据
  const loadData = async (page = 1, size = pageSize) => {
    setLoading(true)
    try {
      const params = { page, pageSize: size }
      if (keyword?.trim()) params.keyword = keyword.trim()
      if (category) params.category = category
      if (status) params.status = status

      const res = await genericEquipmentApi.page(params)
      const pageData = res.data || {}
      setDataSource(pageData.records || [])
      setTotal(pageData.total || 0)
      setCurrent(pageData.current || 1)
    } catch (error) {
      console.error('加载通用设备列表失败:', error)
      message.error('加载通用设备列表失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData(1, pageSize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchVersion, pageSize])

  const handleSearch = () => {
    setCurrent(1)
    setSearchVersion(v => v + 1)
  }

  const handleReset = () => {
    setKeyword('')
    setCategory(undefined)
    setStatus(undefined)
    setCurrent(1)
    setSearchVersion(v => v + 1)
  }

  // 新建/编辑
  const handleAdd = () => {
    setEditRecord(null)
    setFormVisible(true)
  }

  const handleEdit = (record) => {
    setEditRecord(record)
    setFormVisible(true)
  }

  const handleFormClose = () => {
    setFormVisible(false)
    setEditRecord(null)
  }

  const handleFormSuccess = () => {
    setFormVisible(false)
    setEditRecord(null)
    loadData(current, pageSize)
  }

  // 删除
  const handleDelete = async (id) => {
    try {
      await genericEquipmentApi.delete(id)
      message.success('删除成功')
      loadData(current, pageSize)
    } catch (error) {
      if (error?.code === 409) {
        const refCount = error?.data?.referenceCount || 0
        message.error(`该通用设备被 ${refCount} 台产线设备引用，无法删除`)
      } else {
        message.error('删除失败：' + (error?.message || '未知错误'))
      }
    }
  }

  // 查看引用设备
  const handleViewReferences = async (record) => {
    setRefModalTitle(`「${record.name || record.code}」的引用设备`)
    setRefModalVisible(true)
    setRefModalLoading(true)
    try {
      const res = await equipmentReferenceApi.getByGeneric(record.id)
      setRefModalData(res.data || [])
    } catch (error) {
      message.error('加载引用设备列表失败')
      setRefModalData([])
    } finally {
      setRefModalLoading(false)
    }
  }

  // 参数同步
  const handleSync = (record) => {
    setSyncRecord(record)
    setSyncModalVisible(true)
  }

  const handleSyncClose = () => {
    setSyncModalVisible(false)
    setSyncRecord(null)
  }

  const handleSyncSuccess = () => {
    setSyncModalVisible(false)
    setSyncRecord(null)
    loadData(current, pageSize)
  }

  // 查看详情
  const handleView = (record) => {
    setEditRecord(record)
    setFormVisible(true)
  }

  // ==================== Excel 导出 ====================
  const handleExport = async () => {
    try {
      const blob = await genericEquipmentApi.exportExcel()
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      const now = new Date()
      const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
      link.download = `通用设备_${dateStr}.xlsx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      message.success('导出成功')
    } catch (error) {
      message.error('导出失败：' + (error?.message || '未知错误'))
    }
  }

  // ==================== Excel 导入 ====================
  const handleImportOpen = () => {
    setImportPreview(null)
    setImportModalVisible(true)
  }

  const handleDownloadTemplate = async () => {
    try {
      const blob = await genericEquipmentApi.downloadTemplate()
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      link.download = '通用设备导入模板.xlsx'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch (error) {
      message.error('下载模板失败')
    }
  }

  const { validateFiles } = useFileIntake({
    acceptExts: ['.xlsx', '.xls'],
    maxSize: 20 * 1024 * 1024,
    typeErrorMsg: '仅支持 .xlsx / .xls 格式文件',
    sizeErrorMsg: '文件不能超过 {max}',
  })
  const handleFileUpload = async (file) => {
    const { errors } = validateFiles([file])
    if (errors.length) { errors.forEach(e => message.error(e)); return false }
    setImportLoading(true)
    try {
      const res = await genericEquipmentApi.previewImport(file)
      setImportPreview(res.data || {})
    } catch (error) {
      message.error('解析文件失败：' + (error?.message || '未知错误'))
      setImportPreview(null)
    } finally {
      setImportLoading(false)
    }
    return false // 阻止 Upload 默认上传
  }

  const handleConfirmImport = async () => {
    if (!importPreview?.rows || importPreview.validRows === 0) {
      message.warning('没有可导入的有效数据')
      return
    }
    setImporting(true)
    try {
      const validRows = importPreview.rows.filter(r => r.valid)
      const res = await genericEquipmentApi.executeImport(validRows)
      const imported = res.data?.importedCount || 0
      message.success(`成功导入 ${imported} 条记录`)
      setImportModalVisible(false)
      setImportPreview(null)
      loadData(1, pageSize)
    } catch (error) {
      message.error('导入失败：' + (error?.message || '未知错误'))
    } finally {
      setImporting(false)
    }
  }

  // ==================== 冗余检测 ====================
  const handleDuplicateCheck = async () => {
    setDupModalVisible(true)
    setDupLoading(true)
    setDupData([])
    try {
      const res = await genericEquipmentApi.duplicates(0.8)
      setDupData(res.data || [])
    } catch (error) {
      message.error('冗余检测失败：' + (error?.message || '未知错误'))
    } finally {
      setDupLoading(false)
    }
  }

  const statusOptions = [
    { value: 'active', label: '在用' },
    { value: 'archived', label: '已归档' }
  ]

  const columns = [
    {
      title: '编码',
      dataIndex: 'code',
      width: 160,
      render: (text) => <Text code>{text}</Text>
    },
    {
      title: '名称',
      dataIndex: 'name',
      width: 220,
      ellipsis: true
    },
    {
      title: '类别',
      dataIndex: 'category',
      width: 100,
      render: (text) => text ? <Tag>{text}</Tag> : '-'
    },
    {
      title: '型号',
      dataIndex: 'model',
      width: 120,
      render: (text) => text || '-'
    },
    {
      title: '规格',
      dataIndex: 'spec',
      width: 140,
      ellipsis: true,
      render: (text) => text || '-'
    },
    {
      title: '件型',
      dataIndex: 'partType',
      width: 80,
      render: (text) => text || '-'
    },
    {
      title: 'ABC分类',
      dataIndex: 'abcClass',
      width: 80,
      render: (text) => {
        if (!text) return '-'
        const colorMap = { A: 'red', B: 'orange', C: 'green' }
        return <Tag color={colorMap[text] || 'default'}>{text}</Tag>
      }
    },
    {
      title: '引用数',
      dataIndex: 'referenceCount',
      width: 70,
      align: 'center',
      render: (text) => text || 0
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (text) => {
        const colorMap = { active: 'green', archived: 'default' }
        const labelMap = { active: '在用', archived: '已归档' }
        return <Tag color={colorMap[text] || 'default'}>{labelMap[text] || text}</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 180,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EditOutlined />}
            onClick={() => handleView(record)}>查看</Button>
          {canUpdate && (
            <Button type="link" size="small" icon={<EditOutlined />}
              onClick={() => handleEdit(record)}>编辑</Button>
          )}
          <Button type="link" size="small" icon={<LinkOutlined />}
            onClick={() => handleViewReferences(record)}
            disabled={!record.referenceCount}>引用设备</Button>
          {canSync && (
            <Button type="link" size="small" icon={<SyncOutlined />}
              onClick={() => handleSync(record)}
              disabled={!record.referenceCount}>参数同步</Button>
          )}
          {canDelete && (
            <Popconfirm
              title="确认删除"
              description={`确定要删除「${record.name}」吗？`}
              onConfirm={() => handleDelete(record.id)}
              okType="danger"
            >
              <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  return (
    <div style={{ padding: 24 }}>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Space wrap>
          <Input.Search
            placeholder="搜索名称/型号"
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            onSearch={handleSearch}
            style={{ width: 240 }}
            allowClear
            prefix={<SearchOutlined />}
          />
          <Select
            placeholder="类别筛选"
            value={category}
            onChange={v => setCategory(v)}
            style={{ width: 140 }}
            allowClear
            options={categoryOptions}
          />
          <Select
            placeholder="状态筛选"
            value={status}
            onChange={v => setStatus(v)}
            style={{ width: 120 }}
            allowClear
            options={statusOptions}
          />
          <Button onClick={handleSearch} type="primary" icon={<SearchOutlined />}>搜索</Button>
          <Button onClick={handleReset} icon={<ReloadOutlined />}>重置</Button>
        </Space>
        <Space>
          {canExport && <Button icon={<ExportOutlined />} onClick={handleExport}>导出</Button>}
          {canImport && <Button icon={<ImportOutlined />} onClick={handleImportOpen}>导入</Button>}
          <Button icon={<WarningOutlined />} onClick={handleDuplicateCheck}>冗余检测</Button>
          {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新建通用设备</Button>}
        </Space>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={dataSource}
        loading={loading}
        scroll={{ x: 1200 }}
        pagination={{
          current,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (p, s) => { setCurrent(p); setPageSize(s); setSearchVersion(v => v + 1) }
        }}
      />

      <GenericEquipmentForm
        visible={formVisible}
        record={editRecord}
        categoryOptions={categoryOptions}
        onCancel={handleFormClose}
        onSuccess={handleFormSuccess}
      />

      {/* 引用设备查看弹窗 */}
      <Modal
        title={refModalTitle}
        open={refModalVisible}
        onCancel={() => setRefModalVisible(false)}
        footer={null}
        width={640}
        destroyOnHidden
      >
        <Spin spinning={refModalLoading}>
          {refModalData.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 24, color: '#999' }}>暂无设备引用该通用设备</div>
          ) : (
            <List
              dataSource={refModalData}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    title={
                      <Space>
                        <Text code>{item.equipment_code}</Text>
                        <Text strong>{item.equipment_name}</Text>
                      </Space>
                    }
                    description={
                      <Space size={16}>
                        {item.workshop_name && <Tag color="blue">{item.workshop_name}</Tag>}
                        {item.location && <Text type="secondary">位置：{item.location}</Text>}
                      </Space>
                    }
                  />
                </List.Item>
              )}
            />
          )}
        </Spin>
      </Modal>

      {/* 参数同步预览弹窗 */}
      <SyncPreviewModal
        visible={syncModalVisible}
        genericRecord={syncRecord}
        onCancel={handleSyncClose}
        onSuccess={handleSyncSuccess}
      />

      {/* Excel 导入弹窗 */}
      <Modal
        title="导入通用设备"
        open={importModalVisible}
        onCancel={() => { setImportModalVisible(false); setImportPreview(null) }}
        footer={importPreview ? [
          <Button key="cancel" onClick={() => setImportModalVisible(false)}>取消</Button>,
          <Button key="import" type="primary" loading={importing}
            onClick={handleConfirmImport}
            disabled={!importPreview.validRows || importPreview.validRows === 0}>
            确认导入 ({importPreview.validRows || 0} 条)
          </Button>
        ] : null}
        width={800}
        destroyOnHidden
      >
        {!importPreview ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Alert
              message="导入说明"
              description={
                <div>
                  <p>1. 下载导入模板，按模板格式填写数据</p>
                  <p>2. 编码留空将自动生成；名称和类别为必填项</p>
                  <p>3. 上传填写好的 Excel 文件进行预览和校验</p>
                </div>
              }
              type="info"
              style={{ marginBottom: 24, textAlign: 'left' }}
            />
            <Space direction="vertical" size="middle">
              <Button icon={<DownloadOutlined />} onClick={handleDownloadTemplate}>
                下载导入模板
              </Button>
              <Upload
                ref={uploadRef}
                accept=".xlsx,.xls"
                showUploadList={false}
                beforeUpload={handleFileUpload}
                maxCount={1}
              >
                <Button type="primary" icon={<ImportOutlined />} loading={importLoading}>
                  选择 Excel 文件上传
                </Button>
              </Upload>
            </Space>
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: 16, display: 'flex', gap: 24 }}>
              <div>总行数：<Text strong>{importPreview.totalRows}</Text></div>
              <div>有效行数：<Text strong style={{ color: '#52c41a' }}>{importPreview.validRows}</Text></div>
              <div>错误行数：<Text strong style={{ color: '#ff4d4f' }}>{importPreview.errorRows}</Text></div>
            </div>
            {importPreview.rows && importPreview.rows.length > 0 && (
              <Table
                rowKey="rowNum"
                dataSource={importPreview.rows}
                columns={[
                  { title: '行号', dataIndex: 'rowNum', width: 60 },
                  { title: '编码', dataIndex: 'code', width: 140, render: v => v || <Text type="secondary">自动生成</Text> },
                  { title: '名称', dataIndex: 'name', width: 180 },
                  { title: '类别', dataIndex: 'category', width: 90 },
                  { title: '型号', dataIndex: 'model', width: 100, render: v => v || '-' },
                  { title: '规格', dataIndex: 'spec', width: 120, render: v => v || '-' },
                  { title: '状态', dataIndex: 'status', width: 80 },
                  {
                    title: '校验', dataIndex: 'valid', width: 140,
                    render: (valid, record) => valid
                      ? <Tag color="success">通过</Tag>
                      : <span>{record.errors?.map((e, i) => <Tag key={i} color="error">{e}</Tag>)}</span>
                  }
                ]}
                size="small"
                scroll={{ y: 400 }}
                pagination={false}
              />
            )}
          </div>
        )}
      </Modal>

      {/* 冗余检测弹窗 */}
      <Modal
        title="冗余设备检测"
        open={dupModalVisible}
        onCancel={() => setDupModalVisible(false)}
        footer={null}
        width={800}
        destroyOnHidden
      >
        <Spin spinning={dupLoading}>
          {dupData.length === 0 && !dupLoading ? (
            <div style={{ textAlign: 'center', padding: 24, color: '#52c41a' }}>
              <ExclamationCircleOutlined style={{ fontSize: 32, marginBottom: 8 }} />
              <div>未检测到冗余设备（相似度 &ge; 80%）</div>
            </div>
          ) : (
            <List
              dataSource={dupData}
              renderItem={(item) => (
                <List.Item>
                  <div style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Space>
                        <Tag color="orange">相似度 {(item.similarity * 100).toFixed(0)}%</Tag>
                        <Text type="secondary">{item.reason}</Text>
                      </Space>
                    </div>
                    <div style={{ display: 'flex', gap: 24 }}>
                      <div style={{ flex: 1, padding: 8, background: '#fafafa', borderRadius: 4 }}>
                        <div><Text code>{item.equipmentA?.code}</Text></div>
                        <div><Text strong>{item.equipmentA?.name}</Text></div>
                        <div><Text type="secondary">{item.equipmentA?.model} / {item.equipmentA?.spec}</Text></div>
                        <div><Tag>{item.equipmentA?.category}</Tag></div>
                      </div>
                      <div style={{ flex: 1, padding: 8, background: '#fafafa', borderRadius: 4 }}>
                        <div><Text code>{item.equipmentB?.code}</Text></div>
                        <div><Text strong>{item.equipmentB?.name}</Text></div>
                        <div><Text type="secondary">{item.equipmentB?.model} / {item.equipmentB?.spec}</Text></div>
                        <div><Tag>{item.equipmentB?.category}</Tag></div>
                      </div>
                    </div>
                  </div>
                </List.Item>
              )}
            />
          )}
        </Spin>
      </Modal>
    </div>
  )
}
