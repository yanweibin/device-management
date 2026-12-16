import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Table, Card, Input, Select, Button, Tag, DatePicker, Row, Col, Tooltip, message, Collapse, Space, Modal } from 'antd'
import { SearchOutlined, ReloadOutlined, EyeOutlined, EditOutlined, LinkOutlined, DeleteOutlined, PlusOutlined, DownloadOutlined } from '@ant-design/icons'
import { overhaulApi } from '../../api/overhaul'
import { emergencyRepairApi } from '../../api/emergencyRepair'
import AcceptanceDetailModal from './AcceptanceDetailModal'
import AcceptanceModal from './AcceptanceModal'
import StandaloneAcceptanceModal from './StandaloneAcceptanceModal'
import { useAuth } from '../../contexts/AuthContext'

const { RangePicker } = DatePicker

export default function AcceptanceList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('acceptance:create')
  const canUpdate = hasPermission('acceptance:update')
  const canDelete = hasPermission('acceptance:delete')
  const canExport = hasPermission('acceptance:export')
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dateRange, setDateRange] = useState(null)
  const [contractorFilter, setContractorFilter] = useState('')
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailItem, setDetailItem] = useState(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editItem, setEditItem] = useState(null)
  const [standaloneModalOpen, setStandaloneModalOpen] = useState(false)
  const [standaloneEditRecord, setStandaloneEditRecord] = useState(null)

  const loadData = async () => {
    setLoading(true)
    try {
      const params = { keyword: keyword || undefined, status: statusFilter || undefined, contractor: contractorFilter || undefined }
      if (dateRange?.[0]) params.startDate = dateRange[0].format('YYYY-MM-DD')
      if (dateRange?.[1]) params.endDate = dateRange[1].format('YYYY-MM-DD')
      const res = await overhaulApi.getAcceptanceList(params)
      setData(res.data || [])
    } catch { setData([]) }
    finally { setLoading(false) }
  }

  useEffect(() => { loadData() }, [])

  const handleDeleteStandalone = (r) => {
    Modal.confirm({
      title: '确认删除该独立验收单？',
      content: `合同编号：${r.recordNo || r.contractor || '-'}`,
      okText: '删除', okType: 'danger', cancelText: '取消',
      onOk: async () => {
        await overhaulApi.deleteAcceptanceRecord(r.recordId)
        message.success('已删除')
        loadData()
      },
    })
  }

  // 统一导出：按来源分流（独立验收单按记录ID导出；检修/抢修按行内验收JSON组装导出）
  const handleExport = async (r) => {
    try {
      let blob
      let acc = {}
      try { acc = JSON.parse(r.acceptance || '{}') } catch { acc = {} }
      if (r.source === 'standalone') {
        blob = await overhaulApi.exportAcceptanceRecord(r.recordId)
      } else {
        const exportData = {
          施工单位: acc.contractor || r.contractor || '',
          负责人: acc.leader || '',
          工程名称: acc.projectName || '',
          合同编号: acc.contractNo || '',
          工程详细地址: acc.address || '',
          验收范围: acc.quantity || '',
          开工日期: acc.startDate || '',
          竣工日期: acc.endDate || '',
          验收日期: acc.date || '',
          工程量: acc.quantity || '',
        }
        ;(acc.photos || []).slice(0, 6).forEach((p, i) => { exportData[`照片${i + 1}`] = p.dataUrl || '' })
        blob = await overhaulApi.exportAcceptance(r.itemId, exportData)
      }
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      const no = acc.contractNo || r.contractNo || ''
      const unit = acc.contractor || r.contractor || ''
      link.download = `${no ? no + '_' : ''}${unit ? unit + '_' : ''}验收单.docx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      message.success('导出成功')
    } catch (e) {
      message.error('导出失败：' + (e?.message || '未知错误'))
    }
  }

  // 按计划分组 → 按设备分组；抢修外协记录按 "抢修记录" 分组；独立验收单按 "独立验收单" 分组
  const grouped = {}
  data.forEach(row => {
    const planKey = row.planName || (row.source === 'emergency_repair' ? '抢修记录' : `计划#${row.planId}`)
    if (!grouped[planKey]) grouped[planKey] = {}
    const devKey = row.source === 'standalone' ? '独立验收单' : (row.deviceName || `设备#${row.itemId}`)
    if (!grouped[planKey][devKey]) grouped[planKey][devKey] = []
    grouped[planKey][devKey].push(row)
  })

  const statusTag = (label) => {
    if (label === '已上传附件') return <Tag color="green">{label}</Tag>
    if (label === '未完成验收') return <Tag color="orange">{label}</Tag>
    return <Tag color="default">{label}</Tag>
  }

  const columns = [
    { title: '来源', dataIndex: 'sourceLabel', width: 90,
      render: (v, r) => {
        if (r.source === 'emergency_repair') return <Tag color="volcano">抢修外协</Tag>
        if (r.source === 'standalone') return <Tag color="purple">独立验收单</Tag>
        return v ? <Tag>{v}</Tag> : <Tag color="blue">计划检修</Tag>
      }
    },
    { title: '合同编号', dataIndex: 'contractNo', width: 140, ellipsis: true,
      render: (_, r) => {
        try { const a = JSON.parse(r.acceptance || '{}'); return a.contractNo || '-' }
        catch { return '-' }
      }
    },
    { title: '工程名称', dataIndex: 'projectName', width: 160, ellipsis: true,
      render: (_, r) => {
        try { const a = JSON.parse(r.acceptance || '{}'); return a.projectName || '-' }
        catch { return '-' }
      }
    },
    { title: '施工单位', dataIndex: 'contractor', width: 120, ellipsis: true },
    { title: '计划时间', dataIndex: 'planStartDate', width: 180,
      render: (v, r) => v ? `${v} 至 ${r.planEndDate || ''}` : '-' },
    { title: '状态', dataIndex: 'statusLabel', width: 130,
      render: v => statusTag(v) },
    { title: '操作', width: 220,
      render: (_, r) => (
        <Space size="small">
          {r.source === 'emergency_repair' ? (
            <Tooltip title="跳转抢修记录"><Button size="small" type="link" icon={<LinkOutlined />}
              onClick={() => navigate('/emergency-repair')} /></Tooltip>
          ) : r.source === 'standalone' ? (
            r.planId ? (
              <Tooltip title="跳转检修项目"><Button size="small" type="link" icon={<LinkOutlined />}
                onClick={() => navigate(`/overhaul/${r.planId}`)} /></Tooltip>
            ) : null
          ) : (
            <Tooltip title="跳转检修项目"><Button size="small" type="link" icon={<LinkOutlined />}
              onClick={() => navigate(`/overhaul/${r.planId}`)} /></Tooltip>
          )}
          <Tooltip title="查看详情"><Button size="small" type="text" icon={<EyeOutlined />}
            onClick={() => { setDetailItem(r); setDetailModalOpen(true) }} /></Tooltip>
          {canExport && (
            <Tooltip title="导出验收单 Word"><Button size="small" type="text" icon={<DownloadOutlined />}
              onClick={() => handleExport(r)} /></Tooltip>
          )}
          {r.source === 'standalone' ? (
            <>
              {canUpdate && (
                <Tooltip title="编辑验收单"><Button size="small" type="text" icon={<EditOutlined />}
                  onClick={() => { setStandaloneEditRecord(r); setStandaloneModalOpen(true) }} /></Tooltip>
              )}
              {canDelete && (
                <Tooltip title="删除"><Button size="small" type="text" danger icon={<DeleteOutlined />}
                  onClick={() => handleDeleteStandalone(r)} /></Tooltip>
              )}
            </>
          ) : r.source !== 'emergency_repair' && canUpdate && (
            <Tooltip title="编辑验收单"><Button size="small" type="text" icon={<EditOutlined />}
              onClick={() => { setEditItem(r); setEditModalOpen(true) }} /></Tooltip>
          )}
        </Space>
      )},
  ]

  return (
    <div style={{ padding: 16 }}>
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]} align="middle">
          <Col><SearchOutlined style={{ marginRight: 4 }} />全文搜索</Col>
          <Col flex="auto">
            <Input allowClear placeholder="合同编号 / 设备名称 / 计划名称" value={keyword}
              onChange={e => setKeyword(e.target.value)} onPressEnter={loadData} />
          </Col>
          <Col>
            <Select allowClear showSearch placeholder="施工单位" style={{ width: 150 }} value={contractorFilter}
              onChange={v => setContractorFilter(v)}
              filterOption={(input, option) => (option?.label || '').toLowerCase().includes(input.toLowerCase())}
              options={[...new Set(data.map(r => r.contractor).filter(Boolean))].map(v => ({ value: v, label: v }))} />
          </Col>
          <Col>
            <Select allowClear placeholder="状态筛选" style={{ width: 150 }} value={statusFilter}
              onChange={v => setStatusFilter(v)} options={[
                { value: '未出具验收单', label: '未出具验收单' },
                { value: '未完成验收', label: '未完成验收' },
                { value: '已上传附件', label: '已上传附件' },
              ]} />
          </Col>
          <Col><RangePicker value={dateRange} onChange={d => setDateRange(d)} placeholder={['开始日期', '结束日期']} /></Col>
          <Col><Button type="primary" icon={<SearchOutlined />} onClick={loadData}>搜索</Button></Col>
          <Col><Button icon={<ReloadOutlined />} onClick={loadData} /></Col>
          {canCreate && (
            <Col><Button type="primary" icon={<PlusOutlined />}
              onClick={() => { setStandaloneEditRecord(null); setStandaloneModalOpen(true) }}>新建验收单</Button></Col>
          )}
        </Row>
      </Card>

      {Object.entries(grouped).map(([planName, devices]) => {
        const planTotal = Object.values(devices).flat().length
        return (
        <Collapse key={planName} expandIconPosition="end" style={{ marginBottom: 12 }}
          items={[{
            key: planName,
            label: <span style={{ fontWeight: 600 }}>📋 {planName}（{planTotal} 条）</span>,
            children: Object.entries(devices).map(([devName, rows]) => (
              <Collapse key={devName} ghost expandIconPosition="end" style={{ marginBottom: 4, marginLeft: 16 }}
                items={[{
                  key: devName,
                  label: <span style={{ fontWeight: 600, fontSize: 13 }}>🔧 {devName}（{rows.length} 条）</span>,
                  children: <Table columns={columns} dataSource={rows} rowKey="itemId"
                    size="small" pagination={false} bordered />
                }]} />
            ))
          }]} />
        )})}

      {data.length === 0 && !loading && (
        <Card><div style={{ textAlign: 'center', color: '#999', padding: 32 }}>暂无验收单数据</div></Card>
      )}

      <AcceptanceDetailModal open={detailModalOpen} item={detailItem}
        onClose={() => { setDetailModalOpen(false); loadData() }} />
      <StandaloneAcceptanceModal
        open={standaloneModalOpen}
        record={standaloneEditRecord}
        onClose={() => setStandaloneModalOpen(false)}
        onSaved={loadData}
      />
      <AcceptanceModal open={editModalOpen} onClose={() => setEditModalOpen(false)}
        item={editItem ? {
          id: editItem.itemId,
          acceptance: editItem.acceptance,
          planStartDate: editItem.planStartDate,
          planEndDate: editItem.planEndDate,
          deviceName: editItem.deviceName,
        } : null}
        onSave={async (id, acceptance) => {
          if (editItem?.source === 'emergency_repair') {
            await emergencyRepairApi.saveAcceptance(id, JSON.parse(acceptance))
            message.success('验收单已保存')
          } else {
            await overhaulApi.saveAcceptance(id, acceptance)
            message.success('验收单已保存')
          }
          setEditModalOpen(false)
          loadData()
        }} />
    </div>
  )
}
