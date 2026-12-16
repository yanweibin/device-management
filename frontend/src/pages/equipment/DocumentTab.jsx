import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  Card, Table, Button, Tag, Space, Modal, Input, Select, Popconfirm,
  Spin, Empty, Typography, Dropdown, Tooltip, message, Upload, Badge, Progress,
  Descriptions, Divider, Image as AntImage
} from 'antd'
import {
  UploadOutlined, FileTextOutlined, DownloadOutlined, DeleteOutlined,
  EyeOutlined, EditOutlined, HistoryOutlined, AuditOutlined,
  FilePdfOutlined, FileExcelOutlined, FileWordOutlined, FileImageOutlined,
  FileZipOutlined, FilePptOutlined, FileOutlined, LockOutlined,
  UnlockOutlined, InboxOutlined, TagOutlined, FilterOutlined,
  PlusOutlined, CloseOutlined, ArrowLeftOutlined
} from '@ant-design/icons'
import { genericDocumentApi } from '../../api/generic-document'
import { uploadApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import FilePreviewModal from '../../components/FilePreviewModal'
import { useAuth } from '../../contexts/AuthContext'

const { Text, Title } = Typography
const { Dragger } = Upload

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
  if (t.includes('pdf') || n.endsWith('.pdf')) return <FilePdfOutlined style={{ color: '#f5222d', fontSize: 20 }} />
  if (t.includes('word') || t.includes('document') || n.endsWith('.doc') || n.endsWith('.docx'))
    return <FileWordOutlined style={{ color: '#1677ff', fontSize: 20 }} />
  if (t.includes('excel') || t.includes('spreadsheet') || n.endsWith('.xls') || n.endsWith('.xlsx'))
    return <FileExcelOutlined style={{ color: '#52c41a', fontSize: 20 }} />
  if (t.includes('image') || n.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/))
    return <FileImageOutlined style={{ color: '#fa8c16', fontSize: 20 }} />
  if (t.includes('zip') || t.includes('compressed') || n.endsWith('.zip'))
    return <FileZipOutlined style={{ color: '#722ed1', fontSize: 20 }} />
  if (t.includes('powerpoint') || t.includes('presentation') || n.endsWith('.ppt') || n.endsWith('.pptx'))
    return <FilePptOutlined style={{ color: '#eb2f96', fontSize: 20 }} />
  if (n.endsWith('.dwg') || n.endsWith('.dxf'))
    return <FileTextOutlined style={{ color: '#1890ff', fontSize: 20 }} />
  return <FileOutlined style={{ color: '#8c8c8c', fontSize: 20 }} />
}

// ─── 版本历史弹窗 ────────────────────────────────────────────────────────
function VersionModal({ open, documentId, onClose, ownerType = 'EQUIPMENT' }) {
  const [versions, setVersions] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !documentId) return
    setLoading(true)
    genericDocumentApi.versions(ownerType, documentId)
      .then(res => setVersions(res.data || []))
      .catch(() => message.error('加载版本历史失败'))
      .finally(() => setLoading(false))
  }, [open, documentId, ownerType])

  return (
    <Modal
      title="版本历史"
      open={open}
      onCancel={onClose}
      footer={null}
      width={700}
    >
      <Spin spinning={loading}>
        {versions.length === 0 ? (
          <Empty description="暂无版本记录" />
        ) : (
          <Table
            size="small"
            rowKey="id"
            pagination={false}
            columns={[
              {
                title: '版本',
                dataIndex: 'versionNum',
                width: 70,
                render: v => <Tag color="blue">v{v}</Tag>
              },
              { title: '文件名', dataIndex: 'fileName', ellipsis: true },
              {
                title: '大小',
                dataIndex: 'fileSize',
                width: 90,
                render: v => formatFileSize(v)
              },
              { title: '变更说明', dataIndex: 'changeNote', width: 150, ellipsis: true,
                render: v => v || <Text type="secondary">-</Text> },
              { title: '上传人', dataIndex: 'createdBy', width: 80 },
              {
                title: '时间',
                dataIndex: 'createdAt',
                width: 160,
                render: v => v
              }
            ]}
            dataSource={versions}
          />
        )}
      </Spin>
    </Modal>
  )
}

// ─── 操作日志弹窗 ────────────────────────────────────────────────────────
function LogModal({ open, documentId, onClose, ownerType = 'EQUIPMENT' }) {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !documentId) return
    setLoading(true)
    genericDocumentApi.logs(ownerType, documentId)
      .then(res => setLogs(res.data || []))
      .catch(() => message.error('加载操作日志失败'))
      .finally(() => setLoading(false))
  }, [open, documentId, ownerType])

  const actionColors = {
    UPLOAD: 'blue', DOWNLOAD: 'green', PREVIEW: 'cyan',
    DELETE: 'red', RENAME: 'orange', PERMISSION_CHANGE: 'purple',
    VERSION_UPLOAD: 'geekblue'
  }
  const actionLabels = {
    UPLOAD: '上传', DOWNLOAD: '下载', PREVIEW: '预览',
    DELETE: '删除', RENAME: '重命名', PERMISSION_CHANGE: '权限变更',
    VERSION_UPLOAD: '版本更新'
  }

  return (
    <Modal
      title="操作日志"
      open={open}
      onCancel={onClose}
      footer={null}
      width={700}
    >
      <Spin spinning={loading}>
        {logs.length === 0 ? (
          <Empty description="暂无操作记录" />
        ) : (
          <Table
            size="small"
            rowKey="id"
            pagination={false}
            columns={[
              {
                title: '操作',
                dataIndex: 'action',
                width: 90,
                render: v => <Tag color={actionColors[v] || 'default'}>{actionLabels[v] || v}</Tag>
              },
              { title: '详情', dataIndex: 'detail', ellipsis: true },
              { title: '操作人', dataIndex: 'operator', width: 80 },
              { title: 'IP', dataIndex: 'ipAddress', width: 120, render: v => v || '-' },
              {
                title: '时间',
                dataIndex: 'createdAt',
                width: 160,
                render: v => v
              }
            ]}
            dataSource={logs}
          />
        )}
      </Spin>
    </Modal>
  )
}

// ─── 主组件 ──────────────────────────────────────────────────────────────
export default function DocumentTab({ equipmentId }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('equipment:create')
  const canUpdate = hasPermission('equipment:update')
  const canDelete = hasPermission('equipment:delete')
  const ownerType = 'EQUIPMENT'
  const [documents, setDocuments] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [tagFilter, setTagFilter] = useState(null)
  const [newTagVisible, setNewTagVisible] = useState(false)
  const [newTagName, setNewTagName] = useState('')

  // 标签列表
  const [tags, setTags] = useState([])

  // 上传
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)

  // 弹窗状态
  const [renameModal, setRenameModal] = useState({ open: false, doc: null })
  const [versionModal, setVersionModal] = useState({ open: false, documentId: null })
  const [logModal, setLogModal] = useState({ open: false, documentId: null })
  const [previewModal, setPreviewModal] = useState({ open: false, doc: null })
  const [versionUploadModal, setVersionUploadModal] = useState({ open: false, doc: null, file: null, note: '' })

  // 表单值
  const [renameValue, setRenameValue] = useState('')
  const [remarkValue, setRemarkValue] = useState('')

  const fileInputRef = useRef()

  // 加载文档列表
  const loadDocuments = useCallback(async () => {
    if (!equipmentId) return
    setLoading(true)
    try {
      const params = { page, pageSize }
      if (tagFilter) params.tagId = tagFilter
      const res = await genericDocumentApi.list(ownerType, equipmentId, params)
      setDocuments(res.data?.records || [])
      setTotal(res.data?.total || 0)
    } catch { message.error('加载文档失败') }
    finally { setLoading(false) }
  }, [equipmentId, ownerType, page, pageSize, tagFilter])

  // 加载标签
  const loadTags = useCallback(async () => {
    try {
      const res = await genericDocumentApi.tags(ownerType)
      setTags(res.data || [])
    } catch { /* 静默失败 */ }
  }, [ownerType])

  useEffect(() => { loadDocuments(); loadTags() }, [loadDocuments, loadTags])

  // ─── 文件上传 ──────────────────────────────────────────────────────────
  // 统一校验规则（与系统其他上传入口共用 useFileIntake）
  const { validateFiles } = useFileIntake({
    maxSize: 50 * 1024 * 1024,
    sizeErrorMsg: '超过 50MB 已跳过',
  })

  const doUploadFiles = async (files) => {
    const { valid: validFiles, errors } = validateFiles(Array.from(files || []))
    errors.forEach(e => message.warning(e))
    if (!validFiles.length) return

    setUploading(true)
    let ok = 0
    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i]
      setUploadProgress(Math.round((i / validFiles.length) * 100))
      try {
        const uploadRes = await uploadApi.upload(file, (e) => {
          if (e.total) {
            setUploadProgress(Math.round(((i + e.loaded / e.total) / validFiles.length) * 100))
          }
        })
        const uploadData = uploadRes.data
        await genericDocumentApi.upload(ownerType, equipmentId, {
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
    setUploadProgress(100)
    if (ok > 0) {
      message.success(`成功上传 ${ok} 个文件`)
      setPage(1)
      await loadDocuments()
    }
    setUploading(false)
    setUploadProgress(0)
  }

  // ─── 操作处理 ──────────────────────────────────────────────────────────
  const handleRenameOpen = (doc) => {
    setRenameModal({ open: true, doc })
    setRenameValue(doc.displayName || doc.fileName)
    setRemarkValue(doc.remark || '')
  }

  const handleRenameSubmit = async () => {
    const doc = renameModal.doc
    if (!doc || !renameValue.trim()) return
    try {
      await genericDocumentApi.update(ownerType, doc.id, {
        displayName: renameValue.trim(),
        remark: remarkValue.trim(),
        createdBy: 'admin'
      })
      message.success('已更新')
      setRenameModal({ open: false, doc: null })
      loadDocuments()
    } catch { message.error('更新失败') }
  }

  const handleDelete = async (doc) => {
    try {
      await genericDocumentApi.delete(ownerType, doc.id, { operator: 'admin' })
      message.success('已删除')
      loadDocuments()
    } catch { message.error('删除失败') }
  }

  const handleDownload = async (doc) => {
    try {
      await genericDocumentApi.logDownload(ownerType, doc.id, { operator: 'admin' })
    } catch { /* 日志记录失败不影响下载 */ }
    window.open(doc.fileUrl, '_blank')
  }

  const handlePreview = async (doc) => {
    setPreviewModal({ open: true, doc })
    try {
      await genericDocumentApi.logPreview(ownerType, doc.id, { operator: 'admin' })
    } catch { /* 忽略 */ }
  }

  // 预览 URL
  const getDocPreviewUrl = (doc) => {
    if (!doc?.id) return doc?.fileUrl
    return '/api/doc-view/' + doc.id
  }

  const handlePermissionToggle = async (doc) => {
    const newPerm = doc.permission === 'VIEW_ONLY' ? 'DOWNLOADABLE' : 'VIEW_ONLY'
    try {
      await genericDocumentApi.updatePermission(ownerType, doc.id, { permission: newPerm, operator: 'admin' })
      message.success(`权限已改为：${newPerm === 'VIEW_ONLY' ? '仅查看' : '可下载'}`)
      loadDocuments()
    } catch { message.error('操作失败') }
  }

  const handleTagChange = async (docId, tagId) => {
    try {
      await genericDocumentApi.update(ownerType, docId, { tagId, createdBy: 'admin' })
      message.success('标签已更新')
      loadDocuments()
    } catch { message.error('更新失败') }
  }

  // ─── 版本上传 ──────────────────────────────────────────────────────────
  const handleVersionUploadOpen = (doc) => {
    setVersionUploadModal({ open: true, doc, file: null, note: '' })
  }

  const handleVersionUpload = async () => {
    const { doc, file, note } = versionUploadModal
    if (!file) { message.warning('请选择文件'); return }
    setUploading(true)
    try {
      const uploadRes = await uploadApi.upload(file)
      const uploadData = uploadRes.data
      await genericDocumentApi.uploadVersion(ownerType, doc.id, {
        fileName: uploadData.fileName || file.name,
        fileUrl: uploadData.url,
        fileSize: uploadData.fileSize || file.size,
        fileHash: null,
        changeNote: note || null,
        operator: 'admin'
      })
      message.success('新版本已上传')
      setVersionUploadModal({ open: false, doc: null, file: null, note: '' })
      loadDocuments()
    } catch { message.error('上传失败') }
    finally { setUploading(false) }
  }

  // ─── 表格列定义 ────────────────────────────────────────────────────────
  const columns = [
    {
      title: '文件',
      dataIndex: 'fileName',
      width: 280,
      render: (text, record) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {getFileIcon(record.mimeType, record.fileName)}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {record.displayName || record.fileName}
            </div>
            <div style={{ fontSize: 12, color: '#999' }}>
              {formatFileSize(record.fileSize)}
              {record.currentVersion > 1 && (
                <Tag color="geekblue" style={{ marginLeft: 4, fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>
                  v{record.currentVersion}
                </Tag>
              )}
            </div>
          </div>
        </div>
      )
    },
    {
      title: '分类标签',
      dataIndex: 'tagId',
      width: 130,
      render: (tagId, record) => (
        <Select
          size="small"
          placeholder="选择标签"
          style={{ width: 110 }}
          value={tagId}
          allowClear
          disabled={!canUpdate}
          onChange={v => handleTagChange(record.id, v || null)}
          options={tags.map(t => ({
            value: t.id,
            label: <span><Tag color={t.tagColor} style={{ marginRight: 0 }}>{t.tagName}</Tag></span>
          }))}
        />
      )
    },
    {
      title: '权限',
      dataIndex: 'permission',
      width: 80,
      render: (v, record) => (
        <Tooltip title={v === 'VIEW_ONLY' ? '仅查看（点击切换）' : '可下载（点击切换）'}>
          <Tag
            color={v === 'VIEW_ONLY' ? 'default' : 'success'}
            style={{ cursor: canUpdate ? 'pointer' : 'default' }}
            icon={v === 'VIEW_ONLY' ? <LockOutlined /> : <UnlockOutlined />}
            onClick={() => { if (canUpdate) handlePermissionToggle(record) }}
          >
            {v === 'VIEW_ONLY' ? '仅看' : '可下'}
          </Tag>
        </Tooltip>
      )
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      width: 160,
      render: v => v
    },
    {
      title: '操作',
      width: 200,
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="预览">
            <Button size="small" type="text" icon={<EyeOutlined />}
              onClick={() => handlePreview(record)} />
          </Tooltip>
          <Tooltip title="下载">
            <Button size="small" type="text" icon={<DownloadOutlined />}
              onClick={() => handleDownload(record)} />
          </Tooltip>
          {canUpdate && (
            <Tooltip title="重命名">
              <Button size="small" type="text" icon={<EditOutlined />}
                onClick={() => handleRenameOpen(record)} />
            </Tooltip>
          )}
          <Tooltip title="版本历史">
            <Button size="small" type="text" icon={<HistoryOutlined />}
              onClick={() => setVersionModal({ open: true, documentId: record.id })} />
          </Tooltip>
          <Tooltip title="操作日志">
            <Button size="small" type="text" icon={<AuditOutlined />}
              onClick={() => setLogModal({ open: true, documentId: record.id })} />
          </Tooltip>
          {canCreate && (
            <Tooltip title="上传新版本">
              <Button size="small" type="text" icon={<PlusOutlined />}
                onClick={() => handleVersionUploadOpen(record)} />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm title="确认删除此文档？" onConfirm={() => handleDelete(record)}
              okType="danger" okText="删除" cancelText="取消">
              <Tooltip title="删除">
                <Button size="small" type="text" danger icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  return (
    <div>
      {/* 上传区域 */}
      {canCreate && (
      <Card size="small" style={{ marginBottom: 16, borderRadius: 8 }}
        styles={{ body: { padding: 12 } }}>
        <div style={{
          border: '2px dashed #d9d9d9', borderRadius: 8,
          padding: '16px 24px', textAlign: 'center',
          background: '#fafafa', transition: 'border-color 0.3s',
          cursor: uploading ? 'default' : 'pointer', outline: 'none'
        }}
          tabIndex={0}
          onDragOver={e => { e.preventDefault(); e.currentTarget.style.borderColor = '#1677ff' }}
          onDragLeave={e => { e.currentTarget.style.borderColor = '#d9d9d9' }}
          onDrop={e => {
            e.preventDefault()
            e.currentTarget.style.borderColor = '#d9d9d9'
            if (!uploading) {
              const files = Array.from(e.dataTransfer.files || [])
              if (files.length) doUploadFiles(files)
            }
          }}
          onClick={() => !uploading && fileInputRef.current?.click()}
          onPaste={(e) => {
            if (uploading) return
            const files = []
            for (const item of (e.clipboardData?.items || [])) {
              if (item.kind === 'file') { const f = item.getAsFile(); if (f) files.push(f) }
            }
            if (files.length) { e.preventDefault(); doUploadFiles(files) }
          }}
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
                支持：图片/Word/Excel/PDF/DWG/DXF/ZIP/TXT/PPT，单文件最大 50MB，可多选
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
              if (files.length) doUploadFiles(files)
              e.target.value = ''
            }}
          />
        </div>
      </Card>
      )}

      {/* 标签筛选 + 文档列表 */}
      <Card size="small" style={{ borderRadius: 8 }}>
        {/* 筛选行 */}
        <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <FilterOutlined style={{ color: '#999' }} />
          <Text type="secondary">分类筛选：</Text>
          <Tag
            style={{ cursor: 'pointer' }}
            color={tagFilter === null ? 'blue' : 'default'}
            onClick={() => setTagFilter(null)}
          >
            全部
          </Tag>
          {tags.map(tag => (
            <Tag
              key={tag.id}
              style={{ cursor: 'pointer' }}
              color={tagFilter === tag.id ? undefined : undefined}
              onClick={() => setTagFilter(tagFilter === tag.id ? null : tag.id)}
              closable={canDelete}
              onClose={(e) => {
                e.preventDefault()
                if (!canDelete) return
                Modal.confirm({ title: `删除标签「${tag.tagName}」？`, content: '不会删除已关联的文档', onOk: () => genericDocumentApi.deleteTag(tag.id).then(() => loadTags()) })
              }}
            >
              {tagFilter === tag.id ? (
                <span style={{ color: tag.tagColor, fontWeight: 500 }}>● {tag.tagName}</span>
              ) : (
                <span>{tag.tagName}</span>
              )}
            </Tag>
          ))}
          {canCreate && (
            <Button type="dashed" size="small" icon={<PlusOutlined />}
              onClick={() => { setNewTagName(''); setNewTagVisible(true) }}
            >新建标签</Button>
          )}
        </div>

        {/* 文档表格 */}
        <Table
          size="middle"
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={documents}
          locale={{ emptyText: <Empty description="暂无技术文档，请拖拽上传" /> }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            showTotal: t => `共 ${t} 个文档`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps) }
          }}
        />
      </Card>

      {/* ─── 弹窗 ────────────────────────────────────────────────────── */}

      {/* 重命名弹窗 */}
      <Modal
        title="编辑文档信息"
        open={renameModal.open}
        onOk={handleRenameSubmit}
        onCancel={() => setRenameModal({ open: false, doc: null })}
        okText="确定"
        cancelText="取消"
      >
        <div style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 6, fontWeight: 500 }}>显示名称</div>
          <Input value={renameValue} onChange={e => setRenameValue(e.target.value)} />
        </div>
        <div>
          <div style={{ marginBottom: 6, fontWeight: 500 }}>备注说明</div>
          <Input.TextArea value={remarkValue} onChange={e => setRemarkValue(e.target.value)}
            rows={3} placeholder="可填写文档描述" />
        </div>
      </Modal>

      {/* 版本上传弹窗 */}
      <Modal
        title={`上传新版本：${versionUploadModal.doc?.displayName || versionUploadModal.doc?.fileName || ''}`}
        open={versionUploadModal.open}
        onOk={handleVersionUpload}
        onCancel={() => setVersionUploadModal({ open: false, doc: null, file: null, note: '' })}
        confirmLoading={uploading}
        okText="上传"
        cancelText="取消"
        okButtonProps={{ disabled: !versionUploadModal.file }}
      >
        <div style={{ marginBottom: 16 }}>
          <Button icon={<UploadOutlined />}
            onClick={() => {
              const input = document.createElement('input')
              input.type = 'file'
              input.onchange = (e) => {
                const f = e.target.files?.[0]
                if (f) setVersionUploadModal(prev => ({ ...prev, file: f }))
              }
              input.click()
            }}>
            选择文件
          </Button>
          {versionUploadModal.file && (
            <div style={{ marginTop: 8, padding: 8, background: '#f6f8fa', borderRadius: 4 }}>
              <FileTextOutlined style={{ marginRight: 6 }} />
              {versionUploadModal.file.name} ({formatFileSize(versionUploadModal.file.size)})
            </div>
          )}
        </div>
        <div>
          <div style={{ marginBottom: 6, fontWeight: 500 }}>变更说明（可选）</div>
          <Input.TextArea
            value={versionUploadModal.note}
            onChange={e => setVersionUploadModal(prev => ({ ...prev, note: e.target.value }))}
            rows={2}
            placeholder="描述本次版本的变更内容"
          />
        </div>
      </Modal>

      {/* 版本历史弹窗 */}
      <VersionModal
        open={versionModal.open}
        documentId={versionModal.documentId}
        ownerType={ownerType}
        onClose={() => setVersionModal({ open: false, documentId: null })}
      />

      {/* 操作日志弹窗 */}
      <LogModal
        open={logModal.open}
        documentId={logModal.documentId}
        ownerType={ownerType}
        onClose={() => setLogModal({ open: false, documentId: null })}
      />

      {/* 预览弹窗 */}
      <FilePreviewModal
        open={previewModal.open}
        file={previewModal.doc}
        previewUrl={previewModal.doc ? getDocPreviewUrl(previewModal.doc) : ''}
        onClose={() => setPreviewModal({ open: false, doc: null })}
      />

      <Modal
        title="新建分类标签"
        open={newTagVisible}
        destroyOnClose
        onCancel={() => setNewTagVisible(false)}
        onOk={async () => {
          if (!newTagName.trim()) { message.warning('请输入标签名称'); return }
          try {
            await genericDocumentApi.createTag(newTagName.trim(), '#1677ff')
            message.success('标签已创建')
            setNewTagVisible(false)
            setNewTagName('')
            loadTags()
          } catch (err) {
            message.error('创建失败: ' + (err.message || '未知错误'))
          }
        }}
      >
        <Input placeholder="标签名称（如：技术文档、操作手册）" value={newTagName} onChange={e => setNewTagName(e.target.value)} autoFocus />
      </Modal>
    </div>
  )
}
