import React, { useState, useEffect } from 'react'
import { Table, Card, Input, Button, Tag, Row, Col, Tooltip, message, Space, Modal } from 'antd'
import { SearchOutlined, ReloadOutlined, PlusOutlined, EditOutlined, DeleteOutlined, DownloadOutlined, SafetyOutlined, FileTextOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { overhaulApi } from '../../api/overhaul'
import PermitModal from './PermitModal'
import { useAuth } from '../../contexts/AuthContext'

export default function SafetyPermitList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('notices:create')
  const canUpdate = hasPermission('notices:update')
  const canDelete = hasPermission('notices:delete')
  const canExport = hasPermission('notices:export')
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editRecord, setEditRecord] = useState(null)

  const load = async () => {
    setLoading(true)
    try { const res = await overhaulApi.listAllPermits(); setData(res.data || []) }
    catch { setData([]) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const filtered = keyword ? data.filter(r =>
    (r.permitNo || '').includes(keyword) || (r.projectName || '').includes(keyword) ||
    (r.workUnit || '').includes(keyword) || (r.planName || '').includes(keyword) ||
    (r.deviceName || '').includes(keyword) || (r.noticeFileNo || '').includes(keyword)
  ) : data

  const handleExport = async (r) => {
    try {
      const res = await overhaulApi.exportPermit(r.id)
      const blob = new Blob([res], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${r.workUnit || '外包作业'}_${r.projectName || ''}_${r.permitNo || ''}_外包作业安全许可单.docx`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch { message.error('导出失败') }
  }

  const handleDelete = (r) => {
    Modal.confirm({
      title: '确认删除该安全许可单？',
      content: `编号：${r.permitNo || '-'}`,
      okText: '删除', okType: 'danger', cancelText: '取消',
      onOk: async () => {
        await overhaulApi.deletePermit(r.id)
        message.success('已删除')
        load()
      },
    })
  }

  const columns = [
    { title: '编号', dataIndex: 'permitNo', width: 110 },
    { title: '项目名称', dataIndex: 'projectName', width: 170, ellipsis: true },
    { title: '作业内容', dataIndex: 'workContent', width: 180, ellipsis: true },
    { title: '作业单位', dataIndex: 'workUnit', width: 130, ellipsis: true },
    { title: '关联通知单', dataIndex: 'noticeFileNo', width: 140, ellipsis: true,
      render: (v) => v ? <Tag icon={<FileTextOutlined />} color="blue">{v}</Tag> : <Tag>独立</Tag> },
    { title: '所属计划', dataIndex: 'planName', width: 130, ellipsis: true,
      render: (v) => v ? v : '-' },
    { title: '操作', width: 170,
      render: (_, r) => (
        <Space size="small">
          {r.planId ? (
            <Tooltip title="跳转检修计划"><Button size="small" type="link" icon={<SafetyOutlined />}
              onClick={() => navigate(`/overhaul/${r.planId}`)} /></Tooltip>
          ) : null}
          {canUpdate && (
            <Tooltip title="编辑"><Button size="small" type="text" icon={<EditOutlined />}
              onClick={() => { setEditRecord(r); setModalOpen(true) }} /></Tooltip>
          )}
          {canExport && (
            <Tooltip title="导出Word"><Button size="small" type="text" icon={<DownloadOutlined />}
              onClick={() => handleExport(r)} /></Tooltip>
          )}
          {canDelete && (
            <Tooltip title="删除"><Button size="small" type="text" danger icon={<DeleteOutlined />}
              onClick={() => handleDelete(r)} /></Tooltip>
          )}
        </Space>
      )},
  ]

  return (
    <div>
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={12} align="middle">
          <Col flex="auto">
            <Input allowClear placeholder="搜索编号 / 项目 / 单位 / 计划 / 关联通知单" value={keyword}
              onChange={e => setKeyword(e.target.value)} prefix={<SearchOutlined />} />
          </Col>
          <Col><Button icon={<ReloadOutlined />} onClick={load} /></Col>
          {canCreate && (
            <Col><Button type="primary" icon={<PlusOutlined />}
              onClick={() => { setEditRecord(null); setModalOpen(true) }}>新建许可单</Button></Col>
          )}
        </Row>
      </Card>
      <Table columns={columns} dataSource={filtered} rowKey="id"
        size="small" bordered loading={loading} pagination={{ pageSize: 20 }} />

      <PermitModal
        open={modalOpen}
        record={editRecord}
        onClose={() => setModalOpen(false)}
        onSaved={load}
      />
    </div>
  )
}
