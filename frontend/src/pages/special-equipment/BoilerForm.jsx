import React, { forwardRef, useImperativeHandle, useEffect, useState } from 'react'
import { Form, Input, Select, Row, Col, AutoComplete, Alert } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { boilerApi } from '../../api/boiler'
import { MemoryInput, DateFieldWithMemory } from './memoryFields'

const DATE_FIELDS = ['manufactureDate', 'putIntoUseDate', 'registerDate']

/** 锅炉台账表单（新增/编辑共用）。检验到期日不在本表单维护，由检验记录自动回写。 */
const BoilerForm = forwardRef(function BoilerForm({ boiler, readOnly, onSubmit }, ref) {
  const [form] = Form.useForm()
  const { getOptions } = useFieldOptions()
  const typeOptions = getOptions('special_equipment.boiler_type') || []
  const statusOptions = getOptions('special_equipment.tank_status') || []
  const [manufacturerOptions, setManufacturerOptions] = useState([])
  const [commonValues, setCommonValues] = useState({})

  useEffect(() => {
    boilerApi.commonManufacturers(50).then(res => {
      setManufacturerOptions((res.data || []).map(m => ({ value: m })))
    }).catch(() => {})
    boilerApi.commonValues().then(res => setCommonValues(res.data || {})).catch(() => {})
  }, [])

  const opts = (field) => (commonValues[field] || []).map(v => ({ value: v }))

  useEffect(() => {
    if (boiler) {
      const values = { ...boiler }
      DATE_FIELDS.forEach(f => { values[f] = boiler[f] ? dayjs(boiler[f]) : null })
      form.setFieldsValue(values)
    } else {
      form.resetFields()
      form.setFieldsValue({ status: '在用' })
    }
  }, [boiler, form])

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const values = await form.validateFields()
      const payload = { ...values }
      DATE_FIELDS.forEach(f => { payload[f] = values[f] ? values[f].format('YYYY-MM-DD') : null })
      onSubmit(payload)
    },
  }))

  return (
    <Form form={form} layout="vertical" disabled={readOnly} style={{ marginTop: 8 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="外检每年 1 次、内检一般每 2 年、无法内检时水压试验每 3 年（TSG 11—2020）；下次检验日期由检验记录自动计算，请在本台账详情中维护检验记录。"
      />
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="deviceNo" label="设备编号" rules={[{ required: true, message: '请输入设备编号' }]}>
            <MemoryInput options={opts('deviceNo')} placeholder="如 GL-001" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="deviceCode" label="设备代码（锅炉注册代码）" rules={[{ required: true, message: '请输入设备代码' }]}>
            <MemoryInput options={opts('deviceCode')} placeholder="18 位代码，按文本录入" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="name" label="设备名称" rules={[{ required: true, message: '请输入设备名称' }]}>
            <MemoryInput options={opts('name')} placeholder="如 窑头锅炉（水泥窑AQC余热锅炉）" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="boilerType" label="锅炉类型 / 设备品种">
            <Select allowClear showSearch options={typeOptions} placeholder="可选择或保留台账原值" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="productNo" label="产品编号">
            <MemoryInput options={opts('productNo')} placeholder="如 G2493001" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="model" label="产品型号规格">
            <MemoryInput options={opts('model')} placeholder="如 QC260/500-40.7..." />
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
          <Form.Item name="registerNo" label="使用登记证编号">
            <MemoryInput options={opts('registerNo')} placeholder="如 锅10桂K00037(19)" />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="manufactureDate" label="制造日期" options={[]} />
        <DateFieldWithMemory form={form} name="putIntoUseDate" label="投产日期" options={[]} />
        <DateFieldWithMemory form={form} name="registerDate" label="登记日期" options={[]} />
        <Col span={12}>
          <Form.Item name="ratedEvaporation" label="额定蒸发量(t/h)">
            <MemoryInput options={opts('ratedEvaporation')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="ratedPressure" label="额定蒸汽压力(MPa)">
            <MemoryInput options={opts('ratedPressure')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="ratedTemperature" label="额定蒸汽温度(℃)">
            <MemoryInput options={opts('ratedTemperature')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="status" label="使用状态">
            <Select allowClear options={statusOptions} placeholder="请选择" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="installLocation" label="安装/使用位置">
            <MemoryInput options={opts('installLocation')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="responsiblePerson" label="责任人">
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

export default BoilerForm
