import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Table, Button, Space, Card, Tag, Input, Modal, message,
  Row, Col, Statistic, Popconfirm, Empty, Select, Form, DatePicker, InputNumber, Tooltip, Descriptions, Tabs
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  WarningOutlined, ClockCircleOutlined, FileAddOutlined, FileTextOutlined, FireOutlined, EyeOutlined
} from '@ant-design/icons'
import { boilerApi } from '../../api/boiler'
import { boilerInternalInspectionApi } from '../../api/boilerInternalInspection'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import dayjs from 'dayjs'

/**
 * 锅炉内部检验模块（独立业务模块）。
 * 停炉状态下的内部检验，一般每2年1次；水压试验作为检验性质并入本模块。
 * 与外检、外管道定检完全隔离。
 */
export default function BoilerInternalInspectionList() {
  const { getOptions } = useFieldOptions()
  const [searchParams] = useSearchParams()
  const presetBoilerId = searchParams.get('boilerId')
  const [loading, setLoading] = useState(false)
  const [boilers, setBoilers] = useState([])
  const [keyword, setKeyword] = useState('')
  const [selectedId, setSelectedId] = useState(presetBoilerId ? Number(presetBoilerId) : null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [records, setRecords] = useState([])
  const [recordLoading, setRecordLoading] = useState(false)
  const [natureFilter, setNatureFilter] = useState(undefined)
  const [submitting, setSubmitting] = useState(false)

  const [recordModalOpen, setRecordModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [messageApi, contextHolder] = message.useMessage()
  const [recordForm] = Form.useForm()

  const conclusionOptions = getOptions('special_equipment.calibration_result') || []
  const natureOptions = getOptions('special_equipment.boiler_internal_nature') || []
  const conclusionMap = useMemo(() => Object.fromEntries(conclusionOptions.map(o => [o.value, o.label])), [conclusionOptions])

  const loadBoilers = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (keyword) params.keyword = keyword
      const res = await boilerApi.list(params)
      const list = res.data || []
      setBoilers(list)
      if (!selectedId && list.length > 0) setSelectedId(list[0].id)
      else if (selectedId && !list.some(b => b.id === selectedId)) setSelectedId(list.length > 0 ? list[0].id : null)
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载锅炉失败')
    }
    setLoading(false)
  }, [keyword, selectedId, messageApi])

  useEffect(() => { loadBoilers() }, [keyword])

  const loadRecords = useCallback(async () => {
    if (!selectedId) { setRecords([]); return }
    setRecordLoading(true)
    try {
      const res = await boilerInternalInspectionApi.list(selectedId)
      setRecords(res.data || [])
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载内检记录失败')
    }
    setRecordLoading(false)
  }, [selectedId, messageApi])

  useEffect(() => { loadRecords() }, [loadRecords])

  const selectedBoiler = useMemo(() => boilers.find(b => b.id === selectedId) || null, [boilers, selectedId])
  const filteredRecords = useMemo(
    () => natureFilter ? records.filter(r => r.inspectionNature === natureFilter) : records,
    [records, natureFilter]
  )

  const openDetail = (b) => { setSelectedId(b.id); setDetailOpen(true) }
  const closeDetail = () => { setDetailOpen(false) }

  // 从锅炉台账带 ?boilerId= 跳转进来时，自动打开该锅炉的详情
  const autoOpenedRef = useRef(false)
  useEffect(() => {
    if (presetBoilerId && !autoOpenedRef.current && boilers.some(b => b.id === Number(presetBoilerId))) {
      autoOpenedRef.current = true
      setSelectedId(Number(presetBoilerId))
      setDetailOpen(true)
    }
  }, [presetBoilerId, boilers])

  const expiredCount = boilers.filter(b => getCalibrationStatus(b.nextInternalInspectionDate).level === 'expired').length
  const expiringCount = boilers.filter(b => getCalibrationStatus(b.nextInternalInspectionDate).level === 'expiring').length

  const openAddRecord = () => {
    setEditingRecord(null)
    recordForm.resetFields()
    recordForm.setFieldsValue({ inspectionNature: '内部检验', conclusion: '合格', inspectionCycleMonths: 24 })
    setRecordModalOpen(true)
  }
  const openEditRecord = (r) => {
    setEditingRecord(r)
    recordForm.setFieldsValue({
      ...r,
      inspectionDate: r.inspectionDate ? dayjs(r.inspectionDate) : null,
      outageStart: r.outageStart ? dayjs(r.outageStart) : null,
      outageEnd: r.outageEnd ? dayjs(r.outageEnd) : null,
    })
    setRecordModalOpen(true)
  }

  const handleSubmitRecord = async () => {
    try {
      const values = await recordForm.validateFields()
      const payload = {
        ...values,
        inspectionDate: values.inspectionDate ? values.inspectionDate.format('YYYY-MM-DD') : null,
        outageStart: values.outageStart ? values.outageStart.format('YYYY-MM-DD') : null,
        outageEnd: values.outageEnd ? values.outageEnd.format('YYYY-MM-DD') : null,
      }
      setSubmitting(true)
      if (editingRecord) {
        await boilerInternalInspectionApi.update(editingRecord.id, payload)
        messageApi.success('内检记录更新成功')
      } else {
        await boilerInternalInspectionApi.add(selectedBoiler.id, payload)
        messageApi.success('内检记录新增成功')
      }
      setRecordModalOpen(false)
      loadRecords()
      loadBoilers()
    } catch (e) {
      if (e?.errorFields) return
      messageApi.error(`保存失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteRecord = async (r) => {
    try {
      await boilerInternalInspectionApi.remove(r.id)
      messageApi.success('内检记录删除成功')
      loadRecords()
      loadBoilers()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const boilerColumns = [
    { title: '设备编号', dataIndex: 'deviceNo', width: 110, render: (v) => <b>{v || '—'}</b> },
    { title: '名称', dataIndex: 'name', width: 130, render: (v) => v || '—' },
    {
      title: '下次内检', key: 'nextInt', width: 140,
      render: (_, b) => {
        const s = getCalibrationStatus(b.nextInternalInspectionDate)
        return (
          <Space size={4}>
            <span style={{ color: s.level === 'expired' ? '#cf1322' : s.level === 'expiring' ? '#d48806' : undefined }}>{b.nextInternalInspectionDate || '—'}</span>
            {s.level !== 'none' && <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>}
          </Space>
        )
      },
    },
    {
      title: '操作', key: 'action', width: 80, fixed: 'right',
      render: (_, b) => (
        <Button type="link" size="small" icon={<EyeOutlined />} onClick={(e) => { e.stopPropagation(); openDetail(b) }}>详情</Button>
      ),
    },
  ]

  const renderBoilerInfo = () => selectedBoiler && (
    <Descriptions bordered size="small" column={2}>
      <Descriptions.Item label="设备编号">{selectedBoiler.deviceNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="设备代码">{selectedBoiler.deviceCode || '—'}</Descriptions.Item>
      <Descriptions.Item label="设备名称">{selectedBoiler.name || '—'}</Descriptions.Item>
      <Descriptions.Item label="锅炉类型">{selectedBoiler.boilerType || '—'}</Descriptions.Item>
      <Descriptions.Item label="规格型号">{selectedBoiler.model || '—'}</Descriptions.Item>
      <Descriptions.Item label="制造单位">{selectedBoiler.manufacturer || '—'}</Descriptions.Item>
      <Descriptions.Item label="额定蒸发量">{selectedBoiler.ratedEvaporation ? `${selectedBoiler.ratedEvaporation} t/h` : '—'}</Descriptions.Item>
      <Descriptions.Item label="额定蒸汽压力">{selectedBoiler.ratedPressure ? `${selectedBoiler.ratedPressure} MPa` : '—'}</Descriptions.Item>
      <Descriptions.Item label="使用登记证">{selectedBoiler.registerNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="安装位置">{selectedBoiler.installLocation || '—'}</Descriptions.Item>
      <Descriptions.Item label="使用状态">{selectedBoiler.status || '—'}</Descriptions.Item>
      <Descriptions.Item label="责任人">{selectedBoiler.responsiblePerson || '—'}</Descriptions.Item>
      <Descriptions.Item label="上次内检">{selectedBoiler.lastInternalInspectionDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="下次内检">
        {selectedBoiler.nextInternalInspectionDate ? (
          <Space size={4}>
            <span>{selectedBoiler.nextInternalInspectionDate}</span>
            <Tag color={getCalibrationStatus(selectedBoiler.nextInternalInspectionDate).color} style={{ marginRight: 0 }}>
              {getCalibrationStatus(selectedBoiler.nextInternalInspectionDate).label}
            </Tag>
          </Space>
        ) : '—'}
      </Descriptions.Item>
      <Descriptions.Item label="备注" span={2}>{selectedBoiler.remark || '—'}</Descriptions.Item>
    </Descriptions>
  )

  const recordColumns = [
    { title: '检验日期', dataIndex: 'inspectionDate', width: 105, render: (v) => v || '—' },
    {
      title: '检验性质', dataIndex: 'inspectionNature', width: 90,
      render: (v) => v ? <Tag color={v === '水压试验' ? 'blue' : 'geekblue'}>{v || '内部检验'}</Tag> : <Tag color="geekblue">内部检验</Tag>,
    },
    {
      title: '结论', dataIndex: 'conclusion', width: 75,
      render: (v) => v ? <Tag color={v === '合格' ? 'green' : (v === '报废' ? 'default' : 'orange')}>{conclusionMap[v] || v}</Tag> : '—',
    },
    { title: '检验机构', dataIndex: 'agency', width: 130, render: (v) => v || '—' },
    { title: '报告编号', dataIndex: 'reportNo', width: 115, render: (v) => v || '—' },
    { title: '报告附件', dataIndex: 'reportUrl', width: 80, render: (v) => v ? <a href={v} target="_blank" rel="noreferrer"><FileTextOutlined /> 查看</a> : '—' },
    { title: '下次内检', dataIndex: 'nextInspectionDate', width: 105, render: (v) => v || '—' },
    {
      title: '操作', key: 'action', width: 90, fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          <Tooltip title="编辑"><Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEditRecord(r)} /></Tooltip>
          <Popconfirm title="确定删除该内检记录？" onConfirm={() => handleDeleteRecord(r)}>
            <Button type="text" danger size="small" icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="page-container">
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1"><Card size="small"><Statistic title="锅炉总数" value={boilers.length} prefix={<FireOutlined />} /></Card></Col>
        <Col flex="1">
          <Card size="small"><Statistic title="内检已过期" value={expiredCount} valueStyle={{ color: expiredCount > 0 ? '#cf1322' : undefined }}
            prefix={expiredCount > 0 ? <WarningOutlined /> : undefined} /></Card>
        </Col>
        <Col flex="1">
          <Card size="small"><Statistic title={`内检即将到期(≤${WARN_DAYS}天)`} value={expiringCount}
            valueStyle={{ color: expiringCount > 0 ? '#d48806' : undefined }}
            prefix={expiringCount > 0 ? <ClockCircleOutlined /> : undefined} /></Card>
        </Col>
      </Row>

      {/* 全宽锅炉台账列表 */}
      <Card size="small" title="锅炉台账 · 内部检验" styles={{ body: { padding: 0 } }}>
        <div style={{ padding: 12 }}>
          <Input.Search placeholder="搜索设备编号 / 名称" allowClear style={{ width: 280 }}
            value={keyword} onChange={(e) => setKeyword(e.target.value)} onSearch={() => {}} />
        </div>
        <Table
          rowKey="id" size="small" columns={boilerColumns} dataSource={boilers}
          loading={loading} pagination={{ pageSize: 20, showSizeChanger: false }} scroll={{ x: 800 }}
          onRow={(r) => ({ onClick: () => openDetail(r), style: { cursor: 'pointer' } })}
          locale={{ emptyText: <Empty description="暂无锅炉，请先在锅炉台账录入" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

      {/* 详情弹窗：点击锅炉条目或「详情」按钮打开，检验记录与基本信息分 Tab */}
      <Modal
        title={<Space><FireOutlined />内部检验 · {selectedBoiler ? `${selectedBoiler.name}（${selectedBoiler.deviceNo}）` : ''}</Space>}
        open={detailOpen}
        width={960}
        centered
        onCancel={closeDetail}
        destroyOnHidden
        footer={<Button type="primary" onClick={closeDetail}>关闭</Button>}
      >
        {selectedBoiler && (
          <Tabs defaultActiveKey="records" items={[
            {
              key: 'records',
              label: `内检记录（${records.length}）`,
              children: (
                <div>
                  <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between' }}>
                    <Select placeholder="检验性质" allowClear style={{ width: 140 }} value={natureFilter}
                      onChange={setNatureFilter} options={natureOptions} />
                    <Button size="small" type="primary" icon={<FileAddOutlined />} onClick={openAddRecord}>新增内检记录</Button>
                  </div>
                  <Table
                    rowKey="id" size="small" columns={recordColumns} dataSource={filteredRecords}
                    loading={recordLoading} pagination={false} scroll={{ x: 820 }}
                    locale={{ emptyText: '暂无内检记录，点击「新增内检记录」录入' }}
                  />
                </div>
              ),
            },
            { key: 'info', label: '锅炉基本信息', children: renderBoilerInfo() },
          ]} />
        )}
      </Modal>

      <Modal
        title={editingRecord ? '编辑内检记录' : '新增内检记录'}
        open={recordModalOpen}
        width={640}
        centered
        forceRender
        maskClosable={false}
        confirmLoading={submitting}
        onOk={handleSubmitRecord}
        onCancel={() => setRecordModalOpen(false)}
        okText="保存"
        cancelText="取消"
      >
        <Form form={recordForm} layout="vertical" style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="inspectionDate" label="检验日期" rules={[{ required: true, message: '请选择检验日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="inspectionNature" label="检验性质" tooltip="水压试验为特殊/替代检验">
                <Select placeholder="请选择" options={natureOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="outageStart" label="停炉开始日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="outageEnd" label="停炉结束日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="inspectionCycleMonths" label="检验周期(月)" tooltip="内部检验默认24个月；水压试验默认36个月">
                <InputNumber min={1} max={120} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="conclusion" label="检验结论">
                <Select allowClear placeholder="请选择" options={conclusionOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="agency" label="检验机构">
                <Input placeholder="如 某特种设备检验院" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reportNo" label="检验报告编号">
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="reportUrl" label="检验报告附件URL">
                <Input placeholder="http:// 或 /uploads/..." />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="defect" label="缺陷与整改情况">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="备注">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {contextHolder}
    </div>
  )
}
