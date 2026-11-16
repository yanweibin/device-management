import React, { forwardRef, useImperativeHandle, useEffect } from 'react'
import { Form, Input, Select, DatePicker, Row, Col } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'

const DATE_FIELDS = ['manufactureDate', 'registerDate', 'lastInspectionDate', 'nextInspectionDate']

/**
 * 锅炉台账表单（新增/编辑共用）。
 * 通过 ref.submit() 触发校验并回传（日期转为 'YYYY-MM-DD' 字符串）。
 * 上次/下次定期检验日期由检验记录自动计算，不在本表单维护。
 */
const BoilerForm = forwardRef(function BoilerForm({ boiler, readOnly, onSubmit }, ref) {
  const [form] = Form.useForm()
  const { getOptions } = useFieldOptions()
  const typeOptions = getOptions('special_equipment.boiler_type') || []
  const statusOptions = getOptions('special_equipment.tank_status') || []

  useEffect(() => {
    if (boiler) {
      const initial = { ...boiler }
      DATE_FIELDS.forEach((f) => { initial[f] = boiler[f] ? dayjs(boiler[f]) : null })
      form.setFieldsValue(initial)
    } else {
      form.resetFields()
      form.setFieldsValue({ status: '在用' })
    }
  }, [boiler, form])

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const values = await form.validateFields()
      const payload = { ...values }
      DATE_FIELDS.forEach((f) => { payload[f] = values[f] ? values[f].format('YYYY-MM-DD') : null })
      onSubmit(payload)
    },
  }))

  return (
    <Form form={form} layout="vertical" disabled={readOnly} style={{ marginTop: 8 }}>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="deviceNo" label="设备编号" rules={[{ required: true, message: '请输入设备编号' }]}>
            <Input placeholder="如 GL-001" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="deviceCode" label="设备代码">
            <Input placeholder="如 AQC-BOILER-01" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="name" label="设备名称" rules={[{ required: true, message: '请输入设备名称' }]}>
            <Input placeholder="如 1#AQC余热锅炉" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="boilerType" label="锅炉类型" rules={[{ required: true, message: '请选择锅炉类型' }]}>
            <Select placeholder="请选择" options={typeOptions} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="productNo" label="产品编号">
            <Input />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="model" label="规格型号">
            <Input placeholder="如 QC 250/400" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="manufacturer" label="制造单位">
            <Input />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="manufactureDate" label="制造日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="ratedEvaporation" label="额定蒸发量(t/h)">
            <Input placeholder="如 8.5" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="ratedPressure" label="额定蒸汽压力(MPa)">
            <Input placeholder="如 0.8" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="ratedTemperature" label="额定蒸汽温度(℃)">
            <Input placeholder="如 175" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="registerNo" label="使用登记证编号">
            <Input />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="registerDate" label="登记日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="installLocation" label="安装位置">
            <Input placeholder="如 窑尾" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="status" label="使用状态">
            <Select allowClear placeholder="请选择" options={statusOptions} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="responsiblePerson" label="责任人">
            <Input />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="lastInspectionDate" label="上次定期检验日期" tooltip="可手动填写；录入定期检验记录后由系统按最新记录自动回写">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="nextInspectionDate" label="下次定期检验日期" tooltip="可手动填写；录入定期检验记录后由系统自动计算">
            <DatePicker style={{ width: '100%' }} />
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
