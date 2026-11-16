import React, { forwardRef, useImperativeHandle, useEffect, useState } from 'react'
import { Form, Input, Select, Row, Col, AutoComplete, Tag } from 'antd'
import dayjs from 'dayjs'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { inspectionCycleConfigApi } from '../../api'
import { airTankApi } from '../../api/airTank'
import { getCalibrationStatus } from '../../utils/specialEquipment'
import { MemoryInput, DateFieldWithMemory } from './memoryFields'

const DATE_FIELDS = ['manufactureDate', 'putIntoUseDate', 'registerDate', 'lastInspectionDate']

/**
 * 储气罐台账表单（新增/编辑共用）。
 * 通过 ref.submit() 触发校验并回传（日期转为 'YYYY-MM-DD' 字符串）。
 * 下次定期检验日期：按「上次定期检验日期 + 定检周期（类别级配置）」自动计算并自动填充，可手动覆盖。
 */
const AirTankForm = forwardRef(function AirTankForm({ tank, readOnly, onSubmit }, ref) {
  const [form] = Form.useForm()
  const { getOptions } = useFieldOptions()
  const statusOptions = getOptions('special_equipment.tank_status') || []
  const [cycleYearsMap, setCycleYearsMap] = useState({})
  const [manufacturerOptions, setManufacturerOptions] = useState([])
  const [recentInspectionDates, setRecentInspectionDates] = useState([])
  const [commonValues, setCommonValues] = useState({})

  const watchedCategory = Form.useWatch('category', form)
  const watchedLastInspection = Form.useWatch('lastInspectionDate', form)

  // 加载类别级定检周期配置
  useEffect(() => {
    inspectionCycleConfigApi.list().then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      const map = {}
      list.forEach(c => { if (c.category) map[c.category] = c.cycleYears })
      setCycleYearsMap(map)
    }).catch(() => {})
  }, [])

  // 加载常用制造单位（历史去重）
  useEffect(() => {
    airTankApi.commonManufacturers(50).then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      setManufacturerOptions(list.map(m => ({ value: m })))
    }).catch(() => {})
  }, [])

  // 加载常用上次定期检验日期（历史去重）
  useEffect(() => {
    airTankApi.commonInspectionDates(10).then(res => {
      const list = Array.isArray(res.data) ? res.data : []
      setRecentInspectionDates(list)
    }).catch(() => {})
  }, [])

  // 加载表单各字段常用值（历史去重）
  useEffect(() => {
    airTankApi.commonValues().then(res => {
      setCommonValues(res.data || {})
    }).catch(() => {})
  }, [])

  const opts = (field) => (commonValues[field] || []).map(v => ({ value: v }))

  const inheritedCycle = watchedCategory ? cycleYearsMap[watchedCategory] : undefined
  const computedNext = (watchedLastInspection && inheritedCycle != null)
    ? watchedLastInspection.add(Math.round(parseFloat(inheritedCycle) * 12), 'month').format('YYYY-MM-DD')
    : null
  const nextStatus = getCalibrationStatus(computedNext)

  useEffect(() => {
    if (tank) {
      const initial = { ...tank }
      DATE_FIELDS.forEach((f) => { initial[f] = tank[f] ? dayjs(tank[f]) : null })
      form.setFieldsValue(initial)
    } else {
      form.resetFields()
      form.setFieldsValue({ category: '储气罐', medium: '空气' })
    }
  }, [tank, form])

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
            <MemoryInput options={opts('deviceNo')} placeholder="如 CGQ-001" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="name" label="设备名称" rules={[{ required: true, message: '请输入设备名称' }]}>
            <MemoryInput options={opts('name')} placeholder="如 1#储气罐" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="category" label="设备类别">
            <Input placeholder="储气罐" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="model" label="规格型号">
            <MemoryInput options={opts('model')} placeholder="如 C-4/0.8" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="designPressure" label="设计压力(MPa)">
            <MemoryInput options={opts('designPressure')} placeholder="如 0.8" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="workingPressure" label="工作压力(MPa)">
            <MemoryInput options={opts('workingPressure')} placeholder="如 0.7" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="volume" label="容积(m³)">
            <MemoryInput options={opts('volume')} placeholder="如 4" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="designTemperature" label="设计温度(℃)">
            <MemoryInput options={opts('designTemperature')} placeholder="如 150" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="medium" label="介质">
            <MemoryInput options={opts('medium')} placeholder="空气" />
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
            <MemoryInput options={opts('productNo')} />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="manufactureDate" label="制造日期" options={commonValues['manufactureDate'] || []} />
        <DateFieldWithMemory form={form} name="putIntoUseDate" label="投用日期" options={commonValues['putIntoUseDate'] || []} />
        <Col span={12}>
          <Form.Item name="registerNo" label="使用登记证编号">
            <MemoryInput options={opts('registerNo')} />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="registerDate" label="登记日期" options={commonValues['registerDate'] || []} />
        <Col span={12}>
          <Form.Item name="installLocation" label="安装位置">
            <MemoryInput options={opts('installLocation')} placeholder="如 空压站" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="status" label="使用状态">
            <Select allowClear placeholder="请选择" options={statusOptions} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="responsiblePerson" label="责任人">
            <MemoryInput options={opts('responsiblePerson')} />
          </Form.Item>
        </Col>
        <DateFieldWithMemory form={form} name="lastInspectionDate" label="上次定期检验日期" options={recentInspectionDates} />
        <Col span={12}>
          <Form.Item label="定检周期(年)" tooltip="由特种设备类别统一配置自动继承，可在「特种设备管理 → 定检周期配置」维护">
            <Input value={inheritedCycle != null ? String(inheritedCycle) : '—'} disabled />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item label="下次定期检验日期" tooltip="只读，由系统按「上次定期检验日期 + 定检周期」自动计算">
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
                  {nextStatus.level === 'expired' ? `${nextStatus.label}，请立即安排定期检验` : nextStatus.label}
                </Tag>
              </div>
            )}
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

export default AirTankForm
