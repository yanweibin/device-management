import React, { forwardRef, useImperativeHandle, useEffect, useMemo, useState } from 'react'
import { Form, Input, Select, Row, Col, AutoComplete, Tag } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { safetyValveApi } from '../../api/safetyValve'
import { getCalibrationStatus } from '../../utils/specialEquipment'
import { MemoryInput, DateFieldWithMemory } from './memoryFields'

/**
 * 安全阀台账表单（新增/编辑共用）。
 * 下次校验日期：只读，由系统按「本次校验日期 + 校验周期」自动计算。
 */
const SafetyValveForm = forwardRef(function SafetyValveForm({ valve, readOnly, onSubmit }, ref) {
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
    safetyValveApi.commonManufacturers(50).then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      setManufacturerOptions(list.map(m => ({ value: m })))
    }).catch(() => {})
  }, [])

  // 加载常用本次校验日期（历史去重）
  useEffect(() => {
    safetyValveApi.commonCalibrationDates(10).then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      setRecentCalibrationDates(list)
    }).catch(() => {})
  }, [])

  // 加载表单各字段常用值（历史去重）
  useEffect(() => {
    safetyValveApi.commonValues().then(res => {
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
    if (valve) {
      form.setFieldsValue({
        ...valve,
        calibrationDate: valve.calibrationDate ? dayjs(valve.calibrationDate) : null,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ status: '在用' })
    }
  }, [valve, form])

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
          <Form.Item name="factoryNo" label="出厂编号" rules={[{ required: true, message: '请输入出厂编号' }]}>
            <MemoryInput options={opts('factoryNo')} placeholder="如 FD/K-2026-00838001" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="spec" label="规格型号">
            <MemoryInput options={opts('spec')} placeholder="如 A42Y-16C" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="nominalDiameter" label="公称通径 DN">
            <MemoryInput options={opts('nominalDiameter')} placeholder="如 DN50" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="setPressure" label="整定压力(MPa)">
            <MemoryInput options={opts('setPressure')} placeholder="如 0.8" />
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
            <MemoryInput options={opts('calibrationCycleMonths')} placeholder="如 12" />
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
          <Form.Item name="reportNo" label="报告编号">
            <MemoryInput options={opts('reportNo')} />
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

export default SafetyValveForm
