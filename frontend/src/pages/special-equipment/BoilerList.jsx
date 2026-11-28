import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Card, Tag, Input, Modal, message,
  Row, Col, Descriptions, Statistic, Popconfirm, Empty, Select
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined,
  WarningOutlined, ClockCircleOutlined, FireOutlined, SafetyCertificateOutlined, ToolOutlined, EyeOutlined
} from '@ant-design/icons'
import { boilerApi } from '../../api/boiler'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import BoilerForm from './BoilerForm'
import { ActionIcon, ConfirmActionIcon } from './ActionIcon'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'

export default function BoilerList() {
  const navigate = useNavigate()
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [boilerType, setBoilerType] = useState(undefined)
  const [status, setStatus] = useState(undefined)
  const [selectedId, setSelectedId] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchDeleting, setBatchDeleting] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingBoiler, setEditingBoiler] = useState(null)

  const [messageApi, contextHolder] = message.useMessage()
  const boilerFormRef = useRef()

  const typeOptions = getOptions('special_equipment.boiler_type') || []
  const statusOptions = getOptions('special_equipment.tank_status') || []

  const statusMap = useMemo(() => Object.fromEntries(statusOptions.map(o => [o.value, o.label])), [statusOptions])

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

  const extExpired = data.filter(b => getCalibrationStatus(b.nextExternalInspectionDate).level === 'expired').length
  const extExpiring = data.filter(b => getCalibrationStatus(b.nextExternalInspectionDate).level === 'expiring').length
  const intExpired = data.filter(b => getCalibrationStatus(b.nextInternalInspectionDate).level === 'expired').length
  const intExpiring = data.filter(b => getCalibrationStatus(b.nextInternalInspectionDate).level === 'expiring').length

  const selectedBoiler = useMemo(() => data.find(b => b.id === selectedId) || null, [data, selectedId])

  // ---- 锅炉 CRUD ----
  const openCreate = () => { setEditingBoiler(null); setModalOpen(true) }
  const openEdit = (b) => { setDetailOpen(false); setEditingBoiler(b); setModalOpen(true) }
  const openDetail = (b) => { setSelectedId(b.id); setDetailOpen(true) }
  const closeDetail = () => { setDetailOpen(false) }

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
    loadData()
  }

  // ---- 左列表列 ----
  const boilerColumns = [
    { title: '设备编号', dataIndex: 'deviceNo', width: 100, render: (v) => <b>{v || '—'}</b> },
    { title: '使用登记证编号', dataIndex: 'registerNo', width: 150, render: (v) => v || '—' },
    { title: '设备代码', dataIndex: 'deviceCode', width: 130, render: (v) => v || '—' },
    { title: '名称', dataIndex: 'name', width: 130, render: (v) => v || '—' },
    { title: '锅炉类型', dataIndex: 'boilerType', width: 150, render: (v) => v ? <Tag color={typeColor(v)}>{v}</Tag> : '—' },
    {
      title: '下次外检', key: 'nextExt', width: 120,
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
      title: '下次内检', key: 'nextInt', width: 120,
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
      title: '操作', key: 'action', width: 128, fixed: 'right',
      render: (_, b) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <ActionIcon icon={<EyeOutlined />} label="查看详情" onClick={() => openDetail(b)} />
          <ActionIcon icon={<EditOutlined />} label="修改台账" onClick={() => openEdit(b)} />
          <ConfirmActionIcon icon={<DeleteOutlined />} label="删除锅炉"
            title={`确定删除「${b.name || b.deviceNo}」？其外检/内检记录将一并删除`}
            onConfirm={() => handleDelete(b)} />
        </Space>
      ),
    },
  ]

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

  return (
    <div className="page-container">
      {/* 统计条 */}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1">
          <Card size="small"><Statistic title="锅炉总数" value={data.length} prefix={<FireOutlined />} /></Card>
        </Col>
        <Col flex="1">
          <Card size="small">
            <Statistic title="外检已过期" value={extExpired} valueStyle={{ color: extExpired > 0 ? '#cf1322' : undefined }}
              prefix={extExpired > 0 ? <WarningOutlined /> : undefined} />
          </Card>
        </Col>
        <Col flex="1">
          <Card size="small">
            <Statistic title={`外检临期(≤${WARN_DAYS}天)`} value={extExpiring}
              valueStyle={{ color: extExpiring > 0 ? '#d48806' : undefined }}
              prefix={extExpiring > 0 ? <ClockCircleOutlined /> : undefined} />
          </Card>
        </Col>
        <Col flex="1">
          <Card size="small">
            <Statistic title="内检已过期" value={intExpired} valueStyle={{ color: intExpired > 0 ? '#cf1322' : undefined }}
              prefix={intExpired > 0 ? <WarningOutlined /> : undefined} />
          </Card>
        </Col>
        <Col flex="1">
          <Card size="small">
            <Statistic title={`内检临期(≤${WARN_DAYS}天)`} value={intExpiring}
              valueStyle={{ color: intExpiring > 0 ? '#d48806' : undefined }}
              prefix={intExpiring > 0 ? <ClockCircleOutlined /> : undefined} />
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
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增锅炉</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* 全宽台账列表 */}
      <Card size="small" title="锅炉台账" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          size="small"
          columns={boilerColumns}
          dataSource={data}
          loading={loading}
          rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys }}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          scroll={{ x: 1100 }}
          onRow={(r) => ({
            onClick: (e) => {
              if (e.target.closest('.ant-table-selection-column')) return
              openDetail(r)
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <Empty description="暂无锅炉，点击右上角「新增锅炉」开始录入" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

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

      {/* 详情弹窗：点击台账条目或「详情」按钮打开，关闭后返回列表 */}
      <Modal
        title={<Space><FireOutlined />锅炉详情{selectedBoiler ? ` · ${selectedBoiler.name}` : ''}</Space>}
        open={detailOpen}
        width={820}
        centered
        onCancel={closeDetail}
        destroyOnHidden
        footer={[
          <span key="edit"><ActionIcon icon={<EditOutlined />} label="修改台账"
            disabled={!selectedBoiler} onClick={() => selectedBoiler && openEdit(selectedBoiler)} /></span>,
          <span key="del">
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除锅炉" disabled={!selectedBoiler}
              title={`确定删除「${selectedBoiler?.name || ''}」？其外检/内检记录将一并删除`}
              onConfirm={() => { setDetailOpen(false); if (selectedBoiler) handleDelete(selectedBoiler) }} />
          </span>,
          <Button key="close" type="primary" onClick={closeDetail}>关闭</Button>,
        ]}
      >
        {selectedBoiler && (
          <div style={{ marginTop: 8 }}>
            <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
              <Button type="primary" ghost icon={<SafetyCertificateOutlined />}
                onClick={() => navigate(`/special-equipment/boiler-external-inspection?boilerId=${selectedBoiler.id}`)}>
                进入外部检验
              </Button>
              <Button type="primary" ghost icon={<ToolOutlined />}
                onClick={() => navigate(`/special-equipment/boiler-internal-inspection?boilerId=${selectedBoiler.id}`)}>
                进入内部检验
              </Button>
            </div>
            {renderBoilerInfo()}
          </div>
        )}
      </Modal>

      {contextHolder}
    </div>
  )
}
