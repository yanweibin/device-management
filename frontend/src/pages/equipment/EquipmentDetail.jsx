import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Card, Descriptions, Tag, Table, Button, Tabs, Space,
  Spin, Empty, Typography, Row, Col, Badge, Tooltip,
  Popconfirm, Radio, message, Image as AntImage, Modal,
  Select, Breadcrumb, Form, DatePicker, Input
} from 'antd'
import {
  ArrowLeftOutlined, EditOutlined, PlusOutlined, ToolOutlined,
  PictureOutlined, CrownOutlined, EyeOutlined, StarFilled, ExclamationCircleOutlined,
  StarOutlined, DeleteOutlined, UploadOutlined, LoadingOutlined,
  CheckCircleOutlined, ClockCircleOutlined, PhoneOutlined,
  UserOutlined, IdcardOutlined, FileTextOutlined, TeamOutlined,
  BarChartOutlined, CloseOutlined, ThunderboltOutlined, HistoryOutlined
} from '@ant-design/icons'
import { equipmentApi, equipmentImageApi, uploadApi, supplierApi, contractApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { overhaulApi } from '../../api/overhaul'
import { emergencyRepairApi } from '../../api/emergencyRepair'
import { documentApi } from '../../api/document'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'
const EquipmentForm = React.lazy(() => import('./EquipmentForm'))
import EquipmentSubTree from './EquipmentSubTree'
import DocumentTab from './DocumentTab'
import MaintenanceRecordTab from './MaintenanceRecordTab'
import EmergencyRepairTab from './EmergencyRepairTab'
import EquipmentTimelineTab from './EquipmentTimelineTab'
import ParamTreeView from './ParamTreeView'
import dayjs from 'dayjs'

const { Title, Text } = Typography

// 层级颜色 — 支持无限层级，循环配色
const LEVEL_COLORS = ['blue', 'green', 'orange', 'purple', 'cyan', 'magenta', 'gold']
function getLevelColor(depth) {
  return LEVEL_COLORS[(depth - 1) % LEVEL_COLORS.length]
}
function getLevelLabel(depth) {
  return `第 ${depth} 级`
}

// ─── 技术参数值渲染（组件外，避免重复创建闭包） ─────────────────
function ParamValue({ param }) {
  const p = param
  if (p.paramType === 'boolean') {
    const v = p.paramValue === true || p.paramValue === 'true' || p.paramValue === '1'
    return v ? <Tag color="green" style={{ fontSize: 11 }}>是</Tag> : <Tag style={{ fontSize: 11 }}>否</Tag>
  }
  if (p.paramType === 'table') {
    let columns = [], rows = []
    try { columns = JSON.parse(p.designValue || '{}').columns || [] } catch {}
    try { rows = JSON.parse(p.paramValue || '[]') } catch {}
    if (!Array.isArray(rows)) rows = []
    if (columns.length === 0) return <span>-</span>
    return (
      <span style={{ color: '#1677ff', fontWeight: 500, lineHeight: 1.8 }}>
        {rows.map((row, ri) => (
          <div key={ri}>
            {columns.map((c, ci) => (
              <span key={c}>
                <span style={{ color: '#999', fontWeight: 400 }}>{c}：</span>
                <span>{row[c] || '-'}</span>
                {ci < columns.length - 1 && <span style={{ color: '#999', margin: '0 4px' }}>；</span>}
              </span>
            ))}
          </div>
        ))}
      </span>
    )
  }
  if (p.paramType === 'longtext') {
    return <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{p.paramValue || '-'}</span>
  }
  return <span style={{ color: '#1677ff', fontWeight: 500 }}>{p.paramValue || '-'}</span>
}

/** 格式化设计值：JSON 转为可读短格式 */
function FormatDesignValue({ value }) {
  if (!value) return '-'
  if (typeof value === 'object') return <span style={{ fontSize: 12 }}>{JSON.stringify(value)}</span>
  try {
    const parsed = JSON.parse(value)
    if (Array.isArray(parsed)) return <span style={{ fontSize: 12 }}>{parsed.join(', ')}</span>
    if (typeof parsed === 'object' && parsed !== null) {
      if (parsed.columns) return <span style={{ fontSize: 12 }}>{parsed.columns.join(', ')}</span>
      return <span style={{ fontSize: 12 }}>{Object.values(parsed).join(', ')}</span>
    }
    return <span style={{ fontSize: 12 }}>{parsed}</span>
  } catch {}
  return <span style={{ fontSize: 12 }}>{value}</span>
}

const ParamRow = React.memo(function ParamRow({ param }) {
  const p = param
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
      <span style={{ fontWeight: 500, fontSize: 13, minWidth: 100 }}>
        {p.paramKey}
        {p.isCritical && <Tag color="red" style={{ marginLeft: 4, fontSize: 10, padding: '0 3px', lineHeight: '14px' }}>关键</Tag>}
      </span>
      <span style={{ flex: 1 }}>
        <ParamValue param={p} />
        {p.unit && <span style={{ color: '#333', fontSize: 12, marginLeft: 4, fontWeight: 600 }}>{p.unit}</span>}
        {p.designValue && p.paramType !== 'table' && (
          <span style={{ color: '#333', fontSize: 12, marginLeft: 8, fontWeight: 600 }}>
            （设计值：<FormatDesignValue value={p.designValue} />）
          </span>
        )}
      </span>
      {p.standardCategoryCode && (
        <Tag style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0 }}>{p.standardCategoryCode}</Tag>
      )}
    </div>
  )
})

// ─── 技术参数 Tab 内容 ─────────────────────────────────────────────────
const ParamTabContent = React.memo(function ParamTabContent({ params }) {
  if (!params || params.length === 0) return <Empty description="暂无技术参数" />

  const { critical, normal } = useMemo(() => ({
    critical: params.filter(p => p.isCritical),
    normal: params.filter(p => !p.isCritical),
  }), [params])

  const renderRow = useCallback((p) => <ParamRow param={p} />, [])

  return (
    <div>
      {critical.length > 0 && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: '#fff2f0', border: '1px solid #ffccc7', borderRadius: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: '#cf1322', marginBottom: 8 }}>
            <ExclamationCircleOutlined style={{ marginRight: 4 }} />
            关键参数
          </div>
          <ParamTreeView
            params={critical}
            mode="view"
            defaultExpandLevel={-1}
            renderParamContent={renderRow}
            emptyText="暂无关键参数"
          />
        </div>
      )}
      <ParamTreeView
        params={normal}
        mode="view"
        defaultExpandLevel={1}
        renderParamContent={renderRow}
        emptyText="暂无技术参数"
      />
    </div>
  )
})

// 件型标签：根据 partType 显示标准件/易损件/关键件/主机
function PartTypeTag({ partType }) {
  if (partType === '1' || partType === 1) {
    return <Tag color="red" style={{ fontSize: 12, padding: '2px 8px' }}>易损件</Tag>
  }
  if (partType === '2' || partType === 2) {
    return <Tag color="orange" style={{ fontSize: 12, padding: '2px 8px' }}>关键件</Tag>
  }
  if (partType === '3' || partType === 3) {
    return <Tag color="green" style={{ fontSize: 12, padding: '2px 8px' }}>主机</Tag>
  }
  if (partType === '0' || partType === 0) {
    return <Tag color="blue" style={{ fontSize: 12, padding: '2px 8px' }}>标准件</Tag>
  }
  return <Tag style={{ fontSize: 12, padding: '2px 8px' }}>未分类</Tag>
}

// ─── 图片管理 Tab 内容 ─────────────────────────────────────────────────
function ImageTabContent({ equipmentId }) {
  const { hasPermission } = useAuth()
  const canUpload = hasPermission('equipment:create')
  const canUpdate = hasPermission('equipment:update')
  const canDelete = hasPermission('equipment:delete')
  const [images, setImages] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploadType, setUploadType] = useState('appearance')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewSrc, setPreviewSrc] = useState('')
  const fileInputRef = useRef()

  const loadImages = useCallback(async () => {
    if (!equipmentId) return
    setLoading(true)
    try {
      const res = await equipmentImageApi.list(equipmentId)
      setImages(res.data || [])
    } catch { message.error('加载图片失败') }
    finally { setLoading(false) }
  }, [equipmentId])

  useEffect(() => { loadImages() }, [loadImages])

  // 图片类型用 ref 同步，确保上传回调拿到最新选择
  const uploadTypeRef = useRef(uploadType)
  useEffect(() => { uploadTypeRef.current = uploadType }, [uploadType])

  // 统一文件采集：拖拽 / 粘贴 / 双击选择
  const { getRootProps, getInputProps, intake, uploading, dragging } = useFileIntake({
    accept: 'image/jpeg,image/png,image/gif,image/webp',
    acceptTypes: ['image/'],
    maxSize: 5 * 1024 * 1024,
    successMsg: '',
    onUploaded: async (results) => {
      let ok = 0
      for (const r of results) {
        try {
          await equipmentImageApi.save(equipmentId, {
            imageType: uploadTypeRef.current,
            fileName: r.fileName,
            displayName: r.fileName,
            fileUrl: r.url,
            fileSize: r.fileSize,
          })
          ok++
        } catch { message.error(`「${r.fileName}」保存失败`) }
      }
      if (ok > 0) { message.success(`成功上传 ${ok} 张图片`); await loadImages() }
    },
  })
  const handlePaste = getRootProps().onPaste

  const handleSetCover = async (img) => {
    try { await equipmentImageApi.setCover(img.id); message.success('已设为封面'); await loadImages() }
    catch { message.error('操作失败') }
  }

  const handleDelete = async (img) => {
    try { await equipmentImageApi.delete(img.id); message.success('已删除'); await loadImages() }
    catch { message.error('删除失败') }
  }

  const appearance = images.filter(i => i.imageType === 'appearance')
  const nameplate = images.filter(i => i.imageType === 'nameplate')

  const renderImageCard = (img, showCover = false) => (
    <div key={img.id} style={{
      position: 'relative', display: 'inline-block', margin: '0 10px 10px 0',
      width: img.isCover ? 140 : 120, height: img.isCover ? 140 : 120
    }}>
      <div style={{
        width: '100%', height: '100%', borderRadius: 8, overflow: 'hidden',
        border: `2px solid ${img.isCover ? '#faad14' : '#e8e8e8'}`,
        position: 'relative', cursor: 'pointer', background: '#f5f5f5',
        boxShadow: img.isCover ? '0 2px 8px rgba(250,173,20,0.3)' : 'none'
      }}
        onMouseEnter={e => e.currentTarget.querySelector('.img-actions').style.opacity = '1'}
        onMouseLeave={e => e.currentTarget.querySelector('.img-actions').style.opacity = '0'}>
        <img src={img.fileUrl} alt={img.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }} />
        <div style={{ display: 'none', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#bfbfbf', fontSize: 28 }}>
          <PictureOutlined />
        </div>
        {/* 操作层 */}
        <div className="img-actions" style={{
          position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', opacity: 0,
          transition: 'opacity 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10
        }}>
          <Tooltip title="查看大图">
            <EyeOutlined style={{ color: '#fff', fontSize: 18, cursor: 'pointer' }}
              onClick={() => { setPreviewSrc(img.fileUrl); setPreviewOpen(true) }} />
          </Tooltip>
          {canUpdate && showCover && !img.isCover && (
            <Tooltip title="设为封面">
              <StarOutlined style={{ color: '#faad14', fontSize: 18, cursor: 'pointer' }}
                onClick={() => handleSetCover(img)} />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm title="确认删除此图片？" onConfirm={() => handleDelete(img)} okType="danger" okText="删除" cancelText="取消">
              <Tooltip title="删除">
                <DeleteOutlined style={{ color: '#ff4d4f', fontSize: 18, cursor: 'pointer' }} />
              </Tooltip>
            </Popconfirm>
          )}
        </div>
      </div>
      {/* 封面角标 */}
      {!!img.isCover && (
        <div style={{ position: 'absolute', top: 0, left: 0, background: '#faad14', color: '#fff', fontSize: 11, padding: '2px 6px', borderRadius: '8px 0 8px 0', lineHeight: '18px', fontWeight: 500 }}>
          <StarFilled style={{ marginRight: 3 }} />封面
        </div>
      )}
      {/* 文件名 */}
      <div style={{ textAlign: 'center', fontSize: 11, color: '#888', marginTop: 4, width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {img.fileName}
      </div>
    </div>
  )

  return (
    <Spin spinning={loading} tabIndex={0} onPaste={handlePaste}>
      {/* 上传区：拖拽 / 双击选择 / Ctrl+V 粘贴（粘贴监听在外层 Spin） */}
      {canUpload && (
      <div
        onDragOver={getRootProps().onDragOver}
        onDragEnter={getRootProps().onDragEnter}
        onDragLeave={getRootProps().onDragLeave}
        onDrop={getRootProps().onDrop}
        onDoubleClick={getRootProps().onDoubleClick}
        style={{
          display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20,
          padding: '12px 16px', background: dragging ? '#e6f7ff' : '#fafafa', border: `1px ${dragging ? 'dashed #1677ff' : 'dashed #d9d9d9'}`, borderRadius: 8, transition: 'all 0.2s'
        }}
      >
        <span style={{ fontSize: 13, color: '#555', whiteSpace: 'nowrap' }}>上传类型：</span>
        <Radio.Group value={uploadType} onChange={e => setUploadType(e.target.value)}>
          <Radio value="appearance">外观照片</Radio>
          <Radio value="nameplate">铭牌照片</Radio>
        </Radio.Group>
        <Button icon={uploading ? <LoadingOutlined /> : <UploadOutlined />} disabled={uploading}
          onClick={getRootProps().onDoubleClick}>
          {uploading ? '上传中...' : '选择图片上传'}
        </Button>
        <Text type="secondary" style={{ fontSize: 12 }}>支持 JPG/PNG/WebP/GIF，单张不超过 5MB，可拖拽、双击此区域或按 Ctrl+V 粘贴图片</Text>
        <input {...getInputProps()} style={{ display: 'none' }} />
      </div>
      )}

      {/* 外观照片 */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CrownOutlined style={{ color: '#faad14' }} />
          <span>外观照片</span>
          <Badge count={appearance.length} color="gold" style={{ fontSize: 11 }} />
          {appearance.some(i => i.isCover) && (
            <Text type="secondary" style={{ fontSize: 12 }}>（封面 1 张）</Text>
          )}
        </div>
        {appearance.length === 0
          ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无外观照片" style={{ padding: '20px 0' }} />
          : <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {appearance.map(img => renderImageCard(img, true))}
            </div>
        }
      </div>

      {/* 铭牌照片 */}
      <div>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <PictureOutlined />
          <span>铭牌照片</span>
          <Badge count={nameplate.length} style={{ fontSize: 11, backgroundColor: '#999' }} />
        </div>
        {nameplate.length === 0
          ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无铭牌照片" style={{ padding: '20px 0' }} />
          : <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {nameplate.map(img => renderImageCard(img, false))}
            </div>
        }
      </div>

      {/* 大图预览 */}
      {previewOpen && (
        <AntImage.PreviewGroup preview={{ visible: previewOpen, onVisibleChange: v => setPreviewOpen(v) }}>
          <AntImage src={previewSrc} style={{ display: 'none' }} />
        </AntImage.PreviewGroup>
      )}
    </Spin>
  )
}

// ─── 主页面 ──────────────────────────────────────────────────────────────
/**
 * 快速列入大检修 — 选择计划 + 创建检修项
 */
function OverhaulQuickAdd({ device, onDone }) {
  const [plans, setPlans] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [itemName, setItemName] = useState('')
  const [startDate, setStartDate] = useState(null)
  const [endDate, setEndDate] = useState(null)
  const [rootDeviceName, setRootDeviceName] = useState('')

  useEffect(() => {
    overhaulApi.listPlans({ page: 1, pageSize: 99 }).then(res => {
      setPlans((res.data || []).map(p => ({ value: p.id, label: p.planName || p.name })))
    }).catch(() => message.error('加载计划失败'))
  }, [])

  useEffect(() => {
    const rootId = device?.rootEquipmentId || device?.id
    if (rootId !== device?.id) {
      equipmentApi.detail(rootId).then(res => {
        setRootDeviceName(res.data?.name || '')
      }).catch(() => {})
    }
  }, [device])

  const handleSubmit = async () => {
    if (!selectedPlanId) { message.warning('请选择检修计划'); return }
    setSubmitting(true)
    try {
      const rootId = device?.rootEquipmentId || device?.id
      const isSub = rootId !== device?.id
      console.log('[列入检修]', { deviceId: device?.id, rootEquipmentId: device?.rootEquipmentId, rootId, isSub })
      await overhaulApi.createItem({
        planId: selectedPlanId,
        equipmentId: rootId,
        deviceName: rootDeviceName || device?.name,
        planStartDate: startDate?.format?.('YYYY-MM-DD') || null,
        planEndDate: endDate?.format?.('YYYY-MM-DD') || null,
        subItems: isSub ? JSON.stringify([{ equipmentId: device?.id, name: device?.name, code: device?.code }]) : null,
      })
      onDone()
    } catch {
      message.error('添加失败')
    } finally { setSubmitting(false) }
  }

  const isSub = device?.rootEquipmentId && device?.rootEquipmentId !== device?.id

  return (
    <div>
      {isSub && <Text type="warning" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
        该设备为子设备，检修项将创建在顶级父设备下
      </Text>}
      <Form layout="vertical">
        <Form.Item label="目标检修计划" required>
          <Select placeholder="选择检修计划" options={plans} value={selectedPlanId} onChange={setSelectedPlanId} />
        </Form.Item>
        <Form.Item label="计划开始日期">
          <DatePicker style={{ width: '100%' }} value={startDate} onChange={setStartDate} />
        </Form.Item>
        <Form.Item label="计划结束日期">
          <DatePicker style={{ width: '100%' }} value={endDate} onChange={setEndDate} />
        </Form.Item>
        <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
          <Button onClick={onDone} style={{ marginRight: 8 }}>取消</Button>
          <Button type="primary" loading={submitting} onClick={handleSubmit}>确定添加</Button>
        </Form.Item>
      </Form>
    </div>
  )
}

/**
 * 快速新建抢修记录
 */
function RepairQuickAdd({ device, onDone }) {
  const [submitting, setSubmitting] = useState(false)
  const [repairDate, setRepairDate] = useState(dayjs())
  const [content, setContent] = useState('')

  const handleSubmit = async () => {
    if (!content.trim()) { message.warning('请输入抢修内容'); return }
    setSubmitting(true)
    try {
      const rootId = device?.rootEquipmentId || device?.id
      await emergencyRepairApi.createRecord({
        equipmentId: rootId,
        faultDescription: content.trim(),
        repairStartTime: repairDate?.format?.('YYYY-MM-DDTHH:mm:ss') || dayjs().format('YYYY-MM-DDTHH:mm:ss'),
        subEquipmentIds: rootId !== device?.id ? [device?.id] : [],
      })
      onDone()
    } catch {
      message.error('创建失败')
    } finally { setSubmitting(false) }
  }

  const isSub = device?.rootEquipmentId && device?.rootEquipmentId !== device?.id

  return (
    <div>
      {isSub && <Text type="warning" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
        该设备为子设备，记录将创建在顶级设备下，当前设备会列入子设备清单
      </Text>}
      <Form layout="vertical">
        <Form.Item label="关联设备">
          <Input value={`${device?.code || ''} ${device?.name || ''}`} disabled />
          {isSub && <Text type="secondary" style={{ fontSize: 11 }}>将溯源至顶级父设备</Text>}
        </Form.Item>
        <Form.Item label="抢修日期">
          <DatePicker style={{ width: '100%' }} value={repairDate} onChange={setRepairDate} />
        </Form.Item>
        <Form.Item label="抢修内容" required>
          <Input.TextArea rows={3} value={content} onChange={e => setContent(e.target.value)} placeholder="描述抢修情况..." />
        </Form.Item>
        <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
          <Button onClick={onDone} style={{ marginRight: 8 }}>取消</Button>
          <Button type="primary" danger loading={submitting} onClick={handleSubmit}>创建记录</Button>
        </Form.Item>
      </Form>
    </div>
  )
}

export default function EquipmentDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'params')
  const [detail, setDetail] = useState(null)
  const [directChildCount, setDirectChildCount] = useState(0)
  const [workshops, setWorkshops] = useState([])
  const [paramHistory, setParamHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [formVisible, setFormVisible] = useState(false)
  const [editLoading, setEditLoading] = useState(false)
  const [overhaulModalOpen, setOverhaulModalOpen] = useState(false)
  const [repairModalOpen, setRepairModalOpen] = useState(false)

  // 字段库选项
  const [categoryOptions, setCategoryOptions] = useState([])
  const [statusOptions, setStatusOptions] = useState([])
  const [unitOptions, setUnitOptions] = useState([])
  const [processLocationTree, setProcessLocationTree] = useState([])

  // 厂家/合同详情弹窗
  const [supplierModal, setSupplierModal] = useState({ open: false, data: null, loading: false })
  const [contractModal, setContractModal] = useState({ open: false, data: null, loading: false })

  // 参数对比弹窗
  const [compareModal, setCompareModal] = useState({ open: false, loading: false, data: null })
  const [compareTargetId, setCompareTargetId] = useState(null)
  const [sameCategoryEquipments, setSameCategoryEquipments] = useState([])

  const loadSupplierDetail = async (supplierId) => {
    if (!supplierId) return
    setSupplierModal({ open: true, data: null, loading: true })
    try {
      const res = await supplierApi.get(supplierId)
      const contactsRes = await supplierApi.getContacts(supplierId)
      setSupplierModal({ open: true, data: { ...res.data, contacts: contactsRes.data || [] }, loading: false })
    } catch {
      message.error('加载厂家详情失败')
      setSupplierModal({ open: false, data: null, loading: false })
    }
  }

  const loadContractDetail = async (contractId) => {
    if (!contractId) return
    setContractModal({ open: true, data: null, loading: true })
    try {
      const res = await contractApi.detail(contractId)
      setContractModal({ open: true, data: res.data, loading: false })
    } catch {
      message.error('加载合同详情失败')
      setContractModal({ open: false, data: null, loading: false })
    }
  }

  const load = () => {
    setLoading(true)
    Promise.all([
      equipmentApi.detail(id),
      equipmentApi.children(id),
      equipmentApi.getParamHistory(id)
    ]).then(([d, c, h]) => {
      setDetail(d.data)
      setDirectChildCount((c.data || []).length)
      setParamHistory(h.data || [])
    }).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [id])

  // ─── 参数对比 ──────────────────────────────────────────────────────────
  const openCompareModal = async () => {
    setCompareModal({ open: true, loading: true, data: null })
    setCompareTargetId(null)
    try {
      // 加载同类别的设备列表（排除当前设备）
      const res = await equipmentApi.page({
        page: 1, pageSize: 100,
        categoryFilter: detail.category,
        includeAllLevels: true
      })
      const list = (res.data?.records || []).filter(e => e.id !== detail.id)
      setSameCategoryEquipments(list)
      setCompareModal({ open: true, loading: false, data: null })
    } catch {
      message.error('加载同类设备失败')
      setCompareModal({ open: false, loading: false, data: null })
    }
  }

  const doCompare = async () => {
    if (!compareTargetId) { message.warning('请选择对比设备'); return }
    setCompareModal(prev => ({ ...prev, loading: true }))
    try {
      const res = await equipmentApi.compareParams(detail.id, compareTargetId)
      setCompareModal({ open: true, loading: false, data: res.data })
    } catch (err) {
      message.error(err?.response?.data?.message || '对比失败')
      setCompareModal(prev => ({ ...prev, loading: false }))
    }
  }

  // 字段库选项（从全局缓存读取）
  const { getOptions, getTree } = useFieldOptions()
  const { hasPermission } = useAuth()
  const canUpdate = hasPermission('equipment:update')
  const canCreateOverhaul = hasPermission('overhaul:create')
  const canCreateRepair = hasPermission('emergency_repair:create')

  // 加载字段库选项
  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
    setStatusOptions(getOptions('equipment.status'))
    setUnitOptions(getOptions('equipment.quantity_unit'))
    setProcessLocationTree(getTree('equipment.process_location'))
    setWorkshops(getOptions('maintenance.workshop'))
  }, [getOptions, getTree])

  if (loading) return <Spin style={{ margin: '80px auto', display: 'block' }} />
  if (!detail) return <Empty description="设备不存在" />

  // 动态层级
  const levelDepth = detail.levelDepth || 1
  const levelColor = getLevelColor(levelDepth)
  const levelLabel = getLevelLabel(levelDepth)

  const tabItems = [
    {
      key: 'params',
      label: `技术参数 (${detail.params?.length || 0})`,
      children: (
        <div>
          <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
            <Button size="small" icon={<BarChartOutlined />} onClick={openCompareModal}>
              参数对比
            </Button>
          </div>
          <ParamTabContent params={detail.params} />
        </div>
      )
    },
    {
      key: 'children',
      label: `组成零件/子设备 (${directChildCount})`,
      children: <EquipmentSubTree rootId={detail.id} currentDevice={detail} />
    },
    {
      key: 'param-history',
      label: `参数变更 (${paramHistory.length})`,
      children: paramHistory.length > 0 ? (
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          columns={[
            { title: '参数', dataIndex: 'paramKey', width: 140 },
            { title: '变更前值', dataIndex: 'oldValue', width: 150, render: v => v ?? <Text type="secondary">-</Text> },
            { title: '变更后值', dataIndex: 'newValue', width: 150, render: v => v ?? <Text type="secondary">-</Text> },
            { title: '变更人', dataIndex: 'changedBy', width: 100, render: v => v || 'system' },
            { title: '变更时间', dataIndex: 'changedAt', width: 160 }
          ]}
          dataSource={paramHistory}
        />
      ) : <Empty description="暂无参数变更记录" />
    },
    {
      key: 'images',
      label: (
        <Space size={6}>
          <PictureOutlined />
          设备图片
        </Space>
      ),
      children: <ImageTabContent equipmentId={detail.id} />
    },
    {
      key: 'documents',
      label: (
        <Space size={6}>
          <FileTextOutlined />
          技术文档
        </Space>
      ),
      children: <DocumentTab equipmentId={detail.id} />
    },
    {
      key: 'maintenance',
      label: (
        <Space size={6}>
          <ToolOutlined />
          计划检修
        </Space>
      ),
      children: <MaintenanceRecordTab equipmentId={detail.id} />
    },
    {
      key: 'emergency-repair',
      label: (
        <Space size={6}>
          <ThunderboltOutlined />
          抢修记录
        </Space>
      ),
      children: <EmergencyRepairTab equipmentId={detail.id} />
    },
    {
      key: 'timeline',
      label: (
        <Space size={6}>
          <HistoryOutlined />
          设备履历
        </Space>
      ),
      children: <EquipmentTimelineTab equipmentId={detail.id} onNavigateTab={(tab) => setActiveTab(tab)} />
    }
  ]

  return (
    <div className="page-container">
      {detail.path && (
        <Breadcrumb style={{ marginBottom: 12 }} items={[
          { title: <a onClick={() => navigate('/equipment/list')}>设备清单</a> },
          ...detail.path.split('>').map((seg, idx, arr) => ({
            title: idx === arr.length - 1 ? <b>{seg.trim()}</b> : seg.trim()
          }))
        ]} />
      )}

      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回</Button>
        <Title level={4} style={{ margin: 0 }}>
          {detail.code} &nbsp;
          <Text type="secondary" style={{ fontSize: 16 }}>{detail.name}</Text>
        </Title>
        <Tag color={levelColor}>{levelLabel}</Tag>
        <Tag color={detail.status === 1 ? 'success' : 'default'}>
          {detail.status === 1 ? '在用' : '停用'}
        </Tag>
        <div style={{ flex: 1 }} />
        {canUpdate && (
          <Button icon={<EditOutlined />} onClick={() => { setEditLoading(true); setFormVisible(true) }}>编辑</Button>
        )}
        {canCreateOverhaul && (
          <Button icon={<ToolOutlined />} onClick={() => setOverhaulModalOpen(true)}>列入检修</Button>
        )}
        {canCreateRepair && (
          <Button icon={<ThunderboltOutlined />} onClick={() => setRepairModalOpen(true)}>抢修记录</Button>
        )}
      </div>

      {/* 基础信息卡片 */}
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        {detail.modelId ? (
          // 有型号关联：显示两部分信息
          <>
            {/* 标准型号信息（来自型号模板） */}
            <div style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px dashed #e8e8e8' }}>
              <Text strong style={{ fontSize: 14, color: '#1677ff' }}>📋 标准型号信息</Text>
              <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>（来自型号模板，只读）</Text>
              <Descriptions bordered column={3} size="small" style={{ marginTop: 12 }}>
                <Descriptions.Item label="型号编码">{detail.modelCode || '-'}</Descriptions.Item>
                <Descriptions.Item label="型号名称">{detail.modelName || '-'}</Descriptions.Item>
                <Descriptions.Item label="规格描述">{detail.modelSpec || '-'}</Descriptions.Item>
                <Descriptions.Item label="默认厂家">
                  {detail.modelManufacturerId ? (
                    <a onClick={() => loadSupplierDetail(detail.modelManufacturerId)}>{detail.modelManufacturerName || '-'}</a>
                  ) : (detail.modelManufacturerName || '-')}
                </Descriptions.Item>
                {detail.modelTechParams && (
                  <Descriptions.Item label="技术参数" span={2}>
                    {(() => {
                      try {
                        const params = JSON.parse(detail.modelTechParams)
                        return Object.entries(params).map(([k, v]) => (
                          <span key={k} style={{ marginRight: 12 }}>{k}: {v}</span>
                        ))
                      } catch { return detail.modelTechParams }
                    })()}
                  </Descriptions.Item>
                )}
              </Descriptions>
            </div>
            
            {/* 本台实例信息 */}
            <div>
              <Text strong style={{ fontSize: 14 }}>🔧 本台实例信息</Text>
              <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>（当前设备的个性化信息，可编辑）</Text>
              <Descriptions bordered column={3} size="small" style={{ marginTop: 12 }}>
                <Descriptions.Item label="设备编号">{detail.code}</Descriptions.Item>
                <Descriptions.Item label="设备名称">{detail.name || '-'}</Descriptions.Item>
                <Descriptions.Item label="设备级别">
                  <Tooltip title="根据设备在层级树中的实际位置动态计算">
                    <Tag color={levelColor} style={{ fontSize: 13, padding: '2px 10px' }}>{levelLabel}</Tag>
                  </Tooltip>
                </Descriptions.Item>

                {/* 设备别名 */}
                {detail.aliases && (
                  <Descriptions.Item label="设备别名" span={2}>
                    {detail.aliases.split(/[、,，;；]/).filter(Boolean).map((alias, idx) => (
                      <Tag key={idx} color="blue" style={{ marginBottom: 4 }}>{alias.trim()}</Tag>
                    ))}
                  </Descriptions.Item>
                )}

                {/* 实例覆盖的型号信息 */}
                {detail.model && (
                  <Descriptions.Item label="实例型号" span={2}>
                    <Text>{detail.model}</Text>
                    <Text type="secondary" style={{ fontSize: 11, marginLeft: 8 }}>（已覆盖型号模板）</Text>
                  </Descriptions.Item>
                )}
                <Descriptions.Item label="数量">
                  {detail.quantityNum ? `${detail.quantityNum} ${detail.quantityUnit || ''}` : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="所属车间">{detail.workshopName || '-'}</Descriptions.Item>

                {/* 设备位置 */}
                <Descriptions.Item label="设备位置">
                  {detail.location ? <Text>{detail.location}</Text> : <Text type="secondary">-</Text>}
                </Descriptions.Item>
                <Descriptions.Item label="工艺位置">
                  {detail.processLocation ? <Text>{detail.processLocation}</Text> : <Text type="secondary">-</Text>}
                </Descriptions.Item>
                <Descriptions.Item label="状态">
                  <Tag color={detail.status === 1 ? 'success' : 'default'}>{detail.status === 1 ? '在用' : '停用'}</Tag>
                </Descriptions.Item>

                <Descriptions.Item label="件型"><PartTypeTag partType={detail.partType} /></Descriptions.Item>
                <Descriptions.Item label="设备类别">{detail.category || '-'}</Descriptions.Item>
                <Descriptions.Item label="厂家">
                  {detail.manufacturerId ? (
                    <a onClick={() => loadSupplierDetail(detail.manufacturerId)}>{detail.manufacturerName || '-'}</a>
                  ) : (detail.manufacturerName || '-')}
                </Descriptions.Item>
                <Descriptions.Item label="合同号">
                  {detail.contractId ? (
                    <a onClick={() => loadContractDetail(detail.contractId)}>{detail.contractInfo || '-'}</a>
                  ) : (detail.contractInfo || '-')}
                </Descriptions.Item>
                <Descriptions.Item label="投用时间">{detail.useDate || '-'}</Descriptions.Item>
              </Descriptions>
            </div>
          </>
        ) : (
          // 无型号关联：显示传统样式
          <Descriptions bordered column={3} size="small">
            <Descriptions.Item label="设备编号">{detail.code}</Descriptions.Item>
            <Descriptions.Item label="设备名称">{detail.name || '-'}</Descriptions.Item>
            <Descriptions.Item label="设备级别">
              <Tooltip title="根据设备在层级树中的实际位置动态计算">
                <Tag color={levelColor} style={{ fontSize: 13, padding: '2px 10px' }}>{levelLabel}</Tag>
              </Tooltip>
            </Descriptions.Item>

            {/* 设备别名 — 显示在名称之后 */}
            {detail.aliases && (
              <Descriptions.Item label="设备别名" span={2}>
                {detail.aliases.split(/[、,，;；]/).filter(Boolean).map((alias, idx) => (
                  <Tag key={idx} color="blue" style={{ marginBottom: 4 }}>{alias.trim()}</Tag>
                ))}
              </Descriptions.Item>
            )}

            <Descriptions.Item label="设备型号">{detail.model || '-'}</Descriptions.Item>
            <Descriptions.Item label="厂家">
              {detail.manufacturerId ? (
                <a onClick={() => loadSupplierDetail(detail.manufacturerId)}>{detail.manufacturerName || '-'}</a>
              ) : (detail.manufacturerName || '-')}
            </Descriptions.Item>
            <Descriptions.Item label="数量">
              {detail.quantityNum ? `${detail.quantityNum} ${detail.quantityUnit || ''}` : '-'}
            </Descriptions.Item>
            <Descriptions.Item label="所属车间">{detail.workshopName || '-'}</Descriptions.Item>

            {/* 设备位置 — 跟在车间后面 */}
            <Descriptions.Item label="设备位置">
              {detail.location
                ? <Text>{detail.location}</Text>
                : <Text type="secondary">-</Text>
              }
            </Descriptions.Item>
            <Descriptions.Item label="工艺位置">
              {detail.processLocation ? <Text>{detail.processLocation}</Text> : <Text type="secondary">-</Text>}
            </Descriptions.Item>
            <Descriptions.Item label="状态">
              <Tag color={detail.status === 1 ? 'success' : 'default'}>{detail.status === 1 ? '在用' : '停用'}</Tag>
            </Descriptions.Item>

            <Descriptions.Item label="件型"><PartTypeTag partType={detail.partType} /></Descriptions.Item>
            <Descriptions.Item label="设备类别">{detail.category || '-'}</Descriptions.Item>
            <Descriptions.Item label="合同号">
              {detail.contractId ? (
                <a onClick={() => loadContractDetail(detail.contractId)}>{detail.contractInfo || '-'}</a>
              ) : (detail.contractInfo || '-')}
            </Descriptions.Item>
            <Descriptions.Item label="投用时间">{detail.useDate || '-'}</Descriptions.Item>
          </Descriptions>
        )}
      </Card>

      {/* 选项卡区域 */}
      <Card style={{ borderRadius: 8 }}>
        <Tabs items={tabItems} activeKey={activeTab} onChange={setActiveTab} />
      </Card>

      {/* 列入检修弹窗 */}
      <Modal title={`列入大检修 — ${detail?.name || ''}`} open={overhaulModalOpen}
        onCancel={() => setOverhaulModalOpen(false)} footer={null} width={450}>
        <OverhaulQuickAdd device={detail} onDone={() => { setOverhaulModalOpen(false); message.success('已添加至检修计划') }} />
      </Modal>

      {/* 抢修记录弹窗 */}
      <Modal title={`新建抢修记录 — ${detail?.name || ''}`} open={repairModalOpen}
        onCancel={() => setRepairModalOpen(false)} footer={null} width={450}>
        <RepairQuickAdd device={detail} onDone={() => { setRepairModalOpen(false); message.success('已创建抢修记录') }} />
      </Modal>

      {/* 编辑弹窗 — 懒加载减少初始解析 */}
      {formVisible && (
        <React.Suspense fallback={null}>
          <EquipmentForm
            open={formVisible}
            record={detail}
            workshops={workshops}
            categoryOptions={categoryOptions}
            statusOptions={statusOptions}
            unitOptions={unitOptions}
            processLocationTree={processLocationTree}
            onClose={() => { setFormVisible(false); setEditLoading(false) }}
            onSuccess={() => { setFormVisible(false); setEditLoading(false); load() }}
          />
        </React.Suspense>
      )}

      {/* 厂家详情弹窗 */}
      <Modal
        title={<Space><TeamOutlined /><span>厂家详情</span></Space>}
        open={supplierModal.open}
        onCancel={() => setSupplierModal({ open: false, data: null, loading: false })}
        footer={null}
        width={600}
      >
        <Spin spinning={supplierModal.loading}>
          {supplierModal.data ? (
            <div>
              <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
                <Descriptions.Item label="单位名称">
                  <span style={{ fontWeight: 600, fontSize: 15 }}>{supplierModal.data.name || '-'}</span>
                </Descriptions.Item>
                <Descriptions.Item label="联系人数量">
                  <Tag color="blue">{(supplierModal.data.contacts || []).length} 人</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="备注">
                  {supplierModal.data.remark || <span style={{ color: '#ccc' }}>暂无备注</span>}
                </Descriptions.Item>
              </Descriptions>
              {(supplierModal.data.contacts || []).length > 0 && (
                <Table
                  size="small"
                  rowKey="id"
                  pagination={false}
                  columns={[
                    { title: '姓名', dataIndex: 'name', render: v => <span><UserOutlined style={{ marginRight: 4 }} />{v}</span> },
                    { title: '联系电话', dataIndex: 'phone', render: v => <span style={{ color: '#1677ff' }}><PhoneOutlined style={{ marginRight: 4 }} />{v}</span> },
                    { title: '身份证号', dataIndex: 'idCard', render: v => <span style={{ fontFamily: 'monospace' }}><IdcardOutlined style={{ marginRight: 4 }} />{v}</span> }
                  ]}
                  dataSource={supplierModal.data.contacts}
                />
              )}
            </div>
          ) : (
            <Empty description="暂无数据" />
          )}
        </Spin>
      </Modal>

      {/* 合同详情弹窗 */}
      <Modal
        title={<Space><FileTextOutlined /><span>合同详情</span></Space>}
        open={contractModal.open}
        onCancel={() => setContractModal({ open: false, data: null, loading: false })}
        footer={null}
        width={720}
      >
        <Spin spinning={contractModal.loading}>
          {contractModal.data ? (
            <Descriptions bordered column={{ xs: 1, sm: 2, lg: 3 }} size="small">
              <Descriptions.Item label="合同号">
                <span style={{ fontWeight: 600, color: '#1677ff' }}>{contractModal.data.contractNo || '-'}</span>
              </Descriptions.Item>
              <Descriptions.Item label="项目名称" span={2}>
                {contractModal.data.projectName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="签订单位">
                {contractModal.data.signUnit || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="联系人">
                {contractModal.data.contactName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="联系电话">
                {contractModal.data.contactPhone || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="身份证号">
                {contractModal.data.contactIdCard || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="合同类型">
                {contractModal.data.type ? <Tag>{contractModal.data.type}</Tag> : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="签订日期">
                {contractModal.data.signDate || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="合同状态">
                {contractModal.data.isCompleted
                  ? <Tag color="blue">{contractModal.data.isCompleted}</Tag>
                  : <Tag color="default">-</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="合同总价" span={2}>
                <span style={{ fontSize: 16, fontWeight: 600, color: '#fa8c16' }}>
                  ¥ {Number(contractModal.data.totalAmount || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="检修内容" span={3}>
                {contractModal.data.repairContent || <span style={{ color: '#ccc' }}>暂无</span>}
              </Descriptions.Item>
              <Descriptions.Item label="备注" span={3}>
                {contractModal.data.remark || <span style={{ color: '#ccc' }}>暂无备注</span>}
              </Descriptions.Item>
            </Descriptions>
          ) : (
            <Empty description="暂无数据" />
          )}
        </Spin>
      </Modal>

      {/* 参数对比弹窗 */}
      <Modal
        title={<Space><BarChartOutlined /><span>参数对比</span></Space>}
        open={compareModal.open}
        onCancel={() => setCompareModal({ open: false, loading: false, data: null })}
        footer={[
          <Button key="cancel" onClick={() => setCompareModal({ open: false, loading: false, data: null })}>关闭</Button>,
          <Button key="compare" type="primary" loading={compareModal.loading} onClick={doCompare} disabled={!compareTargetId}>
            开始对比
          </Button>
        ]}
        width={800}
      >
        <Spin spinning={compareModal.loading}>
          {!compareModal.data ? (
            <div>
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontWeight: 500, marginBottom: 8 }}>当前设备：{detail.code} {detail.name}</div>
                <div style={{ fontSize: 13, color: '#888' }}>类别：{detail.category || '-'}</div>
              </div>
              <div style={{ marginBottom: 8, fontWeight: 500 }}>选择对比设备：</div>
              <Select
                placeholder="请选择同类别设备"
                style={{ width: '100%' }}
                value={compareTargetId}
                onChange={setCompareTargetId}
                options={sameCategoryEquipments.map(e => ({ value: e.id, label: `${e.code} ${e.name}` }))}
              />
              {sameCategoryEquipments.length === 0 && (
                <div style={{ marginTop: 8, fontSize: 12, color: '#999' }}>暂无同类设备可供选择</div>
              )}
            </div>
          ) : (
            <div>
              <div style={{ marginBottom: 12, display: 'flex', gap: 16, fontSize: 13 }}>
                <div><Tag color="blue">{compareModal.data.equipment1?.code}</Tag> {compareModal.data.equipment1?.name}</div>
                <div>vs</div>
                <div><Tag color="green">{compareModal.data.equipment2?.code}</Tag> {compareModal.data.equipment2?.name}</div>
              </div>
              <Table
                size="small"
                rowKey="paramKey"
                pagination={false}
                columns={[
                  { title: '参数', dataIndex: 'paramKey', width: 140 },
                  { title: '分组', dataIndex: 'paramGroup', width: 90, render: v => <Tag size="small">{v || '其他'}</Tag> },
                  { title: '设备1', dataIndex: 'value1', width: 120, render: v => v ?? '-' },
                  { title: '设备2', dataIndex: 'value2', width: 120, render: v => v ?? '-' },
                  {
                    title: '差异', width: 80,
                    render: (_, r) => r.diff ? <Tag color="red">不同</Tag> : <Tag>相同</Tag>
                  },
                  { title: '单位', dataIndex: 'unit', width: 60, render: v => v || '-' }
                ]}
                dataSource={compareModal.data.diffList || []}
                scroll={{ y: 400 }}
              />
            </div>
          )}
        </Spin>
      </Modal>
    </div>
  )
}
