import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Select, Modal, message,
  Row, Col, Statistic, Popconfirm, Empty, Descriptions, Alert
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, ImportOutlined,
  SearchOutlined, WarningOutlined, ClockCircleOutlined, CarOutlined, EyeOutlined
} from '@ant-design/icons'
import { forkliftApi } from '../../api/forklift'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import ForkliftForm from './ForkliftForm'
import { ActionIcon, ConfirmActionIcon } from './ActionIcon'
import ImportModal from './ImportModal'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import { useAuth } from '../../contexts/AuthContext'

export default function ForkliftList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('forklift:create')
  const canUpdate = hasPermission('forklift:update')
  const canDelete = hasPermission('forklift:delete')
  const canImport = hasPermission('forklift:import')
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState(undefined)
  const [deviceType, setDeviceType] = useState(undefined)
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

  const statusOptions = getOptions('special_equipment.tank_status') || []
  const typeOptions = getOptions('special_equipment.forklift_type') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const statusMap = useMemo(() => Object.fromEntries(statusOptions.map(o => [o.value, o.label])), [statusOptions])
  const typeMap = useMemo(() => Object.fromEntries(typeOptions.map(o => [o.value, o.label])), [typeOptions])
  const resultMap = useMemo(() => Object.fromEntries(resultOptions.map(o => [o.value, o.label])), [resultOptions])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (keyword) params.keyword = keyword
      if (status) params.status = status
      const res = await forkliftApi.list(params)
      setData(res.data || [])
    } catch (e) {
      messageApi.error(e?.response?.data?.message || e?.message || '加载失败')
    }
    setLoading(false)
  }, [keyword, status, messageApi])

  useEffect(() => { loadData() }, [loadData])

  // 统计条由前端基于列表实时计算：与 getCalibrationStatus 共用 30 天阈值
  const expiredCount = data.filter(v => getCalibrationStatus(v.nextInspectionDate).level === 'expired').length
  const expiringCount = data.filter(v => getCalibrationStatus(v.nextInspectionDate).level === 'expiring').length
  const unregisteredCount = data.filter(v => !v.registerNo).length
  const filteredData = useMemo(
    () => deviceType ? data.filter(v => v.deviceType === deviceType) : data,
    [data, deviceType]
  )

  const openCreate = () => { setEditing(null); setModalOpen(true) }
  const openEdit = (v) => { setDetailOpen(false); setEditing(v); setModalOpen(true) }
  const openDetail = (v) => { setDetailItem(v); setDetailOpen(true) }
  const closeDetail = () => { setDetailOpen(false); setDetailItem(null) }

  const handleSubmit = async (values) => {
    try {
      setSubmitting(true)
      if (editing) {
        await forkliftApi.update(editing.id, values)
        messageApi.success('更新成功')
      } else {
        await forkliftApi.create(values)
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
      await forkliftApi.remove(v.id)
      messageApi.success('删除成功')
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const handleBatchDelete = async () => {
    if (!selectedRowKeys.length) return
    setBatchDeleting(true)
    const results = await Promise.allSettled(selectedRowKeys.map(id => forkliftApi.remove(id)))
    const ok = results.filter(r => r.status === 'fulfilled').length
    const fail = results.length - ok
    setBatchDeleting(false)
    setSelectedRowKeys([])
    if (fail === 0) messageApi.success(`已删除 ${ok} 台叉车`)
    else messageApi.warning(`已删除 ${ok} 台，失败 ${fail} 台`)
    loadData()
  }

  const statusColor = (s) => (s === '在用' ? 'green' : s === '停用' ? 'orange' : 'default')

  const importColumns = [
    { title: '行号', dataIndex: 'rowNum', width: 60 },
    { title: '设备代码', dataIndex: 'deviceCode', width: 165 },
    { title: '设备名称', dataIndex: 'name', width: 150 },
    { title: '设备品种', dataIndex: 'deviceType', width: 120, render: v => v || '-' },
    { title: '制造单位', dataIndex: 'manufacturer', width: 140, render: v => v || '-' },
    { title: '产品编号', dataIndex: 'productNo', width: 100, render: v => v || '-' },
    { title: '登记证编号', dataIndex: 'registerNo', width: 135, render: v => v || '-' },
    { title: '车牌号', dataIndex: 'plateNo', width: 115, render: v => v || '-' },
  ]

  const columns = [
    { title: '设备代码', dataIndex: 'deviceCode', width: 165, render: (v) => <b>{v || '—'}</b> },
    { title: '设备名称', dataIndex: 'name', width: 150, render: (v) => v || '—' },
    {
      title: '设备品种', dataIndex: 'deviceType', width: 125,
      render: (v) => v ? (typeMap[v] || v) : '—',
    },
    { title: '型号规格', dataIndex: 'model', width: 105, render: (v) => v || '—' },
    {
      title: '使用登记证编号', dataIndex: 'registerNo', width: 145,
      render: (v) => v ? v : <Tag color="red">待登记</Tag>,
    },
    { title: '车牌号', dataIndex: 'plateNo', width: 125, render: (v) => v || <span style={{ color: '#bbb' }}>待登记</span> },
    { title: '上次检验', dataIndex: 'lastInspectionDate', width: 100, render: (v) => v || '—' },
    {
      title: '下次检验', key: 'next', width: 155,
      render: (_, v) => {
        const s = getCalibrationStatus(v.nextInspectionDate)
        return (
          <Space size={4}>
            <span>{v.nextInspectionDate || '—'}</span>
            <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>
          </Space>
        )
      },
    },
    {
      title: '状态', dataIndex: 'status', width: 70,
      render: (v) => v ? <Tag color={statusColor(v)}>{statusMap[v] || v}</Tag> : '—',
    },
    {
      title: '操作', key: 'action', width: 128, fixed: 'right',
      render: (_, v) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <ActionIcon icon={<EyeOutlined />} label="查看详情" onClick={() => openDetail(v)} />
          {canUpdate && <ActionIcon icon={<EditOutlined />} label="修改台账" onClick={() => openEdit(v)} />}
          {canDelete && (
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除叉车"
              title={`确定删除叉车「${v.name || ''}」？`} onConfirm={() => handleDelete(v)} />
          )}
        </Space>
      ),
    },
  ]

  return (
    <div className="page-container">
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1"><Card size="small"><Statistic title="叉车总数" value={data.length} prefix={<CarOutlined />} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title="检验已过期" value={expiredCount} valueStyle={{ color: expiredCount > 0 ? '#cf1322' : undefined }} prefix={expiredCount > 0 ? <WarningOutlined /> : undefined} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title={`即将到期(≤${WARN_DAYS}天)`} value={expiringCount} valueStyle={{ color: expiringCount > 0 ? '#d48806' : undefined }} prefix={expiringCount > 0 ? <ClockCircleOutlined /> : undefined} /></Card></Col>
        <Col flex="1"><Card size="small"><Statistic title="待办使用登记" value={unregisteredCount} valueStyle={{ color: unregisteredCount > 0 ? '#d48806' : undefined }} /></Card></Col>
      </Row>

      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col>
            <Input.Search
              placeholder="搜索设备代码 / 名称 / 产品编号 / 登记证 / 车牌号"
              allowClear
              style={{ width: 300 }}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={loadData}
            />
          </Col>
          <Col>
            <Select
              placeholder="设备品种"
              allowClear
              style={{ width: 150 }}
              value={deviceType}
              onChange={setDeviceType}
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
          <Col flex="auto" />
          <Col>
            <Space>
              <Button icon={<SearchOutlined />} onClick={loadData}>查询</Button>
              <Button icon={<ReloadOutlined />} onClick={() => { setKeyword(''); setStatus(undefined); setDeviceType(undefined) }}>重置</Button>
              {canImport && <Button icon={<ImportOutlined />} onClick={() => setImportOpen(true)}>Excel 导入</Button>}
              {canDelete && (
                <Popconfirm
                  title={`确定删除选中的 ${selectedRowKeys.length} 台叉车？`}
                  onConfirm={handleBatchDelete}
                  disabled={selectedRowKeys.length === 0}
                >
                  <Button danger icon={<DeleteOutlined />} disabled={selectedRowKeys.length === 0} loading={batchDeleting}
                    aria-label={`批量删除选中的 ${selectedRowKeys.length} 台叉车`}>
                    批量删除{selectedRowKeys.length ? `（${selectedRowKeys.length}）` : ''}
                  </Button>
                </Popconfirm>
              )}
              {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增叉车</Button>}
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
          scroll={{ x: 1450 }}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          onRow={(r) => ({
            onClick: (e) => {
              if (e.target.closest('.ant-table-selection-column')) return
              openDetail(r)
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <Empty description="暂无叉车台账，点击「Excel 导入」导入现有台账或新增叉车" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

      <Modal
        title={editing ? '编辑叉车' : '新增叉车'}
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
        <ForkliftForm ref={formRef} forklift={editing} onSubmit={handleSubmit} />
      </Modal>

      {/* 详情弹窗：点击台账条目或「详情」按钮打开 */}
      <Modal
        title={<Space><EyeOutlined />叉车详情{detailItem ? ` · ${detailItem.name}` : ''}</Space>}
        open={detailOpen}
        width={720}
        centered
        footer={<Button type="primary" onClick={closeDetail}>关闭</Button>}
        onCancel={closeDetail}
        destroyOnHidden
      >
        {detailItem && (
          <>
            <Alert
              type="info"
              showIcon
              style={{ marginTop: 8, marginBottom: 12 }}
              message="报检提示"
              description="在用叉车定期检验每 2 年 1 次，应在有效期届满前 1 个月向检验机构申报；定检需提交检验申报表和自行检查报告。广西区特检院玉林分院报检：0775-2835995（玉林市玉博大道 1520 号）。"
            />
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="设备代码"><b>{detailItem.deviceCode || '—'}</b></Descriptions.Item>
              <Descriptions.Item label="设备名称">{detailItem.name || '—'}</Descriptions.Item>
              <Descriptions.Item label="设备品种">{detailItem.deviceType ? (typeMap[detailItem.deviceType] || detailItem.deviceType) : '—'}</Descriptions.Item>
              <Descriptions.Item label="制造单位">{detailItem.manufacturer || '—'}</Descriptions.Item>
              <Descriptions.Item label="产品编号">{detailItem.productNo || '—'}</Descriptions.Item>
              <Descriptions.Item label="产品型号规格">{detailItem.model || '—'}</Descriptions.Item>
              <Descriptions.Item label="使用登记证编号">{detailItem.registerNo || <Tag color="red">待登记</Tag>}</Descriptions.Item>
              <Descriptions.Item label="车牌号">{detailItem.plateNo || <Tag color="red">待登记</Tag>}</Descriptions.Item>
              <Descriptions.Item label="制造日期">{detailItem.manufactureDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="投用日期">{detailItem.putIntoUseDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="使用登记日期">{detailItem.registerDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="额定起重量">{detailItem.ratedLoad != null ? `${detailItem.ratedLoad} t` : '—'}</Descriptions.Item>
              <Descriptions.Item label="上次检验日期">{detailItem.lastInspectionDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="下次检验日期">
                {detailItem.nextInspectionDate ? (
                  <Space size={4}>
                    <span>{detailItem.nextInspectionDate}</span>
                    <Tag color={getCalibrationStatus(detailItem.nextInspectionDate).color} style={{ marginRight: 0 }}>
                      {getCalibrationStatus(detailItem.nextInspectionDate).label}
                    </Tag>
                  </Space>
                ) : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="检验结论">{detailItem.inspectionResult ? (resultMap[detailItem.inspectionResult] || detailItem.inspectionResult) : '—'}</Descriptions.Item>
              <Descriptions.Item label="检验报告编号">{detailItem.reportNo || '—'}</Descriptions.Item>
              <Descriptions.Item label="使用状态">{detailItem.status ? (statusMap[detailItem.status] || detailItem.status) : '—'}</Descriptions.Item>
              <Descriptions.Item label="使用地点">{detailItem.location || '—'}</Descriptions.Item>
              <Descriptions.Item label="责任人/安全管理人员">{detailItem.responsiblePerson || '—'}</Descriptions.Item>
              <Descriptions.Item label="定检周期">{detailItem.inspectionCycleYears ? `${detailItem.inspectionCycleYears} 年` : '—'}</Descriptions.Item>
              <Descriptions.Item label="备注" span={2}>{detailItem.remark || '—'}</Descriptions.Item>
            </Descriptions>
          </>
        )}
      </Modal>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入叉车台账"
        api={forkliftApi}
        templateName="叉车导入模板.xlsx"
        columns={importColumns}
        onImported={loadData}
      />
      {contextHolder}
    </div>
  )
}
