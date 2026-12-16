import React, { useEffect, useState, useCallback, useRef, useImperativeHandle, forwardRef } from 'react'
import {
  Table, Button, Spin, Popconfirm, Tag, Typography, message
} from 'antd'
import {
  InboxOutlined, DeleteOutlined, FileTextOutlined,
  FilePdfOutlined, FileExcelOutlined, FileWordOutlined, FileImageOutlined,
  FileZipOutlined, FilePptOutlined, FileOutlined
} from '@ant-design/icons'
import { uploadApi } from '../../api'
import { documentApi } from '../../api/document'
import { useFileIntake } from '../../hooks/useFileIntake'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

// ─── 工具函数 ────────────────────────────────────────────────────────────
function formatFileSize(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function getFileIcon(mimeType, fileName) {
  const t = mimeType || ''
  const n = (fileName || '').toLowerCase()
  if (t.includes('pdf') || n.endsWith('.pdf')) return <FilePdfOutlined style={{ color: '#f5222d', fontSize: 18 }} />
  if (t.includes('word') || t.includes('document') || n.endsWith('.doc') || n.endsWith('.docx'))
    return <FileWordOutlined style={{ color: '#1677ff', fontSize: 18 }} />
  if (t.includes('excel') || t.includes('spreadsheet') || n.endsWith('.xls') || n.endsWith('.xlsx'))
    return <FileExcelOutlined style={{ color: '#52c41a', fontSize: 18 }} />
  if (t.includes('image') || n.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/))
    return <FileImageOutlined style={{ color: '#fa8c16', fontSize: 18 }} />
  if (t.includes('zip') || t.includes('compressed') || n.endsWith('.zip'))
    return <FileZipOutlined style={{ color: '#722ed1', fontSize: 18 }} />
  if (t.includes('powerpoint') || t.includes('presentation') || n.endsWith('.ppt') || n.endsWith('.pptx'))
    return <FilePptOutlined style={{ color: '#eb2f96', fontSize: 18 }} />
  if (n.endsWith('.dwg') || n.endsWith('.dxf'))
    return <FileTextOutlined style={{ color: '#1890ff', fontSize: 18 }} />
  return <FileOutlined style={{ color: '#8c8c8c', fontSize: 18 }} />
}

// ─── 组件 ──────────────────────────────────────────────────────────────────

const DocumentUploader = forwardRef(function DocumentUploader({ equipmentId, visible, onUploadStart, onUploadEnd }, ref) {
  const { hasPermission } = useAuth()
  const canUpload = hasPermission('equipment:create')
  const canDelete = hasPermission('equipment:delete')
  // 文档 API：统一使用设备文档 API（型号库已移除）
  const docApi = documentApi
  const [documents, setDocuments] = useState([])
  const [pendingFiles, setPendingFiles] = useState([])   // 新增模式：待上传文件队列
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [loading, setLoading] = useState(false)

  const fileInputRef = useRef()
  const dropZoneRef = useRef()

  // ─── 加载已有文档（编辑模式） ──────────────────────────────────────────
  const loadDocuments = useCallback(async () => {
    if (!equipmentId) return
    setLoading(true)
    try {
      const res = await docApi.list(equipmentId, { page: 1, pageSize: 200 })
      setDocuments(res.data?.records || [])
    } catch {
      message.error('加载技术文档失败')
    } finally {
      setLoading(false)
    }
  }, [equipmentId])

  // visible 变化时触发加载
  useEffect(() => {
    if (!visible) return
    if (equipmentId) {
      // 编辑模式：加载已有文档
      loadDocuments()
    } else {
      // 新增模式：清空状态
      setDocuments([])
      setPendingFiles([])
    }
  }, [visible, equipmentId, loadDocuments])

  // ─── 删除已有文档 ──────────────────────────────────────────────────────
  const handleDelete = async (doc) => {
    try {
      await docApi.delete(doc.id, 'admin')
      message.success('已删除')
      loadDocuments()
    } catch {
      message.error('删除失败')
    }
  }

  // ─── 从待上传队列移除 ──────────────────────────────────────────────────
  const handleRemovePending = (index) => {
    setPendingFiles(prev => prev.filter((_, i) => i !== index))
  }

  // ─── 文件上传逻辑 ──────────────────────────────────────────────────────
  const doUploadFile = async (file) => {
    setUploading(true)
    onUploadStart?.()
    try {
      const uploadRes = await uploadApi.upload(file, (e) => {
        if (e.total) {
          setUploadProgress(Math.round((e.loaded / e.total) * 100))
        }
      })
      const uploadData = uploadRes.data
      await docApi.save(equipmentId, {
        fileName: uploadData.fileName || file.name,
        displayName: uploadData.fileName || file.name,
        fileUrl: uploadData.url,
        fileSize: uploadData.fileSize || file.size,
        mimeType: file.type || null,
        permission: 'DOWNLOADABLE',
        createdBy: 'admin'
      })
      message.success(`「${file.name}」上传成功`)
      loadDocuments()
    } catch (err) {
      message.error(`「${file.name}」上传失败：${err?.response?.data?.message || err.message}`)
    } finally {
      setUploading(false)
      setUploadProgress(0)
      onUploadEnd?.()
    }
  }

  // 统一校验规则（与系统其他上传入口共用 useFileIntake）
  const { validateFiles } = useFileIntake({
    maxSize: 50 * 1024 * 1024,
    sizeErrorMsg: '超过 50MB 已跳过',
  })

  const handleSelectFiles = (fileList) => {
    const { valid: validFiles, errors } = validateFiles(Array.from(fileList || []))
    errors.forEach(e => message.warning(e))
    if (!validFiles.length) return

    if (equipmentId) {
      // 编辑模式：直接上传
      doUploadFile(validFiles[0]) // 单文件上传
    } else {
      // 新增模式：加入待上传队列
      setPendingFiles(prev => [...prev, ...validFiles])
      message.success(`已添加 ${validFiles.length} 个文件到待上传列表`)
    }
  }

  // ─── 粘贴上传 ──────────────────────────────────────────────────────────
  // 在上传区域获得焦点后按 Ctrl+V / Cmd+V 粘贴文件
  // 使用 item.kind === 'file' 判断，支持任意类型文件（图片/PDF/Word/Excel/DWG 等）
  // 粘贴纯文本或 HTML 字符串时 item.kind 非 'file'，不会触发上传
  const handlePaste = (e) => {
    const items = e.clipboardData?.items
    if (!items || !items.length) return
    const files = []
    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile()
        if (file) files.push(file)
      }
    }
    if (!files.length) return
    e.preventDefault()
    handleSelectFiles(files)
  }

  // ─── 暴露给父组件：提交待上传文件 ────────────────────────────────────
  useImperativeHandle(ref, () => ({
    async submitPendingUploads(newEquipmentId) {
      if (!pendingFiles.length || !newEquipmentId) return
      let ok = 0
      for (let i = 0; i < pendingFiles.length; i++) {
        const file = pendingFiles[i]
        try {
          const uploadRes = await uploadApi.upload(file, (e) => {
            if (e.total) {
              setUploadProgress(Math.round(((i + e.loaded / e.total) / pendingFiles.length) * 100))
            }
          })
          const uploadData = uploadRes.data
          await docApi.save(newEquipmentId, {
            fileName: uploadData.fileName || file.name,
            displayName: uploadData.fileName || file.name,
            fileUrl: uploadData.url,
            fileSize: uploadData.fileSize || file.size,
            mimeType: file.type || null,
            permission: 'DOWNLOADABLE',
            createdBy: 'admin'
          })
          ok++
        } catch (err) {
          message.error(`「${file.name}」上传失败：${err?.response?.data?.message || err.message}`)
        }
      }
      if (ok > 0) {
        message.success(`成功上传 ${ok} 个技术文档`)
      }
      setPendingFiles([])
      setUploadProgress(100)
    }
  }))

  // ─── 表格列定义 ────────────────────────────────────────────────────────
  const documentColumns = [
    {
      title: '文件',
      dataIndex: 'fileName',
      render: (text, record) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {getFileIcon(record.mimeType, record.fileName)}
          <Text ellipsis style={{ maxWidth: 200 }}>{record.displayName || record.fileName}</Text>
        </div>
      )
    },
    {
      title: '大小',
      dataIndex: 'fileSize',
      width: 100,
      render: v => formatFileSize(v)
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      width: 160,
      render: v => v || '-'
    },
    ...(canDelete ? [{
      title: '操作',
      width: 80,
      render: (_, record, index) => (
        <Popconfirm
          title="确认删除此文档？"
          onConfirm={() => handleDelete(record)}
          okType="danger"
          okText="删除"
          cancelText="取消"
        >
          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      )
    }] : [])
  ]

  const pendingColumns = [
    {
      title: '文件',
      dataIndex: 'name',
      render: (text, record) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {getFileIcon(record.type, record.name)}
          <Text ellipsis style={{ maxWidth: 200 }}>{record.name}</Text>
        </div>
      )
    },
    {
      title: '大小',
      dataIndex: 'size',
      width: 100,
      render: v => formatFileSize(v)
    },
    {
      title: '状态',
      width: 90,
      render: () => <Tag color="orange">待上传</Tag>
    },
    {
      title: '操作',
      width: 80,
      render: (_, __, index) => (
        <Popconfirm
          title="移除此文件？"
          onConfirm={() => handleRemovePending(index)}
          okType="danger"
          okText="移除"
          cancelText="取消"
        >
          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      )
    }
  ]

  // 编辑模式不显示 pending（pending 只在新增模式使用）
  const showPending = !equipmentId && pendingFiles.length > 0

  return (
    <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', background: '#fafafa' }}>
      {/* 上传区域 */}
      {canUpload && (
      <div
        ref={dropZoneRef}
        tabIndex={0}
        onPaste={handlePaste}
        style={{
          border: '2px dashed #d9d9d9', borderRadius: 8,
          padding: '16px 24px', textAlign: 'center',
          background: '#fff', transition: 'border-color 0.3s',
          cursor: uploading ? 'default' : 'pointer',
          marginBottom: 12,
          outline: 'none'
        }}
        onDragOver={e => {
          e.preventDefault()
          e.stopPropagation()
          if (dropZoneRef.current) dropZoneRef.current.style.borderColor = '#1677ff'
        }}
        onDragLeave={e => {
          e.stopPropagation()
          if (dropZoneRef.current) dropZoneRef.current.style.borderColor = '#d9d9d9'
        }}
        onDrop={e => {
          e.preventDefault()
          e.stopPropagation()
          if (dropZoneRef.current) dropZoneRef.current.style.borderColor = '#d9d9d9'
          if (!uploading) {
            const files = Array.from(e.dataTransfer.files || [])
            if (files.length) handleSelectFiles(files)
          }
        }}
        onClick={() => !uploading && fileInputRef.current?.click()}
      >
        {uploading ? (
          <div>
            <Spin />
            <div style={{ marginTop: 8, fontSize: 13, color: '#999' }}>
              正在上传... {uploadProgress}%
            </div>
          </div>
        ) : (
          <div>
            <InboxOutlined style={{ fontSize: 36, color: '#1677ff' }} />
            <div style={{ marginTop: 8, fontSize: 14, fontWeight: 500 }}>
              拖拽文件到此处上传，或点击选择
            </div>
            <div style={{ marginTop: 4, fontSize: 12, color: '#999' }}>
              支持：图片/Word/Excel/PDF/DWG/DXF/ZIP/TXT/PPT，单文件最大 50MB
            </div>
            <div style={{ marginTop: 2, fontSize: 12, color: '#999' }}>
              也可点击此区域后按 Ctrl+V 粘贴文件
            </div>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={e => {
            const files = Array.from(e.target.files || [])
            if (files.length) handleSelectFiles(files)
            e.target.value = ''
          }}
        />
      </div>
      )}

      {/* 文档列表 */}
      <Spin spinning={loading}>
        {showPending && (
          <div style={{ marginBottom: 12 }}>
            <Text type="secondary" style={{ fontSize: 12, marginBottom: 4, display: 'block' }}>
              待上传文件（保存设备后将自动上传）
            </Text>
            <Table
              size="small"
              rowKey={(record) => record.uid || `pending-${record.name}-${record.lastModified}`}
              columns={pendingColumns}
              dataSource={pendingFiles}
              pagination={false}
              locale={{ emptyText: '暂无待上传文件' }}
            />
          </div>
        )}

        {equipmentId && (
          <div>
            <Table
              size="small"
              rowKey="id"
              columns={documentColumns}
              dataSource={documents}
              pagination={false}
              locale={{ emptyText: '暂无技术文档' }}
            />
          </div>
        )}

        {!equipmentId && !showPending && (
          <div style={{ textAlign: 'center', color: '#bfbfbf', padding: '16px 0', fontSize: 12 }}>
            请先上传技术文档（设备保存后将自动上传）
          </div>
        )}
      </Spin>
    </div>
  )
})

export default DocumentUploader
