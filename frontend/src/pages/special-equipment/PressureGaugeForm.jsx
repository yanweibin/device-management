import React, { forwardRef, useImperativeHandle, useEffect, useMemo, useState } from 'react'
import { Form, Input, Select, Row, Col, AutoComplete, Tag } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { pressureGaugeApi } from '../../api/pressureGauge'
import { getCalibrationStatus } from '../../utils/specialEquipment'
import { MemoryInput, DateFieldWithMemory } from './memoryFields'

/**
 * 压力表台账表单（新增/编辑共用）。
 * 下次校验日期：只读，由系统按「本次校验日期 + 校验周期」自动计算。
 */
const PressureGaugeForm = forwardRef(function PressureGaugeForm({ gauge, readOnly, onSubmit }, ref) {
  const [form] = Form.useForm()
  const { getOptions } = useFieldOptions()
  const statusOptions = getOptions('special_equipment.attachment_status') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const [manufacturerOptions, setManufacturerOptions] = useState([])
  const [recentCalibrationDates, setRecentCalibrationDates] = useState([])
  const [commonValues, setCommonValues] = useState({})

  const calibrationDate = Form.useWatch('calibrationDate', form)
  const cycleMonths = Form.useWatch('calibrationCycleMonths', form)

  // 加载常用制造单位（历史去重）
  useEffect(() => {
    pressureGaugeApi.commonManufacturers(50).then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      setManufacturerOptions(list.map(m => ({ value: m })))
    }).catch(() => {})
  }, [])

  // 加载常用本次校验日期（历史去重）
  useEffect(() => {
    pressureGaugeApi.commonCalibrationDates(10).then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      setRecentCalibrationDates(list)
    }).catch(() => {})
  }, [])

  // 加载表单各字段常用值（历史去重）
  useEffect(() => {
    pressureGaugeApi.commonValues().then(res => {
      setCommonValues(res.data || {})
    }).catch(() => {})
  }, [])

  const opts = (field) => (commonValues[field] || []).map(v => ({ value: v }))

  const computedNext = useMemo(() => {
    if (calibrationDate && cycleMonths && cycleMonths > 0) {
      return dayjs(calibrationDate).add(cycleMonths, 'month').format('YYYY-MM-DD')
    }
    return null
  }, [calibrationDate, cycleMonths])
  const nextStatus = getCalibrationStatus(computedNext)

  useEffect(() => {
    if (gauge) {
      form.setFieldsValue({
        ...gauge,
        calibrationDate: gauge.calibrationDate ? dayjs(gauge.calibrationDate) : null,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ status: '在用' })
    }
  }, [gauge, form])

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const values = await form.validateFields()
      onSubmit({
        ...values,
        calibrationDate: values.calibrationDate ? values.calibrationDate.format('YYYY-MM-DD') : null,
        calibrationCycleMonths: values.calibrationCycleMonths != null ? Number(values.calibrationCycleMonths) : null,
      })
    },
  }))

  return (
    <Form form={form} layout="vertical" disabled={readOnly} style={{ marginTop: 8 }}>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="gaugeNo" label="编号/位号" rules={[{ required: true, message: '请输入编号/位号' }]}>
            <MemoryInput options={opts('gaugeNo')} placeholder="如 PG-001" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="spec" label="量程/规格型号">
            <MemoryInput options={opts('spec')} placeholder="如 0-1.6MPa" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="accuracy" label="精度等级">
            <MemoryInput options={opts('accuracy')} placeholder="如 1.6级" />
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
          <Form.Item name="calibrationUnit" label="校验/检定单位">
            <MemoryInput options={opts('calibrationUnit')} />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="calibrationDate" label="本次校验日期" options={recentCalibrationDates} />
        <Col span={12}>
          <Form.Item name="calibrationCycleMonths" label="校验周期(月)">
            <MemoryInput options={opts('calibrationCycleMonths')} placeholder="如 6" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item label="下次校验日期" tooltip="只读，由系统按「本次校验日期 + 校验周期」自动计算">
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
                  {nextStatus.level === 'expired' ? `${nextStatus.label}，请立即安排校验` : nextStatus.label}
                </Tag>
              </div>
            )}
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="calibrationResult" label="校验结论">
            <Select allowClear placeholder="请选择" options={resultOptions} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="status" label="使用状态">
            <Select allowClear placeholder="请选择" options={statusOptions} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="certificateNo" label="证书编号">
            <MemoryInput options={opts('certificateNo')} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="certificateUrl" label="证书附件URL">
            <MemoryInput options={opts('certificateUrl')} placeholder="http:// 或 /uploads/..." />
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

export default PressureGaugeForm
