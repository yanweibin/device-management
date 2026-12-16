import React, { useState, useEffect } from 'react'
import { Modal, Form, Input, DatePicker, Button, message, Select, Row, Col, Upload, Space, Typography } from 'antd'
import { InboxOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'
import { contractApi, fieldOptionApi } from '../../api/index'
import ContractForm from '../contract/ContractForm'
import { useAuth } from '../../contexts/AuthContext'
import { useFileIntake } from '../../hooks/useFileIntake'

const { Text } = Typography
const { Dragger } = Upload

const compressImage = (file) => new Promise((resolve) => {
  const reader = new FileReader()
  reader.onload = (e) => {
    const img = new Image()
    img.onload = () => {
      const MAX = 1200
      let w = img.width, h = img.height
      if (w > MAX || h > MAX) {
        if (w > h) { h = Math.round(h * MAX / w); w = MAX }
        else { w = Math.round(w * MAX / h); h = MAX }
      }
      const canvas = document.createElement('canvas')
      canvas.width = w; canvas.height = h
      canvas.getContext('2d').drawImage(img, 0, 0, w, h)
      resolve(canvas.toDataURL('image/jpeg', 0.6))
    }
    img.src = e.target.result
  }
  reader.readAsDataURL(file)
})

/**
 * 独立验收单（脱离检修记录直接创建）
 * record 为 null 时新建；否则编辑（record.recordId 为独立验收单主键）
 */
export default function StandaloneAcceptanceModal({ open, onClose, record, onSaved }) {
  const { hasPermission } = useAuth()
  const canCreateContract = hasPermission('contract:create')
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const [contractOptions, setContractOptions] = useState([])
  const [uploadedPhotos, setUploadedPhotos] = useState([])
  const [contractModalOpen, setContractModalOpen] = useState(false)
  const [contractPrefill, setContractPrefill] = useState(null)
  const [planOptions, setPlanOptions] = useState([])
  const [itemOptions, setItemOptions] = useState([])
  const [linkPlanId, setLinkPlanId] = useState(null)
  const [fieldTypeOptions, setFieldTypeOptions] = useState([])
  const [fieldCompletionOptions, setFieldCompletionOptions] = useState([])

  const isEdit = !!record

  const loadContractList = () => {
    contractApi.list().then(res => {
      setContractOptions((res.data || []).map(c => ({ value: c.id, label: `${c.contractNo || ''} - ${c.projectName || ''}` })))
    }).catch(() => {})
  }

  const addPhoto = async (file) => {
    const dataUrl = await compressImage(file)
    setUploadedPhotos(prev => [...prev, {
      uid: file.uid || `img_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      name: file.name || `截图_${dayjs().format('YYYYMMDDHHmmss')}.png`,
      dataUrl,
    }])
  }

  useEffect(() => {
    if (!open) return
    form.resetFields()
    setUploadedPhotos([])
    setLinkPlanId(null)
    setItemOptions([])
    loadContractList()
    fieldOptionApi.getOptionsByField('contract.type').then(res =>
      setFieldTypeOptions((res.data || []).map(o => ({ value: o.label, label: o.label })))
    ).catch(() => {})
    fieldOptionApi.getOptionsByField('contract.completion_status').then(res =>
      setFieldCompletionOptions((res.data || []).map(o => ({ value: o.label, label: o.label })))
    ).catch(() => {})
    overhaulApi.getPlanOptions()
      .then(res => setPlanOptions((res.data || []).map(p => ({ value: p.id, label: p.planName }))))
      .catch(() => setPlanOptions([]))

    if (record) {
      setLinkPlanId(record.planId || null)
      if (record.planId) loadItems(record.planId, record.itemId)
      try {
        const j = record.acceptance ? JSON.parse(record.acceptance) : {}
        form.setFieldsValue({
          contractId: j.contractId || record.contractId || undefined,
          projectName: j.projectName || record.projectName || '',
          contractNo: j.contractNo || record.contractNo || '',
          contractor: j.contractor || record.contractor || '',
          leader: j.leader || record.leader || '',
          quantity: j.quantity || record.quantity || '',
          address: j.address || record.address || '',
          startDate: (j.startDate || record.startDate) ? dayjs(j.startDate || record.startDate) : null,
          endDate: (j.endDate || record.endDate) ? dayjs(j.endDate || record.endDate) : null,
          date: (j.date || record.acceptanceDate) ? dayjs(j.date || record.acceptanceDate) : null,
        })
        setUploadedPhotos(j.photos || [])
      } catch {
        form.setFieldsValue({
          contractId: record.contractId,
          projectName: record.projectName,
          contractNo: record.contractNo,
          contractor: record.contractor,
          leader: record.leader,
          quantity: record.quantity,
          address: record.address,
          startDate: record.startDate ? dayjs(record.startDate) : null,
          endDate: record.endDate ? dayjs(record.endDate) : null,
          date: record.acceptanceDate ? dayjs(record.acceptanceDate) : null,
        })
      }
    }
  }, [open, record])

  const loadItems = (pid, selected) => {
    overhaulApi.getItemOptions(pid)
      .then(res => {
        setItemOptions((res.data || []).map(i => ({ value: i.id, label: i.deviceName || `项目#${i.id}`, contractor: i.contractor, workContent: i.workContent })))
        if (selected) form.setFieldValue('linkItemId', selected)
      })
      .catch(() => setItemOptions([]))
  }

  const handleLinkPlanChange = (pid) => {
    setLinkPlanId(pid)
    form.setFieldValue('linkItemId', undefined)
    if (pid) { loadItems(pid) } else { setItemOptions([]) }
  }

  const handleLinkItemChange = (iid) => {
    if (!iid) return
    const it = itemOptions.find(o => o.value === iid)
    if (!it) return
    const patch = {}
    if (!form.getFieldValue('projectName')) patch.projectName = it.workContent || it.label
    if (it.contractor && !form.getFieldValue('contractor')) patch.contractor = it.contractor
    form.setFieldsValue(patch)
  }

  const handleContractChange = (contractId) => {
    if (!contractId) {
      form.setFieldsValue({ projectName: '', contractor: '', contractNo: '', leader: '', quantity: '' })
      return
    }
    contractApi.detail(contractId).then(res => {
      const c = res.data?.contract
      const items = res.data?.items || []
      if (c) {
        form.setFieldsValue({
          contractor: c.signUnit || '',
          contractNo: c.contractNo || '',
          leader: c.contactName || '',
        })
        if (items.length === 1) {
          form.setFieldsValue({ projectName: items[0].projectName, quantity: items[0].projectContent || '' })
        }
      }
    }).catch(() => {})
  }

  // 统一照片采集：collectOnly 校验 + 压缩由 addPhoto 负责
  // globalPaste：弹窗打开期间任意位置 Ctrl+V 都能粘贴照片，不依赖焦点是否落在上传区
  const { intake } = useFileIntake({
    accept: 'image/*',
    acceptTypes: ['image/'],
    maxSize: 20 * 1024 * 1024,
    collectOnly: true,
    globalPaste: open && !contractModalOpen,
    typeErrorMsg: '仅支持上传图片',
    sizeErrorMsg: '单张图片不能超过 {max}',
    onFiles: async (files) => { for (const f of files) await addPhoto(f) },
  })
  const handlePhotoUpload = (file) => { intake([file]); return false }

  const openContractModal = () => {
    setContractPrefill({
      projectName: form.getFieldValue('projectName') || '',
      projectContent: form.getFieldValue('quantity') || '',
      signUnit: form.getFieldValue('contractor') || '',
      contactName: form.getFieldValue('leader') || '',
      type: '检修合同',
      isCompleted: '已验收',
    })
    setContractModalOpen(true)
  }

  const handleContractSaved = async () => {
    setContractModalOpen(false)
    loadContractList()
    try {
      const res = await contractApi.list()
      const latest = (res.data || [])[0]
      if (latest) {
        form.setFieldsValue({ contractId: latest.id })
        handleContractChange(latest.id)
      }
    } catch {}
  }

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      const jsonData = {
        contractId: values.contractId,
        projectName: values.projectName || '',
        contractor: values.contractor || '',
        leader: values.leader || '',
        contractNo: values.contractNo || '',
        address: values.address || '',
        startDate: values.startDate ? values.startDate.format('YYYY-MM-DD') : null,
        endDate: values.endDate ? values.endDate.format('YYYY-MM-DD') : null,
        quantity: values.quantity || '',
        date: values.date ? values.date.format('YYYY-MM-DD') : null,
        photos: uploadedPhotos,
      }
      const payload = {
        planId: linkPlanId || null,
        itemId: form.getFieldValue('linkItemId') || null,
        contractId: values.contractId || null,
        contractNo: values.contractNo || '',
        projectName: values.projectName || '',
        contractor: values.contractor || '',
        leader: values.leader || '',
        address: values.address || '',
        startDate: values.startDate ? values.startDate.format('YYYY-MM-DD') : null,
        endDate: values.endDate ? values.endDate.format('YYYY-MM-DD') : null,
        acceptanceDate: values.date ? values.date.format('YYYY-MM-DD') : null,
        quantity: values.quantity || '',
        acceptanceJson: JSON.stringify(jsonData),
      }
      if (isEdit) {
        await overhaulApi.updateAcceptanceRecord(record.recordId, payload)
        message.success('验收单已更新')
      } else {
        await overhaulApi.createAcceptanceRecord(payload)
        message.success('验收单已创建')
      }
      onSaved()
      onClose()
    } catch (err) {
      if (err?.errorFields) return
      message.error(err?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        title={isEdit ? '编辑验收单' : '新建验收单'}
        open={open}
        onOk={handleSave}
        onCancel={onClose}
        okText="保存" cancelText="取消"
        width={720}
        destroyOnHidden
        confirmLoading={saving}
        footer={(_, { OkBtn, CancelBtn }) => (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Space>
              <CancelBtn />
              <OkBtn />
            </Space>
          </div>
        )}
      >
        <div style={{ outline: 'none' }}>
          <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="linkPlanId" label="关联检修计划（可选）">
                  <Select placeholder="可选，挂靠后自动带出信息" options={planOptions} allowClear showSearch
                    onChange={handleLinkPlanChange}
                    filterOption={(input, option) => (option?.label || '').toLowerCase().includes(input.toLowerCase())} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="linkItemId" label="关联检修项目（可选）">
                  <Select placeholder="可选，先选择计划" options={itemOptions} allowClear showSearch
                    disabled={!linkPlanId} onChange={handleLinkItemChange}
                    filterOption={(input, option) => (option?.label || '').toLowerCase().includes(input.toLowerCase())} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item label="合同编号（可选）">
              <Row gutter={8}>
                <Col flex="auto">
                  <Form.Item name="contractId" noStyle>
                    <Select showSearch allowClear placeholder="搜索并选择合同编号"
                      filterOption={(input, option) => (option?.label || '').toLowerCase().includes(input.toLowerCase())}
                      options={contractOptions} onChange={handleContractChange} />
                  </Form.Item>
                </Col>
                {canCreateContract && (
                  <Col flex="none">
                    <Button icon={<PlusOutlined />} onClick={openContractModal}>添加合同</Button>
                  </Col>
                )}
              </Row>
            </Form.Item>

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="projectName" label="工程名称" rules={[{ required: true, message: '请输入工程名称' }]}>
                  <Input placeholder="选择合同后自动填充或手动输入" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="contractNo" label="合同号">
                  <Input disabled placeholder="选择合同后自动填充" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="contractor" label="施工单位" rules={[{ required: true, message: '请输入施工单位' }]}>
                  <Input placeholder="手动输入或自动填充" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="leader" label="负责人">
                  <Input placeholder="手动输入或自动填充" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="quantity" label="工程量">
              <Input.TextArea placeholder="手动输入或自动填充，支持换行" autoSize={{ minRows: 2, maxRows: 6 }} />
            </Form.Item>

            <Form.Item name="address" label="工程详细地址">
              <Input placeholder="工程详细地址" />
            </Form.Item>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="startDate" label="开工日期">
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="endDate" label="竣工日期">
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="date" label="验收日期" rules={[{ required: true, message: '请选择验收日期' }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item label="验收照片">
              <Dragger multiple beforeUpload={handlePhotoUpload} accept="image/*" showUploadList={false}>
                <p className="ant-upload-drag-icon"><InboxOutlined /></p>
                <p className="ant-upload-text">点击、拖拽上传验收照片，或在窗口内按 Ctrl+V 粘贴</p>
              </Dragger>
              {uploadedPhotos.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {uploadedPhotos.map((p, i) => (
                    <div key={p.uid || i} style={{ position: 'relative', width: 100, height: 100, borderRadius: 6, overflow: 'hidden', border: '1px solid #d9d9d9' }}>
                      <img src={p.dataUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <Button size="small" danger type="text" icon={<DeleteOutlined />}
                        style={{ position: 'absolute', top: 0, right: 0, background: 'rgba(255,255,255,0.8)' }}
                        onClick={() => setUploadedPhotos(prev => prev.filter(x => x.uid !== p.uid))} />
                    </div>
                  ))}
                </div>
              )}
            </Form.Item>
          </Form>
        </div>
      </Modal>

      <ContractForm
        open={contractModalOpen}
        record={null}
        prefillData={contractPrefill}
        typeOptions={fieldTypeOptions}
        completionStatusOptions={fieldCompletionOptions}
        onClose={() => setContractModalOpen(false)}
        onSuccess={handleContractSaved}
      />
    </>
  )
}
