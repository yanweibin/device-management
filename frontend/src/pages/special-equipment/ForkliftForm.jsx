import React, { forwardRef, useImperativeHandle, useEffect, useMemo, useState } from 'react'
import { Form, Input, InputNumber, Select, Row, Col, AutoComplete, Tag, Alert } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { forkliftApi } from '../../api/forklift'
import { inspectionCycleConfigApi } from '../../api'
import { getCalibrationStatus } from '../../utils/specialEquipment'
import { MemoryInput, DateFieldWithMemory } from './memoryFields'

const DATE_FIELDS = ['manufactureDate', 'putIntoUseDate', 'registerDate', 'lastInspectionDate']

/**
 * 叉车台账表单（新增/编辑共用）。
 * 下次检验日期：只读，由系统按「上次检验日期 + 定检周期配置（叉车，默认 2 年）」自动计算。
 */
const ForkliftForm = forwardRef(function ForkliftForm({ forklift, readOnly, onSubmit }, ref) {
  const [form] = Form.useForm()
  const { getOptions } = useFieldOptions()
  const typeOptions = getOptions('special_equipment.forklift_type') || []
  const statusOptions = getOptions('special_equipment.tank_status') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const [manufacturerOptions, setManufacturerOptions] = useState([])
  const [recentInspectionDates, setRecentInspectionDates] = useState([])
  const [commonValues, setCommonValues] = useState({})
  const [cycleYears, setCycleYears] = useState(2)

  const lastInspectionDate = Form.useWatch('lastInspectionDate', form)

  useEffect(() => {
    forkliftApi.commonManufacturers(50).then(res => {
      setManufacturerOptions((res.data || []).map(m => ({ value: m })))
    }).catch(() => {})
    forkliftApi.commonInspectionDates(10).then(res => {
      setRecentInspectionDates(res.data || [])
    }).catch(() => {})
    forkliftApi.commonValues().then(res => {
      setCommonValues(res.data || {})
    }).catch(() => {})
    inspectionCycleConfigApi.list().then(res => {
      const cfg = (res.data || []).find(c => c.category === '叉车')
      if (cfg && Number(cfg.cycleYears) > 0) setCycleYears(Number(cfg.cycleYears))
    }).catch(() => {})
  }, [])

  const opts = (field) => (commonValues[field] || []).map(v => ({ value: v }))

  const computedNext = useMemo(() => {
    if (lastInspectionDate && cycleYears > 0) {
      return dayjs(lastInspectionDate).add(Math.round(cycleYears * 12), 'month').format('YYYY-MM-DD')
    }
    return null
  }, [lastInspectionDate, cycleYears])
  const nextStatus = getCalibrationStatus(computedNext)

  useEffect(() => {
    if (forklift) {
      const values = { ...forklift }
      DATE_FIELDS.forEach(f => { values[f] = forklift[f] ? dayjs(forklift[f]) : null })
      form.setFieldsValue(values)
    } else {
      form.resetFields()
      form.setFieldsValue({ status: '在用', deviceType: typeOptions[0]?.value })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forklift, form])

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const values = await form.validateFields()
      const payload = { ...values }
      DATE_FIELDS.forEach(f => { payload[f] = values[f] ? values[f].format('YYYY-MM-DD') : null })
      payload.ratedLoad = values.ratedLoad != null ? Number(values.ratedLoad) : null
      delete payload.inspectionCycleYears
      onSubmit(payload)
    },
  }))

  return (
    <Form form={form} layout="vertical" disabled={readOnly} style={{ marginTop: 8 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="叉车定期检验每 2 年 1 次（可在「定检周期配置」调整）；请在有效期届满前 1 个月向检验机构申报。使用登记证编号、车牌号可留空作待办登记。"
      />
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="deviceCode" label="设备代码" rules={[{ required: true, message: '请输入设备代码' }]}>
            <MemoryInput options={opts('deviceCode')} placeholder="18 位特种设备代码，按文本录入" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="name" label="设备名称" rules={[{ required: true, message: '请输入设备名称' }]}>
            <MemoryInput options={opts('name')} placeholder="如 5吨叉车（烧成用）" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="deviceType" label="设备品种">
            <Select allowClear options={typeOptions} placeholder="请选择" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="manufacturer" label="制造单位">
            <AutoComplete
              options={manufacturerOptions}
              placeholder="输入或选择已填录的厂家"
              filterOption={(input, option) => option.value.toLowerCase().includes(input.toLowerCase())}
              allowClear
            />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="productNo" label="产品编号">
            <MemoryInput options={opts('productNo')} placeholder="如 G8BB29992" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="model" label="产品型号规格">
            <MemoryInput options={opts('model')} placeholder="如 CPCD型 5.0t" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="registerNo" label="使用登记证编号" tooltip="新购设备可待登记后补填，列表会显示「待登记」预警">
            <MemoryInput options={opts('registerNo')} placeholder="如 车11桂K00274(22)" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="plateNo" label="车牌号" tooltip="新购设备可待登记后补填">
            <MemoryInput options={opts('plateNo')} placeholder="如 场内桂K·00429" />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="manufactureDate" label="制造日期" options={[]} />
        <DateFieldWithMemory form={form} name="putIntoUseDate" label="投用日期" options={[]} />
        <DateFieldWithMemory form={form} name="registerDate" label="使用登记日期" options={[]} />
        <Col span={12}>
          <Form.Item name="ratedLoad" label="额定起重量(t)">
            <InputNumber style={{ width: '100%' }} min={0} precision={2} placeholder="如 5" />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="lastInspectionDate" label="上次检验日期" options={recentInspectionDates} />
        <Col span={12}>
          <Form.Item
            label="下次检验日期"
            tooltip={`只读，系统按「上次检验日期 + ${cycleYears} 年」自动计算，与定检周期配置保持一致`}
          >
            <Input
              value={computedNext || '—'}
              readOnly
              style={{
                color: nextStatus.level === 'expired' ? '#cf1322'
                  : nextStatus.level === 'expiring' ? '#d48806'
                  : '#333',
                fontWeight: nextStatus.level === 'expired' ? 600 : undefined,
              }}
            />
            {nextStatus.level !== 'none' && (
              <div style={{ marginTop: 6 }}>
                <Tag color={nextStatus.color} style={{ marginRight: 0 }}>
                  {nextStatus.level === 'expired' ? `${nextStatus.label}，请立即申报检验` : nextStatus.label}
                </Tag>
              </div>
            )}
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="inspectionResult" label="检验结论">
            <Select allowClear options={resultOptions} placeholder="请选择" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="reportNo" label="检验报告编号">
            <MemoryInput options={opts('reportNo')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="status" label="使用状态">
            <Select allowClear options={statusOptions} placeholder="请选择" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="location" label="使用地点">
            <MemoryInput options={opts('location')} placeholder="如 烧成车间" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="responsiblePerson" label="责任人/安全管理人员">
            <MemoryInput options={opts('responsiblePerson')} />
          </Form.Item>
        </Col>
        <Col span={24}>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  )
})

export default ForkliftForm
