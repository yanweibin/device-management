import React, { forwardRef, useImperativeHandle, useEffect, useMemo, useState } from 'react'
import { Form, Input, InputNumber, Select, Row, Col, Tag, Alert } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { boilerApi } from '../../api/boiler'
import { getCalibrationStatus } from '../../utils/specialEquipment'
import { MemoryInput, DateFieldWithMemory } from './memoryFields'

const DEFAULT_MONTHS = { 外部检验: 12, 内部检验: 24, 水压试验: 36 }

/** 锅炉检验记录表单（新增/编辑共用）。周期按现场台账原值(月)保留，下次日期只读自动算。 */
const BoilerInspectionForm = forwardRef(function BoilerInspectionForm({ record, onSubmit }, ref) {
  const [form] = Form.useForm()
  const { getOptions } = useFieldOptions()
  const typeOptions = getOptions('special_equipment.boiler_inspection_type') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const [recentDates, setRecentDates] = useState([])
  const [commonValues, setCommonValues] = useState({})

  const inspectionType = Form.useWatch('inspectionType', form)
  const inspectionDate = Form.useWatch('inspectionDate', form)
  const cycleMonths = Form.useWatch('inspectionCycleMonths', form)

  useEffect(() => {
    boilerApi.commonInspectionDates(10).then(res => setRecentDates(res.data || [])).catch(() => {})
    boilerApi.commonValues().then(res => setCommonValues(res.data || {})).catch(() => {})
  }, [])

  const opts = (field) => (commonValues[field] || []).map(v => ({ value: v }))

  useEffect(() => {
    if (record) {
      form.setFieldsValue({ ...record, inspectionDate: record.inspectionDate ? dayjs(record.inspectionDate) : null })
    } else {
      form.resetFields()
      form.setFieldsValue({ inspectionType: '外部检验', conclusion: '合格' })
    }
  }, [record, form])

  // 新增时按检验类型带出法规默认周期（外检12月/内检24月/水压36月），可在表单改回台账原值
  useEffect(() => {
    if (record || !inspectionType || !DEFAULT_MONTHS[inspectionType]) return
    form.setFieldValue('inspectionCycleMonths', DEFAULT_MONTHS[inspectionType])
  }, [inspectionType, record, form])

  const computedNext = useMemo(() => {
    if (inspectionDate && cycleMonths > 0) return dayjs(inspectionDate).add(cycleMonths, 'month').format('YYYY-MM-DD')
    return null
  }, [inspectionDate, cycleMonths])
  const nextStatus = getCalibrationStatus(computedNext)

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const values = await form.validateFields()
      onSubmit({
        ...values,
        inspectionDate: values.inspectionDate.format('YYYY-MM-DD'),
        inspectionCycleMonths: Number(values.inspectionCycleMonths),
      })
    },
  }))

  return (
    <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="周期按现场台账原值填写（月）。法规默认：外部检验 12 月、内部检验 24 月、水压试验 36 月。"
      />
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="inspectionType" label="检验类型" rules={[{ required: true, message: '请选择检验类型' }]}>
            <Select options={typeOptions} placeholder="请选择" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="inspectionCycleMonths" label="检验周期(月)" rules={[{ required: true, message: '请输入检验周期' }]}>
            <InputNumber style={{ width: '100%' }} min={1} precision={0} placeholder="如 12" />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="inspectionDate" label="检验日期" options={recentDates} />
        <Col span={12}>
          <Form.Item label="下次检验日期" tooltip="只读，系统按「检验日期 + 检验周期」自动计算">
            <Input
              value={computedNext || '—'}
              readOnly
              style={{
                color: nextStatus.level === 'expired' ? '#cf1322'
                  : nextStatus.level === 'expiring' ? '#d48806' : '#333',
                fontWeight: nextStatus.level === 'expired' ? 600 : undefined,
              }}
            />
            {nextStatus.level !== 'none' && (
              <div style={{ marginTop: 6 }}>
                <Tag color={nextStatus.color} style={{ marginRight: 0 }}>{nextStatus.label}</Tag>
              </div>
            )}
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="conclusion" label="检验结论">
            <Select allowClear options={resultOptions} placeholder="请选择" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="agency" label="检验机构">
            <MemoryInput options={opts('agency')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="reportNo" label="检验报告编号">
            <MemoryInput options={opts('reportNo')} />
          </Form.Item>
        </Col>
        <Col span={24}>
          <Form.Item name="reportUrl" label="报告附件URL">
            <MemoryInput options={opts('reportUrl')} placeholder="http:// 或 /uploads/..." />
          </Form.Item>
        </Col>
        <Col span={24}>
          <Form.Item name="remark" label="备注 / 缺陷与整改">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  )
})

export default BoilerInspectionForm
