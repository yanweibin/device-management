import React, { useState, useEffect } from 'react'
import { Modal, Spin, Progress, Empty, Button, Typography } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'

/**
 * 根据文件名和 MIME 类型判断文件类型
 * @param {{ fileName?: string, mimeType?: string }} file
 * @returns {'image'|'pdf'|'word'|'excel'|'ppt'|'other'}
 */
export function getFileType(file) {
  if (!file) return 'other'
  const name = (file.fileName || '').toLowerCase()
  const mime = (file.mimeType || '').toLowerCase()
  if (mime.startsWith('image/') || name.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/)) return 'image'
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (mime.includes('word') || mime.includes('document') || name.match(/\.(doc|docx)$/)) return 'word'
  if (mime.includes('excel') || mime.includes('spreadsheet') || name.match(/\.(xls|xlsx)$/)) return 'excel'
  if (mime.includes('powerpoint') || mime.includes('presentation') || name.match(/\.(ppt|pptx)$/)) return 'ppt'
  return 'other'
}

/**
 * 文件预览弹窗 —— 通用组件，支持图片/PDF/Word/Excel/PPT 在线预览
 * 
 * 两种用法：
 * 1. 传入 previewUrl（绝对 URL 或接口路径），组件内部 iframe/img 加载
 * 2. 传入 fileId + apiPrefix，自动拼接 /api/doc-view/{apiPrefix}/{fileId}
 *
 * @param {{
 *   open: boolean,
 *   file: { fileName?: string, mimeType?: string, fileUrl?: string, id?: number },
 *   previewUrl?: string,
 *   onClose: () => void,
 *   title?: string,
 * }} props
 */
export default function FilePreviewModal({ open, file, previewUrl, onClose, title }) {
  if (!file) return null
  const fileType = getFileType(file)
  const fileName = file.displayName || file.fileName || ''
  const url = previewUrl || (file.fileUrl || '')
  const isOffice = fileType === 'word' || fileType === 'excel' || fileType === 'ppt'
  const [loading, setLoading] = useState(true)
  const [progress, setProgress] = useState(0)

  // 打开/切换文档时重置 loading
  useEffect(() => {
    if (open) {
      setLoading(true)
      setProgress(0)
    }
  }, [open, file?.id])

  // 模拟进度条（Office 文件转换需要时间）
  useEffect(() => {
    if (!open || !loading || !isOffice) return
    const timer = setInterval(() => {
      setProgress(prev => {
        if (prev >= 90) return prev
        const delta = prev < 30 ? 5 : prev < 60 ? 3 : prev < 80 ? 1.5 : 0.5
        return Math.min(prev + delta, 90)
      })
    }, 400)
    return () => clearInterval(timer)
  }, [open, loading, isOffice])

  const handleIframeLoad = () => {
    setProgress(100)
    setTimeout(() => setLoading(false), 300)
  }

  const renderContent = () => {
    switch (fileType) {
      case 'image':
        return (
          <div style={{ textAlign: 'center' }}>
            {loading && (
              <div style={{ padding: '60px 0' }}>
                <Spin size="large" />
                <div style={{ fontSize: 14, color: '#1677ff', marginTop: 12 }}>加载图片...</div>
              </div>
            )}
            <img src={url} alt={fileName}
              style={{ maxWidth: '100%', maxHeight: 'calc(100vh - 180px)', display: loading ? 'none' : 'block', margin: '0 auto' }}
              onLoad={() => setLoading(false)} />
          </div>
        )
      case 'pdf':
        return (
          <div style={{ position: 'relative' }}>
            {loading && (
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', background: '#fafafa', zIndex: 1, gap: 16
              }}>
                <Spin size="large" />
                <div style={{ fontSize: 15, color: '#1677ff', fontWeight: 500 }}>加载 PDF...</div>
                <Progress percent={progress} status="active" style={{ width: 300 }}
                  strokeColor={{ from: '#108ee9', to: '#87d068' }} format={(p) => `${p}%`} />
              </div>
            )}
            <iframe src={url}
              style={{ width: '100%', height: 'calc(100vh - 180px)', border: '1px solid #e8e8e8', borderRadius: 4 }}
              title="PDF Preview"
              onLoad={handleIframeLoad} />
          </div>
        )
      case 'word':
      case 'excel':
      case 'ppt':
        return (
          <div style={{ position: 'relative' }}>
            {loading && (
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', background: '#fafafa', zIndex: 1,
                borderRadius: 4, minHeight: 400, gap: 16
              }}>
                <Spin size="large" />
                <div style={{ fontSize: 15, color: '#1677ff', fontWeight: 500 }}>
                  {progress < 50 ? '正在转换文件格式...' : '正在渲染预览...'}
                </div>
                <Progress percent={Math.round(progress)} status="active"
                  style={{ width: 360 }}
                  strokeColor={{ from: '#1677ff', to: '#52c41a' }}
                  format={(p) => `${p}%`} />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  首次转换需初始化 LibreOffice 引擎，大约需要 30-60 秒
                </Typography.Text>
              </div>
            )}
            <iframe src={url}
              style={{ width: '100%', height: 'calc(100vh - 180px)', border: '1px solid #e8e8e8', borderRadius: 4 }}
              title="Office Preview"
              onLoad={handleIframeLoad} />
          </div>
        )
      default:
        return (
          <Empty description="此文件格式暂不支持在线预览">
            {file.fileUrl && (
              <Button type="primary" icon={<DownloadOutlined />}
                onClick={() => window.open(file.fileUrl)}>下载查看</Button>
            )}
          </Empty>
        )
    }
  }

  return (
    <Modal
      title={title || fileName}
      open={open}
      onCancel={onClose}
      footer={null}
      width="90%"
      style={{ top: 20 }}
      destroyOnHidden
    >
      {renderContent()}
    </Modal>
  )
}
