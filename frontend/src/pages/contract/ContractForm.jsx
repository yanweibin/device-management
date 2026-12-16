import React, { useState, useEffect, useRef } from 'react'
import { Form, Input, InputNumber, Select, DatePicker, Button, Row, Col, Table, Upload, Modal, Radio, Space, Tag, Divider, App, Segmented } from 'antd'
import { PlusOutlined, DeleteOutlined, UploadOutlined, UserOutlined, EditOutlined, SearchOutlined, MinusCircleOutlined } from '@ant-design/icons'
import { supplierApi, contractApi, uploadApi, fieldOptionApi } from '../../api'
import { validateIdCard, checkDuplicateIdCard } from '../../utils/validators'
import { useFileIntake } from '../../hooks/useFileIntake'
import { useAuth } from '../../contexts/AuthContext'
import dayjs from 'dayjs'

const { TextArea } = Input
const { Dragger } = Upload

// 附件上传校验规则（文件选择 与 剪贴板粘贴 共用，保证两条路径行为一致）
const ATTACHMENT_ACCEPT = '.jpg,.jpeg,.png,.gif,.bmp,.doc,.docx,.xls,.xlsx,.pdf'
const ALLOWED_ATTACHMENT_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/bmp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/pdf'
]
const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024 // 10MB

// 校验单个附件，通过返回 null，不通过返回错误提示文案
const validateAttachment = (file) => {
  if (!ALLOWED_ATTACHMENT_TYPES.includes(file.type)) {
    return '仅支持图片、Word、Excel、PDF格式文件'
  }
  if (file.size >= MAX_ATTACHMENT_SIZE) {
    return '文件大小不能超过10MB'
  }
  return null
}

export default function ContractForm({ open, record, typeOptions = [], completionStatusOptions = [], prefillData, onClose, onSuccess }) {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canFieldCreate = hasPermission('field_management:create')
  const canSupplierCreate = hasPermission('supplier:create')
  const [form] = Form.useForm()
  const [partners, setPartners] = useState([])
  const [items, setItems] = useState([{ id: Date.now(), projectName: '', unit: '', quantity: null, unitPrice: null, projectContent: '', remark: '', amount: 0 }])
  const [fileList, setFileList] = useState([])
  
  // 价格单位切换：'yuan' | 'wanYuan'（数据层始终存元，仅显示层换算）
  const [priceUnit, setPriceUnit] = useState('wanYuan')
  const PRICE_UNIT_LABEL = { yuan: '元', wanYuan: '万元' }
  const PRICE_UNIT_FACTOR = { yuan: 1, wanYuan: 10000 }
  
  // 联系人选择模式：manual-手动输入, select-从合作单位选择
  const [contactMode, setContactMode] = useState('manual')
  const [contactModalOpen, setContactModalOpen] = useState(false)
  // 联系人弹窗搜索关键词
  const [contactSearchKeyword, setContactSearchKeyword] = useState('')
  // 当前选中的合作单位（用于显示其联系人）
  const [selectedPartnerForContact, setSelectedPartnerForContact] = useState(null)

  // 快捷新增合作单位弹窗
  const [quickAddPartnerOpen, setQuickAddPartnerOpen] = useState(false)
  const [quickAddPartnerForm] = Form.useForm()

  // 快捷新增字段库选项弹窗状态
  const [quickAddModal, setQuickAddModal] = useState({ open: false, fieldCode: '', fieldName: '', newValue: '' })
  const [localTypeOptions, setLocalTypeOptions] = useState(typeOptions)
  const [localCompletionStatusOptions, setLocalCompletionStatusOptions] = useState(completionStatusOptions)
  const prevTypeRef = useRef(typeOptions)
  const prevStatusRef = useRef(completionStatusOptions)

  // 同步 props 选项到本地状态（避免引用变化导致的无限重渲染）
  useEffect(() => {
    if (typeOptions !== prevTypeRef.current) {
      setLocalTypeOptions(typeOptions)
      prevTypeRef.current = typeOptions
    }
  }, [typeOptions])
  useEffect(() => {
    if (completionStatusOptions !== prevStatusRef.current) {
      setLocalCompletionStatusOptions(completionStatusOptions)
      prevStatusRef.current = completionStatusOptions
    }
  }, [completionStatusOptions])

  // 打开快捷新增弹窗
  const openQuickAddModal = (fieldCode, fieldName) => {
    setQuickAddModal({ open: true, fieldCode, fieldName, newValue: '' })
  }

  // 关闭快捷新增弹窗
  const closeQuickAddModal = () => {
    setQuickAddModal({ open: false, fieldCode: '', fieldName: '', newValue: '' })
  }

  // 保存字段库选项
  const handleSaveFieldOption = async () => {
    const { fieldCode, newValue } = quickAddModal
    if (!newValue.trim()) {
      message.warning('请输入选项值')
      return
    }
    try {
      await fieldOptionApi.create({
        fieldCode,
        value: newValue.trim(),
        label: newValue.trim(),
        sort: 0
      })
      message.success('添加成功')
      const newOption = { value: newValue.trim(), label: newValue.trim() }
      if (fieldCode === 'contract.type') {
        setLocalTypeOptions(prev => [...prev, newOption])
        form.setFieldsValue({ type: newValue.trim() })
      } else if (fieldCode === 'contract.completion_status') {
        setLocalCompletionStatusOptions(prev => [...prev, newOption])
        form.setFieldsValue({ isCompleted: newValue.trim() })
      }
      closeQuickAddModal()
    } catch (err) {
      message.error('添加失败：' + (err.message || '未知错误'))
    }
  }

  // 渲染带+按钮的Select
  const renderSelectWithAdd = (fieldCode, fieldName, selectProps, options) => (
    <Row gutter={8}>
      <Col flex="auto">
        <Select {...selectProps} options={options} />
      </Col>
      {canFieldCreate && (
        <Col flex="none">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openQuickAddModal(fieldCode, fieldName)}
            title={`新增${fieldName}`}
          />
        </Col>
      )}
    </Row>
  )

  // 加载合作单位列表
  const loadPartners = () => {
    supplierApi.list().then(res => {
      setPartners(res.data || [])
    }).catch(() => {
      message.warning('加载合作单位失败')
    })
  }

  // 处理签订单位变更 - 自动填充联系人信息
  const handleSignUnitChange = (value) => {
    if (!value) {
      // 清空联系人信息
      form.setFieldsValue({
        contactName: '',
        contactPhone: '',
        contactIdCard: ''
      })
      setContactMode('manual')
      return
    }
    
    // 查找选中的合作单位
    const selectedPartner = partners.find(p => p.name === value)
    if (selectedPartner && selectedPartner.contacts && selectedPartner.contacts.length > 0) {
      // 自动填充第一个联系人信息
      const firstContact = selectedPartner.contacts[0]
      form.setFieldsValue({
        contactName: firstContact.name || '',
        contactPhone: firstContact.phone || '',
        contactIdCard: firstContact.idCard || ''
      })
      // 切换到"从合作单位选择"模式
      setContactMode('select')
      message.success(`已自动填充联系人：${firstContact.name || '未知'}`)
    } else {
      // 该单位没有联系人，切换到手动输入模式
      form.setFieldsValue({
        contactName: '',
        contactPhone: '',
        contactIdCard: ''
      })
      setContactMode('manual')
      message.warning('所选单位暂无联系人信息，请手动输入')
    }
  }

  useEffect(() => {
    if (open) {
      loadPartners()
    }
  }, [open])

  // 初始化表单数据
  useEffect(() => {
    if (open) {
      setPriceUnit('wanYuan')
      if (record) {
        // 编辑模式：填充表单
        const recordItems = record.items || []
        const initialItems = recordItems.length > 0
          ? recordItems.map((item, idx) => ({
              id: Date.now() + idx,
              projectName: item.projectName || '',
              unit: item.unit || '',
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              projectContent: item.projectContent || '',
              remark: item.remark || '',
              amount: item.quantity && item.unitPrice ? item.quantity * item.unitPrice : 0
            }))
          : [{ id: Date.now(), projectName: '', unit: '', quantity: null, unitPrice: null, projectContent: '', remark: '', amount: 0 }]

        setItems(initialItems)

        form.setFieldsValue({
          ...record,
          signDate: record.signDate ? dayjs(record.signDate) : null
        })

        // 回显联系人信息并设置模式
        if (record.contactName || record.contactPhone || record.contactIdCard) {
          form.setFieldsValue({
            contactName: record.contactName,
            contactPhone: record.contactPhone,
            contactIdCard: record.contactIdCard
          })
          // 如果有联系人信息，默认设置为"从合作单位选择"模式
          setContactMode('select')
        } else {
          setContactMode('manual')
        }

        // 回显已有附件（后端字段是 fileName/fileUrl/fileSize/category）
        if (record.attachments && record.attachments.length > 0) {
          setFileList(record.attachments.map((file, idx) => ({
            uid: `existing-${idx}`,
            name: file.fileName || file.name || `附件${idx + 1}`,
            status: 'done',
            url: file.fileUrl || file.url || '',
            size: file.fileSize || file.size || 0,
            category: file.category || 'contract',
            // 标记为旧附件，保留原始信息以便提交时使用
            savedInfo: {
              name: file.fileName || file.name,
              url: file.fileUrl || file.url,
              size: file.fileSize || file.size,
              category: file.category || 'contract'
            }
          })))
        } else {
          setFileList([])
        }
      } else {
        // 新增模式：重置表单
        form.resetFields()
        setItems([{ id: Date.now(), projectName: '', unit: '', quantity: null, unitPrice: null, projectContent: '', remark: '', amount: 0 }])
        setFileList([])
        setContactMode('manual')
        // 如果有预填数据，填充表单
        if (prefillData) {
          form.setFieldsValue(prefillData)
          if (prefillData.projectContent) {
            setItems([{
              id: Date.now(),
              projectName: prefillData.projectName || '',
              unit: '',
              quantity: null,
              unitPrice: null,
              projectContent: prefillData.projectContent || '',
              remark: '',
              amount: 0,
            }])
          }
        }
      }
    }
  }, [open, record, form])

  // 新增模式下，当完成状态选项加载后自动设置默认值
  useEffect(() => {
    if (open && !record && localCompletionStatusOptions.length > 0) {
      const currentVal = form.getFieldValue('isCompleted')
      // 仅在未设置过（undefined/null/false）时才设置默认值
      if (currentVal === undefined || currentVal === null || currentVal === false) {
        form.setFieldsValue({ isCompleted: localCompletionStatusOptions[0].value })
      }
    }
  }, [open, record, localCompletionStatusOptions])

  // 计算行金额和总金额
  const calculateAmount = (quantity, unitPrice) => {
    if (quantity != null && unitPrice != null) {
      return Number(quantity) * Number(unitPrice)
    }
    return 0
  }

  // 更新行数据
  const handleItemChange = (id, field, value) => {
    const newItems = items.map(item => {
      if (item.id === id) {
        const updated = { ...item, [field]: value }
        if (field === 'quantity' || field === 'unitPrice') {
          updated.amount = calculateAmount(updated.quantity, updated.unitPrice)
        }
        return updated
      }
      return item
    })
    setItems(newItems)

    // 总金额由 items 状态驱动，无需手动同步 form
  }

  // 添加新行
  const handleAddItem = () => {
    setItems([...items, { id: Date.now(), projectName: '', unit: '', quantity: null, unitPrice: null, projectContent: '', remark: '', amount: 0 }])
  }

  // 删除行
  const handleRemoveItem = (id) => {
    if (items.length <= 1) {
      message.warning('至少保留一行项目')
      return
    }
    const newItems = items.filter(item => item.id !== id)
    setItems(newItems)

    // 总金额由 items 状态驱动，无需手动同步 form
  }

  // 统一文件采集（粘贴路径）：拖拽/粘贴/双击由 Hook 提供，校验与反馈与其他入口一致
  const pasteZoneRef = useRef(null)
  const { getRootProps: getPasteRootProps, uploading: pasteUploading, intake: pasteIntake } = useFileIntake({
    accept: ATTACHMENT_ACCEPT,
    acceptExts: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.doc', '.docx', '.xls', '.xlsx', '.pdf'],
    maxSize: MAX_ATTACHMENT_SIZE,
    typeErrorMsg: '仅支持图片、Word、Excel、PDF格式文件',
    sizeErrorMsg: '文件大小不能超过10MB',
    successMsg: '已粘贴上传 {n} 个文件',
    onUploaded: (results) => {
      // 结构与 customRequest 上传成功后 AntD 交给 onChange 的对象保持一致
      setFileList(prev => [...prev, ...results.map(r => ({
        uid: `paste-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: r.fileName,
        status: 'done',
        url: r.url,
        size: r.fileSize,
        category: 'contract',
        response: { url: r.url, fileName: r.fileName, fileSize: r.fileSize },
      }))])
    },
  })
  const handlePaste = getPasteRootProps().onPaste

  // 文件上传配置 —— 真正上传到后端
  const uploadProps = {
    name: 'file',
    multiple: true,
    fileList: fileList,
    accept: ATTACHMENT_ACCEPT,
    // 自定义上传，调用 uploadApi
    customRequest: async ({ file, onSuccess: onUploadSuccess, onError, onProgress }) => {
      try {
        const res = await uploadApi.upload(file, (e) => {
          if (e.total) {
            onProgress({ percent: Math.round((e.loaded / e.total) * 100) })
          }
        })
        // res.data 包含 { url, fileName, fileSize }
        onUploadSuccess(res.data, file)
      } catch (err) {
        onError(err)
      }
    },
    beforeUpload: (file) => {
      const err = validateAttachment(file)
      if (err) {
        message.error(err)
        return Upload.LIST_IGNORE
      }
      // 为文件添加默认类别
      file.category = 'contract'
      return true
    },
    onChange: ({ fileList: newFileList }) => {
      // 为新文件添加默认类别
      const listWithCategory = newFileList.map(f => ({
        ...f,
        category: f.category || 'contract'
      }))
      setFileList(listWithCategory)
      // 提示上传失败
      const failedFiles = listWithCategory.filter(f => f.status === 'error')
      if (failedFiles.length > 0) {
        message.error(`${failedFiles[failedFiles.length - 1].name} 上传失败，请重试`)
      }
    },
    onRemove: (file) => {
      setFileList(prev => prev.filter(f => f.uid !== file.uid))
    },
    // 自定义文件列表项渲染，添加类别选择和重命名
    itemRender: (originNode, file, fileList, actions) => {
      return (
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: 8, 
          padding: '8px 0',
          borderBottom: '1px solid #f5f5f5'
        }}>
          <span style={{ flex: 1 }}>{file.name}</span>
          <Select
            value={file.category || 'contract'}
            onChange={value => handleFileCategoryChange(file.uid, value)}
            size="small"
            style={{ width: 100 }}
            options={[
              { value: 'contract', label: '合同' },
              { value: 'technical', label: '技术文档' }
            ]}
          />
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleRenameFile(file)}
          >
            重命名
          </Button>
          <Button
            type="text"
            size="small"
            danger
            onClick={actions.remove}
          >
            删除
          </Button>
        </div>
      )
    }
  }

  // 打开联系人选择弹窗
  const openContactModal = () => {
    setContactSearchKeyword('')
    setSelectedPartnerForContact(null)
    setContactModalOpen(true)
  }

  // 选择合作单位查看其联系人
  const handleSelectPartnerForContact = (partner) => {
    setSelectedPartnerForContact(partner)
  }

  // 选择具体联系人
  const handleSelectContact = (contact, partner) => {
    form.setFieldsValue({
      contactName: contact.name || '',
      contactPhone: contact.phone || '',
      contactIdCard: contact.idCard || ''
    })
    setContactModalOpen(false)
    setSelectedPartnerForContact(null)
    message.success(`已选择联系人：${contact.name || partner.name}`)
  }

  // 返回合作单位列表
  const handleBackToPartnerList = () => {
    setSelectedPartnerForContact(null)
  }

  // 打开快捷新增合作单位弹窗
  const openQuickAddPartner = () => {
    quickAddPartnerForm.resetFields()
    // 联系人可选，初始为空列表，不塞默认空对象
    quickAddPartnerForm.setFieldsValue({
      contacts: []
    })
    setQuickAddPartnerOpen(true)
  }

  // 关闭快捷新增合作单位弹窗
  const closeQuickAddPartner = () => {
    setQuickAddPartnerOpen(false)
    quickAddPartnerForm.resetFields()
  }

  // 保存快捷新增的合作单位
  const handleQuickAddPartnerSubmit = async () => {
    try {
      const values = await quickAddPartnerForm.validateFields()

      // 清洗联系人：仅当 name/phone/idCard 三者全空时才过滤掉，否则保留
      const rawContacts = Array.isArray(values.contacts) ? values.contacts : []
      const cleanedContacts = rawContacts.filter(c => {
        const name = (c?.name || '').trim()
        const phone = (c?.phone || '').trim()
        const idCard = (c?.idCard || '').trim()
        return name || phone || idCard
      })

      // 检查身份证号在同一表单内是否重复（仅对清洗后的非空联系人）
      const duplicateCheck = checkDuplicateIdCard(cleanedContacts)
      if (duplicateCheck.hasDuplicate) {
        message.error(duplicateCheck.message)
        return
      }

      const payload = {
        name: values.name,
        remark: values.remark,
        contacts: cleanedContacts
      }

      const res = await supplierApi.create(payload)
      message.success('新增合作单位成功')

      // 关闭弹窗
      setQuickAddPartnerOpen(false)
      quickAddPartnerForm.resetFields()

      // 刷新合作单位列表
      await loadPartners()

      // 自动选中新添加的合作单位
      const newPartnerId = res.data?.id
      const newPartnerName = values.name
      if (newPartnerName) {
        form.setFieldsValue({ signUnit: newPartnerName })
        message.success(`已自动选择新增单位：${newPartnerName}`)
      }
    } catch (e) {
      if (e?.errorFields) return
      message.error('保存失败')
    }
  }

  // 更新附件类别
  const handleFileCategoryChange = (uid, category) => {
    setFileList(prev => prev.map(f => 
      f.uid === uid ? { ...f, category } : f
    ))
  }

  // 重命名附件
  const handleRenameFile = (file) => {
    Modal.confirm({
      title: '重命名附件',
      content: (
        <Input 
          id="rename-input"
          defaultValue={file.name}
          placeholder="请输入新文件名"
        />
      ),
      onOk: () => {
        const newName = document.getElementById('rename-input').value
        if (newName && newName.trim()) {
          setFileList(prev => prev.map(f => 
            f.uid === file.uid ? { ...f, name: newName.trim() } : f
          ))
        }
      }
    })
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()

      // 检查是否还有文件正在上传
      const uploadingFiles = fileList.filter(f => f.status === 'uploading')
      if (uploadingFiles.length > 0) {
        message.warning('请等待文件上传完成后再保存')
        return
      }

      // 过滤空行
      const validItems = items.filter(item => item.projectName || item.quantity || item.unitPrice || item.projectContent || item.remark)

      if (validItems.length === 0) {
        message.error('请至少填写一个项目明细')
        return
      }

      // 收集已成功上传的附件信息
      const attachments = fileList
        .filter(f => f.status === 'done')
        .map(f => {
          // 已有旧附件（编辑回显的）
          if (f.savedInfo) {
            return {
              ...f.savedInfo,
              category: f.category || f.savedInfo.category || 'contract'
            }
          }
          // 新上传的附件，response 是后端返回的 { url, fileName, fileSize }
          const resp = f.response || {}
          return {
            name: resp.fileName || f.name,
            url: resp.url || f.url || '',
            size: resp.fileSize || f.size || 0,
            category: f.category || 'contract'
          }
        })

      const payload = {
        contractNo: values.contractNo,
        projectName: values.projectName,
        repairContent: values.repairContent,
        signUnit: values.signUnit,
        type: values.type,
        isCompleted: values.isCompleted,
        signDate: values.signDate ? values.signDate.format('YYYY-MM-DD') : null,
        remark: values.remark,
        totalAmount: items.reduce((sum, item) => sum + (item.amount || 0), 0),
        contactName: values.contactName,
        contactPhone: values.contactPhone,
        contactIdCard: values.contactIdCard,
        items: validItems.map(item => ({
          projectName: item.projectName,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          projectContent: item.projectContent,
          remark: item.remark,
          amount: item.amount
        })),
        attachments
      }

      if (record?.id) {
        await contractApi.update(record.id, payload)
      } else {
        await contractApi.create(payload)
      }
      message.success('保存成功')
      onClose()
      onSuccess()
    } catch (e) {
      if (e?.errorFields) return // 表单验证错误，Ant Design 自带提示
      console.error('合同保存失败:', e)
      const errMsg = e?.response?.data?.message || e?.message || '未知错误'
      message.error('保存失败：' + errMsg)
    }
  }

  const itemColumns = [
    {
      title: '项目/设备名称',
      dataIndex: 'projectName',
      width: 180,
      render: (text, record) => (
        <Input
          value={text}
          placeholder="项目或设备名称"
          onChange={e => handleItemChange(record.id, 'projectName', e.target.value)}
        />
      )
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      width: 90,
      render: (text, record) => (
        <InputNumber
          style={{ width: '100%' }}
          value={text}
          min={0}
          precision={3}
          placeholder="0"
          onChange={value => handleItemChange(record.id, 'quantity', value)}
        />
      )
    },
    {
      title: '单位',
      dataIndex: 'unit',
      width: 80,
      render: (text, record) => (
        <Input
          value={text}
          placeholder="台、套"
          onChange={e => handleItemChange(record.id, 'unit', e.target.value)}
        />
      )
    },
    {
      title: `单价（${PRICE_UNIT_LABEL[priceUnit]}）`,
      dataIndex: 'unitPrice',
      width: 110,
      render: (text, record) => (
        <InputNumber
          style={{ width: '100%' }}
          value={text != null ? text / PRICE_UNIT_FACTOR[priceUnit] : null}
          min={0}
          precision={priceUnit === 'yuan' ? 2 : 4}
          placeholder={priceUnit === 'yuan' ? '0.00' : '0.0000'}
          onChange={value => handleItemChange(record.id, 'unitPrice', value != null ? value * PRICE_UNIT_FACTOR[priceUnit] : null)}
        />
      )
    },
    {
      title: '项目内容',
      dataIndex: 'projectContent',
      width: 200,
      render: (text, record) => (
        <TextArea
          value={text}
          placeholder="具体工作范围、规格或服务内容"
          autoSize={{ minRows: 1, maxRows: 3 }}
          onChange={e => handleItemChange(record.id, 'projectContent', e.target.value)}
        />
      )
    },
    {
      title: '备注',
      dataIndex: 'remark',
      width: 160,
      render: (text, record) => (
        <TextArea
          value={text}
          placeholder="备注信息"
          autoSize={{ minRows: 1, maxRows: 3 }}
          onChange={e => handleItemChange(record.id, 'remark', e.target.value)}
        />
      )
    },
    {
      title: `小计（${PRICE_UNIT_LABEL[priceUnit]}）`,
      dataIndex: 'amount',
      width: 100,
      align: 'right',
      render: text => <span style={{ fontWeight: 600 }}>{(text != null ? text / PRICE_UNIT_FACTOR[priceUnit] : 0).toFixed(priceUnit === 'yuan' ? 2 : 4)}</span>
    },
    {
      title: '操作',
      width: 50,
      render: (_, record) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => handleRemoveItem(record.id)}
          disabled={items.length <= 1}
        />
      )
    }
  ]

  return (
    <Modal
      title={record ? '编辑合同' : '新增合同'}
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      okText="保存"
      cancelText="取消"
      width={960}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" size="small" style={{ marginTop: 16 }}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="contractNo"
              label="合同号"
              rules={[{ required: true, message: '请输入合同号' }]}
            >
              <Input placeholder="合同编号（唯一）" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="projectName" label="项目名称">
              <Input placeholder="检修项目名称" />
            </Form.Item>
          </Col>

          <Col span={24}>
            <Form.Item name="repairContent" label="检修内容">
              <TextArea rows={2} placeholder="具体检修工作内容描述" />
            </Form.Item>
          </Col>

          <Col span={12}>
            <Form.Item
              label="签订单位"
              required
            >
              <Row gutter={8}>
                <Col flex="auto">
                  <Form.Item
                    name="signUnit"
                    noStyle
                    rules={[{ required: true, message: '请选择签订单位' }]}
                  >
                    <Select
                      showSearch
                      placeholder="请从合作单位中选择"
                      optionFilterProp="children"
                      options={partners.map(p => ({ value: p.name, label: p.name }))}
                      filterOption={(input, option) =>
                        (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                      }
                      style={{ width: '100%' }}
                      onChange={handleSignUnitChange}
                    />
                  </Form.Item>
                </Col>
                {canSupplierCreate && (
                  <Col flex="none">
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={openQuickAddPartner}
                      title="新增合作单位"
                    />
                  </Col>
                )}
              </Row>
            </Form.Item>
          </Col>

          {/* 单位联系人 */}
          <Col span={24}>
            <div style={{ 
              border: '1px solid #d9d9d9', 
              borderRadius: 6, 
              padding: '12px 16px',
              marginBottom: 16,
              background: '#fafafa'
            }}>
              <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
                <UserOutlined style={{ color: '#1677ff' }} />
                <span style={{ fontWeight: 600 }}>单位联系人</span>
                <Radio.Group 
                  value={contactMode} 
                  onChange={e => setContactMode(e.target.value)}
                  size="small"
                >
                  <Radio.Button value="manual">手动输入</Radio.Button>
                  <Radio.Button value="select">从合作单位选择</Radio.Button>
                </Radio.Group>
                {contactMode === 'select' && (
                  <Button 
                    size="small" 
                    type="primary"
                    onClick={openContactModal}
                  >
                    选择联系人
                  </Button>
                )}
              </div>
              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item name="contactName" label="联系人姓名" style={{ marginBottom: 0 }}>
                    <Input placeholder="请输入姓名" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="contactPhone" label="联系电话" style={{ marginBottom: 0 }}>
                    <Input placeholder="请输入电话" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="contactIdCard" label="身份证号" style={{ marginBottom: 0 }}>
                    <Input placeholder="请输入身份证号" />
                  </Form.Item>
                </Col>
              </Row>
            </div>
          </Col>
          <Col span={6}>
            <Row gutter={8} align="bottom">
              <Col flex="auto">
                <Form.Item name="type" label="合同类型">
                  <Select allowClear placeholder="请选择" options={localTypeOptions} />
                </Form.Item>
              </Col>
              {canFieldCreate && (
                <Col flex="none" style={{ paddingBottom: 8 }}>
                  <Button type="primary" icon={<PlusOutlined />}
                    onClick={() => openQuickAddModal('contract.type', '合同类型')}
                    title="新增合同类型" />
                </Col>
              )}
            </Row>
          </Col>
          <Col span={6}>
            <Form.Item name="signDate" label="签订日期">
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Row gutter={8} align="bottom">
              <Col flex="auto">
                <Form.Item name="isCompleted" label="完成状态">
                  <Select placeholder="请选择" options={localCompletionStatusOptions} />
                </Form.Item>
              </Col>
              {canFieldCreate && (
                <Col flex="none" style={{ paddingBottom: 8 }}>
                  <Button type="primary" icon={<PlusOutlined />}
                    onClick={() => openQuickAddModal('contract.completion_status', '完成状态')}
                    title="新增完成状态" />
                </Col>
              )}
            </Row>
          </Col>
          <Col span={6}>
            <Form.Item label={`合同总价（${PRICE_UNIT_LABEL[priceUnit]}）`}>
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                precision={priceUnit === 'yuan' ? 2 : 2}
                readOnly
                placeholder="自动计算"
                value={items.reduce((sum, item) => sum + (item.amount || 0), 0) / PRICE_UNIT_FACTOR[priceUnit]}
              />
            </Form.Item>
          </Col>

          {/* 项目明细表格 */}
          <Col span={24}>
            <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600 }}>项目明细</span>
              <Space>
                <span style={{ color: '#666', fontSize: 13 }}>价格单位：</span>
                <Segmented
                  size="small"
                  options={[
                    { label: '元', value: 'yuan' },
                    { label: '万元', value: 'wanYuan' }
                  ]}
                  value={priceUnit}
                  onChange={setPriceUnit}
                />
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={handleAddItem}
                >
                  添加一行
                </Button>
              </Space>
            </div>
            <Table
              rowKey="id"
              columns={itemColumns}
              dataSource={items}
              pagination={false}
              size="small"
              bordered
              scroll={{ x: 980 }}
            />
          </Col>

          {/* 附件上传 */}
          <Col span={24}>
            <Form.Item
              label={
                <span>
                  附件
                  <span style={{ color: '#888', fontSize: 12, marginLeft: 8, fontWeight: 400 }}>
                    （支持图片、Word、Excel、PDF，单文件 ≤ 10MB，选择后自动上传）
                  </span>
                </span>
              }
            >
              <div
                ref={pasteZoneRef}
                tabIndex={0}
                onPaste={handlePaste}
                onFocus={e => { e.currentTarget.style.borderColor = '#1677ff' }}
                onBlur={e => { e.currentTarget.style.borderColor = 'transparent' }}
                style={{ border: '2px dashed transparent', borderRadius: 8, outline: 'none', transition: 'border-color 0.2s' }}
              >
                <Dragger {...uploadProps}>
                  <p className="ant-upload-drag-icon">
                    <UploadOutlined style={{ fontSize: 48, color: '#1677ff' }} />
                  </p>
                  <p className="ant-upload-text">点击、拖拽文件到此区域，或聚焦后按 Ctrl+V 粘贴上传</p>
                  <p className="ant-upload-hint">
                    支持图片、Word、Excel、PDF格式，单个文件不超过10MB。上传后可在文件列表中选择类别和重命名。
                  </p>
                  <p className="ant-upload-hint" style={{ color: pasteUploading ? '#1677ff' : '#999' }}>
                    {pasteUploading ? '粘贴文件上传中…' : '💡 从别处复制文件后，点击此区域再按 Ctrl+V 即可粘贴上传'}
                  </p>
                </Dragger>
              </div>
            </Form.Item>
          </Col>

          <Col span={24}>
            <Form.Item name="remark" label="备注">
              <TextArea rows={2} placeholder="其他备注信息" />
            </Form.Item>
          </Col>
        </Row>
      </Form>

      {/* 快捷新增合作单位弹窗 */}
      <Modal
        title="新增合作单位"
        open={quickAddPartnerOpen}
        onCancel={closeQuickAddPartner}
        onOk={handleQuickAddPartnerSubmit}
        okText="保存"
        cancelText="取消"
        width={800}
        destroyOnHidden
      >
        <Form form={quickAddPartnerForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="施工单位名称"
            rules={[{ required: true, message: '请输入施工单位名称' }]}
          >
            <Input placeholder="请输入施工单位全称" />
          </Form.Item>

          <Divider orientation="left">联系人信息</Divider>

          <Form.List name="contacts">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }, index) => (
                  <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                    <Form.Item
                      {...restField}
                      name={[name, 'name']}
                      label={index === 0 ? '姓名' : ''}
                      style={{ marginBottom: 0, minWidth: 120 }}
                    >
                      <Input placeholder="联系人姓名（选填）" style={{ width: 120 }} />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'phone']}
                      label={index === 0 ? '联系电话' : ''}
                      style={{ marginBottom: 0, minWidth: 150 }}
                    >
                      <Input placeholder="手机号或座机" style={{ width: 150 }} />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'idCard']}
                      label={index === 0 ? '身份证号' : ''}
                      rules={[
                        {
                          validator: (_, value) => {
                            if (!value || value.trim() === '') return Promise.resolve()
                            const result = validateIdCard(value)
                            return result.valid
                              ? Promise.resolve()
                              : Promise.reject(new Error(result.message))
                          }
                        }
                      ]}
                      validateTrigger="onBlur"
                      style={{ marginBottom: 0, minWidth: 180 }}
                    >
                      <Input placeholder="18位身份证号" style={{ width: 180 }} />
                    </Form.Item>

                    {fields.length > 0 && (
                      <MinusCircleOutlined
                        onClick={() => remove(name)}
                        style={{ color: '#ff4d4f', marginTop: index === 0 ? 8 : 0, marginLeft: 8 }}
                      />
                    )}
                  </Space>
                ))}

                <Form.Item style={{ marginBottom: 0 }}>
                  <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                    添加联系人
                  </Button>
                </Form.Item>
              </>
            )}
          </Form.List>

          <Form.Item name="remark" label="备注" style={{ marginTop: 16 }}>
            <Input.TextArea rows={3} placeholder="其他说明信息" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 联系人选择弹窗 */}
      <Modal
        title={selectedPartnerForContact ? `选择联系人 - ${selectedPartnerForContact.name}` : "从合作单位选择联系人"}
        open={contactModalOpen}
        onCancel={() => {
          setContactModalOpen(false)
          setSelectedPartnerForContact(null)
        }}
        footer={null}
        width={700}
      >
        {!selectedPartnerForContact ? (
          // 第一层：合作单位列表
          <>
            <div style={{ marginBottom: 16 }}>
              <Input
                placeholder="搜索单位名称"
                prefix={<SearchOutlined />}
                value={contactSearchKeyword}
                onChange={e => setContactSearchKeyword(e.target.value)}
                allowClear
              />
            </div>
            <Table
              dataSource={partners.filter(p => 
                !contactSearchKeyword || 
                p.name?.toLowerCase().includes(contactSearchKeyword.toLowerCase())
              )}
              rowKey="id"
              size="small"
              pagination={{ pageSize: 5 }}
              columns={[
                { 
                  title: '单位名称', 
                  dataIndex: 'name', 
                  width: 200,
                  render: (text, record) => (
                    <div>
                      <div>{text}</div>
                      {record.contacts && record.contacts.length > 0 && (
                        <div style={{ marginTop: 4 }}>
                          {record.contacts.slice(0, 2).map((c, idx) => (
                            <Tag key={idx} size="small" color="blue">{c.name}</Tag>
                          ))}
                          {record.contacts.length > 2 && (
                            <Tag size="small">+{record.contacts.length - 2}</Tag>
                          )}
                        </div>
                      )}
                    </div>
                  )
                },
                { 
                  title: '联系人数量', 
                  width: 100,
                  align: 'center',
                  render: (_, record) => (
                    <span>{record.contacts?.length || 0} 人</span>
                  )
                },
                {
                  title: '操作',
                  width: 120,
                  align: 'center',
                  render: (_, record) => (
                    <Button 
                      type="primary" 
                      size="small" 
                      onClick={() => handleSelectPartnerForContact(record)}
                      disabled={!record.contacts || record.contacts.length === 0}
                    >
                      {record.contacts && record.contacts.length > 0 ? '选择联系人' : '无联系人'}
                    </Button>
                  )
                }
              ]}
            />
          </>
        ) : (
          // 第二层：该单位的联系人列表
          <>
            <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button size="small" onClick={handleBackToPartnerList}>
                ← 返回单位列表
              </Button>
              <span style={{ color: '#666' }}>
                共 {selectedPartnerForContact.contacts?.length || 0} 位联系人
              </span>
            </div>
            <Table
              dataSource={selectedPartnerForContact.contacts || []}
              rowKey="id"
              size="small"
              pagination={false}
              columns={[
                { 
                  title: '姓名', 
                  dataIndex: 'name', 
                  width: 120,
                  render: text => text || '-'
                },
                { 
                  title: '电话', 
                  dataIndex: 'phone', 
                  width: 140,
                  render: text => text || '-'
                },
                { 
                  title: '身份证号', 
                  dataIndex: 'idCard', 
                  width: 160,
                  render: text => text ? text.replace(/(\d{6})\d{8}(\d{4})/, '$1********$2') : '-'
                },
                {
                  title: '操作',
                  width: 80,
                  align: 'center',
                  render: (_, contact) => (
                    <Button 
                      type="primary" 
                      size="small" 
                      onClick={() => handleSelectContact(contact, selectedPartnerForContact)}
                    >
                      选择
                    </Button>
                  )
                }
              ]}
            />
          </>
        )}
      </Modal>

      {/* 快捷新增字段库选项弹窗 */}
      <Modal
        title={`新增${quickAddModal.fieldName}`}
        open={quickAddModal.open}
        onCancel={closeQuickAddModal}
        onOk={handleSaveFieldOption}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Form layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item label={`${quickAddModal.fieldName}值`} required>
            <Input
              value={quickAddModal.newValue}
              onChange={e => setQuickAddModal(prev => ({ ...prev, newValue: e.target.value }))}
              placeholder={`请输入${quickAddModal.fieldName}值`}
              onPressEnter={handleSaveFieldOption}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Modal>
  )
}
