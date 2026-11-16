import React, { useEffect, useRef, useState } from 'react'
import {
  Modal, Form, Input, Select, Button, Space, App, Divider,
  Table, Tag, Timeline, Typography, Spin, Image
} from 'antd'
import { ClockCircleOutlined, UploadOutlined, DeleteOutlined } from '@ant-design/icons'
import { genericEquipmentApi, supplierApi, uploadApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import ParamSection from '../equipment/ParamSection'
import SyncPreviewModal from './SyncPreviewModal'

const { TextArea } = Input
const { Text } = Typography

/**
 * 通用设备新建/编辑表单弹窗
 * 支持快速定义和完整定义双模式
 * Phase 4: 新增参数版本历史查看功能
 */
export default function GenericEquipmentForm({ visible, record, categoryOptions, onCancel, onSuccess }) {
  const { message } = App.useApp()
  const { getOptions } = useFieldOptions()
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [fullMode, setFullMode] = useState(false)

  // 参数同步弹窗
  const [syncModalVisible, setSyncModalVisible] = useState(false)
  const [syncRecord, setSyncRecord] = useState(null)

  // 参数版本历史弹窗
  const [historyModalVisible, setHistoryModalVisible] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyData, setHistoryData] = useState([])
  const [historyGrouped, setHistoryGrouped] = useState({})

  // 字段选项
  const [unitOptions, setUnitOptions] = useState([])
  const [abcClassOptions, setAbcClassOptions] = useState([])
  const [partTypeOptions, setPartTypeOptions] = useState([])
  const [supplierOptions, setSupplierOptions] = useState([])

  // 动态加载字段选项
  useEffect(() => {
    setUnitOptions(getOptions('equipment.quantity_unit'))
    setAbcClassOptions(getOptions('equipment.abc_class') || [
      { value: 'A', label: 'A (关键设备)' },
      { value: 'B', label: 'B (重要设备)' },
      { value: 'C', label: 'C (一般设备)' }
    ])
    setPartTypeOptions(getOptions('equipment.part_type'))
  }, [getOptions])

  // 加载供应商列表
  useEffect(() => {
    if (visible) {
      supplierApi.list().then(res => {
        const list = (res.data || []).map(s => ({ value: s.id, label: s.name }))
        setSupplierOptions(list)
      }).catch(() => {})
    }
  }, [visible])

  // 编辑模式：预填数据
  useEffect(() => {
    if (visible && record) {
      form.setFieldsValue({
        name: record.name,
        category: record.category,
        model: record.model,
        spec: record.spec,
        quantityUnit: record.quantityUnit,
        manufacturerId: record.manufacturerId,
        abcClass: record.abcClass,
        partType: record.partType,
        description: record.description,
        imageUrl: record.imageUrl,
        status: record.status || 'active',
        params: record.params || []
      })
      if (record.manufacturerId || record.abcClass || record.partType || record.description || record.imageUrl) {
        setFullMode(true)
      }
    } else if (visible) {
      form.resetFields()
      form.setFieldsValue({ status: 'active', params: [] })
      setFullMode(false)
    }
  }, [visible, record, form])

  // 如果是编辑，先加载完整详情
  useEffect(() => {
    if (visible && record?.id) {
      setLoading(true)
      genericEquipmentApi.detail(record.id).then(res => {
        const d = res.data || {}
        form.setFieldsValue({
          name: d.name,
          category: d.category,
          model: d.model,
          spec: d.spec,
          quantityUnit: d.quantityUnit,
          manufacturerId: d.manufacturerId,
          abcClass: d.abcClass,
          partType: d.partType,
          description: d.description,
          imageUrl: d.imageUrl,
          status: d.status || 'active',
          params: d.params || []
        })
        if (d.manufacturerId || d.abcClass || d.partType || d.description || d.imageUrl) {
          setFullMode(true)
        }
      }).catch(err => {
        message.error('加载详情失败')
      }).finally(() => setLoading(false))
    }
  }, [visible, record?.id, form, message])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setLoading(true)

      const params = (values.params || []).filter(p => p && p.paramKey).map((p, idx) => ({
        paramKey: p.paramKey,
        paramValue: p.paramValue,
        paramGroup: p.paramGroup,
        paramType: p.paramType,
        unit: p.unit,
        isCritical: p.isCritical || false,
        designValue: p.designValue,
        upperLimit: p.upperLimit,
        lowerLimit: p.lowerLimit,
        enumFieldCode: p.enumFieldCode,
        templateId: p.templateId,
        sortOrder: idx + 1
      }))

      const payload = {
        name: values.name,
        category: values.category,
        model: values.model,
        spec: values.spec,
        quantityUnit: values.quantityUnit,
        status: values.status || 'active',
        params
      }

      if (fullMode) {
        payload.manufacturerId = values.manufacturerId
        payload.abcClass = values.abcClass
        payload.partType = values.partType
        payload.description = values.description
        payload.imageUrl = values.imageUrl
      }

      if (record?.id) {
        await genericEquipmentApi.update(record.id, payload)
        message.success('更新成功')
        const refCount = record.referenceCount
        if (refCount > 0) {
          Modal.confirm({
            title: '参数同步',
            content: `该通用设备被 ${refCount} 台设备引用，是否同步参数到引用设备？`,
            okText: '同步参数',
            cancelText: '暂不同步',
            onOk: () => {
              setSyncRecord({ ...record, ...payload })
              setSyncModalVisible(true)
            },
            onCancel: () => {
              onSuccess()
            }
          })
          return
        }
      } else {
        await genericEquipmentApi.create(payload)
        message.success('创建成功')
      }
      onSuccess()
    } catch (error) {
      if (error?.errorFields) return
      message.error('保存失败：' + (error?.message || '未知错误'))
    } finally {
      setLoading(false)
    }
  }

  // ==================== 参数版本历史 ====================
  const handleShowHistory = async () => {
    if (!record?.id) return
    setHistoryModalVisible(true)
    setHistoryLoading(true)
    try {
      const res = await genericEquipmentApi.paramHistory(record.id)
      const data = res.data || []
      setHistoryData(data)

      // 按 paramKey 分组，取每个参数最新的记录
      const grouped = {}
      for (const item of data) {
        const key = item.paramKey || '未知参数'
        if (!grouped[key]) {
          grouped[key] = []
        }
        grouped[key].push(item)
      }
      setHistoryGrouped(grouped)
    } catch (error) {
      message.error('加载参数历史失败')
      setHistoryData([])
      setHistoryGrouped({})
    } finally {
      setHistoryLoading(false)
    }
  }

  // 格式化时间
  const formatTime = (str) => {
    if (!str) return '-'
    try {
      const d = new Date(str)
      return d.toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
      })
    } catch {
      return str
    }
  }

  return (
    <Modal
      title={
        <Space>
          {record ? '编辑通用设备' : '新建通用设备'}
          {record?.id && (
            <Button type="link" size="small" icon={<ClockCircleOutlined />}
              onClick={handleShowHistory}>
              参数历史
            </Button>
          )}
        </Space>
      }
      open={visible}
      onCancel={onCancel}
      onOk={handleSubmit}
      confirmLoading={loading}
      width={fullMode ? 900 : 560}
      destroyOnHidden
      okText="保存"
      cancelText="取消"
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ status: 'active', params: [] }}
      >
        {/* 快速定义 */}
        <Form.Item
          name="name"
          label="名称"
          rules={[{ required: true, message: '请输入通用设备名称' }]}
        >
          <Input placeholder="如：SKF 22220EK 调心滚子轴承" maxLength={200} />
        </Form.Item>

        <Form.Item
          name="category"
          label="类别"
          rules={[{ required: true, message: '请选择设备类别' }]}
        >
          <Select placeholder="请选择类别" options={categoryOptions} showSearch allowClear />
        </Form.Item>

        <Form.Item name="model" label="型号">
          <Input placeholder="如：22220EK" maxLength={100} />
        </Form.Item>

        <Form.Item name="spec" label="规格">
          <Input placeholder="如：Φ100×Φ180×46" maxLength={200} />
        </Form.Item>

        <Form.Item name="quantityUnit" label="默认单位">
          <Select placeholder="请选择单位" options={unitOptions} allowClear showSearch />
        </Form.Item>

        {!fullMode ? (
          <Button type="link" onClick={() => setFullMode(true)} style={{ padding: 0 }}>
            展开完整定义 →
          </Button>
        ) : (
          <>
            <Button type="link" onClick={() => setFullMode(false)} style={{ padding: 0 }}>
              ← 收起完整定义
            </Button>

            <Divider style={{ margin: '12px 0' }} />

            <Form.Item name="manufacturerId" label="制造厂家">
              <Select
                placeholder="搜索并选择制造厂家"
                options={supplierOptions}
                showSearch
                allowClear
                filterOption={(input, option) =>
                  (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>

            <Form.Item name="abcClass" label="ABC分类">
              <Select placeholder="请选择ABC分类" options={abcClassOptions} allowClear />
            </Form.Item>

            <Form.Item name="partType" label="件型">
              <Select placeholder="请选择件型" options={partTypeOptions} allowClear />
            </Form.Item>

            <Form.Item name="description" label="描述说明">
              <TextArea placeholder="设备描述说明..." rows={3} maxLength={2000} showCount />
            </Form.Item>

            <Form.Item name="imageUrl" label="设备图片">
              <ImageUploader maxSizeMB={20} />
            </Form.Item>

            <Form.Item name="status" label="状态">
              <Select
                options={[
                  { value: 'active', label: '在用' },
                  { value: 'archived', label: '已归档' }
                ]}
              />
            </Form.Item>

            <Divider style={{ margin: '12px 0' }} />

            <Form.Item label="技术参数" style={{ marginBottom: 0 }}>
              <ParamSection
                form={form}
                record={record}
                categoryOptions={categoryOptions}
                ownerType="generic_equipment"
              />
            </Form.Item>
          </>
        )}
      </Form>

      {/* 参数版本历史弹窗 */}
      <Modal
        title={`「${record?.name || ''}」参数版本历史`}
        open={historyModalVisible}
        onCancel={() => setHistoryModalVisible(false)}
        footer={null}
        width={900}
        destroyOnHidden
      >
        <div style={{ maxHeight: 500, overflow: 'auto' }}>
          {historyLoading ? (
            <div style={{ textAlign: 'center', padding: 48 }}>加载中...</div>
          ) : Object.keys(historyGrouped).length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: '#999' }}>
              暂无参数变更历史记录
            </div>
          ) : (
            Object.entries(historyGrouped).map(([paramKey, entries]) => (
              <div key={paramKey} style={{ marginBottom: 20, padding: '12px 16px', background: '#fafafa', borderRadius: 6, border: '1px solid #e8e8e8' }}>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 12, color: '#1677ff' }}>
                  {paramKey}
                  <Text type="secondary" style={{ marginLeft: 8, fontSize: 12, fontWeight: 400 }}>
                    ({entries.length} 条变更记录)
                  </Text>
                </div>
                <Table
                  rowKey="id"
                  dataSource={entries.slice(0, 10)}
                  size="small"
                  pagination={entries.length > 10 ? { pageSize: 10, size: 'small' } : false}
                  columns={[
                    {
                      title: '时间', dataIndex: 'changedAt', width: 160,
                      render: (v) => <Text style={{ fontSize: 12 }}>{formatTime(v)}</Text>
                    },
                    {
                      title: '参数值', dataIndex: 'paramValue', width: 120,
                      render: (v) => v != null ? <Tag>{v}</Tag> : '-'
                    },
                    {
                      title: '设计值', dataIndex: 'designValue', width: 100,
                      render: (v) => v || '-'
                    },
                    {
                      title: '下限', dataIndex: 'lowerLimit', width: 80, align: 'right',
                      render: (v) => v != null ? v : '-'
                    },
                    {
                      title: '上限', dataIndex: 'upperLimit', width: 80, align: 'right',
                      render: (v) => v != null ? v : '-'
                    },
                    {
                      title: '单位', dataIndex: 'unit', width: 60,
                      render: (v) => v || '-'
                    },
                    {
                      title: '关键', dataIndex: 'isCritical', width: 60,
                      render: (v) => v ? <Tag color="red">是</Tag> : '-'
                    }
                  ]}
                />
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* 参数同步预览弹窗 */}
      <SyncPreviewModal
        visible={syncModalVisible}
        genericRecord={syncRecord}
        onCancel={() => {
          setSyncModalVisible(false)
          setSyncRecord(null)
        }}
        onSuccess={() => {
          setSyncModalVisible(false)
          setSyncRecord(null)
          onSuccess()
        }}
      />
    </Modal>
  )
}

/**
 * 图片上传预览组件
 * 支持拖拽、双击选择、Ctrl+V 粘贴上传，支持预览和移除
 */
function ImageUploader({ value, onChange, maxSizeMB = 20 }) {
  const { message } = App.useApp()
  const [uploading, setUploading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(value || '')
  const fileInputRef = useRef(null)

  // 同步外部 value
  useEffect(() => { setPreviewUrl(value || '') }, [value])

  const maxBytes = maxSizeMB * 1024 * 1024

  const triggerChange = (url) => {
    setPreviewUrl(url)
    onChange?.(url || '')
  }

  const doUpload = async (file) => {
    if (file.size > maxBytes) {
      message.error(`文件大小不能超过 ${maxSizeMB}MB，当前文件大小为 ${(file.size / 1024 / 1024).toFixed(1)}MB`)
      return
    }
    if (!file.type.startsWith('image/')) {
      message.error('请上传图片文件')
      return
    }
    setUploading(true)
    try {
      const res = await uploadApi.upload(file)
      if (res.code === 200 && res.data) {
        triggerChange(res.data.url)
        message.success('上传成功')
      } else {
        message.error(res.message || '上传失败')
      }
    } catch (err) {
      message.error(err?.message || '上传失败，请重试')
    } finally {
      setUploading(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer?.files?.[0]
    if (file) doUpload(file)
  }

  const handleFileSelect = (e) => {
    const file = e.target?.files?.[0]
    if (file) doUpload(file)
  }

  const handlePaste = (e) => {
    const file = e.clipboardData?.items?.[0]?.getAsFile()
    if (file) doUpload(file)
  }

  const handleRemove = () => {
    triggerChange('')
    message.info('图片已移除')
  }

  // 上传区域 UI
  const uploadArea = (
    <div
      onDrop={handleDrop}
      onDragOver={e => { e.preventDefault(); e.stopPropagation() }}
      onDragEnter={e => { e.preventDefault(); e.stopPropagation() }}
      onDoubleClick={() => fileInputRef.current?.click()}
      onPaste={handlePaste}
      tabIndex={0}
      style={{
        border: '1px dashed #d9d9d9',
        borderRadius: 8,
        padding: previewUrl ? 0 : '24px 16px',
        textAlign: 'center',
        cursor: 'pointer',
        background: previewUrl ? 'transparent' : '#fafafa',
        transition: 'border-color 0.3s',
        minHeight: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        outline: 'none'
      }}
      onFocus={e => e.currentTarget.style.borderColor = '#1677ff'}
      onBlur={e => e.currentTarget.style.borderColor = '#d9d9d9'}
    >
      {uploading ? (
        <Spin tip="上传中..."><div style={{ width: 48, height: 48 }} /></Spin>
      ) : previewUrl ? (
        <div style={{ position: 'relative', width: '100%', textAlign: 'center' }}>
          <Image src={previewUrl} style={{ maxWidth: '100%', maxHeight: 200, borderRadius: 6 }}
          />
          <Button
            type="text" danger size="small" icon={<DeleteOutlined />}
            onClick={handleRemove}
            style={{ position: 'absolute', top: 4, right: 4, zIndex: 1 }}
          />
        </div>
      ) : (
        <div>
          <UploadOutlined style={{ fontSize: 32, color: '#999' }} />
          <div style={{ marginTop: 8, color: '#999', fontSize: 12 }}>
            拖拽图片到此处 / 双击选择 / Ctrl+V 粘贴
          </div>
          <div style={{ color: '#bbb', fontSize: 11, marginTop: 4 }}>
            仅限图片格式，不超过 {maxSizeMB}MB
          </div>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFileSelect}
      />
    </div>
  )

  return uploadArea
}
