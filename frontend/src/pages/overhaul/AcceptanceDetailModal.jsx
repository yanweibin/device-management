import React, { useState, useEffect } from 'react'
import { Modal, Descriptions, Button, Upload, Space, Tag, message, Typography, Empty } from 'antd'
import { UploadOutlined, EyeOutlined, DeleteOutlined, DownloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { overhaulApi } from '../../api/overhaul'

const { Text } = Typography

export default function AcceptanceDetailModal({ open, onClose, item }) {
  const [attachments, setAttachments] = useState([])
  const [loading, setLoading] = useState(false)

  const loadAttachments = async () => {
    if (!item?.itemId) return
    try {
      const res = await overhaulApi.getAcceptanceAttachments(item.itemId)
      setAttachments(res.data || [])
    } catch { setAttachments([]) }
  }

  useEffect(() => {
    if (open && item) loadAttachments()
  }, [open, item])

  const handleUpload = async (file) => {
    const formData = new FormData()
    formData.append('file', file)
    try {
      await overhaulApi.uploadAcceptancePdf(item.itemId, formData)
      message.success('上传成功')
      loadAttachments()
    } catch { message.error('上传失败') }
    return false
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

  const handleExport = async () => {
    if (!item?.acceptance) { message.warning('暂无验收数据'); return }
    try {
      const data = JSON.parse(item.acceptance)
      const exportData = {
        施工单位: data.contractor || '',
        负责人: data.leader || '',
        工程名称: data.projectName || '',
        合同编号: data.contractNo || '',
        工程详细地址: data.address || '',
        验收范围: data.quantity || '',
        开工日期: data.startDate || '',
        竣工日期: data.endDate || '',
        验收日期: data.date || '',
        工程量: data.quantity || '',
      };
      (data.photos || []).slice(0, 6).forEach((p, i) => { exportData[`照片${i + 1}`] = p.dataUrl || '' })
      const blob = await overhaulApi.exportAcceptance(item.itemId, exportData)
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a'); link.href = url
      const fname = (acc.contractNo ? acc.contractNo + '_' : '')
        + (item.contractor ? item.contractor + '_' : '') + '验收单.docx'
      link.download = fname; link.click()
      window.URL.revokeObjectURL(url)
    } catch { message.error('导出失败') }
  }

  const parseAcceptance = () => {
    if (!item?.acceptance) return {}
    try { return JSON.parse(item.acceptance) } catch { return {} }
  }
  const acc = parseAcceptance()

  return (
    <Modal title="验收单详情" open={open} onCancel={onClose} footer={null} width={720} destroyOnHidden>
      <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
        <Descriptions.Item label="检修计划">{item?.planName || '-'}</Descriptions.Item>
        <Descriptions.Item label="检修设备">{item?.deviceName || '-'}</Descriptions.Item>
        <Descriptions.Item label="车间">{item?.workshop || '-'}</Descriptions.Item>
        <Descriptions.Item label="施工单位">{item?.contractor || '-'}</Descriptions.Item>
        <Descriptions.Item label="工程名称">{acc.projectName || '-'}</Descriptions.Item>
        <Descriptions.Item label="合同编号">{acc.contractNo || '-'}</Descriptions.Item>
        <Descriptions.Item label="工程详细地址">{acc.address || '-'}</Descriptions.Item>
        <Descriptions.Item label="验收范围">{acc.quantity || '-'}</Descriptions.Item>
        <Descriptions.Item label="开工日期">{acc.startDate || acc.startDate || '-'}</Descriptions.Item>
        <Descriptions.Item label="竣工日期">{acc.endDate || '-'}</Descriptions.Item>
        <Descriptions.Item label="验收日期">{acc.date || '-'}</Descriptions.Item>
        <Descriptions.Item label="负责人">{acc.leader || '-'}</Descriptions.Item>
        <Descriptions.Item label="状态" span={2}>
          <Tag color={item?.hasPdf ? 'green' : (item?.acceptance ? 'orange' : 'default')}>
            {item?.statusLabel || '-'}
          </Tag>
        </Descriptions.Item>
      </Descriptions>

      <div style={{ marginBottom: 8, fontWeight: 600 }}>验收附件（PDF）</div>
      <Upload beforeUpload={handleUpload} accept=".pdf" showUploadList={false}>
        <Button icon={<UploadOutlined />}>上传 PDF 附件</Button>
      </Upload>

      <div style={{ marginTop: 12 }}>
        {attachments.length === 0 ? (
          <Empty description="暂无附件" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          attachments.map(att => (
            <div key={att.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '6px 12px', background: '#fafafa', borderRadius: 4, marginBottom: 6 }}>
              <Text>{att.fileName}</Text>
              <Space>
                <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => handlePreview(att.id)}>预览</Button>
                <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => handleDelete(att.id)} />
              </Space>
            </div>
          ))
        )}
      </div>

      <div style={{ marginTop: 16, textAlign: 'right' }}>
        <Button icon={<DownloadOutlined />} onClick={handleExport}>导出验收单 Word</Button>
      </div>
    </Modal>
  )
}
