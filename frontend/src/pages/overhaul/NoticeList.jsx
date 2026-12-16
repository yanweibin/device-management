import React, { useState, useEffect } from 'react'
import { Table, Card, Input, Button, Tag, Row, Col, Tooltip, message, Space, Modal, Descriptions, Typography } from 'antd'
import { SearchOutlined, ReloadOutlined, EyeOutlined, PlusOutlined, DownloadOutlined, SafetyOutlined, EditOutlined, LinkOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { overhaulApi } from '../../api/overhaul'
import ConstructionNoticeModal from './ConstructionNoticeModal'
import PermitModal from './PermitModal'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

export default function NoticeList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('notices:create')
  const canUpdate = hasPermission('notices:update')
  const canExport = hasPermission('notices:export')
  const navigate = useNavigate()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  // 施工通知单弹窗（record=null 新建，非空编辑）
  const [noticeModalOpen, setNoticeModalOpen] = useState(false)
  const [noticeRecord, setNoticeRecord] = useState(null)
  // 查看详情
  const [viewRecord, setViewRecord] = useState(null)
  // 许可单弹窗
  const [permitOpen, setPermitOpen] = useState(false)
  const [permitRecord, setPermitRecord] = useState(null)
  const [permitPreset, setPermitPreset] = useState(null)

  const load = async () => {
    setLoading(true)
    try { const res = await overhaulApi.listAllNotices(); setData(res.data || []) }
    catch { setData([]) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const filtered = keyword ? data.filter(r =>
    (r.noticeNo || '').includes(keyword) || (r.planName || '').includes(keyword) ||
    (r.projectName || '').includes(keyword) || (r.companyName || '').includes(keyword)
  ) : data

  const handleExport = async (r) => {
    try {
      const res = await overhaulApi.exportConstructionNotice(r.id)
      const url = window.URL.createObjectURL(new Blob([res]))
      const link = document.createElement('a')
      link.href = url
      link.download = `${r.companyName || '施工通知单'}_${r.projectName || ''}_施工通知单.docx`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch { message.error('导出失败') }
  }

  // 许可单：已关联则编辑，未关联则一键生成（自动带出共用字段）
  const handlePermit = async (r) => {
    if (r.permitId) {
      try {
        const res = await overhaulApi.getNoticePermit(r.id)
        if (res?.data?.id) {
          setPermitRecord(res.data)
          setPermitPreset(null)
          setPermitOpen(true)
          return
        }
      } catch {}
    }
    setPermitRecord(null)
    setPermitPreset({
      noticeId: r.id,
      fileNo: r.noticeNo || '',
      projectName: r.projectName || '',
      workUnit: r.companyName || '',
      workContent: r.workContent || '',
      workTime: r.periodStart && r.periodEnd ? `${r.periodStart} 至 ${r.periodEnd}` : '',
      siteLeader: r.supervisorInstall || '',
      safetyLeader: r.supervisorSafety || '',
    })
    setPermitOpen(true)
  }

  const columns = [
    { title: '通知单编号', dataIndex: 'noticeNo', width: 150 },
    { title: '所属计划', dataIndex: 'planName', width: 140, ellipsis: true,
      render: (v) => v ? v : <Tag color="purple">独立</Tag> },
    { title: '项目名称', dataIndex: 'projectName', width: 170, ellipsis: true },
    { title: '施工内容', dataIndex: 'workContent', width: 170, ellipsis: true },
    { title: '施工单位', dataIndex: 'companyName', width: 120, ellipsis: true },
    { title: '安全许可单', dataIndex: 'permitNo', width: 120,
      render: (v) => v
        ? <Tag color="green" icon={<SafetyOutlined />}>{v}</Tag>
        : <Tag color="default">未生成</Tag> },
    { title: '日期', dataIndex: 'date', width: 105 },
    { title: '操作', width: 190, fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          {canUpdate && (
            <Tooltip title="编辑"><Button size="small" type="text" icon={<EditOutlined />}
              onClick={() => { setNoticeRecord(r); setNoticeModalOpen(true) }} /></Tooltip>
          )}
          <Tooltip title="查看"><Button size="small" type="text" icon={<EyeOutlined />}
            onClick={() => setViewRecord(r)} /></Tooltip>
          {(r.permitId ? canUpdate : canCreate) && (
            <Tooltip title={r.permitId ? '编辑关联许可单' : '一键生成许可单'}>
              <Button size="small" type={r.permitId ? 'text' : 'primary'} icon={<SafetyOutlined />}
                onClick={() => handlePermit(r)} />
            </Tooltip>
          )}
          {canExport && (
            <Tooltip title="导出Word"><Button size="small" type="text" icon={<DownloadOutlined />}
              onClick={() => handleExport(r)} /></Tooltip>
          )}
          {r.planId ? (
            <Tooltip title="跳转检修计划"><Button size="small" type="text" icon={<LinkOutlined />}
              onClick={() => navigate(`/overhaul/${r.planId}`)} /></Tooltip>
          ) : null}
        </Space>
      )},
  ]

  return (
    <div>
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={12} align="middle">
          <Col flex="auto">
            <Input allowClear placeholder="搜索通知单编号 / 计划 / 项目 / 单位" value={keyword}
              onChange={e => setKeyword(e.target.value)} prefix={<SearchOutlined />} />
          </Col>
          <Col><Button icon={<ReloadOutlined />} onClick={load} /></Col>
          {canCreate && (
            <Col><Button type="primary" icon={<PlusOutlined />}
              onClick={() => { setNoticeRecord(null); setNoticeModalOpen(true) }}>新建通知单</Button></Col>
          )}
        </Row>
      </Card>
      <Table columns={columns} dataSource={filtered} rowKey="id"
        size="small" bordered loading={loading} pagination={{ pageSize: 20 }} scroll={{ x: 1300 }} />

      {/* 新建/编辑施工通知单 */}
      <ConstructionNoticeModal
        open={noticeModalOpen}
        record={noticeRecord}
        standalone
        onClose={() => setNoticeModalOpen(false)}
        onSaved={() => { setNoticeModalOpen(false); load() }}
      />

      {/* 查看施工通知单详情 */}
      <Modal
        title="施工通知单详情"
        open={!!viewRecord}
        onCancel={() => setViewRecord(null)}
        footer={null}
        width={720}
      >
        {viewRecord && (
          <Descriptions bordered size="small" column={2} style={{ marginTop: 16 }}>
            <Descriptions.Item label="文件号" span={2}>{viewRecord.noticeNo || '-'}</Descriptions.Item>
            <Descriptions.Item label="车间">{viewRecord.workshop || '-'}</Descriptions.Item>
            <Descriptions.Item label="所属计划">{viewRecord.planName || '独立'}</Descriptions.Item>
            <Descriptions.Item label="工程名称" span={2}>{viewRecord.projectName || '-'}</Descriptions.Item>
            <Descriptions.Item label="施工单位" span={2}>{viewRecord.companyName || '-'}</Descriptions.Item>
            <Descriptions.Item label="施工内容" span={2}>
              <Text style={{ whiteSpace: 'pre-wrap' }}>{viewRecord.workContent || '-'}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="施工期限">
              {viewRecord.periodStart && viewRecord.periodEnd ? `${viewRecord.periodStart} 至 ${viewRecord.periodEnd}` : '-'}
            </Descriptions.Item>
            <Descriptions.Item label="制作日期">{viewRecord.createdDate || '-'}</Descriptions.Item>
            <Descriptions.Item label="安装单位负责人">{viewRecord.supervisorInstall || '-'}</Descriptions.Item>
            <Descriptions.Item label="施工单位安全员">{viewRecord.supervisorSafety || '-'}</Descriptions.Item>
            <Descriptions.Item label="现场项目负责人">{viewRecord.supervisorSite || '-'}</Descriptions.Item>
            <Descriptions.Item label="质量监督负责人">{viewRecord.supervisorQuality || '-'}</Descriptions.Item>
            <Descriptions.Item label="安全监督负责人">{viewRecord.supervisorSafetyAdmin || '-'}</Descriptions.Item>
            <Descriptions.Item label="发送份数">{viewRecord.copies || '-'}</Descriptions.Item>
            <Descriptions.Item label="派送" span={2}>
              <Text style={{ whiteSpace: 'pre-wrap' }}>{viewRecord.dispatch || '-'}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="送报" span={2}>{viewRecord.reportTo || '-'}</Descriptions.Item>
            <Descriptions.Item label="关联安全许可单" span={2}>
              {viewRecord.permitNo ? <Tag color="green" icon={<SafetyOutlined />}>{viewRecord.permitNo}</Tag> : <Tag>未生成</Tag>}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      {/* 许可单 */}
      <PermitModal
        open={permitOpen}
        record={permitRecord}
        preset={permitPreset}
        onClose={() => setPermitOpen(false)}
        onSaved={() => { setPermitOpen(false); load() }}
      />
    </div>
  )
}
