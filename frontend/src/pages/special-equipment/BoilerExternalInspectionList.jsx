import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Table, Button, Space, Card, Tag, Input, Modal, message,
  Row, Col, Statistic, Popconfirm, Empty, Select, Form, DatePicker, InputNumber, Descriptions, Tabs
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined,
  WarningOutlined, ClockCircleOutlined, FileAddOutlined, FileTextOutlined, FireOutlined, EyeOutlined
} from '@ant-design/icons'
import { boilerApi } from '../../api/boiler'
import { boilerExternalInspectionApi } from '../../api/boilerExternalInspection'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import BoilerForm from './BoilerForm'
import { ActionIcon, ConfirmActionIcon } from './ActionIcon'
import dayjs from 'dayjs'

/**
 * 锅炉外部检验模块（独立业务模块）。
 * 运行状态下的年度检验，每年1次；与内检、外管道定检完全隔离。
 */
export default function BoilerExternalInspectionList() {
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
  const [submitting, setSubmitting] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchDeleting, setBatchDeleting] = useState(false)
  const [boilerModalOpen, setBoilerModalOpen] = useState(false)
  const [editingBoiler, setEditingBoiler] = useState(null)
  const [boilerSubmitting, setBoilerSubmitting] = useState(false)
  const boilerFormRef = useRef()

  const [recordModalOpen, setRecordModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [messageApi, contextHolder] = message.useMessage()
  const [recordForm] = Form.useForm()

  const statusOptions = getOptions('special_equipment.tank_status') || []
  const conclusionOptions = getOptions('special_equipment.calibration_result') || []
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
      const res = await boilerExternalInspectionApi.list(selectedId)
      setRecords(res.data || [])
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载外检记录失败')
    }
    setRecordLoading(false)
  }, [selectedId, messageApi])

  useEffect(() => { loadRecords() }, [loadRecords])

  const selectedBoiler = useMemo(() => boilers.find(b => b.id === selectedId) || null, [boilers, selectedId])

  const openDetail = (b) => { setSelectedId(b.id); setDetailOpen(true) }
  const closeDetail = () => { setDetailOpen(false) }

  // 本页首页列表为锅炉台账，操作作用于锅炉档案；检验记录仍在详情弹窗内管理
  const openCreateBoiler = () => { setEditingBoiler(null); setBoilerModalOpen(true) }
  const openEditBoiler = (b) => { setEditingBoiler(b); setBoilerModalOpen(true) }

  const handleSubmitBoiler = async (values) => {
    try {
      setBoilerSubmitting(true)
      if (editingBoiler) {
        await boilerApi.update(editingBoiler.id, values)
        messageApi.success('锅炉档案更新成功')
      } else {
        await boilerApi.create(values)
        messageApi.success('锅炉档案新增成功')
      }
      setBoilerModalOpen(false)
      loadBoilers()
    } catch (e) {
      messageApi.error(`保存失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setBoilerSubmitting(false)
    }
  }

  const handleDeleteBoiler = async (b) => {
    try {
      await boilerApi.remove(b.id)
      messageApi.success('锅炉已删除')
      if (selectedId === b.id) setSelectedId(null)
      loadBoilers()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const handleBatchDelete = async () => {
    if (!selectedRowKeys.length) return
    setBatchDeleting(true)
    const results = await Promise.allSettled(selectedRowKeys.map(id => boilerApi.remove(id)))
    const ok = results.filter(r => r.status === 'fulfilled').length
    const fail = results.length - ok
    setBatchDeleting(false)
    setSelectedRowKeys([])
    if (selectedRowKeys.includes(selectedId)) setSelectedId(null)
    if (fail === 0) messageApi.success(`已删除 ${ok} 台锅炉`)
    else messageApi.warning(`已删除 ${ok} 台，失败 ${fail} 台`)
    loadBoilers()
  }

  // 从锅炉台账带 ?boilerId= 跳转进来时，自动打开该锅炉的详情
  const autoOpenedRef = useRef(false)
  useEffect(() => {
    if (presetBoilerId && !autoOpenedRef.current && boilers.some(b => b.id === Number(presetBoilerId))) {
      autoOpenedRef.current = true
      setSelectedId(Number(presetBoilerId))
      setDetailOpen(true)
    }
  }, [presetBoilerId, boilers])

  const expiredCount = boilers.filter(b => getCalibrationStatus(b.nextExternalInspectionDate).level === 'expired').length
  const expiringCount = boilers.filter(b => getCalibrationStatus(b.nextExternalInspectionDate).level === 'expiring').length

  const openAddRecord = () => {
    setEditingRecord(null)
    recordForm.resetFields()
    recordForm.setFieldsValue({ conclusion: '合格', inspectionCycleMonths: 12 })
    setRecordModalOpen(true)
  }
  const openEditRecord = (r) => {
    setEditingRecord(r)
    recordForm.setFieldsValue({
      ...r,
      inspectionDate: r.inspectionDate ? dayjs(r.inspectionDate) : null,
    })
    setRecordModalOpen(true)
  }

  const handleSubmitRecord = async () => {
    try {
      const values = await recordForm.validateFields()
      const payload = {
        ...values,
        inspectionDate: values.inspectionDate ? values.inspectionDate.format('YYYY-MM-DD') : null,
      }
      setSubmitting(true)
      if (editingRecord) {
        await boilerExternalInspectionApi.update(editingRecord.id, payload)
        messageApi.success('外检记录更新成功')
      } else {
        await boilerExternalInspectionApi.add(selectedBoiler.id, payload)
        messageApi.success('外检记录新增成功')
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
      await boilerExternalInspectionApi.remove(r.id)
      messageApi.success('外检记录删除成功')
      loadRecords()
      loadBoilers()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const boilerColumns = [
    { title: '设备编号', dataIndex: 'deviceNo', width: 110, render: (v) => <b>{v || '—'}</b> },
    { title: '使用登记证编号', dataIndex: 'registerNo', width: 150, render: (v) => v || '—' },
    { title: '名称', dataIndex: 'name', width: 130, render: (v) => v || '—' },
    {
      title: '下次外检', key: 'nextExt', width: 140,
      render: (_, b) => {
        const s = getCalibrationStatus(b.nextExternalInspectionDate)
        return (
          <Space size={4}>
            <span style={{ color: s.level === 'expired' ? '#cf1322' : s.level === 'expiring' ? '#d48806' : undefined }}>{b.nextExternalInspectionDate || '—'}</span>
            {s.level !== 'none' && <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>}
          </Space>
        )
      },
    },
    {
      title: '操作', key: 'action', width: 128, fixed: 'right',
      render: (_, b) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <ActionIcon icon={<EyeOutlined />} label="查看详情" onClick={() => openDetail(b)} />
          <ActionIcon icon={<EditOutlined />} label="修改锅炉档案" onClick={() => openEditBoiler(b)} />
          <ConfirmActionIcon icon={<DeleteOutlined />} label="删除锅炉"
            title={`确定删除「${b.name || b.deviceNo}」？其外检/内检记录将一并删除`}
            onConfirm={() => handleDeleteBoiler(b)} />
        </Space>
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
      <Descriptions.Item label="上次外检">{selectedBoiler.lastExternalInspectionDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="下次外检">
        {selectedBoiler.nextExternalInspectionDate ? (
          <Space size={4}>
            <span>{selectedBoiler.nextExternalInspectionDate}</span>
            <Tag color={getCalibrationStatus(selectedBoiler.nextExternalInspectionDate).color} style={{ marginRight: 0 }}>
              {getCalibrationStatus(selectedBoiler.nextExternalInspectionDate).label}
            </Tag>
          </Space>
        ) : '—'}
      </Descriptions.Item>
      <Descriptions.Item label="备注" span={2}>{selectedBoiler.remark || '—'}</Descriptions.Item>
    </Descriptions>
  )

  const recordColumns = [
    { title: '检验日期', dataIndex: 'inspectionDate', width: 110, render: (v) => v || '—' },
    {
      title: '结论', dataIndex: 'conclusion', width: 80,
      render: (v) => v ? <Tag color={v === '合格' ? 'green' : (v === '报废' ? 'default' : 'orange')}>{conclusionMap[v] || v}</Tag> : '—',
    },
    { title: '检验机构', dataIndex: 'agency', width: 150, render: (v) => v || '—' },
    { title: '报告编号', dataIndex: 'reportNo', width: 130, render: (v) => v || '—' },
    { title: '报告附件', dataIndex: 'reportUrl', width: 90, render: (v) => v ? <a href={v} target="_blank" rel="noreferrer"><FileTextOutlined /> 查看</a> : '—' },
    { title: '周期', dataIndex: 'inspectionCycleMonths', width: 60, render: (v) => v ? `${v}月` : '—' },
    { title: '下次外检', dataIndex: 'nextInspectionDate', width: 110, render: (v) => v || '—' },
    {
      title: '操作', key: 'action', width: 72, fixed: 'right',
      render: (_, r) => (
        <Space size={2}>
          <ActionIcon icon={<EditOutlined />} label="修改外检记录" onClick={() => openEditRecord(r)} />
          <ConfirmActionIcon icon={<DeleteOutlined />} label="删除外检记录"
            title="确定删除该外检记录？" onConfirm={() => handleDeleteRecord(r)} />
        </Space>
      ),
    },
  ]

  return (
    <div className="page-container">
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1"><Card size="small"><Statistic title="锅炉总数" value={boilers.length} prefix={<FireOutlined />} /></Card></Col>
        <Col flex="1">
          <Card size="small"><Statistic title="外检已过期" value={expiredCount} valueStyle={{ color: expiredCount > 0 ? '#cf1322' : undefined }}
            prefix={expiredCount > 0 ? <WarningOutlined /> : undefined} /></Card>
        </Col>
        <Col flex="1">
          <Card size="small"><Statistic title={`外检即将到期(≤${WARN_DAYS}天)`} value={expiringCount}
            valueStyle={{ color: expiringCount > 0 ? '#d48806' : undefined }}
            prefix={expiringCount > 0 ? <ClockCircleOutlined /> : undefined} /></Card>
        </Col>
      </Row>

      {/* 全宽锅炉台账列表 */}
      <Card size="small" title="锅炉台账 · 外部检验" styles={{ body: { padding: 0 } }}>
        <div style={{ padding: 12, display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <Input.Search placeholder="搜索设备编号 / 名称" allowClear style={{ width: 280 }}
            value={keyword} onChange={(e) => setKeyword(e.target.value)} onSearch={() => {}} />
          <Space>
            <Popconfirm
              title={`确定删除选中的 ${selectedRowKeys.length} 台锅炉？其外检/内检记录将一并删除`}
              onConfirm={handleBatchDelete}
              disabled={selectedRowKeys.length === 0}
            >
              <Button danger icon={<DeleteOutlined />} disabled={selectedRowKeys.length === 0} loading={batchDeleting}
                aria-label={`批量删除选中的 ${selectedRowKeys.length} 台锅炉`}>
                批量删除{selectedRowKeys.length ? `（${selectedRowKeys.length}）` : ''}
              </Button>
            </Popconfirm>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateBoiler}>新增锅炉</Button>
          </Space>
        </div>
        <Table
          rowKey="id" size="small" columns={boilerColumns} dataSource={boilers}
          loading={loading} pagination={{ pageSize: 20, showSizeChanger: false }} scroll={{ x: 1050 }}
          rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys }}
          onRow={(r) => ({
            onClick: (e) => {
              if (e.target.closest('.ant-table-selection-column')) return
              openDetail(r)
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <Empty description="暂无锅炉，点击右上角「新增锅炉」录入" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

      {/* 详情弹窗：点击锅炉条目或「详情」按钮打开，检验记录与基本信息分 Tab */}
      <Modal
        title={<Space><FireOutlined />外部检验 · {selectedBoiler ? `${selectedBoiler.name}（${selectedBoiler.deviceNo}）` : ''}</Space>}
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
              label: `外检记录（${records.length}）`,
              children: (
                <div>
                  <div style={{ marginBottom: 12, textAlign: 'right' }}>
                    <Button size="small" type="primary" icon={<FileAddOutlined />} onClick={openAddRecord}>新增外检记录</Button>
                  </div>
                  <Table
                    rowKey="id" size="small" columns={recordColumns} dataSource={records}
                    loading={recordLoading} pagination={false} scroll={{ x: 820 }}
                    locale={{ emptyText: '暂无外检记录，点击「新增外检记录」录入' }}
                  />
                </div>
              ),
            },
            { key: 'info', label: '锅炉基本信息', children: renderBoilerInfo() },
          ]} />
        )}
      </Modal>

      <Modal
        title={editingRecord ? '编辑外检记录' : '新增外检记录'}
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
              <Form.Item name="inspectionCycleMonths" label="检验周期(月)" tooltip="法规默认12个月（每年1次）">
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
            <Col span={12}>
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

      {/* 锅炉档案新增/修改弹窗：本页操作列作用于锅炉档案 */}
      <Modal
        title={editingBoiler ? '修改锅炉档案' : '新增锅炉'}
        open={boilerModalOpen}
        width={720}
        centered
        destroyOnHidden
        maskClosable={false}
        confirmLoading={boilerSubmitting}
        onOk={() => boilerFormRef.current?.submit()}
        onCancel={() => setBoilerModalOpen(false)}
        okText={editingBoiler ? '保存修改' : '创建'}
        cancelText="取消"
      >
        <BoilerForm ref={boilerFormRef} boiler={editingBoiler} onSubmit={handleSubmitBoiler} />
      </Modal>

      {contextHolder}
    </div>
  )
}
