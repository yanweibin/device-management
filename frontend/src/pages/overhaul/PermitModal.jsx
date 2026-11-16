import React, { useState, useEffect } from 'react'
import { Modal, Form, Input, Select, InputNumber, Checkbox, Row, Col, Divider, App } from 'antd'
import { overhaulApi } from '../../api/overhaul'

const RISK_MEASURE_PAIRS = [
  { key: 'mainRisk', risk: '工作主要风险', measure: '采取的安全措施' },
  { key: 'electricity', risk: '施工用电触电', measure: '严禁私拉乱接电源线' },
  { key: 'height', risk: '高处坠落', measure: '规范穿戴五点式双扣安全带' },
  { key: 'throwing', risk: '高空抛物', measure: '严禁高空抛物' },
  { key: 'welding', risk: '电焊切割烧伤烫伤', measure: '规范穿戴劳保防护用品' },
  { key: 'crush', risk: '机械绞伤重物砸伤', measure: '注意规避危险源' },
  { key: 'hoisting', risk: '吊具老化吊装物砸伤', measure: '严禁进入正在吊装的区域' },
  { key: 'briefing', risk: '班前未安全交底', measure: '班前进行安全教育' },
  { key: 'liftOp', risk: '吊装作业', measure: '拉警戒线、做好安全监护' },
  { key: 'fire', risk: '禁火区动火', measure: '开审批单，做好防火防爆' },
  { key: 'toxic', risk: '有毒气体氧气含量低', measure: '做好气体通风及检测' },
  { key: 'confined', risk: '密闭空间', measure: '做好气体通风及检测' },
]

const safeParse = (s) => { try { return JSON.parse(s) } catch { return [] } }

/**
 * 安全许可单表单（共用组件）。
 * - record：编辑既有许可单
 * - preset：从施工通知单一键生成时的预填（含 noticeId + 共用字段）
 * 共用字段以施工通知单为主数据源，选择/挂靠通知单时自动带出（空字段才填充，不覆盖已填值）。
 */
export default function PermitModal({ open, record, preset, onClose, onSaved }) {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const [noticeOptions, setNoticeOptions] = useState([])
  const [linkNoticeId, setLinkNoticeId] = useState(null)

  const isEdit = !!record

  useEffect(() => {
    if (!open) return
    form.resetFields()
    overhaulApi.getNoticeOptions()
      .then(res => setNoticeOptions((res.data || []).map(n => ({
        value: n.id,
        label: `${n.fileNo || ''} - ${n.projectName || ''}`.trim(),
        fileNo: n.fileNo, projectName: n.projectName, contractorName: n.contractorName,
        supervisorInstall: n.supervisorInstall, supervisorSafety: n.supervisorSafety,
        constructionContent: n.constructionContent, periodStart: n.periodStart, periodEnd: n.periodEnd,
      }))))
      .catch(() => setNoticeOptions([]))

    if (record) {
      setLinkNoticeId(record.noticeId || null)
      form.setFieldsValue({
        permitNo: record.permitNo,
        fileNo: record.fileNo || '',
        projectName: record.projectName || '',
        workTime: record.workTime || '',
        workContent: record.workContent || '',
        workUnit: record.workUnit || '',
        workersCount: record.workersCount || 0,
        risks: record.risks ? safeParse(record.risks) : [],
        siteLeader: record.siteLeader || '',
        safetyLeader: record.safetyLeader || '',
      })
    } else if (preset?.noticeId) {
      // 从通知单生成：锁定通知单 + 预填共用字段
      setLinkNoticeId(preset.noticeId)
      overhaulApi.getNextPermitNo()
        .then(res => { if (res?.data) form.setFieldValue('permitNo', res.data) })
        .catch(() => {})
      form.setFieldsValue({
        fileNo: preset.fileNo || '',
        projectName: preset.projectName || '',
        workUnit: preset.workUnit || '',
        workContent: preset.workContent || '',
        workTime: preset.workTime || '',
        siteLeader: preset.siteLeader || '',
        safetyLeader: preset.safetyLeader || '',
        risks: [],
        workersCount: 0,
      })
    } else {
      setLinkNoticeId(null)
      overhaulApi.getNextPermitNo()
        .then(res => { if (res?.data) form.setFieldsValue({ permitNo: res.data, risks: [], workersCount: 0 }) })
        .catch(() => {})
    }
  }, [open, record, preset])

  // 选择/更换关联通知单：带出共用字段（仅填空字段）
  const handleNoticeChange = (nid) => {
    setLinkNoticeId(nid)
    if (!nid) return
    const n = noticeOptions.find(o => o.value === nid)
    if (!n) return
    const patch = {}
    if (!form.getFieldValue('fileNo')) patch.fileNo = n.fileNo || ''
    if (!form.getFieldValue('projectName')) patch.projectName = n.projectName || ''
    if (!form.getFieldValue('workUnit')) patch.workUnit = n.contractorName || ''
    if (!form.getFieldValue('workContent')) patch.workContent = n.constructionContent || ''
    if (!form.getFieldValue('workTime') && n.periodStart && n.periodEnd) patch.workTime = `${n.periodStart} 至 ${n.periodEnd}`
    if (!form.getFieldValue('siteLeader')) patch.siteLeader = n.supervisorInstall || ''
    if (!form.getFieldValue('safetyLeader')) patch.safetyLeader = n.supervisorSafety || ''
    form.setFieldsValue(patch)
  }

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      const risks = values.risks || []
      const payload = {
        noticeId: linkNoticeId || null,
        permitNo: values.permitNo,
        fileNo: values.fileNo || '',
        projectName: values.projectName,
        workTime: values.workTime,
        workContent: values.workContent,
        workUnit: values.workUnit,
        workersCount: values.workersCount || 0,
        risks: JSON.stringify(risks),
        measures: JSON.stringify(risks.map(rk => {
          const pair = RISK_MEASURE_PAIRS.find(p => p.key === rk)
          return pair ? pair.measure : ''
        })),
        siteLeader: values.siteLeader,
        safetyLeader: values.safetyLeader,
      }
      if (isEdit) {
        await overhaulApi.updatePermit(record.id, payload)
        message.success('安全许可单已更新')
      } else {
        await overhaulApi.createPermit(payload)
        message.success('安全许可单已创建')
      }
      onSaved()
      onClose()
    } catch (err) {
      if (err?.errorFields) return
      message.error(err?.message || err?.msg || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? '编辑安全许可单' : '新建安全许可单'}
      open={open}
      onCancel={onClose}
      onOk={handleSave}
      okText="保存" cancelText="取消"
      width={820}
      destroyOnHidden
      confirmLoading={saving}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item name="linkNoticeId" label="关联施工通知单（可选，选择后自动带出共用字段）">
          <Select
            placeholder="选择施工通知单（可留空独立创建）"
            options={noticeOptions}
            allowClear
            showSearch
            value={linkNoticeId}
            onChange={handleNoticeChange}
            filterOption={(input, option) => (option?.label || '').toLowerCase().includes(input.toLowerCase())}
          />
        </Form.Item>
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item name="permitNo" label="编号"><Input disabled /></Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="fileNo" label="文件号"><Input placeholder="自动带出或手动输入" /></Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="projectName" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
              <Input />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="workTime" label="作业时间" rules={[{ required: true, message: '请填写作业时间' }]}>
              <Input placeholder="如：2026-06-16 至 2026-06-18" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="workersCount" label="作业人数">
              <InputNumber min={0} style={{ width: '100%' }}
                formatter={(v) => v != null ? `${v} 人` : ''}
                parser={(v) => v ? parseInt(v.replace(' 人', '')) : 0} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="workContent" label="作业内容" rules={[{ required: true, message: '请输入作业内容' }]}>
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="workUnit" label="作业单位" rules={[{ required: true, message: '请输入作业单位' }]}>
          <Input />
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="siteLeader" label="现场负责人及联系方式" rules={[{ required: true, message: '请输入现场负责人' }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="safetyLeader" label="安全监护人及联系方式" rules={[{ required: true, message: '请输入安全监护人' }]}>
              <Input />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" style={{ fontSize: 13 }}>风险与安全措施（请勾选 5 项）</Divider>
        <Form.Item name="risks" rules={[{
          validator: (_, value) => {
            if (!value || value.length !== 5) return Promise.reject(new Error('请勾选恰好 5 项风险-措施组合'))
            return Promise.resolve()
          }
        }]}>
          <Checkbox.Group style={{ width: '100%' }}>
            <Row gutter={[8, 8]}>
              {RISK_MEASURE_PAIRS.map(pair => (
                <Col span={12} key={pair.key}>
                  <Checkbox value={pair.key}>
                    <span style={{ fontWeight: 500 }}>{pair.risk}</span>
                    <span style={{ color: '#888', marginLeft: 8, fontSize: 12 }}>→ {pair.measure}</span>
                  </Checkbox>
                </Col>
              ))}
            </Row>
          </Checkbox.Group>
        </Form.Item>
      </Form>
    </Modal>
  )
}
