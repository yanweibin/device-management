import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Table, Button, Space, Card, Tag, Input, Modal, message,
  Row, Col, Descriptions, Statistic, Popconfirm, Tabs, Empty
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, ImportOutlined, EditOutlined, DeleteOutlined,
  SafetyCertificateOutlined, WarningOutlined, ClockCircleOutlined, LinkOutlined, DisconnectOutlined, EyeOutlined
} from '@ant-design/icons'
import { airTankApi } from '../../api/airTank'
import { safetyValveApi } from '../../api/safetyValve'
import { pressureGaugeApi } from '../../api/pressureGauge'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import AirTankForm from './AirTankForm'
import { ActionIcon, ConfirmActionIcon } from './ActionIcon'
import ImportModal from './ImportModal'
import { getCalibrationStatus, WARN_DAYS } from '../../utils/specialEquipment'
import { useAuth } from '../../contexts/AuthContext'

export default function AirTankList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('air_tank:create')
  const canUpdate = hasPermission('air_tank:update')
  const canDelete = hasPermission('air_tank:delete')
  const canImport = hasPermission('air_tank:import')
  const canBind = hasPermission('air_tank:bind')
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchDeleting, setBatchDeleting] = useState(false)

  // 台账弹窗
  const [tankModalOpen, setTankModalOpen] = useState(false)
  const [editingTank, setEditingTank] = useState(null)

  // 绑定弹窗
  const [bindModalOpen, setBindModalOpen] = useState(false)
  const [bindType, setBindType] = useState('valve') // 'valve' | 'gauge'
  const [bindList, setBindList] = useState([])
  const [bindKeyword, setBindKeyword] = useState('')
  const [bindSelectedKeys, setBindSelectedKeys] = useState([])
  const [bindLoading, setBindLoading] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  const [messageApi, contextHolder] = message.useMessage()
  const tankFormRef = useRef()

  const statusOptions = getOptions('special_equipment.tank_status') || []
  const resultOptions = getOptions('special_equipment.calibration_result') || []
  const statusMap = useMemo(() => Object.fromEntries(statusOptions.map(o => [o.value, o.label])), [statusOptions])
  const resultMap = useMemo(() => Object.fromEntries(resultOptions.map(o => [o.value, o.label])), [resultOptions])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await airTankApi.list()
      const list = res.data || []
      setData(list)
      if (!selectedId && list.length > 0) setSelectedId(list[0].id)
    } catch (e) {
      messageApi.error(e?.message || '加载失败')
    }
    setLoading(false)
  }, [selectedId, messageApi])

  useEffect(() => { loadData() }, [loadData])

  // ---- 统计 ----
  const filtered = useMemo(() => {
    if (!keyword) return data
    const k = keyword.toLowerCase()
    return data.filter(t =>
      (t.deviceNo || '').toLowerCase().includes(k) ||
      (t.name || '').toLowerCase().includes(k) ||
      (t.model || '').toLowerCase().includes(k) ||
      (t.installLocation || '').toLowerCase().includes(k))
  }, [data, keyword])

  const allAttachments = useMemo(() => {
    const list = []
    data.forEach(t => {
      list.push(...(t.safetyValves || []), ...(t.pressureGauges || []))
    })
    return list
  }, [data])
  const expiredCount = allAttachments.filter(a => getCalibrationStatus(a.nextCalibrationDate).level === 'expired').length
    + data.filter(t => getCalibrationStatus(t.nextPeriodicInspectionDate).level === 'expired').length
  const expiringCount = allAttachments.filter(a => getCalibrationStatus(a.nextCalibrationDate).level === 'expiring').length
    + data.filter(t => getCalibrationStatus(t.nextPeriodicInspectionDate).level === 'expiring').length

  const selectedTank = useMemo(() => data.find(t => t.id === selectedId) || null, [data, selectedId])

  // ---- 台账 CRUD ----
  const openCreateTank = () => { setEditingTank(null); setTankModalOpen(true) }
  const openEditTank = (t) => { setDetailOpen(false); setEditingTank(t); setTankModalOpen(true) }
  const openDetail = (t) => { setSelectedId(t.id); setDetailOpen(true) }
  const closeDetail = () => { setDetailOpen(false) }

  const handleSubmitTank = async (values) => {
    try {
      setSubmitting(true)
      if (editingTank) {
        await airTankApi.update(editingTank.id, values)
        messageApi.success('更新成功')
      } else {
        await airTankApi.create(values)
        messageApi.success('创建成功')
      }
      setTankModalOpen(false)
      loadData()
    } catch (e) {
      messageApi.error(`保存失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteTank = async (t) => {
    try {
      await airTankApi.remove(t.id)
      messageApi.success('删除成功')
      if (selectedId === t.id) setSelectedId(null)
      loadData()
    } catch (e) {
      messageApi.error(`删除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  const handleBatchDelete = async () => {
    if (!selectedRowKeys.length) return
    setBatchDeleting(true)
    const results = await Promise.allSettled(selectedRowKeys.map(id => airTankApi.remove(id)))
    const ok = results.filter(r => r.status === 'fulfilled').length
    const fail = results.length - ok
    setBatchDeleting(false)
    setSelectedRowKeys([])
    if (selectedRowKeys.includes(selectedId)) setSelectedId(null)
    if (fail === 0) messageApi.success(`已删除 ${ok} 台储气罐`)
    else messageApi.warning(`已删除 ${ok} 台，失败 ${fail} 台`)
    loadData()
  }

  // ---- 绑定 / 解绑 ----
  const openBind = async (type) => {
    setBindType(type)
    setBindSelectedKeys([])
    setBindKeyword('')
    setBindModalOpen(true)
    setBindLoading(true)
    try {
      const api = type === 'valve' ? safetyValveApi : pressureGaugeApi
      const res = await api.list({})
      const list = (res.data || []).filter(x => !x.tankId) // 仅未绑定的可绑定
      setBindList(list)
    } catch (e) {
      messageApi.error(e?.message || '加载失败')
      setBindList([])
    }
    setBindLoading(false)
  }

  const bindFiltered = useMemo(() => {
    if (!bindKeyword) return bindList
    const k = bindKeyword.toLowerCase()
    const no = bindType === 'valve' ? 'factoryNo' : 'gaugeNo'
    return bindList.filter(x =>
      (x[no] || '').toLowerCase().includes(k) ||
      (x.spec || '').toLowerCase().includes(k))
  }, [bindList, bindKeyword, bindType])

  const handleConfirmBind = async () => {
    if (bindSelectedKeys.length === 0) {
      messageApi.warning('请至少选择一个要绑定的项')
      return
    }
    try {
      setSubmitting(true)
      if (bindType === 'valve') {
        await airTankApi.bindValves(selectedTank.id, bindSelectedKeys)
      } else {
        await airTankApi.bindGauges(selectedTank.id, bindSelectedKeys)
      }
      messageApi.success('绑定成功')
      setBindModalOpen(false)
      loadData()
    } catch (e) {
      messageApi.error(`绑定失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleUnbind = async (type, attachmentId) => {
    try {
      if (type === 'valve') {
        await airTankApi.unbindValve(selectedTank.id, attachmentId)
      } else {
        await airTankApi.unbindGauge(selectedTank.id, attachmentId)
      }
      messageApi.success('已解除绑定')
      loadData()
    } catch (e) {
      messageApi.error(`解除失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    }
  }

  // ---- 预设导入 ----
  const handleImportPreset = async () => {
    try {
      setSubmitting(true)
      const res = await airTankApi.importPreset()
      const r = res.data || {}
      Modal.success({
        title: '预设数据导入完成',
        content: (
          <div>
            <p>储气罐：新增 <b>{r.createdTanks ?? 0}</b>，跳过 <b>{r.skippedTanks ?? 0}</b></p>
            <p>安全阀：新增 <b>{r.createdValves ?? 0}</b>，跳过 <b>{r.skippedValves ?? 0}</b></p>
            <p>压力表：新增 <b>{r.createdGauges ?? 0}</b>，跳过 <b>{r.skippedGauges ?? 0}</b></p>
          </div>
        ),
      })
      loadData()
    } catch (e) {
      messageApi.error(`导入失败：${e?.response?.data?.message || e?.message || '未知错误'}`)
    } finally {
      setSubmitting(false)
    }
  }

  // ---- 左列表列 ----
  const tankColumns = [
    { title: '设备编号', dataIndex: 'deviceNo', width: 100, render: (v) => <b>{v || '—'}</b> },
    { title: '使用登记证编号', dataIndex: 'registerNo', width: 150, render: (v) => v || '—' },
    { title: '名称', dataIndex: 'name', width: 100, render: (v) => v || '—' },
    { title: '规格型号', dataIndex: 'model', width: 100, render: (v) => v || '—' },
    { title: '设计压力', dataIndex: 'designPressure', width: 80, render: (v) => v ? `${v} MPa` : '—' },
    { title: '容积', dataIndex: 'volume', width: 70, render: (v) => v ? `${v} m³` : '—' },
    {
      title: '状态', dataIndex: 'status', width: 70,
      render: (v) => v ? <Tag color={v === '报废' ? 'default' : (v === '停用' ? 'orange' : 'green')}>{statusMap[v] || v}</Tag> : '—',
    },
    {
      title: '附件', key: 'cnt', width: 90,
      render: (_, t) => {
        const valves = t.safetyValves || []
        const gauges = t.pressureGauges || []
        return <span>阀{valves.length} / 表{gauges.length}</span>
      },
    },
    {
      title: '下次定期检验', dataIndex: 'nextPeriodicInspectionDate', width: 140,
      render: (v) => {
        const s = getCalibrationStatus(v)
        return (
          <Space size={4}>
            <span style={{ color: s.level === 'expired' ? '#cf1322' : s.level === 'expiring' ? '#d48806' : undefined, fontWeight: s.level === 'expired' ? 600 : undefined }}>{v || '—'}</span>
            {s.level !== 'none' && <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>}
          </Space>
        )
      },
    },
    {
      title: '到期', key: 'expiry', width: 110,
      render: (_, t) => {
        const atts = [...(t.safetyValves || []), ...(t.pressureGauges || [])]
        const exp = atts.filter(a => getCalibrationStatus(a.nextCalibrationDate).level === 'expired').length
        const soon = atts.filter(a => getCalibrationStatus(a.nextCalibrationDate).level === 'expiring').length
        return (
          <Space size={4} wrap>
            <Tag color={exp > 0 ? 'red' : 'default'}>过期 {exp}</Tag>
            <Tag color={soon > 0 ? 'gold' : 'default'}>临期 {soon}</Tag>
          </Space>
        )
      },
    },
    {
      title: '操作', key: 'action', width: 128, fixed: 'right',
      render: (_, t) => (
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <ActionIcon icon={<EyeOutlined />} label="查看详情" onClick={() => openDetail(t)} />
          {canUpdate && <ActionIcon icon={<EditOutlined />} label="修改台账" onClick={() => openEditTank(t)} />}
          {canDelete && (
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除储气罐"
              title={`确定删除「${t.name || t.deviceNo}」？其绑定的安全阀/压力表将解除关联（不会被删除）`}
              onConfirm={() => handleDeleteTank(t)} />
          )}
        </Space>
      ),
    },
  ]

  // ---- 已绑定附件列（安全阀/压力表共用结构） ----
  const buildAttachmentColumns = (noField) => [
    { title: noField === 'factoryNo' ? '出厂编号' : '编号/位号', dataIndex: noField, width: 100, render: (v) => <b>{v || '—'}</b> },
    { title: '规格型号', dataIndex: 'spec', width: 110, render: (v) => v || '—' },
    { title: '本次校验', dataIndex: 'calibrationDate', width: 100, render: (v) => v || '—' },
    {
      title: '下次校验', key: 'next', width: 140,
      render: (_, a) => {
        const s = getCalibrationStatus(a.nextCalibrationDate)
        return (
          <Space size={4}>
            <span>{a.nextCalibrationDate || '—'}</span>
            <Tag color={s.color} style={{ marginRight: 0 }}>{s.label}</Tag>
          </Space>
        )
      },
    },
    {
      title: '结论', dataIndex: 'calibrationResult', width: 70,
      render: (v) => v ? <Tag color={v === '合格' ? 'green' : (v === '报废' ? 'default' : 'orange')}>{resultMap[v] || v}</Tag> : '—',
    },
    ...(canBind ? [{
      title: '操作', key: 'action', width: 72, fixed: 'right',
      render: (_, a) => (
        <ConfirmActionIcon icon={<DisconnectOutlined />} label="解除绑定"
          title="确定解除该绑定关系？"
          onConfirm={() => handleUnbind(noField === 'factoryNo' ? 'valve' : 'gauge', a.id)} />
      ),
    }] : []),
  ]

  const bindColumns = [
    { title: bindType === 'valve' ? '出厂编号' : '编号/位号', dataIndex: bindType === 'valve' ? 'factoryNo' : 'gaugeNo', width: 110, render: (v) => <b>{v || '—'}</b> },
    { title: '规格型号', dataIndex: 'spec', width: 130, render: (v) => v || '—' },
    { title: '下次校验', dataIndex: 'nextCalibrationDate', width: 110, render: (v) => v || '—' },
  ]

  const importColumns = [
    { title: '行号', dataIndex: 'rowNum', width: 60 },
    { title: '设备编号', dataIndex: 'deviceNo', width: 110 },
    { title: '设备名称', dataIndex: 'name', width: 130 },
    { title: '规格型号', dataIndex: 'model', width: 100, render: v => v || '-' },
    { title: '制造单位', dataIndex: 'manufacturer', width: 140, render: v => v || '-' },
    { title: '安装位置', dataIndex: 'installLocation', width: 110, render: v => v || '-' },
    { title: '上次定期检验', dataIndex: 'lastInspectionDate', width: 110, render: v => v || '-' },
  ]

  const renderTankInfo = () => (
    <Descriptions bordered size="small" column={2}>
      <Descriptions.Item label="设备编号">{selectedTank.deviceNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="设备名称">{selectedTank.name || '—'}</Descriptions.Item>
      <Descriptions.Item label="设备类别">{selectedTank.category || '—'}</Descriptions.Item>
      <Descriptions.Item label="规格型号">{selectedTank.model || '—'}</Descriptions.Item>
      <Descriptions.Item label="设计压力">{selectedTank.designPressure ? `${selectedTank.designPressure} MPa` : '—'}</Descriptions.Item>
      <Descriptions.Item label="工作压力">{selectedTank.workingPressure ? `${selectedTank.workingPressure} MPa` : '—'}</Descriptions.Item>
      <Descriptions.Item label="容积">{selectedTank.volume ? `${selectedTank.volume} m³` : '—'}</Descriptions.Item>
      <Descriptions.Item label="设计温度">{selectedTank.designTemperature ? `${selectedTank.designTemperature} ℃` : '—'}</Descriptions.Item>
      <Descriptions.Item label="介质">{selectedTank.medium || '—'}</Descriptions.Item>
      <Descriptions.Item label="制造单位">{selectedTank.manufacturer || '—'}</Descriptions.Item>
      <Descriptions.Item label="产品编号">{selectedTank.productNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="制造日期">{selectedTank.manufactureDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="投用日期">{selectedTank.putIntoUseDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="使用登记证编号">{selectedTank.registerNo || '—'}</Descriptions.Item>
      <Descriptions.Item label="登记日期">{selectedTank.registerDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="安装位置">{selectedTank.installLocation || '—'}</Descriptions.Item>
      <Descriptions.Item label="使用状态">{selectedTank.status ? (statusMap[selectedTank.status] || selectedTank.status) : '—'}</Descriptions.Item>
      <Descriptions.Item label="责任人">{selectedTank.responsiblePerson || '—'}</Descriptions.Item>
      <Descriptions.Item label="上次定期检验">{selectedTank.lastInspectionDate || '—'}</Descriptions.Item>
      <Descriptions.Item label="定检周期(年)">{selectedTank.inspectionCycleYears != null ? String(selectedTank.inspectionCycleYears) : '—'}</Descriptions.Item>
      <Descriptions.Item label="下次定期检验" span={2}>
        {selectedTank.nextPeriodicInspectionDate ? (
          <Space size={4}>
            <span>{selectedTank.nextPeriodicInspectionDate}</span>
            <Tag color={getCalibrationStatus(selectedTank.nextPeriodicInspectionDate).color} style={{ marginRight: 0 }}>
              {getCalibrationStatus(selectedTank.nextPeriodicInspectionDate).label}
            </Tag>
          </Space>
        ) : '—'}
      </Descriptions.Item>
      <Descriptions.Item label="备注" span={2}>{selectedTank.remark || '—'}</Descriptions.Item>
    </Descriptions>
  )

  const valves = selectedTank?.safetyValves || []
  const gauges = selectedTank?.pressureGauges || []

  return (
    <div className="page-container">
      {/* 统计条 */}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col flex="1">
          <Card size="small"><Statistic title="储气罐总数" value={data.length} prefix={<SafetyCertificateOutlined />} /></Card>
        </Col>
        <Col flex="1">
          <Card size="small"><Statistic title="安全附件总数" value={allAttachments.length} /></Card>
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
            />
          </Col>
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
              {canImport && (
                <>
                  <Button icon={<ImportOutlined />} onClick={handleImportPreset} loading={submitting}>导入预设数据</Button>
                  <Button icon={<ImportOutlined />} onClick={() => setImportOpen(true)}>Excel 导入</Button>
                </>
              )}
              {canDelete && (
                <Popconfirm
                  title={`确定删除选中的 ${selectedRowKeys.length} 台储气罐？其绑定的安全阀/压力表将解除关联`}
                  onConfirm={handleBatchDelete}
                  disabled={selectedRowKeys.length === 0}
                >
                  <Button danger icon={<DeleteOutlined />} disabled={selectedRowKeys.length === 0} loading={batchDeleting}
                    aria-label={`批量删除选中的 ${selectedRowKeys.length} 台储气罐`}>
                    批量删除{selectedRowKeys.length ? `（${selectedRowKeys.length}）` : ''}
                  </Button>
                </Popconfirm>
              )}
              {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={openCreateTank}>新增储气罐</Button>}
            </Space>
          </Col>
        </Row>
      </Card>

      {/* 全宽台账列表 */}
      <Card size="small" title="储气罐台账" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          size="small"
          columns={tankColumns}
          dataSource={filtered}
          loading={loading}
          rowSelection={canDelete ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          scroll={{ x: 1100 }}
          onRow={(r) => ({
            onClick: (e) => {
              if (e.target.closest('.ant-table-selection-column')) return
              openDetail(r)
            },
            style: { cursor: 'pointer' },
          })}
          locale={{ emptyText: <Empty description="暂无储气罐，点击右上角「导入预设数据」或「新增储气罐」" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>

      {/* 台账弹窗 */}
      <Modal
        title={editingTank ? '编辑储气罐台账' : '新增储气罐'}
        open={tankModalOpen}
        width={720}
        centered
        destroyOnHidden
        maskClosable={false}
        confirmLoading={submitting}
        onOk={() => tankFormRef.current?.submit()}
        onCancel={() => setTankModalOpen(false)}
        okText={editingTank ? '保存修改' : '创建'}
        cancelText="取消"
      >
        <AirTankForm ref={tankFormRef} tank={editingTank} onSubmit={handleSubmitTank} />
      </Modal>

      {/* 详情弹窗：点击台账条目或「详情」按钮打开，关闭后返回列表；安全附件绑定交互保留 */}
      <Modal
        title={<Space><SafetyCertificateOutlined />储气罐详情{selectedTank ? ` · ${selectedTank.name}` : ''}</Space>}
        open={detailOpen}
        width={900}
        centered
        onCancel={closeDetail}
        destroyOnHidden
        footer={[
          ...(canUpdate ? [<span key="edit"><ActionIcon icon={<EditOutlined />} label="修改台账"
            disabled={!selectedTank} onClick={() => selectedTank && openEditTank(selectedTank)} /></span>] : []),
          ...(canDelete ? [<span key="del">
            <ConfirmActionIcon icon={<DeleteOutlined />} label="删除储气罐" disabled={!selectedTank}
              title={`确定删除「${selectedTank?.name || ''}」？其绑定的安全阀/压力表将解除关联（不会被删除）`}
              onConfirm={() => { setDetailOpen(false); if (selectedTank) handleDeleteTank(selectedTank) }} />
          </span>] : []),
          <Button key="close" type="primary" onClick={closeDetail}>关闭</Button>,
        ]}
      >
        {selectedTank && (
          <Tabs
            defaultActiveKey="info"
            items={[
              {
                key: 'info',
                label: '基本信息',
                children: renderTankInfo(),
              },
              {
                key: 'rel',
                label: `安全附件关联（${valves.length + gauges.length}）`,
                children: (
                  <div>
                    <Card type="inner" size="small" title={`安全阀（${valves.length}）`}
                      extra={canBind && <Button size="small" type="primary" icon={<LinkOutlined />} onClick={() => openBind('valve')}>绑定安全阀</Button>}>
                      <Table
                        rowKey="id"
                        size="small"
                        columns={buildAttachmentColumns('factoryNo')}
                        dataSource={valves}
                        pagination={false}
                        scroll={{ x: 620 }}
                        locale={{ emptyText: '未绑定安全阀，点击右上角「绑定安全阀」从列表中选择' }}
                      />
                    </Card>
                    <Card type="inner" size="small" title={`压力表（${gauges.length}）`} style={{ marginTop: 12 }}
                      extra={canBind && <Button size="small" type="primary" icon={<LinkOutlined />} onClick={() => openBind('gauge')}>绑定压力表</Button>}>
                      <Table
                        rowKey="id"
                        size="small"
                        columns={buildAttachmentColumns('gaugeNo')}
                        dataSource={gauges}
                        pagination={false}
                        scroll={{ x: 620 }}
                        locale={{ emptyText: '未绑定压力表，点击右上角「绑定压力表」从列表中选择' }}
                      />
                    </Card>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Modal>

      {/* Excel 导入弹窗 */}
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入储气罐"
        api={airTankApi}
        templateName="储气罐导入模板.xlsx"
        columns={importColumns}
        onImported={loadData}
      />

      {/* 绑定弹窗 */}
      <Modal
        title={bindType === 'valve' ? '绑定安全阀' : '绑定压力表'}
        open={bindModalOpen}
        width={640}
        centered
        destroyOnHidden
        maskClosable={false}
        confirmLoading={submitting}
        onOk={handleConfirmBind}
        onCancel={() => setBindModalOpen(false)}
        okText={`绑定所选（${bindSelectedKeys.length}）`}
        cancelText="取消"
      >
        <div style={{ marginBottom: 12 }}>
          <Input.Search
            placeholder={bindType === 'valve' ? '搜索编号 / 规格' : '搜索编号 / 量程'}
            allowClear
            value={bindKeyword}
            onChange={(e) => setBindKeyword(e.target.value)}
          />
        </div>
        <Table
          rowKey="id"
          size="small"
          loading={bindLoading}
          columns={bindColumns}
          dataSource={bindFiltered}
          rowSelection={{
            selectedRowKeys: bindSelectedKeys,
            onChange: (keys) => setBindSelectedKeys(keys),
          }}
          pagination={false}
          scroll={{ y: 320 }}
          locale={{ emptyText: '暂无可绑定的未绑定项' }}
        />
      </Modal>

      {contextHolder}
    </div>
  )
}
