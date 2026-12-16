import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Select, Modal, message,
  Row, Col, Statistic, Popconfirm, Empty, Descriptions
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, ImportOutlined,
  SearchOutlined, WarningOutlined, ClockCircleOutlined, SafetyCertificateOutlined, EyeOutlined
} from '@ant-design/icons'
import { safetyValveApi } from '../../api/safetyValve'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import SafetyValveForm from './SafetyValveForm'
import { ActionIcon, ConfirmActionIcon } from './ActionIcon'
import ImportModal from './ImportModal'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import { useAuth } from '../../contexts/AuthContext'

export default function SafetyValveList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('safety_valve:create')
  const canUpdate = hasPermission('safety_valve:update')
  const canDelete = hasPermission('safety_valve:delete')
  const canImport = hasPermission('safety_valve:import')
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState(undefined)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailItem, setDetailItem] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchDeleting, setBatchDeleting] = useState(false)
  const [messageApi, contextHolder] = message.useMessage()
  const formRef = useRef()

  const statusOptions = getOptions('special_equipment.attachment_status') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const statusMap = useMemo(() => Object.fromEntries(statusOptions.map(o => [o.value, o.label])), [statusOptions])
  const resultMap = useMemo(() => Object.fromEntries(resultOptions.map(o => [o.value, o.label])), [resultOptions])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (keyword) params.keyword = keyword
      if (status) params.status = status
      const res = await safetyValveApi.list(params)
      setData(res.data || [])
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载失败')
    }
    setLoading(false)
  }, [keyword, status, messageApi])

  useEffect(() => { loadData() }, [loadData])

  const expiredCount = data.filter(v => getCalibrationStatus(v.nextCalibrationDate).level === 'expired').length
  const expiringCount = data.filter(v => getCalibrationStatus(v.nextCalibrationDate).level === 'expiring').length

  const openCreate = () => { setEditing(null); setModalOpen(true) }
  const openEdit = (v) => { setDetailOpen(false); setEditing(v); setModalOpen(true) }
  const openDetail = (v) => { setDetailItem(v); setDetailOpen(true) }
  const closeDetail = () => { setDetailOpen(false); setDetailItem(null) }

  const handleSubmit = async (values) => {
    try {
      setSubmitting(true)
      if (editing) {
        await safetyValveApi.update(editing.id, values)
        messageApi.success('更新成功')
      } else {
        await safetyValveApi.create(values)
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

  const handleDelete = async (v) => {
    try {
      await safetyValveApi.remove(v.id)
      messageApi.success('删除成功')
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const handleBatchDelete = async () => {
    if (!selectedRowKeys.length) return
    setBatchDeleting(true)
    const results = await Promise.allSettled(selectedRowKeys.map(id => safetyValveApi.remove(id)))
    const ok = results.filter(r => r.status === 'fulfilled').length
    const fail = results.length - ok
    setBatchDeleting(false)
    setSelectedRowKeys([])
    if (fail === 0) messageApi.success(`已删除 ${ok} 只安全阀`)
    else messageApi.warning(`已删除 ${ok} 只，失败 ${fail} 只`)
    loadData()
  }

  const statusColor = (s) => (s === '在用' ? 'green' : s === '备用' ? 'blue' : s === '停用' ? 'orange' : 'default')

  const importColumns = [
    { title: '行号', dataIndex: 'rowNum', width: 60 },
    { title: '出厂编号', dataIndex: 'factoryNo', width: 110 },
    { title: '规格型号', dataIndex: 'spec', width: 110, render: v => v || '-' },
    { title: '公称通径', dataIndex: 'nominalDiameter', width: 90, render: v => v || '-' },
    { title: '制造单位', dataIndex: 'manufacturer', width: 140, render: v => v || '-' },
    { title: '校验单位', dataIndex: 'calibrationUnit', width: 130, render: v => v || '-' },
    { title: '本次校验', dataIndex: 'calibrationDate', width: 100, render: v => v || '-' },
  ]

  const columns = [
    { title: '出厂编号', dataIndex: 'factoryNo', width: 100, render: (v) => <b>{v || '—'}</b> },
    { title: '规格型号', dataIndex: 'spec', width: 110, render: (v) => v || '—' },
    { title: '公称通径', dataIndex: 'nominalDiameter', width: 90, render: (v) => v || '—' },
    { title: '整定压力', dataIndex: 'setPressure', width: 90, render: (v) => v ? `${v} MPa` : '—' },
    { title: '校验单位', dataIndex: 'calibrationUnit', width: 130, render: (v) => v || '—' },
    { title: '本次校验', dataIndex: 'calibrationDate', width: 100, render: (v) => v || '—' },
    { title: '周期', dataIndex: 'calibrationCycleMonths', width: 60, render: (v) => v ? `${v}月` : '—' },
    {
      title: '下次校验', key: 'next', width: 140,
      render: (_, v) => {
        const s = getCalibrationStatus(v.nextCalibrationDate)
        return (
          <Space size={4}>
            <span>{v.nextCalibrationDate || '—'}</span>
            <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>
          </Space>
        )
      },
    },
    {
      title: '结论', dataIndex: 'calibrationResult', width: 70,
      render: (v) => v ? <Tag color={v === '合格' ? 'green' : (v === '报废' ? 'default' : 'orange')}>{resultMap[v] || v}</Tag> : '—',
    },
    {
      title: '状态', dataIndex: 'status', width: 70,
      render: (v) => v ? <Tag color={statusColor(v)}>{statusMap[v] || v}</Tag> : '—',
    },
    {
      title: '所属储气罐', dataIndex: 'tankName', width: 120,
      render: (v, r) => v ? v : <span style={{ color: '#bbb' }}>未绑定</span>,
    },
    {
      title: '操作', key: 'action', width: 128, fixed: 'right',
      render: (_, v) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <ActionIcon icon={<EyeOutlined />} label="查看详情" onClick={() => openDetail(v)} />
          {canUpdate && <ActionIcon icon={<EditOutlined />} label="修改台账" onClick={() => openEdit(v)} />}
          {canDelete && (
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除安全阀"
              title={`确定删除安全阀「${v.factoryNo || ''}」？`} onConfirm={() => handleDelete(v)} />
          )}
        </Space>
      ),
    },
  ]

  return (
    <div className="page-container">
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1"><Card size="small"><Statistic title="安全阀总数" value={data.length} prefix={<SafetyCertificateOutlined />} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title="已过期" value={expiredCount} valueStyle={{ color: expiredCount > 0 ? '#cf1322' : undefined }} prefix={expiredCount > 0 ? <WarningOutlined /> : undefined} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title={`即将到期(≤${WARN_DAYS}天)`} value={expiringCount} valueStyle={{ color: expiringCount > 0 ? '#d48806' : undefined }} prefix={expiringCount > 0 ? <ClockCircleOutlined /> : undefined} /></Card></Col>
      </Row>

      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col>
            <Input.Search
              placeholder="搜索编号 / 规格 / 制造单位 / 校验单位"
              allowClear
              style={{ width: 280 }}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={loadData}
            />
          </Col>
          <Col>
            <Select
              placeholder="使用状态"
              allowClear
              style={{ width: 130 }}
              value={status}
              onChange={setStatus}
              options={statusOptions}
            />
          </Col>
          <Col flex="auto" />
          <Col>
            <Space>
              <Button icon={<SearchOutlined />} onClick={loadData}>查询</Button>
              <Button icon={<ReloadOutlined />} onClick={() => { setKeyword(''); setStatus(undefined); }}>重置</Button>
              {canImport && <Button icon={<ImportOutlined />} onClick={() => setImportOpen(true)}>Excel 导入</Button>}
              {canDelete && (
                <Popconfirm
                  title={`确定删除选中的 ${selectedRowKeys.length} 只安全阀？`}
                  onConfirm={handleBatchDelete}
                  disabled={selectedRowKeys.length === 0}
                >
                  <Button danger icon={<DeleteOutlined />} disabled={selectedRowKeys.length === 0} loading={batchDeleting}
                    aria-label={`批量删除选中的 ${selectedRowKeys.length} 只安全阀`}>
                    批量删除{selectedRowKeys.length ? `（${selectedRowKeys.length}）` : ''}
                  </Button>
                </Popconfirm>
              )}
              {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增安全阀</Button>}
            </Space>
          </Col>
        </Row>
      </Card>

      <Card size="small" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={data}
          loading={loading}
          rowSelection={canDelete ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
          scroll={{ x: 1300 }}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          onRow={(r) => ({
            onClick: (e) => {
              if (e.target.closest('.ant-table-selection-column')) return
              openDetail(r)
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <Empty description="暂无安全阀，点击右上角「新增安全阀」开始录入" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

      <Modal
        title={editing ? '编辑安全阀' : '新增安全阀'}
        open={modalOpen}
        width={720}
        centered
        destroyOnHidden
        maskClosable={false}
        confirmLoading={submitting}
        onOk={() => formRef.current?.submit()}
        onCancel={() => setModalOpen(false)}
        okText={editing ? '保存修改' : '创建'}
        cancelText="取消"
      >
        <SafetyValveForm ref={formRef} valve={editing} onSubmit={handleSubmit} />
      </Modal>

      {/* 详情弹窗：点击台账条目或「详情」按钮打开，关闭后返回列表 */}
      <Modal
        title={<Space><EyeOutlined />安全阀详情{detailItem ? ` · ${detailItem.factoryNo}` : ''}</Space>}
        open={detailOpen}
        width={720}
        centered
        footer={<Button type="primary" onClick={closeDetail}>关闭</Button>}
        onCancel={closeDetail}
        destroyOnHidden
      >
        {detailItem && (
          <Descriptions bordered size="small" column={2} style={{ marginTop: 8 }}>
            <Descriptions.Item label="出厂编号"><b>{detailItem.factoryNo || '—'}</b></Descriptions.Item>
            <Descriptions.Item label="规格型号">{detailItem.spec || '—'}</Descriptions.Item>
            <Descriptions.Item label="公称通径 DN">{detailItem.nominalDiameter || '—'}</Descriptions.Item>
            <Descriptions.Item label="整定压力">{detailItem.setPressure ? `${detailItem.setPressure} MPa` : '—'}</Descriptions.Item>
            <Descriptions.Item label="制造单位">{detailItem.manufacturer || '—'}</Descriptions.Item>
            <Descriptions.Item label="校验/检定单位">{detailItem.calibrationUnit || '—'}</Descriptions.Item>
            <Descriptions.Item label="本次校验日期">{detailItem.calibrationDate || '—'}</Descriptions.Item>
            <Descriptions.Item label="校验周期">{detailItem.calibrationCycleMonths ? `${detailItem.calibrationCycleMonths} 月` : '—'}</Descriptions.Item>
            <Descriptions.Item label="下次校验日期">
              {detailItem.nextCalibrationDate ? (
                <Space size={4}>
                  <span>{detailItem.nextCalibrationDate}</span>
                  <Tag color={getCalibrationStatus(detailItem.nextCalibrationDate).color} style={{ marginRight: 0 }}>
                    {getCalibrationStatus(detailItem.nextCalibrationDate).label}
                  </Tag>
                </Space>
              ) : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="校验结论">{detailItem.calibrationResult ? (resultMap[detailItem.calibrationResult] || detailItem.calibrationResult) : '—'}</Descriptions.Item>
            <Descriptions.Item label="使用状态">{detailItem.status ? (statusMap[detailItem.status] || detailItem.status) : '—'}</Descriptions.Item>
            <Descriptions.Item label="所属储气罐">{detailItem.tankName || <span style={{ color: '#bbb' }}>未绑定</span>}</Descriptions.Item>
            <Descriptions.Item label="报告编号">{detailItem.reportNo || '—'}</Descriptions.Item>
            <Descriptions.Item label="证书附件URL">{detailItem.certificateUrl ? <a href={detailItem.certificateUrl} target="_blank" rel="noreferrer">查看附件</a> : '—'}</Descriptions.Item>
            <Descriptions.Item label="备注" span={2}>{detailItem.remark || '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入安全阀"
        api={safetyValveApi}
        templateName="安全阀导入模板.xlsx"
        columns={importColumns}
        onImported={loadData}
      />
      {contextHolder}
    </div>
  )
}
