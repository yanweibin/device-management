import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Select, Modal, message,
  Row, Col, Statistic, Popconfirm, Empty, Descriptions, Alert, Divider
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, ImportOutlined,
  SearchOutlined, WarningOutlined, ClockCircleOutlined, FireOutlined, EyeOutlined
} from '@ant-design/icons'
import { boilerApi } from '../../api/boiler'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import BoilerForm from './BoilerForm'
import BoilerInspectionForm from './BoilerInspectionForm'
import { ActionIcon, ConfirmActionIcon } from './ActionIcon'
import ImportModal from './ImportModal'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import { useAuth } from '../../contexts/AuthContext'

export default function BoilerList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('boiler:create')
  const canUpdate = hasPermission('boiler:update')
  const canDelete = hasPermission('boiler:delete')
  const canImport = hasPermission('boiler:import')
  const canInspection = hasPermission('boiler:inspection')
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState(undefined)
  const [boilerType, setBoilerType] = useState(undefined)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailItem, setDetailItem] = useState(null)
  const [inspectionModalOpen, setInspectionModalOpen] = useState(false)
  const [editingInspection, setEditingInspection] = useState(null)
  const [inspectionSubmitting, setInspectionSubmitting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchDeleting, setBatchDeleting] = useState(false)
  const [messageApi, contextHolder] = message.useMessage()
  const formRef = useRef()
  const inspectionFormRef = useRef()

  const statusOptions = getOptions('special_equipment.tank_status') || []
  const typeOptions = getOptions('special_equipment.boiler_type') || []
  const inspectionTypeOptions = getOptions('special_equipment.boiler_inspection_type') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const statusMap = useMemo(() => Object.fromEntries(statusOptions.map(o => [o.value, o.label])), [statusOptions])
  const typeMap = useMemo(() => Object.fromEntries(typeOptions.map(o => [o.value, o.label])), [typeOptions])
  const inspectionTypeMap = useMemo(() => Object.fromEntries(inspectionTypeOptions.map(o => [o.value, o.label])), [inspectionTypeOptions])
  const resultMap = useMemo(() => Object.fromEntries(resultOptions.map(o => [o.value, o.label])), [resultOptions])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (keyword) params.keyword = keyword
      if (status) params.status = status
      const res = await boilerApi.list(params)
      setData(res.data || [])
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载失败')
    }
    setLoading(false)
  }, [keyword, status, messageApi])

  useEffect(() => { loadData() }, [loadData])

  const expiredExternal = data.filter(v => getCalibrationStatus(v.nextExternalInspectionDate).level === 'expired').length
  const expiredInternal = data.filter(v => getCalibrationStatus(v.nextInternalInspectionDate).level === 'expired').length
  const expiringCount = data.filter(v => [v.nextExternalInspectionDate, v.nextInternalInspectionDate]
    .some(d => getCalibrationStatus(d).level === 'expiring')).length
  const filteredData = useMemo(
    () => boilerType ? data.filter(v => v.boilerType === boilerType) : data,
    [data, boilerType]
  )

  const openCreate = () => { setEditing(null); setModalOpen(true) }
  const openEdit = (v) => { setEditing(v); setModalOpen(true) }
  const openDetail = async (v) => {
    try {
      const res = await boilerApi.detail(v.id)
      setDetailItem(res.data || v)
      setDetailOpen(true)
    } catch {
      setDetailItem(v)
      setDetailOpen(true)
    }
  }
  const closeDetail = () => { setDetailOpen(false); setDetailItem(null) }

  const refreshDetail = async () => {
    if (!detailItem) return
    try {
      const res = await boilerApi.detail(detailItem.id)
      setDetailItem(res.data || detailItem)
    } catch { /* 保留当前详情 */ }
  }

  const handleSubmit = async (values) => {
    try {
      setSubmitting(true)
      if (editing) {
        await boilerApi.update(editing.id, values)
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

  const handleDelete = async (v) => {
    try {
      await boilerApi.remove(v.id)
      messageApi.success('删除成功')
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const handleBatchDelete = async () => {
    if (!selectedRowKeys.length) return
    setBatchDeleting(true)
    const results = await Promise.allSettled(selectedRowKeys.map(id => boilerApi.remove(id)))
    const ok = results.filter(r => r.status === 'fulfilled').length
    setBatchDeleting(false)
    setSelectedRowKeys([])
    if (results.length - ok === 0) messageApi.success(`已删除 ${ok} 台锅炉`)
    else messageApi.warning(`已删除 ${ok} 台，失败 ${results.length - ok} 台`)
    loadData()
  }

  const openInspectionCreate = () => { setEditingInspection(null); setInspectionModalOpen(true) }
  const openInspectionEdit = (r) => { setEditingInspection(r); setInspectionModalOpen(true) }

  const handleInspectionSubmit = async (values) => {
    if (!detailItem) return
    try {
      setInspectionSubmitting(true)
      if (editingInspection) {
        await boilerApi.updateInspection(editingInspection.id, values)
        messageApi.success('检验记录已更新')
      } else {
        await boilerApi.createInspection(detailItem.id, values)
        messageApi.success('检验记录已新增')
      }
      setInspectionModalOpen(false)
      await refreshDetail()
      loadData()
    } catch (e) {
      messageApi.error(`保存失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setInspectionSubmitting(false)
    }
  }

  const handleInspectionDelete = async (r) => {
    try {
      await boilerApi.removeInspection(r.id)
      messageApi.success('检验记录已删除')
      await refreshDetail()
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const statusColor = (s) => (s === '在用' ? 'green' : s === '停用' ? 'orange' : 'default')
  const inspectionTypeColor = (t) => (t === '外部检验' ? 'blue' : t === '水压试验' ? 'purple' : 'cyan')

  const nextDateRender = (date) => {
    if (!date) return '—'
    const s = getCalibrationStatus(date)
    return (
      <Space size={4}>
        <span>{date}</span>
        <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>
      </Space>
    )
  }

  const importColumns = [
    { title: '行号', dataIndex: 'rowNum', width: 60 },
    { title: '设备代码', dataIndex: 'deviceCode', width: 165 },
    { title: '设备名称', dataIndex: 'name', width: 180 },
    { title: '检测项目', dataIndex: 'inspectionType', width: 100, render: v => v || '-' },
    { title: '设备品种', dataIndex: 'boilerType', width: 115, render: v => v || '-' },
    { title: '产品编号', dataIndex: 'productNo', width: 100, render: v => v || '-' },
    { title: '周期(月)', dataIndex: 'inspectionCycleMonths', width: 80, render: v => v ?? '-' },
    { title: '上次检验', dataIndex: 'inspectionDate', width: 105, render: v => v || '-' },
  ]

  const columns = [
    { title: '设备代码', dataIndex: 'deviceCode', width: 170, render: (v) => <b>{v || '—'}</b> },
    { title: '设备名称', dataIndex: 'name', width: 180, render: (v) => v || '—' },
    { title: '设备品种', dataIndex: 'boilerType', width: 135, render: (v) => v ? (typeMap[v] || v) : '—' },
    { title: '登记证编号', dataIndex: 'registerNo', width: 145, render: (v) => v || '—' },
    { title: '产品编号', dataIndex: 'productNo', width: 95, render: (v) => v || '—' },
    { title: '型号规格', dataIndex: 'model', width: 180, render: (v) => v || '—' },
    { title: '上次外检', dataIndex: 'lastExternalInspectionDate', width: 100, render: (v) => v || '—' },
    { title: '下次外检', dataIndex: 'nextExternalInspectionDate', width: 155, render: nextDateRender },
    { title: '上次内检', dataIndex: 'lastInternalInspectionDate', width: 100, render: (v) => v || '—' },
    { title: '下次内检', dataIndex: 'nextInternalInspectionDate', width: 155, render: nextDateRender },
    {
      title: '状态', dataIndex: 'status', width: 70,
      render: (v) => v ? <Tag color={statusColor(v)}>{statusMap[v] || v}</Tag> : '—',
    },
    {
      title: '操作', key: 'action', width: 128, fixed: 'right',
      render: (_, v) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <ActionIcon icon={<EyeOutlined />} label="查看详情与检验记录" onClick={() => openDetail(v)} />
          {canUpdate && <ActionIcon icon={<EditOutlined />} label="修改台账" onClick={() => openEdit(v)} />}
          {canDelete && (
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除锅炉"
              title={`确定删除锅炉「${v.name || ''}」？其检验记录也会一并删除。`} onConfirm={() => handleDelete(v)} />
          )}
        </Space>
      ),
    },
  ]

  const inspectionColumns = [
    {
      title: '检验类型', dataIndex: 'inspectionType', width: 100,
      render: (v) => v ? <Tag color={inspectionTypeColor(v)}>{inspectionTypeMap[v] || v}</Tag> : '—',
    },
    { title: '检验日期', dataIndex: 'inspectionDate', width: 105 },
    { title: '周期', dataIndex: 'inspectionCycleMonths', width: 65, render: (v) => v ? `${v}月` : '—' },
    { title: '下次检验', dataIndex: 'nextInspectionDate', width: 155, render: nextDateRender },
    {
      title: '结论', dataIndex: 'conclusion', width: 75,
      render: (v) => v ? <Tag color={v === '合格' ? 'green' : v === '报废' ? 'default' : 'orange'}>{resultMap[v] || v}</Tag> : '—',
    },
    { title: '检验机构', dataIndex: 'agency', width: 130, render: (v) => v || '—' },
    { title: '报告编号', dataIndex: 'reportNo', width: 110, render: (v) => v || '—' },
    {
      title: '操作', key: 'action', width: 100, fixed: 'right',
      render: (_, r) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          {canInspection && <ActionIcon icon={<EditOutlined />} label="修改检验记录" onClick={() => openInspectionEdit(r)} />}
          {canInspection && (
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除检验记录"
              title={`确定删除 ${r.inspectionType || ''} 记录（${r.inspectionDate || ''}）？`}
              onConfirm={() => handleInspectionDelete(r)} />
          )}
        </Space>
      ),
    },
  ]

  return (
    <div className="page-container">
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1"><Card size="small"><Statistic title="锅炉总数" value={data.length} prefix={<FireOutlined />} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title="外检已过期" value={expiredExternal} valueStyle={{ color: expiredExternal > 0 ? '#cf1322' : undefined }} prefix={expiredExternal > 0 ? <WarningOutlined /> : undefined} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title="内检已过期" value={expiredInternal} valueStyle={{ color: expiredInternal > 0 ? '#cf1322' : undefined }} prefix={expiredInternal > 0 ? <WarningOutlined /> : undefined} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title={`即将到期(≤${WARN_DAYS}天)`} value={expiringCount} valueStyle={{ color: expiringCount > 0 ? '#d48806' : undefined }} prefix={expiringCount > 0 ? <ClockCircleOutlined /> : undefined} /></Card></Col>
      </Row>

      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col>
            <Input.Search
              placeholder="搜索设备代码 / 名称 / 登记证 / 产品编号"
              allowClear
              style={{ width: 290 }}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={loadData}
            />
          </Col>
          <Col>
            <Select placeholder="设备品种" allowClear style={{ width: 140 }} value={boilerType} onChange={setBoilerType} options={typeOptions} />
          </Col>
          <Col>
            <Select placeholder="使用状态" allowClear style={{ width: 120 }} value={status} onChange={setStatus} options={statusOptions} />
          </Col>
          <Col flex="auto" />
          <Col>
            <Space>
              <Button icon={<SearchOutlined />} onClick={loadData}>查询</Button>
              <Button icon={<ReloadOutlined />} onClick={() => { setKeyword(''); setStatus(undefined); setBoilerType(undefined) }}>重置</Button>
              {canImport && <Button icon={<ImportOutlined />} onClick={() => setImportOpen(true)}>Excel 导入</Button>}
              {canDelete && (
                <Popconfirm
                  title={`确定删除选中的 ${selectedRowKeys.length} 台锅炉？`}
                  onConfirm={handleBatchDelete}
                  disabled={selectedRowKeys.length === 0}
                >
                  <Button danger icon={<DeleteOutlined />} disabled={selectedRowKeys.length === 0} loading={batchDeleting}
                    aria-label={`批量删除选中的 ${selectedRowKeys.length} 台锅炉`}>
                    批量删除{selectedRowKeys.length ? `（${selectedRowKeys.length}）` : ''}
                  </Button>
                </Popconfirm>
              )}
              {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增锅炉</Button>}
            </Space>
          </Col>
        </Row>
      </Card>

      <Card size="small" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={filteredData}
          loading={loading}
          rowSelection={canDelete ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
          scroll={{ x: 1750 }}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          onRow={(r) => ({
            onClick: (e) => {
              if (e.target.closest('.ant-table-selection-column')) return
              openDetail(r)
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <Empty description="暂无锅炉台账，点击「Excel 导入」导入现有台账或新增锅炉" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

      <Modal
        title={editing ? '编辑锅炉' : '新增锅炉'}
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
        <BoilerForm ref={formRef} boiler={editing} onSubmit={handleSubmit} />
      </Modal>

      {/* 详情：设备信息 + 检验记录子表 */}
      <Modal
        title={<Space><EyeOutlined />锅炉详情{detailItem ? ` · ${detailItem.name}` : ''}</Space>}
        open={detailOpen}
        width={1000}
        centered
        destroyOnHidden
        onCancel={closeDetail}
        footer={[
          <Button key="close" onClick={closeDetail}>关闭</Button>,
          ...(canInspection ? [<Button key="add" type="primary" icon={<PlusOutlined />} onClick={openInspectionCreate}>新增检验记录</Button>] : []),
        ]}
      >
        {detailItem && (
          <>
            <Alert
              type="info"
              showIcon
              style={{ marginTop: 8, marginBottom: 12 }}
              message="报检提示"
              description="广西区院《锅炉定期检验申报表》按内部检验/外部检验分别申报，需填登记证号、型号、产品编号、注册代码、上次检验有效期至及预约时间。玉林分院报检：0775-2835995（玉林市玉博大道 1520 号）。"
            />
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="设备代码"><b>{detailItem.deviceCode || '—'}</b></Descriptions.Item>
              <Descriptions.Item label="设备名称">{detailItem.name || '—'}</Descriptions.Item>
              <Descriptions.Item label="设备编号">{detailItem.deviceNo || '—'}</Descriptions.Item>
              <Descriptions.Item label="设备品种">{detailItem.boilerType ? (typeMap[detailItem.boilerType] || detailItem.boilerType) : '—'}</Descriptions.Item>
              <Descriptions.Item label="产品编号">{detailItem.productNo || '—'}</Descriptions.Item>
              <Descriptions.Item label="型号规格">{detailItem.model || '—'}</Descriptions.Item>
              <Descriptions.Item label="制造单位">{detailItem.manufacturer || '—'}</Descriptions.Item>
              <Descriptions.Item label="使用登记证编号">{detailItem.registerNo || '—'}</Descriptions.Item>
              <Descriptions.Item label="制造日期">{detailItem.manufactureDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="投产日期">{detailItem.putIntoUseDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="额定蒸发量">{detailItem.ratedEvaporation ? `${detailItem.ratedEvaporation} t/h` : '—'}</Descriptions.Item>
              <Descriptions.Item label="额定压力">{detailItem.ratedPressure ? `${detailItem.ratedPressure} MPa` : '—'}</Descriptions.Item>
              <Descriptions.Item label="安装/使用位置">{detailItem.installLocation || '—'}</Descriptions.Item>
              <Descriptions.Item label="责任人">{detailItem.responsiblePerson || '—'}</Descriptions.Item>
              <Descriptions.Item label="状态">{detailItem.status ? (statusMap[detailItem.status] || detailItem.status) : '—'}</Descriptions.Item>
              <Descriptions.Item label="备注" span={2}>{detailItem.remark || '—'}</Descriptions.Item>
            </Descriptions>
            <Divider orientation="left" style={{ margin: '16px 0 8px' }}>检验记录（{(detailItem.inspections || []).length} 条）</Divider>
            <Table
              rowKey="id"
              size="small"
              columns={inspectionColumns}
              dataSource={detailItem.inspections || []}
              pagination={false}
              scroll={{ x: 900 }}
              locale={{ emptyText: <Empty description="暂无检验记录，点击右下角「新增检验记录」" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </>
        )}
      </Modal>

      <Modal
        title={editingInspection ? '编辑检验记录' : '新增检验记录'}
        open={inspectionModalOpen}
        width={720}
        centered
        destroyOnHidden
        maskClosable={false}
        confirmLoading={inspectionSubmitting}
        onOk={() => inspectionFormRef.current?.submit()}
        onCancel={() => setInspectionModalOpen(false)}
        okText={editingInspection ? '保存修改' : '创建'}
        cancelText="取消"
      >
        <BoilerInspectionForm ref={inspectionFormRef} record={editingInspection} onSubmit={handleInspectionSubmit} />
      </Modal>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入锅炉台账"
        api={boilerApi}
        templateName="锅炉导入模板.xlsx"
        columns={importColumns}
        onImported={loadData}
      />
      {contextHolder}
    </div>
  )
}
