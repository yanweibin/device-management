import React, { useState, useEffect } from 'react'
import { Modal, Descriptions, Button, Space, Tag, message, Typography, Empty, Image } from 'antd'
import { EyeOutlined, DeleteOutlined } from '@ant-design/icons'
import { overhaulApi } from '../../api/overhaul'
import SmartUploadZone from '../../components/SmartUploadZone'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

export default function AcceptanceDetailModal({ open, onClose, item }) {
  const { hasPermission } = useAuth()
  const canUpload = hasPermission('acceptance:update')
  const canDeleteAttachment = hasPermission('acceptance:delete')
  const [attachments, setAttachments] = useState([])

  // 附件归属：独立验收单按 recordId（acceptance_record），检修项目按 itemId
  const isStandalone = item?.source === 'standalone'
  const ownerId = isStandalone ? item?.recordId : item?.itemId
  // 抢修外协行的 itemId 是抢修记录ID，没有对应的附件接口，暂不开放上传
  const canAttach = isStandalone ? !!item?.recordId : (!!item?.itemId && item?.source !== 'emergency_repair')

  const loadAttachments = async () => {
    if (!canAttach || !ownerId) { setAttachments([]); return }
    try {
      const res = isStandalone
        ? await overhaulApi.getAcceptanceRecordAttachments(ownerId)
        : await overhaulApi.getAcceptanceAttachments(ownerId)
      setAttachments(res.data || [])
    } catch { setAttachments([]) }
  }

  useEffect(() => {
    if (open && item) loadAttachments()
  }, [open, item])

  // 附件上传走验收单业务接口，返回附件记录（含 id），据此拼预览地址
  const uploadPdf = async (file) => {
    const formData = new FormData()
    formData.append('file', file)
    const res = isStandalone
      ? await overhaulApi.uploadAcceptanceRecordPdf(ownerId, formData)
      : await overhaulApi.uploadAcceptancePdf(ownerId, formData)
    const att = res?.data || {}
    if (!att.id) throw new Error('未返回附件记录')
    return {
      url: `/api/overhaul/acceptance/attachments/${att.id}/download`,
      fileName: att.fileName || file.name,
      fileSize: att.fileSize || file.size,
    }
  }

  const handleDelete = async (attId) => {
    try {
      await overhaulApi.deleteAcceptanceAttachment(attId)
      message.success('已删除')
      loadAttachments()
    } catch { message.error('删除失败') }
  }

  const handlePreview = (attId) => {
    window.open(`/api/overhaul/acceptance/attachments/${attId}/download`, '_blank')
  }

  const parseAcceptance = () => {
    if (!item?.acceptance) return {}
    try { return JSON.parse(item.acceptance) } catch { return {} }
  }
  const acc = parseAcceptance()

  // 统一空值展示；preWrap 用于多行内容（如工程量/验收范围）保留换行
  const renderValue = (value, preWrap = false) => {
    if (value === undefined || value === null || value === '') {
      return <Text type="secondary">-</Text>
    }
    return <span style={{ whiteSpace: preWrap ? 'pre-wrap' : undefined, wordBreak: 'break-word' }}>{value}</span>
  }

  // 区块标题：左侧蓝色竖条，统一各分组层级视觉
  const sectionTitle = (text) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 8px', fontWeight: 600, fontSize: 13 }}>
      <span style={{ width: 3, height: 14, background: '#1677ff', borderRadius: 2 }} />
      {text}
    </div>
  )

  const statusColor = item?.hasPdf ? 'green' : (item?.acceptance ? 'orange' : 'default')


  return (
    <Modal title="验收单详情" open={open} onCancel={onClose} footer={null} width={720} destroyOnHidden>
      <div style={{ paddingTop: 4 }}>
        {sectionTitle('基本信息')}
        <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="检修计划">{renderValue(item?.planName)}</Descriptions.Item>
          <Descriptions.Item label="检修设备">{renderValue(item?.deviceName)}</Descriptions.Item>
          <Descriptions.Item label="车间">{renderValue(item?.workshop)}</Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={statusColor}>{item?.statusLabel || '-'}</Tag>
          </Descriptions.Item>
        </Descriptions>

        {sectionTitle('工程与合同信息')}
        <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="工程名称">{renderValue(acc.projectName)}</Descriptions.Item>
          <Descriptions.Item label="合同编号">{renderValue(acc.contractNo)}</Descriptions.Item>
          <Descriptions.Item label="施工单位">{renderValue(item?.contractor)}</Descriptions.Item>
          <Descriptions.Item label="负责人">{renderValue(acc.leader)}</Descriptions.Item>
          <Descriptions.Item label="工程详细地址" span={2}>{renderValue(acc.address, true)}</Descriptions.Item>
        </Descriptions>

        {sectionTitle('验收信息')}
        <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="验收范围" span={2}>{renderValue(acc.quantity, true)}</Descriptions.Item>
          <Descriptions.Item label="开工日期">{renderValue(acc.startDate)}</Descriptions.Item>
          <Descriptions.Item label="竣工日期">{renderValue(acc.endDate)}</Descriptions.Item>
          <Descriptions.Item label="验收日期">{renderValue(acc.date)}</Descriptions.Item>
        </Descriptions>

        {sectionTitle('验收照片')}
        {Array.isArray(acc.photos) && acc.photos.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {acc.photos.map((p, i) => {
              const src = p?.dataUrl || p?.photoUrl || ''
              if (!src) return null
              return (
                <Image
                  key={p.uid || i}
                  src={src}
                  alt={p.name || p.photoName || `验收照片${i + 1}`}
                  width={96}
                  height={96}
                  style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #f0f0f0' }}
                />
              )
            })}
          </div>
        ) : (
          <div style={{ color: '#999', fontSize: 12, marginBottom: 16 }}>暂无验收照片</div>
        )}

        {sectionTitle('验收附件（PDF）')}
        {canAttach && canUpload ? (
          <SmartUploadZone
            accept=".pdf"
            acceptTypes={['application/pdf']}
            acceptExts={['.pdf']}
            maxSize={20 * 1024 * 1024}
            typeErrorMsg="仅支持 PDF 文件"
            sizeErrorMsg="文件不能超过 {max}"
            uploader={uploadPdf}
            onUploaded={loadAttachments}
            successMsg="上传成功"
            globalPaste
            height={96}
            text="拖拽 PDF 到此区域，或按 Ctrl+V 粘贴上传"
            hint="双击此区域选择文件；支持 PDF，单个 ≤ 20MB，可多选"
          />
        ) : (
          <div style={{ color: '#999', fontSize: 12, marginBottom: 16 }}>
            {canAttach ? '当前账号没有上传验收附件的权限' : '抢修外协验收单暂不支持在此上传附件'}
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          {attachments.length === 0 ? (
            <Empty description="暂无附件" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            attachments.map(att => (
              <div key={att.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                padding: '8px 12px', background: '#fafafa', border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 6 }}>
                <Text ellipsis style={{ flex: 1, minWidth: 0 }}>{att.fileName}</Text>
                <Space size={0}>
                  <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => handlePreview(att.id)}>预览</Button>
                  {canDeleteAttachment && (
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => handleDelete(att.id)} />
                  )}
                </Space>
              </div>
            ))
          )}
        </div>

      </div>
    </Modal>
  )
}
