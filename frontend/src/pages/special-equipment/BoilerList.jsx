import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Modal, message,
  Row, Col, Descriptions, Statistic, Popconfirm, Tabs, Empty, Select, Form, DatePicker, InputNumber, Tooltip
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined,
  WarningOutlined, ClockCircleOutlined, FireOutlined, FileAddOutlined, FileTextOutlined
} from '@ant-design/icons'
import { boilerApi } from '../../api/boiler'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import BoilerForm from './BoilerForm'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import dayjs from 'dayjs'

export default function BoilerList() {
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [boilerType, setBoilerType] = useState(undefined)
  const [status, setStatus] = useState(undefined)
  const [selectedId, setSelectedId] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingBoiler, setEditingBoiler] = useState(null)

  const [recordModalOpen, setRecordModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)

  const [messageApi, contextHolder] = message.useMessage()
  const boilerFormRef = useRef()
  const [recordForm] = Form.useForm()

  const typeOptions = getOptions('special_equipment.boiler_type') || []
  const statusOptions = getOptions('special_equipment.tank_status') || []
  const inspectionTypeOptions = getOptions('special_equipment.boiler_inspection_type') || []
  const conclusionOptions = getOptions('special_equipment.calibration_result') || []

  const statusMap = useMemo(() => Object.fromEntries(statusOptions.map(o => [o.value, o.label])), [statusOptions])
  const conclusionMap = useMemo(() => Object.fromEntries(conclusionOptions.map(o => [o.value, o.label])), [conclusionOptions])

  const typeColor = (t) => (t && t.includes('SP') ? 'purple' : 'blue')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (keyword) params.keyword = keyword
      if (boilerType) params.boilerType = boilerType
      if (status) params.status = status
      const res = await boilerApi.list(params)
      const list = res.data || []
      setData(list)
      if (!selectedId && list.length > 0) setSelectedId(list[0].id)
      else if (selectedId && !list.some(b => b.id === selectedId)) setSelectedId(list.length > 0 ? list[0].id : null)
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载失败')
    }
    setLoading(false)
  }, [keyword, boilerType, status, messageApi])

  useEffect(() => { loadData() }, [loadData])

  const expiredCount = data.filter(b => getCalibrationStatus(b.nextInspectionDate).level === 'expired').length
  const expiringCount = data.filter(b => getCalibrationStatus(b.nextInspectionDate).level === 'expiring').length

  const selectedBoiler = useMemo(() => data.find(b => b.id === selectedId) || null, [data, selectedId])

  // ---- 锅炉 CRUD ----
  const openCreate = () => { setEditingBoiler(null); setModalOpen(true) }
  const openEdit = (b) => { setEditingBoiler(b); setModalOpen(true) }

  const handleSubmit = async (values) => {
    try {
      setSubmitting(true)
      if (editingBoiler) {
        await boilerApi.update(editingBoiler.id, values)
        messageApi.success('更新成功')
      } else {
        await boilerApi.create(values)
        messageApi.success('创建成功')
      }
      setModalOpen(false)
      loadData()
    } catch (e) {
      messageApi.error(`保存失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (b) => {
    try {
      await boilerApi.remove(b.id)
      messageApi.success('删除成功')
      if (selectedId === b.id) setSelectedId(null)
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  // ---- 定期检验记录 ----
  const openAddRecord = () => {
    setEditingRecord(null)
    recordForm.resetFields()
    recordForm.setFieldsValue({ inspectionType: '外部检验', conclusion: '合格', inspectionCycleMonths: 12 })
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
        await boilerApi.updateRecord(editingRecord.id, payload)
        messageApi.success('检验记录更新成功')
      } else {
        await boilerApi.addRecord(selectedBoiler.id, payload)
        messageApi.success('检验记录新增成功')
      }
      setRecordModalOpen(false)
      loadData()
    } catch (e) {
      if (e?.errorFields) return
      messageApi.error(`保存失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteRecord = async (r) => {
    try {
      await boilerApi.removeRecord(r.id)
      messageApi.success('检验记录删除成功')
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  // ---- 左列表列 ----
  const boilerColumns = [
    { title: '设备编号', dataIndex: 'deviceNo', width: 100, render: (v) => <b>{v || '—'}</b> },
    { title: '设备代码', dataIndex: 'deviceCode', width: 130, render: (v) => v || '—' },
    { title: '名称', dataIndex: 'name', width: 130, render: (v) => v || '—' },
    { title: '锅炉类型', dataIndex: 'boilerType', width: 150, render: (v) => v ? <Tag color={typeColor(v)}>{v}</Tag> : '—' },
    {
      title: '下次检验', key: 'next', width: 130,
      render: (_, b) => {
        const s = getCalibrationStatus(b.nextInspectionDate)
        return (
          <Space size={4}>
            <span style={{ color: s.level === 'expired' ? '#cf1322' : s.level === 'expiring' ? '#d48806' : undefined, fontWeight: s.level === 'expired' ? 600 : undefined }}>{b.nextInspectionDate || '—'}</span>
            {s.level !== 'none' && <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>}
          </Space>
        )
      },
    },
  ]

  const recordColumns = [
    { title: '检验日期', dataIndex: 'inspectionDate', width: 100, render: (v) => v || '—' },
    { title: '检验类型', dataIndex: 'inspectionType', width: 90, render: (v) => v || '—' },
    {
      title: '结论', dataIndex: 'conclusion', width: 80,
      render: (v) => v ? <Tag color={v === '合格' ? 'green' : (v === '报废' ? 'default' : 'orange')}>{conclusionMap[v] || v}</Tag> : '—',
    },
    { title: '检验机构', dataIndex: 'agency', width: 130, render: (v) => v || '—' },
    { title: '报告编号', dataIndex: 'reportNo', width: 130, render: (v) => v || '—' },
    { title: '报告附件', dataIndex: 'reportUrl', width: 90, render: (v) => v ? <a href={v} target="_blank" rel="noreferrer"><FileTextOutlined /> 查看</a> : '—' },
    { title: '下次检验', dataIndex: 'nextInspectionDate', width: 100, render: (v) => v || '—' },
    { title: '周期', dataIndex: 'inspectionCycleMonths', width: 60, render: (v) => v ? `${v}月` : '—' },
    {
      title: '操作', key: 'action', width: 90, fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          <Tooltip title="编辑"><Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEditRecord(r)} /></Tooltip>
          <Popconfirm title="确定删除该检验记录？" onConfirm={() => handleDeleteRecord(r)}>
            <Button type="text" danger size="small" icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const records = selectedBoiler?.inspectionRecords || []

  const renderBoilerInfo = () => (
    <Descriptions bordered size="small" column={2}>
      <Descriptions.Item label="设备编号">{selectedBoiler.deviceNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="设备代码">{selectedBoiler.deviceCode || '—'}</Descriptions.Item>
      <Descriptions.Item label="设备名称">{selectedBoiler.name || '—'}</Descriptions.Item>
      <Descriptions.Item label="锅炉类型">{selectedBoiler.boilerType || '—'}</Descriptions.Item>
      <Descriptions.Item label="产品编号">{selectedBoiler.productNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="规格型号">{selectedBoiler.model || '—'}</Descriptions.Item>
      <Descriptions.Item label="制造单位">{selectedBoiler.manufacturer || '—'}</Descriptions.Item>
      <Descriptions.Item label="制造日期">{selectedBoiler.manufactureDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="额定蒸发量">{selectedBoiler.ratedEvaporation ? `${selectedBoiler.ratedEvaporation} t/h` : '—'}</Descriptions.Item>
      <Descriptions.Item label="额定蒸汽压力">{selectedBoiler.ratedPressure ? `${selectedBoiler.ratedPressure} MPa` : '—'}</Descriptions.Item>
      <Descriptions.Item label="额定蒸汽温度">{selectedBoiler.ratedTemperature ? `${selectedBoiler.ratedTemperature} ℃` : '—'}</Descriptions.Item>
      <Descriptions.Item label="使用登记证编号">{selectedBoiler.registerNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="登记日期">{selectedBoiler.registerDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="安装位置">{selectedBoiler.installLocation || '—'}</Descriptions.Item>
      <Descriptions.Item label="使用状态">{selectedBoiler.status ? (statusMap[selectedBoiler.status] || selectedBoiler.status) : '—'}</Descriptions.Item>
      <Descriptions.Item label="责任人">{selectedBoiler.responsiblePerson || '—'}</Descriptions.Item>
      <Descriptions.Item label="上次定期检验">
        <span style={{ color: getCalibrationStatus(selectedBoiler.lastInspectionDate).level === 'expired' ? '#cf1322' : undefined }}>
          {selectedBoiler.lastInspectionDate || '—'}
        </span>
      </Descriptions.Item>
      <Descriptions.Item label="下次定期检验">
        {selectedBoiler.nextInspectionDate ? (
          <Space size={4}>
            <span>{selectedBoiler.nextInspectionDate}</span>
            <Tag color={getCalibrationStatus(selectedBoiler.nextInspectionDate).color} style={{ marginRight: 0 }}>
              {getCalibrationStatus(selectedBoiler.nextInspectionDate).label}
            </Tag>
          </Space>
        ) : '—'}
      </Descriptions.Item>
      <Descriptions.Item label="备注" span={2}>{selectedBoiler.remark || '—'}</Descriptions.Item>
    </Descriptions>
  )

  return (
    <div className="page-container">
      {/* 统计条 */}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1">
          <Card size="small"><Statistic title="锅炉总数" value={data.length} prefix={<FireOutlined />} /></Card>
        </Col>
        <Col flex="1">
          <Card size="small">
            <Statistic title="已过期" value={expiredCount} valueStyle={{ color: expiredCount > 0 ? '#cf1322' : undefined }}
              prefix={expiredCount > 0 ? <WarningOutlined /> : undefined} />
          </Card>
        </Col>
        <Col flex="1">
          <Card size="small">
            <Statistic title={`即将到期(≤${WARN_DAYS}天)`} value={expiringCount}
              valueStyle={{ color: expiringCount > 0 ? '#d48806' : undefined }}
              prefix={expiringCount > 0 ? <ClockCircleOutlined /> : undefined} />
          </Card>
        </Col>
      </Row>

      {/* 工具栏 */}
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col flex="auto">
            <Input.Search
              placeholder="搜索设备编号 / 名称 / 规格 / 位置"
              allowClear
              style={{ width: 280 }}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={loadData}
            />
          </Col>
          <Col>
            <Select
              placeholder="锅炉类型"
              allowClear
              style={{ width: 190 }}
              value={boilerType}
              onChange={setBoilerType}
              options={typeOptions}
            />
          </Col>
          <Col>
            <Select
              placeholder="使用状态"
              allowClear
              style={{ width: 120 }}
              value={status}
              onChange={setStatus}
              options={statusOptions}
            />
          </Col>
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增锅炉</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Row gutter={12}>
        {/* 左：锅炉台账列表 */}
        <Col xs={24} lg={10}>
          <Card size="small" title="锅炉台账" styles={{ body: { padding: 0 } }}>
            <Table
              rowKey="id"
              size="small"
              columns={boilerColumns}
              dataSource={data}
              loading={loading}
              pagination={false}
              scroll={{ x: 700, y: 440 }}
              onRow={(r) => ({
                onClick: () => setSelectedId(r.id),
                style: { cursor: 'pointer', background: r.id === selectedId ? '#e6f4ff' : undefined },
              })}
              locale={{ emptyText: <Empty description="暂无锅炉，点击右上角「新增锅炉」开始录入" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>

        {/* 右：详情 + 定期检验记录 */}
        <Col xs={24} lg={14}>
          {selectedBoiler ? (
            <Card
              size="small"
              title={<Space><FireOutlined />{selectedBoiler.name}（{selectedBoiler.deviceNo}）</Space>}
              extra={
                <Space>
                  <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(selectedBoiler)}>编辑台账</Button>
                  <Popconfirm
                    title={`确定删除「${selectedBoiler.name}」？其检验记录将一并删除`}
                    onConfirm={() => handleDelete(selectedBoiler)}>
                    <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                  </Popconfirm>
                </Space>
              }
            >
              <Tabs
                defaultActiveKey="info"
                items={[
                  {
                    key: 'info',
                    label: '基本信息',
                    children: renderBoilerInfo(),
                  },
                  {
                    key: 'records',
                    label: `定期检验记录（${records.length}）`,
                    children: (
                      <div>
                        <div style={{ marginBottom: 12, textAlign: 'right' }}>
                          <Button size="small" type="primary" icon={<FileAddOutlined />} onClick={openAddRecord}>新增检验记录</Button>
                        </div>
                        <Table
                          rowKey="id"
                          size="small"
                          columns={recordColumns}
                          dataSource={records}
                          pagination={false}
                          scroll={{ x: 880 }}
                          locale={{ emptyText: '暂无定期检验记录，点击「新增检验记录」录入' }}
                        />
                      </div>
                    ),
                  },
                ]}
              />
            </Card>
          ) : (
            <Card size="small">
              <Empty description="请在左侧选择锅炉查看详情" />
            </Card>
          )}
        </Col>
      </Row>

      {/* 锅炉台账弹窗 */}
      <Modal
        title={editingBoiler ? '编辑锅炉台账' : '新增锅炉'}
        open={modalOpen}
        width={720}
        centered
        destroyOnHidden
        maskClosable={false}
        confirmLoading={submitting}
        onOk={() => boilerFormRef.current?.submit()}
        onCancel={() => setModalOpen(false)}
        okText={editingBoiler ? '保存修改' : '创建'}
        cancelText="取消"
      >
        <BoilerForm ref={boilerFormRef} boiler={editingBoiler} onSubmit={handleSubmit} />
      </Modal>

      {/* 检验记录弹窗 */}
      <Modal
        title={editingRecord ? '编辑检验记录' : '新增检验记录'}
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
              <Form.Item name="inspectionType" label="检验类型" rules={[{ required: true, message: '请选择检验类型' }]}>
                <Select placeholder="请选择" options={inspectionTypeOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="conclusion" label="检验结论">
                <Select allowClear placeholder="请选择" options={conclusionOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="inspectionCycleMonths" label="下次检验周期(月)">
                <InputNumber min={1} max={120} style={{ width: '100%' }} placeholder="如 12" />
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
