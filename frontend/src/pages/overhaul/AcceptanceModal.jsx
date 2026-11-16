import React, { useState, useEffect } from 'react'
import { Modal, Form, Input, DatePicker, Button, message, Select, Row, Col, Upload, Space, Typography, InputNumber, Badge } from 'antd'
import { UploadOutlined, EyeOutlined, InboxOutlined, DeleteOutlined, PlusOutlined, PictureOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'
import { contractApi, fieldOptionApi } from '../../api/index'
import ContractForm from '../contract/ContractForm'

const { Text, Link } = Typography
const { Dragger } = Upload

const resolvePhotoUrl = (photoUrl) => {
  if (!photoUrl) return ''
  if (photoUrl.startsWith('http')) return photoUrl
  const host = window.location.hostname
  return `http://${host}:8080${photoUrl}`
}

export default function AcceptanceModal({ open, onClose, item, onSave }) {
  const [form] = Form.useForm()
  const [contractOptions, setContractOptions] = useState([])
  const [contractItemOptions, setContractItemOptions] = useState([])
  const [contractItemMap, setContractItemMap] = useState({})
  const [contractFiles, setContractFiles] = useState([])
  const [uploadedPhotos, setUploadedPhotos] = useState([])
  const [contractModalOpen, setContractModalOpen] = useState(false)
  const [contractPrefill, setContractPrefill] = useState(null)
  const [fieldTypeOptions, setFieldTypeOptions] = useState([])
  const [fieldCompletionOptions, setFieldCompletionOptions] = useState([])
  const [dailyLogPhotos, setDailyLogPhotos] = useState([])
  const [dailyLogPhotosLoading, setDailyLogPhotosLoading] = useState(false)

  /** 加载合同列表 */
  const loadContractList = () => {
    contractApi.list().then(res => {
      setContractOptions((res.data || []).map(c => ({
        value: c.id,
        label: `${c.contractNo || ''} - ${c.projectName || ''}`,
      })))
    }).catch(() => {})
  }

  /** 压缩图片 */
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

  const addPhoto = async (file) => {
    const dataUrl = await compressImage(file)
    setUploadedPhotos(prev => [...prev, {
      uid: file.uid || `img_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      name: file.name || `截图_${dayjs().format('YYYYMMDDHHmmss')}.png`,
      dataUrl,
    }])
  }

  const handleAddDailyPhoto = (photo) => {
    const url = resolvePhotoUrl(photo.photoUrl)
    const exists = uploadedPhotos.some(p => p.dataUrl === url || p.dataUrl === photo.photoUrl)
    if (exists) { message.info('该照片已添加'); return }
    setUploadedPhotos(prev => [...prev, {
      uid: `daily_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      name: `[${photo.logDate}] ${photo.photoName}`,
      dataUrl: url,
    }])
  }

  useEffect(() => {
    if (!open) return
    loadContractList()
    // 加载合同表单所需的字段选项
    fieldOptionApi.getOptionsByField('contract.type').then(res =>
      setFieldTypeOptions((res.data || []).map(o => ({ value: o.label, label: o.label })))
    ).catch(() => {})
    fieldOptionApi.getOptionsByField('contract.completion_status').then(res =>
      setFieldCompletionOptions((res.data || []).map(o => ({ value: o.label, label: o.label })))
    ).catch(() => {})

    if (item) {
      try {
        const data = item.acceptance ? JSON.parse(item.acceptance) : {}
        form.setFieldsValue({
          contractId: data.contractId || undefined,
          projectName: data.projectName || '',
          contractor: data.contractor || '',
          leader: data.leader || '',
          contractNo: data.contractNo || '',
          address: data.address || '',
          startDate: data.startDate ? dayjs(data.startDate) : (item.planStartDate ? dayjs(item.planStartDate) : null),
          endDate: data.endDate ? dayjs(data.endDate) : (item.planEndDate ? dayjs(item.planEndDate) : dayjs()),
          quantity: data.quantity || '',
          date: data.date ? dayjs(data.date) : null,
        })
        setUploadedPhotos(data.photos || [])
        setContractFiles(data.contractFiles || [])
        if (data.contractItemOptions?.length) {
          setContractItemOptions(data.contractItemOptions)
          setContractItemMap(data.contractItemMap || {})
        }
        setDailyLogPhotos([])
        setDailyLogPhotosLoading(true)
        overhaulApi.getDailyLogsByItem(item.id).then(res => {
          const logs = res.data || []
          const allPhotos = []
          logs.forEach(log => {
            (log.photos || []).forEach(p => {
              allPhotos.push({ photoUrl: p.photoUrl, photoName: p.photoName || '照片', logDate: log.logDate })
            })
          })
          setDailyLogPhotos(allPhotos)
        }).catch(() => {}).finally(() => setDailyLogPhotosLoading(false))
      } catch { form.resetFields(); setUploadedPhotos([]); setContractFiles([]); setDailyLogPhotos([]) }
    } else {
      form.resetFields()
      form.setFieldsValue({
        startDate: item?.planStartDate ? dayjs(item.planStartDate) : null,
        endDate: item?.planEndDate ? dayjs(item.planEndDate) : dayjs(),
      })
      setUploadedPhotos([])
      setContractFiles([])
      setContractItemOptions([])
      setContractItemMap({})
      setDailyLogPhotos([])
    }
  }, [open, item])

  const handleContractChange = async (contractId) => {
    if (!contractId) {
      form.setFieldsValue({ projectName: '', contractor: '', contractNo: '', leader: '', quantity: '' })
      setContractFiles([])
      setContractItemOptions([])
      setContractItemMap({})
      return
    }
    try {
      const res = await contractApi.detail(contractId)
      const c = res.data?.contract
      const atts = res.data?.attachments || []
      const items = res.data?.items || []
      setContractItemOptions(items.map(i => ({ value: i.projectName, label: i.projectName })))
      const itemMap = {}
      items.forEach(i => { itemMap[i.projectName] = i.projectContent || '' })
      setContractItemMap(itemMap)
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
      setContractFiles(atts.map(a => ({ id: a.id, name: a.fileName || a.name || '附件', url: a.fileUrl || a.url || '' })))
    } catch {}
  }

  const handleProjectNameChange = (projectName) => {
    form.setFieldsValue({ quantity: contractItemMap[projectName] || '' })
  }

  /** 打开新增合同弹窗（此时主表单已挂载，可安全读取字段值） */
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

  /** 合同保存成功后的回调 */
  const handleContractSaved = async () => {
    setContractModalOpen(false)
    await loadContractList()
    // 自动选中最近创建的合同（列表第一个）
    try {
      const res = await contractApi.list()
      const latest = (res.data || [])[0]
      if (latest) {
        form.setFieldsValue({ contractId: latest.id })
        handleContractChange(latest.id)
      }
    } catch {}
  }

  // 粘贴上传照片（支持 image/* 和 File 两种剪贴板格式）
  const pastePhotos = (e) => {
    const cd = e.clipboardData || (e.nativeEvent && e.nativeEvent.clipboardData)
    if (!cd) return
    const items = cd.items || []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      // 标准 image/ 类型
      if (item.type && item.type.startsWith('image/')) {
        e.preventDefault()
        const file = item.getAsFile()
        if (file) addPhoto(file)
        break
      }
      // 有些系统粘贴为 File 类型
      if (item.kind === 'file') {
        const file = item.getAsFile()
        if (file && file.type && file.type.startsWith('image/')) {
          e.preventDefault()
          addPhoto(file)
          break
        }
      }
    }
  }

  // 监听全局粘贴事件
  useEffect(() => {
    if (!open) return
    const handler = pastePhotos
    window.addEventListener('paste', handler)
    return () => window.removeEventListener('paste', handler)
  }, [open])

  const handlePhotoUpload = (file) => { addPhoto(file); return false }

  const handleSave = async () => {
    const values = await form.validateFields()
    const data = {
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
      contractFiles: contractFiles,
      contractItemOptions,
      contractItemMap,
    }
    onSave(item.id, JSON.stringify(data))
  }

  /** 导出验收单 Word */
  const handleExport = async () => {
    const values = form.getFieldsValue()
    const exportData = {
      施工单位: values.contractor || '',
      负责人: values.leader || '',
      工程名称: values.projectName || '',
      合同编号: values.contractNo || '',
      工程详细地址: values.address || '',
      验收范围: values.quantity || '',
      开工日期: values.startDate ? values.startDate.format('YYYY.MM.DD') : '',
      竣工日期: values.endDate ? values.endDate.format('YYYY.MM.DD') : '',
      验收日期: values.date ? values.date.format('YYYY.MM.DD') : '',
      工程量: values.quantity || '',
    }
    // 照片（取 dataUrl）
    uploadedPhotos.slice(0, 6).forEach((p, i) => {
      exportData[`照片${i + 1}`] = p.dataUrl || ''
    })
    try {
      const blob = await overhaulApi.exportAcceptance(item.id, exportData)
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      const fname = (values.contractNo ? values.contractNo + '_' : '')
        + (values.contractor ? values.contractor + '_' : '') + '验收单.docx'
      link.download = fname
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      message.success('导出成功')
    } catch { message.error('导出失败') }
  }

  return (
    <>
      <Modal
        title="验收单"
        open={open}
        onOk={handleSave}
        onCancel={onClose}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
        width={720}
        footer={(_, { OkBtn, CancelBtn }) => (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Button icon={<UploadOutlined />} onClick={handleExport}>导出验收单</Button>
            <Space>
              <CancelBtn />
              <OkBtn />
            </Space>
          </div>
        )}
      >
        <div style={{ outline: 'none' }}>
          <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
            <Form.Item label="合同编号">
              <Row gutter={8}>
                <Col flex="auto">
                  <Form.Item name="contractId" noStyle>
                    <Select
                      showSearch
                      allowClear
                      placeholder="搜索并选择合同编号（可为空）"
                      filterOption={(input, option) =>
                        (option?.label || '').toLowerCase().includes(input.toLowerCase())
                      }
                      options={contractOptions}
                      onChange={handleContractChange}
                    />
                  </Form.Item>
                </Col>
                <Col flex="none">
                  <Button icon={<PlusOutlined />} onClick={openContractModal}>添加合同</Button>
                </Col>
              </Row>
            </Form.Item>

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="projectName" label="工程名称">
                  <Select
                    placeholder="选择合同后加载项目明细"
                    options={contractItemOptions}
                    onChange={handleProjectNameChange}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="contractNo" label="合同号">
                  <Input disabled placeholder="选择合同后自动填充" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="contractor" label="施工单位">
                  <Input placeholder="手动输入或自动填充" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="leader" label="负责人">
                  <Input placeholder="手动输入或自动填充" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="quantity" label="工程量">
                  <Input placeholder="手动输入或自动填充" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="address" label="工程详细地址">
              <Input placeholder="工程详细地址" />
            </Form.Item>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="startDate" label="开工日期">
                  <DatePicker style={{ width: '100%' }} placeholder="计划开始时间" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="endDate" label="竣工日期">
                  <DatePicker style={{ width: '100%' }} placeholder="计划结束/当天" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="date" label="验收日期">
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item label="验收照片">
              <Dragger multiple beforeUpload={handlePhotoUpload} accept="image/*" showUploadList={false}>
                <p className="ant-upload-drag-icon"><InboxOutlined /></p>
                <p className="ant-upload-text">点击、拖拽或 <Text type="secondary">Ctrl+V</Text> 粘贴上传验收照片</p>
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

            {dailyLogPhotos.length > 0 && (
              <Form.Item label={
                <Space>
                  <PictureOutlined />
                  日报记录照片
                  <Badge count={dailyLogPhotos.length} style={{ backgroundColor: '#1890ff' }} />
                  <Text type="secondary" style={{ fontSize: 12 }}>（点击添加至验收照片）</Text>
                </Space>
              }>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {dailyLogPhotos.map((p, i) => {
                    const url = resolvePhotoUrl(p.photoUrl)
                    const isAdded = uploadedPhotos.some(x => x.dataUrl === url || x.dataUrl === p.photoUrl)
                    return (
                      <div
                        key={i}
                        onClick={() => !isAdded && handleAddDailyPhoto(p)}
                        style={{
                          position: 'relative', width: 80, height: 80, borderRadius: 6,
                          overflow: 'hidden', border: isAdded ? '2px solid #52c41a' : '1px solid #d9d9d9',
                          cursor: isAdded ? 'default' : 'pointer', opacity: isAdded ? 0.5 : 1,
                        }}
                      >
                        <img src={url} alt={p.photoName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        {isAdded && (
                          <div style={{ position: 'absolute', top: 0, right: 0, background: '#52c41a', color: '#fff', fontSize: 10, padding: '1px 4px', borderRadius: '0 0 0 4px' }}>已选</div>
                        )}
                        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: 10, padding: '1px 4px', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.logDate}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Form.Item>
            )}

            {contractFiles.length > 0 && (
              <Form.Item label="合同文件">
                <Space direction="vertical" style={{ width: '100%' }}>
                  {contractFiles.map((f, i) => (
                    <Link key={i} href={`/api/doc-view/contract/${f.id}`} target="_blank">
                      <EyeOutlined /> {f.name}
                    </Link>
                  ))}
                </Space>
              </Form.Item>
            )}
          </Form>
        </div>
      </Modal>

      {/* 新增合同弹窗（复用合同管理模块的 ContractForm） */}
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
