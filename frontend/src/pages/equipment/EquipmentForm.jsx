import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  Modal, Form, Input, InputNumber, Select, DatePicker, Row, Col, Button, Space,
  Divider, Typography, App, TreeSelect, Table, Tag, Tooltip,
  Spin, Empty, Badge, Popconfirm, Upload, Radio, Image, Progress, Tabs, Cascader, Switch, Dropdown
} from 'antd'
import {
  MinusCircleOutlined, PlusOutlined, DeleteOutlined,
  SearchOutlined, PlusCircleOutlined, TeamOutlined, LinkOutlined,
  CrownOutlined, PictureOutlined, LoadingOutlined, EyeOutlined,
  StarFilled, StarOutlined, UploadOutlined, AppstoreOutlined, AppstoreAddOutlined, EditOutlined, CheckOutlined, CloseOutlined, FireOutlined, FormOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { equipmentApi, supplierApi, contractApi, equipmentImageApi, uploadApi, equipmentReferenceApi, fieldOptionApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { archiveFolderApi } from '../../api/archiveFolder'
import ChildSelectorModal from './ChildSelectorModal'
import ParamSection from './ParamSection'
import GenericEquipmentPickerModal from '../generic-equipment/GenericEquipmentPickerModal'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import DocumentUploader from './DocumentUploader'
import { useAuth } from '../../contexts/AuthContext'

const { Text } = Typography

// ─── 子设备管理模块 ──────────────────────────────────────────────────────────

// 易损件关键词（根据设备型号库 category 路径判断）
const WEARABLE_KEYWORDS = ['轴承', '齿轮', '联轴器', '密封件', '皮带', '链条', '滤芯', '衬板', '锤头', '辊套', '油封', '垫片']

function getPartType(category) {
  if (!category) return null
  const isWearable = WEARABLE_KEYWORDS.some(kw => category.includes(kw))
  return isWearable ? '易损件' : '标准件'
}

function ChildrenManager({ record, onAddChildSuccess, statusOptions = [], workshops = [], categoryOptions = [], unitOptions = [], processLocationTree = [], partTypeOptions = [] }) {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('equipment:create')
  const canUpdate = hasPermission('equipment:update')
  const [children, setChildren] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectorOpen, setSelectorOpen] = useState(false)  // 选择现有设备弹窗
  const [excludeIds, setExcludeIds] = useState(new Set())
  const [directCreateOpen, setDirectCreateOpen] = useState(false)  // 直接新增设备弹窗
  const [genericPickerOpen, setGenericPickerOpen] = useState(false)  // 从通用设备库选取弹窗
  // 配件备注行内编辑状态（仅通用设备库引用的子设备）
  const [remarkEditingId, setRemarkEditingId] = useState(null)  // 正在编辑备注的子设备ID
  const [remarkDraft, setRemarkDraft] = useState('')
  const [remarkSaving, setRemarkSaving] = useState(false)

  const loadChildren = useCallback(async () => {
    if (!record?.id) return
    setLoading(true)
    try { const res = await equipmentApi.children(record.id); setChildren(res.data || []) }
    catch { message.error('加载子设备失败') }
    finally { setLoading(false) }
  }, [record?.id])

  const buildExcludeIds = useCallback(async () => {
    if (!record?.id) return
    const ids = new Set([record.id])
    try { const res = await equipmentApi.descendants(record.id); (res.data || []).forEach(d => ids.add(d.id)) }
    catch { /* 忽略 */ }
    setExcludeIds(ids)
  }, [record?.id])

  useEffect(() => { loadChildren(); buildExcludeIds() }, [loadChildren, buildExcludeIds])

  const handleOpenSelector = async () => { await buildExcludeIds(); setSelectorOpen(true) }

  const handleConfirmAdd = async (rows) => {
    setSelectorOpen(false); setLoading(true)
    let ok = 0, fail = 0
    for (const row of rows) {
      try { await equipmentApi.update(row.id, { ...row, parentId: record.id, addSource: 'equipment_list' }); ok++ }
      catch { fail++ }
    }
    if (ok > 0) message.success(`成功添加 ${ok} 台子设备`)
    if (fail > 0) message.warning(`${fail} 台设备添加失败`)
    await loadChildren(); await buildExcludeIds(); setLoading(false)
  }

  const handleRemove = async (child) => {
    setLoading(true)
    try { await equipmentApi.update(child.id, { ...child, parentId: null }); message.success(`已将「${child.name || child.code}」移出子设备`); await loadChildren(); await buildExcludeIds() }
    catch { message.error('移除失败，请重试') }
    finally { setLoading(false) }
  }

  // 从通用设备库选取子设备（items: [{genericId, remark?}]，备注随引用一并保存）
  const handleGenericPickerConfirm = async (items) => {
    setGenericPickerOpen(false)
    if (!items || items.length === 0) return
    setLoading(true)
    try {
      await equipmentReferenceApi.batchCreate({
        equipmentId: record.id,
        items
      })
      message.success(`成功从通用设备库添加 ${items.length} 台子设备`)
      await loadChildren()
      await buildExcludeIds()
    } catch (error) {
      message.error('添加失败：' + (error?.message || '未知错误'))
    } finally {
      setLoading(false)
    }
  }

  // 保存配件备注（新增/修改/清空均走同一接口，空串即清空）
  const handleSaveRemark = async (child) => {
    if (!child.referenceId) return
    setRemarkSaving(true)
    try {
      const value = remarkDraft.trim()
      await equipmentReferenceApi.updateRemark(child.referenceId, value || null)
      setChildren(prev => prev.map(c => c.id === child.id ? { ...c, referenceRemark: value || null } : c))
      setRemarkEditingId(null)
      message.success('配件备注已保存')
    } catch (error) {
      message.error('备注保存失败：' + (error?.response?.data?.message || error?.message || '未知错误'))
    } finally {
      setRemarkSaving(false)
    }
  }

  // 添加子设备下拉菜单项
  const addChildMenuItems = [
    canUpdate && { key: 'selector', icon: <TeamOutlined />, label: '从现有设备选择', onClick: () => handleOpenSelector() },
    canCreate && { key: 'direct', icon: <EditOutlined />, label: '直接新增设备', onClick: () => setDirectCreateOpen(true) },
    canCreate && { key: 'generic', icon: <AppstoreAddOutlined />, label: '从通用设备库选取', onClick: () => setGenericPickerOpen(true) },
  ].filter(Boolean)

  // 按添加来源分组
  const fromCustom = children.filter(c => c.addSource === 'equipment_list')
  const directCreate = children.filter(c => c.addSource === 'manual')
  const fromGenericLibrary = children.filter(c => c.addSource === 'generic_library')
  const unknownSource = children.filter(c => c.addSource === 'model_library')
  const manualSource = children.filter(c => !c.addSource && !c.model)

  // 渲染单个子设备卡片
  const renderChildCard = (child) => {
    // 优先使用 partType 字段（新数据），回退到 isVulnerable（旧数据兼容）
    let partType = null
    let partTypeColor = 'blue'
    if (child.partType != null && child.partType !== '') {
      const opt = partTypeOptions.find(o => o.value === String(child.partType))
      partType = opt ? opt.label : null
      if (String(child.partType) === '1') partTypeColor = 'red'          // 易损件红色
      else if (String(child.partType) === '2') partTypeColor = 'orange'  // 关键件橙色
    } else if (child.isVulnerable === 1 || child.isVulnerable === '1') {
      partType = '易损件'
      partTypeColor = 'red'
    } else if (child.isVulnerable === 0 || child.isVulnerable === '0') {
      partType = '标准件'
      partTypeColor = 'blue'
    } else {
      partType = getPartType(child.category)
    }
    const statusOption = statusOptions.find(opt => opt.value === String(child.status))
    const statusLabel = statusOption ? statusOption.label : (child.status === 1 ? '在用' : '停用')
    let statusColor = 'default'
    if (child.status === 1 || child.status === '1') statusColor = 'success'

    return (
      <div key={child.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 6, marginBottom: 4, background: '#fff', border: '1px solid #e8e8e8', cursor: 'default' }}
        onMouseEnter={e => e.currentTarget.style.background = '#f0f7ff'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
        <Space size={8}>
          <Text style={{ fontWeight: 500, color: '#1677ff', fontSize: 12 }}>{child.code}</Text>
          <Text style={{ fontSize: 12 }}>{child.name || '—'}</Text>
          {child.model && (
            <Tooltip title={
              child.addSource === 'model_library' ? '来自型号库' :
              child.addSource === 'generic_library' ? '来自通用设备库' :
              child.addSource === 'equipment_list' ? '从设备清单添加' :
              '设备型号'
            }>
              <Tag color="blue" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>型号：{child.model}</Tag>
            </Tooltip>
          )}
          {child.addSource === 'generic_library' && (
            <Tag color="cyan" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>通用设备库</Tag>
          )}
          {child.referenceRemark && remarkEditingId !== child.id && (
            <Tooltip title="配件备注（用途/使用位置）">
              <Tag color="purple" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                备注：{child.referenceRemark}
              </Tag>
            </Tooltip>
          )}
          {partType && (
            <Tag color={partTypeColor} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>
              {partType}
            </Tag>
          )}
          <Tag color={statusColor} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>{statusLabel}</Tag>
        </Space>
        <Space size={4}>
          {canUpdate && child.addSource === 'generic_library' && child.referenceId && (
            remarkEditingId === child.id ? (
              <Space size={4}>
                <Input
                  size="small"
                  style={{ width: 180, fontSize: 12 }}
                  placeholder="如：用于活动端（留空即清除备注）"
                  maxLength={200}
                  value={remarkDraft}
                  autoFocus
                  onChange={e => setRemarkDraft(e.target.value)}
                  onPressEnter={() => handleSaveRemark(child)}
                  disabled={remarkSaving}
                />
                <Button type="link" size="small" style={{ padding: 0, fontSize: 12 }} loading={remarkSaving} onClick={() => handleSaveRemark(child)}>保存</Button>
                <Button type="link" size="small" style={{ padding: 0, fontSize: 12 }} disabled={remarkSaving} onClick={() => setRemarkEditingId(null)}>取消</Button>
              </Space>
            ) : (
              <Button type="link" size="small" style={{ padding: 0, fontSize: 12 }}
                onClick={() => { setRemarkEditingId(child.id); setRemarkDraft(child.referenceRemark || '') }}>
                {child.referenceRemark ? '改备注' : '加备注'}
              </Button>
            )
          )}
          {canUpdate && (
            <Popconfirm title="移除子设备" description={`将「${child.name || child.code}」移为顶级设备？`} onConfirm={() => handleRemove(child)} okText="确认移除" cancelText="取消" okButtonProps={{ danger: true }}>
              <Button type="link" size="small" danger style={{ padding: 0, fontSize: 12 }}>移除</Button>
            </Popconfirm>
          )}
        </Space>
      </div>
    )
  }

  return (
    <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', background: '#fafafa' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <Space size={6}>
          <TeamOutlined style={{ color: '#1677ff' }} />
          <Text strong style={{ fontSize: 13 }}>管理子设备</Text>
          {children.length > 0 && <Badge count={children.length} color="#1677ff" style={{ fontSize: 11 }} />}
        </Space>
        {addChildMenuItems.length > 0 && (
          <Dropdown trigger={['click']} menu={{ items: addChildMenuItems }}>
            <Button type="primary" size="small" ghost icon={<PlusCircleOutlined />}>添加子设备</Button>
          </Dropdown>
        )}
      </div>
      <Spin spinning={loading}>
        {children.length === 0
          ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<Text type="secondary" style={{ fontSize: 12 }}>暂无子设备</Text>} style={{ padding: '12px 0', margin: 0 }} />
          :           <div style={{ maxHeight: 320, overflowY: 'auto' }}>
            {/* 从设备清单添加 */}
            {fromCustom.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: '#f5f5f5', borderRadius: 4, marginBottom: 6 }}>
                  <TeamOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
                  <Text strong style={{ fontSize: 12, color: '#595959' }}>从设备清单添加</Text>
                  <Badge count={fromCustom.length} color="#8c8c8c" style={{ fontSize: 10 }} />
                </div>
                {fromCustom.map(renderChildCard)}
              </div>
            )}
            {/* 直接新增 */}
            {directCreate.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: '#f9f0ff', borderRadius: 4, marginBottom: 6 }}>
                  <EditOutlined style={{ color: '#722ed1', fontSize: 12 }} />
                  <Text strong style={{ fontSize: 12, color: '#531dab' }}>直接新增</Text>
                  <Badge count={directCreate.length} color="#722ed1" style={{ fontSize: 10 }} />
                </div>
                {directCreate.map(renderChildCard)}
              </div>
            )}
            {/* 从通用设备库选取 */}
            {fromGenericLibrary.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: '#e6fffb', borderRadius: 4, marginBottom: 6 }}>
                  <AppstoreAddOutlined style={{ color: '#13c2c2', fontSize: 12 }} />
                  <Text strong style={{ fontSize: 12, color: '#08979c' }}>通用设备库引用</Text>
                  <Badge count={fromGenericLibrary.length} color="#13c2c2" style={{ fontSize: 10 }} />
                </div>
                {fromGenericLibrary.map(renderChildCard)}
              </div>
            )}
            {/* 旧数据兼容：未标记来源的历史数据 */}
            {unknownSource.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: '#fff7e6', borderRadius: 4, marginBottom: 6 }}>
                  <AppstoreOutlined style={{ color: '#faad14', fontSize: 12 }} />
                  <Text strong style={{ fontSize: 12, color: '#d48806' }}>型号关联（历史）</Text>
                  <Badge count={unknownSource.length} color="#faad14" style={{ fontSize: 10 }} />
                </div>
                {unknownSource.map(renderChildCard)}
              </div>
            )}
            {/* 旧数据兼容：无型号也未标记来源 */}
            {manualSource.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: '#f5f5f5', borderRadius: 4, marginBottom: 6 }}>
                  <FormOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
                  <Text strong style={{ fontSize: 12, color: '#595959' }}>手动添加（历史）</Text>
                  <Badge count={manualSource.length} color="#8c8c8c" style={{ fontSize: 10 }} />
                </div>
                {manualSource.map(renderChildCard)}
              </div>
            )}
          </div>
        }
      </Spin>
      <ChildSelectorModal open={selectorOpen} parentRecord={record} excludeIds={excludeIds} onConfirm={handleConfirmAdd} onCancel={() => setSelectorOpen(false)} statusOptions={statusOptions} />
      <GenericEquipmentPickerModal
        open={genericPickerOpen}
        onCancel={() => setGenericPickerOpen(false)}
        onConfirm={handleGenericPickerConfirm}
      />
      {/* 直接新增设备（复用 EquipmentForm 组件本身，新增模式） */}
      <EquipmentForm
        open={directCreateOpen}
        record={null}
        parentId={record?.id}
        workshops={workshops}
        categoryOptions={categoryOptions}
        statusOptions={statusOptions}
        unitOptions={unitOptions}
        processLocationTree={processLocationTree}
        onClose={() => setDirectCreateOpen(false)}
        onSuccess={async () => {
          setDirectCreateOpen(false)
          await loadChildren()
          onAddChildSuccess?.()
        }}
      />
    </div>
  )
}

// ─── 图片管理模块 ────────────────────────────────────────────────────────────
function ImageManager({ equipmentId }) {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('equipment:create')
  const canUpdate = hasPermission('equipment:update')
  const canDelete = hasPermission('equipment:delete')
  const [images, setImages] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploadType, setUploadType] = useState('appearance')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewSrc, setPreviewSrc] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')
  const fileInputRef = useRef()

  const loadImages = useCallback(async () => {
    if (!equipmentId) return
    setLoading(true)
    try { const res = await equipmentImageApi.list(equipmentId); setImages(res.data || []) }
    catch { message.error('加载图片失败') }
    finally { setLoading(false) }
  }, [equipmentId])

  useEffect(() => { loadImages() }, [loadImages])

  // 图片类型用 ref 同步，确保上传回调拿到最新选择
  const uploadTypeRef = useRef(uploadType)
  useEffect(() => { uploadTypeRef.current = uploadType }, [uploadType])

  // 统一文件采集：拖拽 / 粘贴 / 双击选择，校验与反馈由 Hook 处理
  const { getRootProps, getInputProps, intake, uploading, dragging } = useFileIntake({
    accept: 'image/jpeg,image/png,image/gif,image/webp',
    acceptTypes: ['image/'],
    maxSize: 5 * 1024 * 1024,
    multiple: true,
    successMsg: '', // 业务 API 保存成功后再统一提示
    onUploaded: async (results) => {
      let count = 0
      for (const r of results) {
        try {
          await equipmentImageApi.save(equipmentId, {
            imageType: uploadTypeRef.current,
            fileName: r.fileName,
            displayName: r.fileName,
            fileUrl: r.url,
            fileSize: r.fileSize,
          })
          count++
        } catch { message.error(`「${r.fileName}」保存失败`) }
      }
      if (count > 0) { message.success(`成功上传 ${count} 张图片`); await loadImages() }
    },
  })
  const doUploadFiles = intake
  const handleFileChange = (e) => { intake(e.target.files); e.target.value = '' }
  const handlePaste = getRootProps().onPaste

  const handleSetCover = async (img) => {
    try { await equipmentImageApi.setCover(img.id); message.success('已设为封面'); await loadImages() }
    catch { message.error('操作失败') }
  }

  const handleDelete = async (img) => {
    try { await equipmentImageApi.delete(img.id); message.success('已删除'); await loadImages() }
    catch { message.error('删除失败') }
  }

  const startRename = (img) => {
    setEditingId(img.id)
    setEditingName(img.displayName || img.fileName || '')
  }

  const cancelRename = () => {
    setEditingId(null)
    setEditingName('')
  }

  const confirmRename = async (img) => {
    const name = editingName.trim()
    if (!name) { message.warning('名称不能为空'); return }
    try {
      await equipmentImageApi.update(img.id, { displayName: name })
      message.success('已重命名')
      setEditingId(null)
      await loadImages()
    } catch { message.error('重命名失败') }
  }

  const appearance = images.filter(i => i.imageType === 'appearance')
  const nameplate = images.filter(i => i.imageType === 'nameplate')

  const renderImageCard = (img, showCover = false) => {
    const isEditing = editingId === img.id
    const displayLabel = img.displayName || img.fileName || '未命名'
    return (
      <div key={img.id} style={{ position: 'relative', display: 'inline-block', margin: '0 10px 10px 0', verticalAlign: 'top' }}>
        <div style={{ width: 100, height: 100, borderRadius: 6, overflow: 'hidden', border: `2px solid ${img.isCover ? '#faad14' : '#e8e8e8'}`, position: 'relative', cursor: 'pointer', background: '#f5f5f5' }}
          onMouseEnter={e => { const el = e.currentTarget.querySelector('.img-actions'); if (el) el.style.opacity = '1' }}
          onMouseLeave={e => { const el = e.currentTarget.querySelector('.img-actions'); if (el) el.style.opacity = '0' }}>
          <img src={img.fileUrl} alt={displayLabel} style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }} />
          <div style={{ display: 'none', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#bfbfbf', fontSize: 28 }}><PictureOutlined /></div>
          {/* 操作层 */}
          <div className="img-actions" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', opacity: 0, transition: 'opacity 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Tooltip title="预览">
              <EyeOutlined style={{ color: '#fff', fontSize: 16, cursor: 'pointer' }} onClick={() => { setPreviewSrc(img.fileUrl); setPreviewOpen(true) }} />
            </Tooltip>
            {canUpdate && showCover && !img.isCover && (
              <Tooltip title="设为封面">
                <StarOutlined style={{ color: '#faad14', fontSize: 16, cursor: 'pointer' }} onClick={() => handleSetCover(img)} />
              </Tooltip>
            )}
            {canUpdate && (
              <Tooltip title="重命名">
                <EditOutlined style={{ color: '#fff', fontSize: 16, cursor: 'pointer' }} onClick={() => startRename(img)} />
              </Tooltip>
            )}
            {canDelete && (
              <Popconfirm title="确认删除此图片？" onConfirm={() => handleDelete(img)} okType="danger" okText="删除" cancelText="取消">
                <Tooltip title="删除">
                  <DeleteOutlined style={{ color: '#ff4d4f', fontSize: 16, cursor: 'pointer' }} />
                </Tooltip>
              </Popconfirm>
            )}
          </div>
        </div>
        {/* 封面角标 */}
        {!!img.isCover && (
          <div style={{ position: 'absolute', top: 0, left: 0, background: '#faad14', color: '#fff', fontSize: 10, padding: '1px 5px', borderRadius: '6px 0 6px 0', lineHeight: '16px' }}>
            <StarFilled style={{ marginRight: 2 }} />封面
          </div>
        )}
        {/* 名称显示 / 编辑 */}
        <div style={{ marginTop: 4, width: 100 }}>
          {isEditing ? (
            <div style={{ display: 'flex', gap: 4 }}>
              <Input
                size="small"
                value={editingName}
                onChange={e => setEditingName(e.target.value)}
                onPressEnter={() => confirmRename(img)}
                autoFocus
                style={{ fontSize: 11 }}
              />
              <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => confirmRename(img)} style={{ padding: '0 4px', minWidth: 24 }} />
              <Button size="small" icon={<CloseOutlined />} onClick={cancelRename} style={{ padding: '0 4px', minWidth: 24 }} />
            </div>
          ) : (
            <Tooltip title={displayLabel}>
              <div
                onClick={() => { if (canUpdate) startRename(img) }}
                style={{
                  fontSize: 11,
                  color: '#555',
                  lineHeight: '16px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  cursor: canUpdate ? 'pointer' : 'default',
                  textAlign: 'center'
                }}
              >
                {displayLabel}
              </div>
            </Tooltip>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', background: '#fafafa' }} tabIndex={0} onPaste={handlePaste}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Space size={6}>
          <PictureOutlined style={{ color: '#1677ff' }} />
          <Text strong style={{ fontSize: 13 }}>设备图片</Text>
          {images.length > 0 && <Badge count={images.length} color="#1677ff" style={{ fontSize: 11 }} />}
        </Space>
      </div>

      {/* 上传区：拖拽 / 双击选择 / Ctrl+V 粘贴（粘贴监听在外层容器） */}
      {canCreate && (
      <div
        onDragOver={getRootProps().onDragOver}
        onDragEnter={getRootProps().onDragEnter}
        onDragLeave={getRootProps().onDragLeave}
        onDrop={getRootProps().onDrop}
        onDoubleClick={getRootProps().onDoubleClick}
        style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: '8px 12px', background: dragging ? '#e6f7ff' : '#fff', border: `1px ${dragging ? 'dashed #1677ff' : 'solid #e8e8e8'}`, borderRadius: 6, transition: 'all 0.2s' }}
      >
        <span style={{ fontSize: 12, color: '#555', whiteSpace: 'nowrap' }}>图片类型：</span>
        <Radio.Group size="small" value={uploadType} onChange={e => setUploadType(e.target.value)}>
          <Radio value="appearance">外观照片</Radio>
          <Radio value="nameplate">铭牌照片</Radio>
        </Radio.Group>
        <Button size="small" icon={uploading ? <LoadingOutlined /> : <UploadOutlined />} disabled={uploading}
          onClick={getRootProps().onDoubleClick}>
          {uploading ? '上传中...' : '选择图片'}
        </Button>
        <Text type="secondary" style={{ fontSize: 11 }}>支持 JPG/PNG/WebP，单张 ≤ 5MB，可拖拽、双击此区域或按 Ctrl+V 粘贴图片</Text>
        <input {...getInputProps()} style={{ display: 'none' }} />
      </div>
      )}

      <Spin spinning={loading}>
        {/* 外观照片区 */}
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CrownOutlined style={{ color: '#faad14' }} />
            <span>外观照片</span>
            <Badge count={appearance.length} color="gold" style={{ fontSize: 10 }} />
            <Text type="secondary" style={{ fontSize: 11 }}>（鼠标悬停显示操作；有封面标识的图片会显示在设备列表中）</Text>
          </div>
          {appearance.length === 0
            ? <div style={{ padding: '10px 0', color: '#bfbfbf', fontSize: 12 }}>暂无外观照片</div>
            : <div>{appearance.map(img => renderImageCard(img, true))}</div>
          }
        </div>

        {/* 铭牌照片区 */}
        <div>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <PictureOutlined />
            <span>铭牌照片</span>
            <Badge count={nameplate.length} color="default" style={{ fontSize: 10 }} />
          </div>
          {nameplate.length === 0
            ? <div style={{ padding: '10px 0', color: '#bfbfbf', fontSize: 12 }}>暂无铭牌照片</div>
            : <div>{nameplate.map(img => renderImageCard(img, false))}</div>
          }
        </div>
      </Spin>

      {/* 预览 */}
      {previewOpen && (
        <Image.PreviewGroup preview={{ visible: previewOpen, onVisibleChange: v => setPreviewOpen(v) }}>
          <Image src={previewSrc} style={{ display: 'none' }} />
        </Image.PreviewGroup>
      )}
    </div>
  )
}

// 默认空数组常量（避免每次渲染创建新引用导致无限循环）
const EMPTY_ARRAY = []

// ─── 类别驱动默认值映射 ──────────────────────────────────────────────────────
const CATEGORY_DEFAULTS = {
  '回转窑': { partType: '2', abcClass: 'A', unit: '台' },
  '球磨机': { partType: '2', abcClass: 'A', unit: '台' },
  '立磨':   { partType: '2', abcClass: 'A', unit: '台' },
  '辊压机': { partType: '2', abcClass: 'A', unit: '台' },
  '破碎机': { partType: '2', abcClass: 'A', unit: '台' },
  '电动机': { partType: '3', abcClass: 'B', unit: '台' },
  '减速机': { partType: '2', abcClass: 'A', unit: '台' },
  '风机':   { partType: '3', abcClass: 'B', unit: '台' },
  '提升机': { partType: '3', abcClass: 'B', unit: '台' },
  '收尘器': { partType: '3', abcClass: 'B', unit: '台' },
  '阀门':   { partType: '1', abcClass: 'C', unit: '个' },
  '轴承':   { partType: '1', abcClass: 'C', unit: '套' },
  '衬板':   { partType: '1', abcClass: 'C', unit: '块' },
  '密封件': { partType: '1', abcClass: 'C', unit: '套' },
}

// ─── 主表单 ──────────────────────────────────────────────────────────────────
export default function EquipmentForm({ open, record, parentId, workshops, categoryOptions = EMPTY_ARRAY, statusOptions = EMPTY_ARRAY, unitOptions = EMPTY_ARRAY, processLocationTree = EMPTY_ARRAY, onClose, onSuccess }) {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canSupplierCreate = hasPermission('supplier:create')
  const canFieldCreate = hasPermission('field_management:create')
  const [form] = Form.useForm()
  const [equipmentTreeData, setEquipmentTreeData] = useState([])
  const [supplierOptions, setSupplierOptions] = useState([])
  const [contractOptions, setContractOptions] = useState([])
  const [savedRecord, setSavedRecord] = useState(null)
  const uploaderRef = useRef(null)

  // 双模式切换：新建默认 quick，编辑默认 full
  const [formMode, setFormMode] = useState(record ? 'full' : 'quick')

  // 快捷新增字段库选项弹窗状态
  const [quickAddModal, setQuickAddModal] = useState({ open: false, fieldCode: '', fieldName: '', newValue: '', isFieldOption: true })
  const [localCategoryOptions, setLocalCategoryOptions] = useState(categoryOptions)
  const [localStatusOptions, setLocalStatusOptions] = useState(statusOptions)
  const [localUnitOptions, setLocalUnitOptions] = useState(unitOptions)
  const [localWorkshops, setLocalWorkshops] = useState(workshops)
  const [partTypeOptions, setPartTypeOptions] = useState([])
  const [archiveFolderTree, setArchiveFolderTree] = useState([])
  const { getOptions: _formGetOptions } = useFieldOptions()

  // 同步件型选项（从全局缓存读取）
  useEffect(() => {
    setPartTypeOptions(_formGetOptions('equipment.part_type'))
  }, [_formGetOptions])

  // 加载归档文件夹树
  useEffect(() => {
    archiveFolderApi.list().then(res => {
      const folders = res.data || []
      const buildTree = (list, parentId) => {
        return list
          .filter(f => (f.parentId || null) === (parentId || null))
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
          .map(f => ({
            title: f.name,
            value: f.id,
            key: f.id,
            children: buildTree(list, f.id),
          }))
      }
      setArchiveFolderTree(buildTree(folders, null))
    }).catch(() => {})
  }, [])

  const watchParentId = Form.useWatch('parentId', form)
  const watchedCategory = Form.useWatch('category', form)
  const childrenManagerRecord = record || savedRecord

  // 类别驱动默认值：选择类别后自动填充 partType / abcClass / 单位
  useEffect(() => {
    if (!watchedCategory) return
    const defaults = CATEGORY_DEFAULTS[watchedCategory]
    if (defaults) {
      const fields = {}
      if (defaults.partType) fields.partType = defaults.partType
      if (defaults.abcClass) fields.abcClass = defaults.abcClass
      if (defaults.unit) fields.quantityUnit = defaults.unit
      form.setFieldsValue(fields)
    }
  }, [watchedCategory, form])

  // 打开弹窗时重置表单模式
  useEffect(() => {
    if (open) {
      setFormMode(record ? 'full' : 'quick')
    }
  }, [open, record])

  const loadEquipmentTree = useCallback(async () => {
    try {
      const res = await equipmentApi.tree()
      const build = nodes => nodes.map(n => ({ title: `${n.code} ${n.name || ''}`, value: n.id, key: n.id, children: n.children?.length > 0 ? build(n.children) : undefined }))
      setEquipmentTreeData(build(res.data || []))
    } catch { /* 忽略 */ }
  }, [])

  useEffect(() => {
    if (watchParentId && !record) {
      equipmentApi.detail(watchParentId).then(res => {
        const p = res.data
        if (p) {
          if (p.manufacturerId) form.setFieldsValue({ manufacturerId: p.manufacturerId })
          if (p.contractId) form.setFieldsValue({ contractId: p.contractId })
          if (p.workshopId) form.setFieldsValue({ workshopId: p.workshopId })
          if (p.location) form.setFieldsValue({ location: p.location })
          if (p.processLocation) form.setFieldsValue({ processLocation: p.processLocation.split('/').filter(Boolean) })
          if (p.archiveFolderId) form.setFieldsValue({ archiveFolderId: p.archiveFolderId })
          if (p.useDate) form.setFieldsValue({ useDate: dayjs(p.useDate) })
        }
      }).catch(() => {})
    }
  }, [watchParentId, record, form])

  useEffect(() => {
    if (open) {
      setSavedRecord(null)
      // 延迟加载以让 Modal 先弹出，避免 API 调用阻塞渲染
      const timer = setTimeout(() => {
        loadEquipmentTree()
        supplierApi.list().then(res => {
        // 兼容 res.data 为数组或分页对象
        const data = res.data
        const list = Array.isArray(data) ? data : (data?.records || data?.list || [])
        const opts = list.map ? list.map(i => ({ value: i.id, label: i.name })) : []
        // 直接存 options 数组给 Select
        form.__supplierOptions = opts
      }).catch(() => {})
      supplierApi.list().then(res => {
        const data = res.data; const list = Array.isArray(data) ? data : (data?.records || data?.list || [])
        setSupplierOpts(list.map ? list.map(i => ({ value: i.id, label: i.name })) : [])
      }).catch(() => {})
      contractApi.list().then(res => {
        const data = res.data; const list = Array.isArray(data) ? data : (data?.records || data?.list || [])
        setContractOpts(list.map ? list.map(i => ({ value: i.id, label: `${i.contractNo} - ${i.projectName}` })) : [])
      }).catch(() => {})
      if (record) {
        // 编辑模式：优先使用 record 中的数据，若 params 缺失则调用 detail 加载完整数据
        const setFormValues = (data) => {
          form.setFieldsValue({
            ...data,
            status: data.status != null ? String(data.status) : undefined,
            useDate: data.useDate ? dayjs(data.useDate) : null,
            processLocation: data.processLocation ? data.processLocation.split('/') : undefined,
            partType: data.partType || (data.isVulnerable != null ? String(data.isVulnerable) : undefined),
          })
          // 预加载已有参数的枚举选项
          const params = data.params || []
          const enumCodes = params.filter(p => p.paramType === 'enum' && p.enumFieldCode).map(p => p.enumFieldCode)
          for (const code of [...new Set(enumCodes)]) {
            loadEnumOptions(code)
          }
        }
        if (record.params && record.params.length > 0) {
          setFormValues(record)
        } else {
          equipmentApi.detail(record.id).then(res => {
            const data = res.data || record
            setFormValues(data)
          }).catch(() => { setFormValues(record) })
        }
      } else {
        form.resetFields()
        form.setFieldsValue({
          status: '1',
          quantityNum: 1,
          useDate: dayjs(),
          ...(parentId ? { parentId } : {}),
        })
        if (parentId) message.info('已自动选择父设备，将从父设备继承部分信息')
      }
      }, 50) // 50ms 延迟让 Modal 先渲染
      return () => clearTimeout(timer)
    }
  }, [open, record, parentId, loadEquipmentTree, form])

  const [supplierOpts, setSupplierOpts] = useState([])
  const [contractOpts, setContractOpts] = useState([])

  // 同步 props 选项到本地状态
  useEffect(() => {
    setLocalCategoryOptions(categoryOptions)
  }, [categoryOptions])
  useEffect(() => {
    setLocalStatusOptions(statusOptions)
  }, [statusOptions])
  useEffect(() => {
    setLocalUnitOptions(unitOptions)
  }, [unitOptions])
  useEffect(() => {
    setLocalWorkshops(workshops)
  }, [workshops])

  // 打开快捷新增弹窗
  const openQuickAddModal = (fieldCode, fieldName, isFieldOption = true) => {
    setQuickAddModal({ open: true, fieldCode, fieldName, newValue: '', isFieldOption })
  }

  // 关闭快捷新增弹窗
  const closeQuickAddModal = () => {
    setQuickAddModal({ open: false, fieldCode: '', fieldName: '', newValue: '', isFieldOption: true })
  }

  // 保存字段库选项或车间
  const handleSaveFieldOption = async () => {
    const { fieldCode, newValue, isFieldOption } = quickAddModal
    if (!newValue.trim()) {
      message.warning('请输入选项值')
      return
    }
    
    // 车间特殊处理
    if (fieldCode === 'workshop') {
      try {
        // 这里假设有 workshopApi.create，如果没有需要添加
        message.info('车间管理请使用专门的车间管理功能')
        closeQuickAddModal()
      } catch (err) {
        message.error('添加失败：' + (err.message || '未知错误'))
      }
      return
    }
    
    if (!isFieldOption) {
      message.info('该字段不支持快捷新增')
      closeQuickAddModal()
      return
    }
    
    try {
      await fieldOptionApi.addOption(fieldCode, {
        fieldCode,
        value: newValue.trim(),
        label: newValue.trim(),
        sort: 0
      })
      message.success('添加成功')
      // 更新本地选项
      const newOption = { value: newValue.trim(), label: newValue.trim() }
      if (fieldCode === 'equipment.category') {
        setLocalCategoryOptions(prev => [...prev, newOption])
        form.setFieldsValue({ category: newValue.trim() })
      } else if (fieldCode === 'equipment.status') {
        setLocalStatusOptions(prev => [...prev, newOption])
        form.setFieldsValue({ status: newValue.trim() })
      } else if (fieldCode === 'equipment.quantity_unit') {
        setLocalUnitOptions(prev => [...prev, newOption])
        form.setFieldsValue({ quantityUnit: newValue.trim() })
      }
      closeQuickAddModal()
    } catch (err) {
      message.error('添加失败：' + (err.message || '未知错误'))
    }
  }

  // 自定义表单控件：带 + 按钮的 Select
  // 注意：必须以稳定引用定义（不能每次渲染都创建新函数），否则 Form.Item 的 value/onChange 绑定会失效
  const SelectWithAdd = React.useMemo(() => React.memo(({ value, onChange, selectProps = {}, options, onAdd }) => (
    <Row gutter={8} align="middle">
      <Col flex="auto">
        <Select {...selectProps} value={value} onChange={onChange} options={options} />
      </Col>
      {onAdd && (
        <Col flex="none">
          <Button type="primary" icon={<PlusOutlined />} onClick={onAdd} />
        </Col>
      )}
    </Row>
  )), [])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const addSource = record?.addSource || 'manual'
      const payload = {
        ...values,
        partType: values.partType || undefined,
        isVulnerable: values.partType === '1' ? 1 : (values.partType ? 0 : null),
        abcClass: values.abcClass || undefined,
        assetCode: values.assetCode || undefined,
        useDate: values.useDate ? values.useDate.format('YYYY-MM-DD') : null,
        processLocation: values.processLocation && values.processLocation.length > 0 ? values.processLocation.join('/') : null,
        params: (values.params || []).filter(p => p && p.paramKey),
        addSource
      }
      if (record?.id) {
        await equipmentApi.update(record.id, payload)
        message.success('保存成功')
        onSuccess()
      } else {
        const res = await equipmentApi.create(payload)
        const newId = res.data?.id || res.data
        if (newId) {
          setSavedRecord({ ...payload, id: newId })
          message.success('设备创建成功！您现在可以上传图片或添加子设备')
          // 上传待处理的文档
          if (uploaderRef.current) {
            await uploaderRef.current.submitPendingUploads(newId)
          }
        } else {
          onSuccess()
        }
      }
    } catch (e) {
      if (e?.errorFields) return
      message.error('保存失败：' + (e?.response?.data?.message || e?.message || '未知错误'))
    }
  }

  const isNewlySaved = !record && !!savedRecord

  return (
    <Modal
      title={record ? '编辑设备' : (isNewlySaved ? '设备已创建 — 完善信息' : '新增设备')}
      open={open}
      onCancel={() => { if (isNewlySaved) onSuccess(); else onClose() }}
      footer={isNewlySaved ? <Button type="primary" onClick={onSuccess}>完成</Button> : undefined}
      onOk={isNewlySaved ? undefined : handleSubmit}
      okText="保存" cancelText={isNewlySaved ? undefined : '取消'}
      width={860}
    >
      {!isNewlySaved && (
        <Form form={form} layout="vertical" size="small">

          {/* ─── 模式切换区 ─── */}
          <div style={{ marginBottom: 16 }}>
            <Radio.Group value={formMode} onChange={e => setFormMode(e.target.value)} buttonStyle="solid">
              <Radio.Button value="quick">快速建档</Radio.Button>
              <Radio.Button value="full">完整建档</Radio.Button>
            </Radio.Group>
            {formMode === 'quick' && <Text type="secondary" style={{ marginLeft: 12 }}>仅填写核心信息，其余可后续补充</Text>}
            {formMode === 'full' && <Text type="secondary" style={{ marginLeft: 12 }}>包含技术参数和管理信息</Text>}
          </div>

          <Row gutter={16}>
            {/* ─── 快速模式 + 完整模式 公用：设备编号 + 设备名称 ─── */}
            <Col span={12}>
              <Form.Item name="code" label="设备编号" rules={[{ required: true, message: '请输入设备编号' }]}>
                <Input placeholder="如：211AF01" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="name" label="设备名称" rules={[{ required: true, whitespace: true, message: '请输入设备名称' }]}>
                <Input placeholder="设备名称" />
              </Form.Item>
            </Col>

            {/* ─── 完整模式：设备别名 ─── */}
            {formMode === 'full' && (
              <Col span={24}>
                <Form.Item name="aliases" label="设备别名" tooltip="记录设备的通俗名称、简称或旧称，便于搜索识别，多个别名用顿号、逗号或分号分隔">
                  <Input placeholder="如：石灰石破碎机、板喂机（多个别名用顿号或逗号分隔）" />
                </Form.Item>
              </Col>
            )}

            {/* ─── 完整模式：所属父设备 ─── */}
            {formMode === 'full' && (
              <Col span={24}>
                <Form.Item name="parentId" label="所属父设备" tooltip="不选择则为顶级设备">
                  <TreeSelect placeholder="选择父设备（可选）" allowClear showSearch treeDefaultExpandAll
                    treeNodeFilterProp="title" treeData={equipmentTreeData} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            )}

            {/* ─── 完整模式：子设备管理（编辑模式） ─── */}
            {formMode === 'full' && record?.id && (
              <Col span={24} style={{ marginBottom: 16 }}>
                <ChildrenManager record={record} onAddChildSuccess={() => {}} statusOptions={statusOptions}
                  workshops={workshops} categoryOptions={categoryOptions} unitOptions={unitOptions} processLocationTree={processLocationTree} partTypeOptions={partTypeOptions} />
              </Col>
            )}

            {/* ─── 快速模式 + 完整模式：设备类别 + 所属车间 ─── */}
            <Col span={12}>
              <Form.Item name="category" label="设备类别">
                <SelectWithAdd
                  selectProps={{ allowClear: true, placeholder: '请选择设备类别' }}
                  options={localCategoryOptions}
                  onAdd={canFieldCreate ? () => openQuickAddModal('equipment.category', '设备类别') : undefined}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="workshopId" label="所属车间">
                <Select allowClear placeholder="请选择车间" 
                  options={localWorkshops.map(w => ({ value: w.id, label: w.label }))} />
              </Form.Item>
            </Col>

            {/* ─── 快速模式 + 完整模式：归档文件夹 ─── */}
            <Col span={formMode === 'full' ? 12 : 12}>
              <Form.Item name="archiveFolderId" label="归档文件夹" tooltip="选择设备所属的归档文件夹，用于设备树浏览时归类展示">
                <TreeSelect
                  allowClear
                  placeholder="选择归档文件夹（可选）"
                  treeData={archiveFolderTree}
                  treeDefaultExpandAll
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>

            {formMode === 'quick' && <Col span={12} />}
            <Col span={24}>
              <Form.Item name="location" label="设备位置" tooltip="用文字描述设备的精确物理位置，辅助现场巡检人员快速定位">
                <Input placeholder="如：2号生产线进料口西侧、原料车间北墙第3列" />
              </Form.Item>
            </Col>

            {/* ─── 完整模式：工艺位置 ─── */}
            {formMode === 'full' && (
              <Col span={24}>
                <Form.Item name="processLocation" label="工艺位置" tooltip="选择设备所属的工艺区域位置">
                  <Cascader
                    placeholder="选择工艺位置"
                    allowClear
                    changeOnSelect
                    style={{ width: '100%' }}
                    options={processLocationTree}
                  />
                </Form.Item>
              </Col>
            )}

            {/* ─── 完整模式：状态 + 件型 ─── */}
            {formMode === 'full' && (
              <>
                <Col span={8}>
                  <Form.Item name="status" label="状态">
                    <SelectWithAdd
                      selectProps={{ allowClear: true, placeholder: '请选择状态' }}
                      options={localStatusOptions}
                      onAdd={canFieldCreate ? () => openQuickAddModal('equipment.status', '状态') : undefined}
                    />
                  </Form.Item>
                </Col>
                <Col span={4}>
                  <Form.Item name="partType" label="件型">
                    <Select
                      options={partTypeOptions}
                      placeholder="选择件型"
                      allowClear
                    />
                  </Form.Item>
                </Col>
                {/* 占位列：强制 model+spec 从新行开始，确保紧耦合 */}
                <Col span={12} />
              </>
            )}

            {/* ─── 型号-规格紧耦合：快速模式只显示型号，完整模式并排 ─── */}
            <Col span={12}>
              <Form.Item name="model" label="设备型号">
                <Input placeholder="手动输入设备型号" />
              </Form.Item>
            </Col>
            {formMode === 'full' && (
              <Col span={12}>
                <Form.Item name="spec" label="规格">
                  <Input placeholder="设备规格（可从型号继承）" />
                </Form.Item>
              </Col>
            )}

            {/* ─── 完整模式：ABC分类 + 资产编号 ─── */}
            {formMode === 'full' && (
              <>
                <Col span={8}>
                  <Form.Item name="abcClass" label="ABC分类">
                    <Select
                      placeholder="选择ABC分类"
                      allowClear
                      options={[
                        { value: 'A', label: 'A - 关键设备' },
                        { value: 'B', label: 'B - 重要设备' },
                        { value: 'C', label: 'C - 一般设备' },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="assetCode" label="资产编号">
                    <Input placeholder="财务固定资产编号" />
                  </Form.Item>
                </Col>
              </>
            )}

            {/* ─── 完整模式：数量 + 单位 + 使用时间 ─── */}
            {formMode === 'full' && (
              <>
                <Col span={5}>
                  <Form.Item name="quantityNum" label="数量">
                    <Input type="number" placeholder="1" min="0" step="0.1" />
                  </Form.Item>
                </Col>
                <Col span={3}>
                  <Form.Item name="quantityUnit" label="单位">
                    <SelectWithAdd
                      selectProps={{ allowClear: true, placeholder: '台' }}
                      options={localUnitOptions}
                      onAdd={canFieldCreate ? () => openQuickAddModal('equipment.quantity_unit', '单位') : undefined}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="useDate" label="使用时间">
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </>
            )}

            {/* ─── 完整模式：制造厂家 + 合同号 ─── */}
            {formMode === 'full' && (
              <>
                <Col span={12}>
                  <Form.Item name="manufacturerId" label="制造厂家">
                    <Select placeholder="请选择合作单位" allowClear showSearch optionFilterProp="label" options={supplierOpts}
                      notFoundContent={null}
                      dropdownRender={(menu) => (
                        <>
                          {menu}
                          {canSupplierCreate && (
                            <div style={{ padding: '8px 12px', borderTop: '1px solid #f0f0f0', cursor: 'pointer', color: '#1677ff' }}
                              onMouseDown={e => e.preventDefault()}
                              onClick={async () => {
                                const name = prompt('新增合作单位名称：')
                                if (!name || !name.trim()) return
                                try {
                                  await supplierApi.create({ name: name.trim() })
                                  message.success('合作单位已添加')
                                  const res = await supplierApi.list()
                                  const opts = (res.data || []).map(s => ({ value: s.id, label: s.name }))
                                  setSupplierOpts(opts)
                                } catch {
                                  message.warning('添加失败，请前往合作单位管理页面操作')
                                }
                              }}>
                              + 新增合作单位
                            </div>
                          )}
                        </>
                      )}
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="contractId" label="合同号">
                    <Select placeholder="请选择合同" allowClear showSearch optionFilterProp="label" options={contractOpts} />
                  </Form.Item>
                </Col>
              </>
            )}
          </Row>

          {/* ─── 完整模式：设备图片（编辑模式下显示） ─── */}
          {formMode === 'full' && record?.id && (
            <>
              <Divider orientation="left" style={{ fontSize: 13 }}>设备图片</Divider>
              <ImageManager equipmentId={record.id} />
            </>
          )}

          {/* ─── 完整模式：技术文档 ─── */}
          {formMode === 'full' && !isNewlySaved && (
            <>
              <Divider orientation="left" style={{ fontSize: 13 }}>技术文档</Divider>
              <DocumentUploader
                ref={uploaderRef}
                equipmentId={record?.id || null}
                visible={open}
              />
            </>
          )}

          {/* ─── 完整模式：技术参数 ─── */}
          {formMode === 'full' && (
            <>
              <Divider orientation="left" style={{ fontSize: 13 }}>技术参数</Divider>
              <ParamSection form={form} record={record} parentId={parentId} categoryOptions={categoryOptions} />
            </>
          )}
        </Form>
      )}

      {/* 新建成功后：激活图片上传和子设备管理 */}
      {isNewlySaved && (
        <div>
          <div style={{ padding: '10px 14px', marginBottom: 16, background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 8 }}>
            <Text style={{ color: '#389e0d' }}>✅ 设备「{savedRecord.name || savedRecord.code}」创建成功！现在可以上传图片、添加子设备，或点击「完成」关闭。</Text>
          </div>
          <Divider orientation="left" style={{ fontSize: 13 }}>设备图片</Divider>
          <ImageManager equipmentId={savedRecord.id} />
          <Divider orientation="left" style={{ fontSize: 13 }}>子设备管理</Divider>
          <ChildrenManager record={savedRecord} onAddChildSuccess={() => {}} statusOptions={statusOptions}
            workshops={workshops} categoryOptions={categoryOptions} unitOptions={unitOptions} processLocationTree={processLocationTree} partTypeOptions={partTypeOptions} />
          <Divider orientation="left" style={{ fontSize: 13, marginTop: 24 }}>技术文档</Divider>
          <DocumentUploader
            ref={uploaderRef}
            equipmentId={savedRecord?.id}
            visible={isNewlySaved}
          />
        </div>
      )}

      {/* 快捷新增字段库选项弹窗 */}
      <Modal
        title={`新增${quickAddModal.fieldName}`}
        open={quickAddModal.open}
        onCancel={closeQuickAddModal}
        onOk={handleSaveFieldOption}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Form layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item label={`${quickAddModal.fieldName}值`} required>
            <Input
              value={quickAddModal.newValue}
              onChange={e => setQuickAddModal(prev => ({ ...prev, newValue: e.target.value }))}
              placeholder={`请输入${quickAddModal.fieldName}值`}
              onPressEnter={handleSaveFieldOption}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Modal>
  )
}
