import React, { useState, useEffect, useRef } from 'react'
import { Modal, Form, Input, Select, DatePicker, InputNumber, Row, Col, App, Button } from 'antd'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'
import { supplierApi, fieldOptionApi } from '../../api/index'
import { useAuth } from '../../contexts/AuthContext'

// 中文数字映射
const CN_DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九']
const CN_TENS = ['', '十', '二十', '三十']

/**
 * 将 Date 转换为中文大写日期字符串，如 "二〇二六年六月七日"
 */
function toChineseDate(date) {
  if (!date) return ''
  const d = dayjs(date)
  const year = d.year()
  const month = d.month() + 1 // 0→1月
  const day = d.date()

  // 年份：逐位转换
  const yearStr = String(year).split('').map(ch => CN_DIGITS[parseInt(ch)]).join('')

  // 月份
  let monthStr = ''
  if (month === 10) monthStr = '十'
  else if (month === 11) monthStr = '十一'
  else if (month === 12) monthStr = '十二'
  else monthStr = CN_DIGITS[month]

  // 日期
  let dayStr = ''
  if (day === 10) dayStr = '十'
  else if (day === 20) dayStr = '二十'
  else if (day === 30) dayStr = '三十'
  else if (day === 31) dayStr = '三十一'
  else {
    const tens = Math.floor(day / 10)
    const ones = day % 10
    dayStr = CN_TENS[tens] + CN_DIGITS[ones]
  }

  return `${yearStr}年${monthStr}月${dayStr}日`
}

export default function ConstructionNoticeModal({ open, onClose, planId, itemId, workContent, onSaved, standalone = false, record = null }) {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canSaveNotice = hasPermission('notices:create') || hasPermission('notices:update')
  const canExportNotice = hasPermission('notices:export')
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const [endDatePickerValue, setEndDatePickerValue] = useState(null)

  // 下拉选项
  const [workshopOptions, setWorkshopOptions] = useState([])
  const [supplierOptions, setSupplierOptions] = useState([])
  const [contactOptions, setContactOptions] = useState([])
  const [contactsLoading, setContactsLoading] = useState(false)
  const existingIdRef = useRef(null)
  const prevContractorRef = useRef(null)

  // 独立模式：可选挂靠计划/项目
  const [planOptions, setPlanOptions] = useState([])
  const [itemOptions, setItemOptions] = useState([])
  const [linkPlanId, setLinkPlanId] = useState(null)
  const [linkItemId, setLinkItemId] = useState(null)

  // 独立模式：加载计划下拉（可选挂靠）
  useEffect(() => {
    if (open && standalone) {
      overhaulApi.getPlanOptions()
        .then(res => setPlanOptions((res.data || []).map(p => ({ value: p.id, label: p.planName }))))
        .catch(() => setPlanOptions([]))
    }
  }, [open, standalone])

  // 挂靠计划变化 → 加载该计划下项目
  const handleLinkPlanChange = (pid) => {
    setLinkPlanId(pid)
    setLinkItemId(null)
    form.setFieldValue('linkItemId', undefined)
    if (pid) {
      overhaulApi.getItemOptions(pid)
        .then(res => setItemOptions((res.data || []).map(i => ({
          value: i.id,
          label: i.deviceName || `项目#${i.id}`,
          contractor: i.contractor,
          workContent: i.workContent,
        }))))
        .catch(() => setItemOptions([]))
    } else {
      setItemOptions([])
    }
  }

  // 挂靠项目变化 → 联动回填工程名称/施工单位
  const handleLinkItemChange = (iid) => {
    setLinkItemId(iid)
    if (iid) {
      const it = itemOptions.find(o => o.value === iid)
      if (it) {
        const patch = {}
        if (!form.getFieldValue('projectName')) patch.projectName = it.workContent || it.label
        if (it.contractor && !form.getFieldValue('contractorId')) {
          const sup = supplierOptions.find(s => s.label === it.contractor)
          if (sup) { patch.contractorId = sup.value; patch.contractorName = sup.label }
          else patch.contractorName = it.contractor
        }
        form.setFieldsValue(patch)
      }
    }
  }

  // 加载车间选项（从字段库）
  useEffect(() => {
    if (open) {
      fieldOptionApi.getOptionsByField('maintenance.workshop')
        .then(res => {
          setWorkshopOptions((res.data || []).map(o => ({
            value: o.value || o.label,
            label: o.label,
          })))
        })
        .catch(() => setWorkshopOptions([]))
    }
  }, [open])

  // 加载施工单位选项
  useEffect(() => {
    if (open) {
      supplierApi.list()
        .then(res => {
          setSupplierOptions((res.data || []).map(s => ({
            value: s.id,
            label: s.name,
          })))
        })
        .catch(() => setSupplierOptions([]))
    }
  }, [open])

  // 弹窗打开时初始化表单
  useEffect(() => {
    if (!open) return
    // 重置表单
    form.resetFields()
    setEndDatePickerValue(null)
    existingIdRef.current = null

    // 编辑模式：回填已有通知单数据
    if (record) {
      existingIdRef.current = record.id
      setLinkPlanId(record.planId || null)
      setLinkItemId(record.itemId || null)
      if (record.planId) {
        overhaulApi.getItemOptions(record.planId)
          .then(res => setItemOptions((res.data || []).map(i => ({
            value: i.id, label: i.deviceName || `项目#${i.id}`,
            contractor: i.contractor, workContent: i.workContent,
          }))))
          .catch(() => setItemOptions([]))
      }
      form.setFieldsValue({
        fileNo: record.noticeNo || '',
        workshop: record.workshop || undefined,
        projectName: record.projectName || '',
        contractorId: record.contractorId || undefined,
        contractorName: record.contractorName || '',
        supervisorInstall: record.supervisorInstall || undefined,
        supervisorSafety: record.supervisorSafety || undefined,
        supervisorSite: record.supervisorSite || undefined,
        supervisorQuality: record.supervisorQuality || '宗 建 平 18057992768',
        supervisorSafetyAdmin: record.supervisorSafetyAdmin || '阎 生 跃 15207856052',
        periodStart: record.periodStart ? dayjs(record.periodStart) : undefined,
        periodEnd: record.periodEnd ? dayjs(record.periodEnd) : undefined,
        constructionContent: record.workContent || '',
        dispatch: record.dispatch || '',
        endDate: record.endDate || '',
        reportTo: record.reportTo || '总经理、施工单位',
        createdDate: record.createdDate ? dayjs(record.createdDate) : undefined,
        copies: record.copies || 5,
        linkPlanId: record.planId || undefined,
        linkItemId: record.itemId || undefined,
      })
      setEndDatePickerValue(record.periodEnd ? dayjs(record.periodEnd) : null)
      prevContractorRef.current = record.contractorId || null
      return
    }

    const today = dayjs()
    const chineseDate = toChineseDate(today.toDate())

    // 填充表单字段的通用函数
    const fillDefaults = () => {
      const currentYear = today.year()
      return {
        fileNo: `生产调度〔${currentYear}〕1号`,
        supervisorQuality: '宗 建 平 18057992768',
        supervisorSafetyAdmin: '阎 生 跃 15207856052',
        dispatch: '生产调度中心、设备保全科、安保科、烧成车间、施工单位',
        endDate: chineseDate,
        reportTo: '总经理、施工单位',
        createdDate: today,
        copies: 5,
        projectName: workContent || '',
      }
    }

    // 先尝试加载本项目的已有通知单数据
    const loadExisting = async () => {
      // 如果传入了 itemId，优先加载该项目的已有通知单
      if (itemId) {
        try {
          const res = await overhaulApi.getItemConstructionNotices(itemId)
          const notices = res.data || []
          if (notices.length > 0) {
            const n = notices[0]
            existingIdRef.current = n.id
            setEndDatePickerValue(n.periodEnd ? dayjs(n.periodEnd) : null)
            form.setFieldsValue({
              fileNo: n.fileNo || '',
              workshop: n.workshop || undefined,
              projectName: n.projectName || '',
              contractorId: n.contractorId || undefined,
              contractorName: n.contractorName || '',
              supervisorInstall: n.supervisorInstall || undefined,
              supervisorSafety: n.supervisorSafety || undefined,
              supervisorSite: n.supervisorSite || undefined,
              supervisorQuality: n.supervisorQuality || '宗 建 平 18057992768',
              supervisorSafetyAdmin: n.supervisorSafetyAdmin || '阎 生 跃 15207856052',
              periodStart: n.periodStart ? dayjs(n.periodStart) : undefined,
              periodEnd: n.periodEnd ? dayjs(n.periodEnd) : undefined,
              constructionContent: n.constructionContent || '',
              dispatch: n.dispatch || '生产调度中心、设备保全科、安保科、烧成车间、施工单位',
              endDate: n.endDate || '',
              reportTo: n.reportTo || '总经理、施工单位',
              createdDate: n.createdDate ? dayjs(n.createdDate) : undefined,
              copies: n.copies || 5,
            })
            return true // 已加载已有数据
          }
        } catch {
          // 查询失败，继续用默认值
        }
      }

      existingIdRef.current = null // 无已有数据，新建
      // 独立模式：直接填默认值（不查计划序号）
      if (standalone) {
        form.setFieldsValue(fillDefaults())
        return false
      }
      if (planId) {
        try {
          const res = await overhaulApi.getConstructionNotices(planId)
          const notices = res.data || []
          const currentYear = today.year()
          let maxSeq = 0
          notices.forEach(n => {
            if (n.fileNo) {
              const match = n.fileNo.match(/生产调度〔(\d{4})〕(\d+)号/)
              if (match && parseInt(match[1]) === currentYear) {
                const seq = parseInt(match[2])
                if (seq > maxSeq) maxSeq = seq
              }
            }
          })
          const nextSeq = maxSeq + 1
          const defaults = fillDefaults()
          defaults.fileNo = `生产调度〔${currentYear}〕${nextSeq}号`
          form.setFieldsValue(defaults)
        } catch {
          form.setFieldsValue(fillDefaults())
        }
      }
      return false
    }

    prevContractorRef.current = null
    loadExisting().then(() => {
      setEndDatePickerValue(today)
    })
  }, [open, planId, itemId, workContent, record])

  // 监听车间字段，动态生成「派送」默认文本（四固定 + 车间动态）
  const watchedWorkshop = Form.useWatch('workshop', form)
  useEffect(() => {
    if (!open) return
    const ws = watchedWorkshop || '烧成车间'
    form.setFieldValue('dispatch', `生产调度中心、设备保全科、安保科、${ws}、施工单位`)
  }, [watchedWorkshop, open])

  // 监听施工单位变化，加载联系人
  const watchedContractor = Form.useWatch('contractorId', form)
  useEffect(() => {
    if (!open) return
    if (watchedContractor) {
      setContactsLoading(true)
      const supplier = supplierOptions.find(s => s.value === watchedContractor)
      if (supplier) {
        form.setFieldValue('contractorName', supplier.label)
      }
      // 只在真正切换施工单位时清空三个联系人（非初始加载）
      if (prevContractorRef.current !== null && prevContractorRef.current !== watchedContractor) {
        form.setFieldsValue({
          supervisorInstall: undefined,
          supervisorSafety: undefined,
          supervisorSite: undefined,
        })
      }
      prevContractorRef.current = watchedContractor
      supplierApi.getContacts(watchedContractor)
        .then(res => {
          const contacts = (res.data || []).map(c => {
            const label = `${c.name} ${c.phone}`
            return { value: label, label }
          })
          setContactOptions(contacts)
        })
        .catch(() => setContactOptions([]))
        .finally(() => setContactsLoading(false))
    } else {
      prevContractorRef.current = null
      setContactOptions([])
      form.setFieldValue('contractorName', undefined)
    }
  }, [watchedContractor, open])

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)

      const data = {
        ...(existingIdRef.current && { id: existingIdRef.current }),
        itemId: itemId || null,
        fileNo: values.fileNo,
        workshop: values.workshop,
        contractorId: values.contractorId || null,
        contractorName: values.contractorName || '',
        supervisorInstall: values.supervisorInstall || '',
        supervisorSafety: values.supervisorSafety || '',
        supervisorSite: values.supervisorSite || '',
        supervisorQuality: values.supervisorQuality || '',
        supervisorSafetyAdmin: values.supervisorSafetyAdmin || '',
        periodStart: values.periodStart ? values.periodStart.format('YYYY-MM-DD') : null,
        periodEnd: values.periodEnd ? values.periodEnd.format('YYYY-MM-DD') : null,
        projectName: values.projectName || '',
        constructionContent: values.constructionContent || '',
        dispatch: values.dispatch || '',
        endDate: values.endDate || '',
        reportTo: values.reportTo || '',
        createdDate: values.createdDate ? values.createdDate.format('YYYY-MM-DD') : null,
        copies: values.copies || 5,
      }

      if (record) {
        data.planId = linkPlanId || null
        data.itemId = linkItemId || null
        await overhaulApi.updateConstructionNotice(record.id, data)
      } else if (standalone) {
        data.planId = linkPlanId || null
        data.itemId = linkItemId || null
        await overhaulApi.saveConstructionNoticeStandalone(data)
      } else {
        await overhaulApi.saveConstructionNotice(planId, data)
      }
      message.success('施工通知单保存成功')
      if (onSaved) onSaved()
      onClose()
    } catch (err) {
      if (err?.errorFields) {
        // 表单校验错误，antd 会自动在字段下方显示错误信息
        return
      }
      // 显示后端返回的具体错误信息
      const errMsg = err?.message || err?.msg || '保存失败，请重试'
      message.error(errMsg)
    } finally {
      setSaving(false)
    }
  }

  const handleExport = async () => {
    if (!existingIdRef.current) {
      message.warning('请先保存通知单再导出')
      return
    }
    try {
      const response = await overhaulApi.exportConstructionNotice(existingIdRef.current)
      const url = window.URL.createObjectURL(new Blob([response]))
      const link = document.createElement('a')
      link.href = url
      const fv = form.getFieldsValue()
      const fname = (fv.contractorName ? fv.contractorName + '_' : '')
        + (fv.projectName ? fv.projectName + '_' : '')
        + (fv.createdDate ? fv.createdDate.format('YYYYMMDD') + '_' : '') + '施工通知单.docx'
      link.download = fname
      link.click()
      window.URL.revokeObjectURL(url)
    } catch {
      message.error('导出失败')
    }
  }

  return (
    <Modal
      title={record ? '编辑施工通知单' : '开具施工通知单'}
      open={open}
      onCancel={onClose}
      okText="保存"
      cancelText="取消"
      width={720}
      destroyOnHidden
      confirmLoading={saving}
      footer={[
        ...(canExportNotice ? [<Button key="export" onClick={handleExport}>导出通知单</Button>] : []),
        <Button key="cancel" onClick={onClose}>{canSaveNotice ? '取消' : '关闭'}</Button>,
        ...(canSaveNotice ? [<Button key="save" type="primary" loading={saving} onClick={handleSave}>保存</Button>] : []),
      ]}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        {standalone && (
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="linkPlanId" label="关联检修计划（可选）">
                <Select
                  placeholder="可选，挂靠后自动带出信息"
                  options={planOptions}
                  allowClear
                  showSearch
                  onChange={handleLinkPlanChange}
                  filterOption={(input, option) =>
                    (option?.label || '').toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="linkItemId" label="关联检修项目（可选）">
                <Select
                  placeholder="可选，先选择计划"
                  options={itemOptions}
                  allowClear
                  showSearch
                  disabled={!linkPlanId}
                  onChange={handleLinkItemChange}
                  filterOption={(input, option) =>
                    (option?.label || '').toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            </Col>
          </Row>
        )}
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="fileNo" label="文件号">
              <Input placeholder="生产调度〔2026〕1号" allowClear />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="workshop" label="车间" rules={[{ required: true, message: '请选择车间' }]}>
              <Select
                placeholder="请选择车间"
                options={workshopOptions}
                allowClear
                showSearch
                filterOption={(input, option) =>
                  (option?.label || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="projectName" label="工程名称（及检修内容）" rules={[{ required: true, message: '请输入工程名称' }]}>
              <Input placeholder="请输入工程名称及检修内容" allowClear />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="contractorId" label="施工单位" rules={[{ required: true, message: '请选择施工单位' }]}>
              <Select
                placeholder="请选择施工单位"
                options={supplierOptions}
                allowClear
                showSearch
                filterOption={(input, option) =>
                  (option?.label || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={8}>
            <Form.Item name="supervisorInstall" label="安装单位负责人">
              <Select
                placeholder="选择负责人"
                options={contactOptions}
                allowClear
                showSearch
                loading={contactsLoading}
                filterOption={(input, option) =>
                  (option?.label || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="supervisorSafety" label="施工单位安全员">
              <Select
                placeholder="选择安全员"
                options={contactOptions}
                allowClear
                showSearch
                loading={contactsLoading}
                filterOption={(input, option) =>
                  (option?.label || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="supervisorSite" label="现场项目负责人">
              <Select
                placeholder="选择现场负责人"
                options={contactOptions}
                allowClear
                showSearch
                loading={contactsLoading}
                filterOption={(input, option) =>
                  (option?.label || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="supervisorQuality" label="质量监督负责人">
              <Input placeholder="姓名 电话" allowClear />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="supervisorSafetyAdmin" label="安全监督负责人">
              <Input placeholder="姓名 电话" allowClear />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item label="施工期限">
          <Row gutter={8} align="middle">
            <Col flex="auto">
              <Form.Item name="periodStart" noStyle>
                <DatePicker placeholder="开始日期" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col flex="none" style={{ padding: '0 8px', color: '#999' }}>至</Col>
            <Col flex="auto">
              <Form.Item name="periodEnd" noStyle>
                <DatePicker placeholder="结束日期" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form.Item>

        <Form.Item name="constructionContent" label="施工内容">
          <Input.TextArea rows={3} placeholder="请输入施工内容" showCount maxLength={2000} />
        </Form.Item>

        <Form.Item name="dispatch" label="派送">
          <Input.TextArea rows={2} placeholder="派送部门" showCount maxLength={500} />
        </Form.Item>

        <Row gutter={16}>
          <Col span={8}>
            <Form.Item label="末尾日期">
              <DatePicker
                placeholder="选择日期"
                style={{ width: '100%' }}
                value={endDatePickerValue}
                onChange={(date) => {
                  if (date) {
                    setEndDatePickerValue(date)
                    form.setFieldValue('endDate', toChineseDate(date.toDate()))
                  } else {
                    setEndDatePickerValue(null)
                    form.setFieldValue('endDate', undefined)
                  }
                }}
              />
            </Form.Item>
            {/* 隐藏字段：存储中文日期字符串，用于表单提交 */}
            <Form.Item name="endDate" hidden>
              <Input />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="reportTo" label="送报">
              <Input placeholder="送报对象" allowClear />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="copies" label="发送份数">
              <InputNumber min={1} style={{ width: '100%' }} placeholder="份数" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="createdDate" label="制作日期">
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>

        {/* 隐藏字段：施工单位名称（自动填充） */}
        <Form.Item name="contractorName" hidden>
          <Input />
        </Form.Item>
      </Form>
    </Modal>
  )
}
