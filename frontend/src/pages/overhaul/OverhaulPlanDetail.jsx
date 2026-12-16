import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Card, Tabs, Table, Button, Tag, Space, Modal, Form, Input,
  DatePicker, InputNumber, Switch, Popconfirm, Popover, App, Tooltip,
  Progress, Row, Col, Typography, Upload, Image, Badge, Drawer,
  Divider, Empty, Spin, Select, TreeSelect, Descriptions, Statistic, Segmented,
  List, Dropdown, message, Checkbox
} from 'antd'
import {
  ArrowLeftOutlined, PlusOutlined, EditOutlined, DeleteOutlined,
  CameraOutlined, CalendarOutlined, CheckCircleOutlined, ExclamationCircleOutlined,
  PictureOutlined, UploadOutlined, EyeOutlined, ClockCircleOutlined,
  ProjectOutlined, DownloadOutlined, FileExcelOutlined,
  MinusCircleOutlined, FileTextOutlined, TagOutlined, ToolOutlined,
  SaveOutlined, UndoOutlined, SafetyOutlined,
  FilePdfOutlined, FileWordOutlined, FileImageOutlined,
  InboxOutlined, PaperClipOutlined
} from '@ant-design/icons'
import { useParams, useNavigate, Link } from 'react-router-dom'
import dayjs from 'dayjs'
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { overhaulApi } from '../../api/overhaul'
import { uploadApi, equipmentApi, supplierApi } from '../../api/index'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import PartsScheduling from './PartsScheduling'
import AcceptanceModal from './AcceptanceModal'
import ConstructionNoticeModal from './ConstructionNoticeModal'
import ConstructionNoticePanel from './ConstructionNoticePanel'
import { useAuth } from '../../contexts/AuthContext'

const { Title, Text } = Typography
const { TextArea } = Input

// 备品备件类型选择器 — 选中态颜色增强
const SPARE_PARTS_SEG_STYLE = `
  .spare-parts-type-seg .ant-segmented-item-selected {
    background: #1677ff !important;
  }
  .spare-parts-type-seg .ant-segmented-item-selected .ant-segmented-item-label {
    color: #fff !important;
  }
`

// 看板阶段定义
const PHASES = [
  { key: 'prepare', title: '准备阶段', color: '#faad14' },
  { key: 'working', title: '施工中', color: '#1890ff' },
  { key: 'acceptance', title: '验收中', color: '#722ed1' },
  { key: 'done', title: '已完成', color: '#52c41a' },
]

const RISK_MEASURE_PAIRS = [
  { key: 'mainRisk', risk: '工作主要风险', measure: '采取的安全措施' },
  { key: 'electricity', risk: '施工用电触电', measure: '严禁私拉乱接电源线' },
  { key: 'height', risk: '高处坠落', measure: '规范穿戴五点式双扣安全带' },
  { key: 'throwing', risk: '高空抛物', measure: '严禁高空抛物' },
  { key: 'welding', risk: '电焊切割烧伤烫伤', measure: '规范穿戴劳保防护用品' },
  { key: 'crush', risk: '机械绞伤重物砸伤', measure: '注意规避危险源' },
  { key: 'hoisting', risk: '吊具老化吊装物砸伤', measure: '严禁进入正在吊装的区域' },
  { key: 'briefing', risk: '班前未安全交底', measure: '班前进行安全教育' },
  { key: 'liftOp', risk: '吊装作业', measure: '拉警戒线、做好安全监护' },
  { key: 'fire', risk: '禁火区动火', measure: '开审批单，做好防火防爆' },
  { key: 'toxic', risk: '有毒气体氧气含量低', measure: '做好气体通风及检测' },
  { key: 'confined', risk: '密闭空间', measure: '做好气体通风及检测' },
]

// 将后端返回的相对路径转换为可访问的完整URL
// 后端返回格式：/api/files/2026/05/10/xxx.png
// 访问格式：http://<host>:8080/api/files/...
const resolvePhotoUrl = (photoUrl) => {
  if (!photoUrl) return ''
  if (photoUrl.startsWith('http')) return photoUrl
  const host = window.location.hostname
  return `http://${host}:8080${photoUrl}`
}

// ===================== 甘特图组件 =====================
function GanttChart({ plan, items, deviceNameLookup }) {
  if (!plan || !items || items.length === 0) return <Empty description="暂无检修项目" />

  const getDisplayName = (item) => {
    if (item?.equipmentId) {
      const info = deviceNameLookup?.current?.[item.equipmentId]
      if (info?.aliases) return info.aliases
    }
    return item?.deviceName || ''
  }

  const startDate = dayjs(plan.startDate)
  const endDate = dayjs(plan.endDate)
  const totalDays = endDate.diff(startDate, 'day') + 1

  // 生成日期列（每天一列，超过30天则按周显示）
  const days = []
  for (let i = 0; i < totalDays; i++) {
    days.push(startDate.add(i, 'day'))
  }

  const today = dayjs()
  const CELL_W = totalDays > 30 ? 20 : 28
  const LEFT_W = 320

  // 解析 subItems JSON，返回子设备名称列表
  const parseSubItemNames = (subItemsStr) => {
    if (!subItemsStr || subItemsStr === '[]') return []
    try {
      const arr = JSON.parse(subItemsStr)
      return (arr || []).map(s => s.name || s.code || '').filter(Boolean)
    } catch { return [] }
  }

  // 检查是否有任一项目包含检修内容或子设备清单（决定是否显示额外行）
  const hasExtra = items.some(i => i.workContent || (i.subItems && i.subItems !== '[]'))

  return (
    <div style={{ overflowX: 'auto', fontSize: 12 }}>
      <div style={{ minWidth: LEFT_W + totalDays * CELL_W }}>
        {/* 日期表头 */}
        <div style={{ display: 'flex', borderBottom: '1px solid #f0f0f0' }}>
          <div style={{ width: LEFT_W, minWidth: LEFT_W, fontWeight: 600, padding: '6px 8px', background: '#fafafa', borderRight: '1px solid #f0f0f0' }}>
            设备/工序
          </div>
          {days.map((d, i) => (
            <div
              key={i}
              style={{
                width: CELL_W, minWidth: CELL_W, textAlign: 'center',
                padding: '4px 0', background: d.day() === 0 || d.day() === 6 ? '#fff7e6' : '#fafafa',
                borderRight: '1px solid #f0f0f0', fontWeight: d.isSame(today, 'day') ? 700 : 400,
                color: d.isSame(today, 'day') ? '#1890ff' : d.day() === 0 || d.day() === 6 ? '#fa8c16' : '#333',
                fontSize: totalDays > 30 ? 10 : 12,
              }}
            >
              {totalDays > 30 ? d.format('D') : d.format('M/D')}
            </div>
          ))}
        </div>

        {/* 检修项目行 */}
        {items.map((item, idx) => {
          const itemStart = item.planStartDate ? dayjs(item.planStartDate) : null
          const itemEnd = item.planEndDate ? dayjs(item.planEndDate) : null
          const startOffset = itemStart ? Math.max(0, itemStart.diff(startDate, 'day')) : null
          const barLen = (itemStart && itemEnd) ? Math.max(1, itemEnd.diff(itemStart, 'day') + 1) : null
          const completion = item.latestCompletion != null ? Number(item.latestCompletion) : 0
          const barColor = completion >= 1 ? '#52c41a' : completion >= 0.8 ? '#1890ff' : completion >= 0.5 ? '#faad14' : '#ff4d4f'
          const subNames = parseSubItemNames(item.subItems)
          const hasWorkContent = item.workContent && item.workContent.trim()

          // 动态行高：有检修内容和子设备清单时更高
          const rowHeight = (hasWorkContent && subNames.length > 0) ? 80
            : (hasWorkContent || subNames.length > 0) ? 64
            : 40

          return (
            <div
              key={item.id}
              style={{ display: 'flex', borderBottom: '1px solid #f0f0f0', background: idx % 2 === 0 ? '#fff' : '#fafafa', minHeight: rowHeight }}
            >
              <div style={{
                width: LEFT_W, minWidth: LEFT_W, padding: '4px 8px', borderRight: '1px solid #f0f0f0',
                display: 'flex', flexDirection: 'column', justifyContent: 'center'
              }}>
                {/* 设备名称行 */}
                <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <Text type="secondary" style={{ fontSize: 11 }}>{item.workshop} / </Text>
                  {item.equipmentId ? (
                    <a onClick={() => window.open(`/equipment/${item.equipmentId}`)} style={{ cursor: 'pointer' }}>{getDisplayName(item)}</a>
                  ) : (
                    getDisplayName(item)
                  )}
                </div>
                {/* 检修内容 */}
                {hasWorkContent && (
                  <Tooltip title={item.workContent}>
                    <div style={{ fontSize: 11, color: '#555', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                      <Text type="secondary" style={{ fontSize: 10 }}>检修内容：</Text>
                      {item.workContent}
                    </div>
                  </Tooltip>
                )}
                {/* 待检修设备清单 */}
                {subNames.length > 0 && (
                  <Tooltip title={subNames.join('、')}>
                    <div style={{ fontSize: 11, color: '#555', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                      <Text type="secondary" style={{ fontSize: 10 }}>待检设备：</Text>
                      {subNames.join('、')}
                    </div>
                  </Tooltip>
                )}
                {/* 进度条 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                  <Progress percent={Math.round(completion * 100)} size="small" style={{ width: 80, margin: 0 }} showInfo={false}
                    strokeColor={barColor} />
                  <Text style={{ fontSize: 10, color: barColor }}>{Math.round(completion * 100)}%</Text>
                </div>
              </div>
              {/* 甘特条 */}
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexGrow: 1 }}>
                {days.map((d, i) => (
                  <div key={i} style={{
                    width: CELL_W, minWidth: CELL_W, height: '100%',
                    background: d.day() === 0 || d.day() === 6 ? 'rgba(250,140,22,0.04)' : 'transparent',
                    borderRight: '1px solid #f0f0f0',
                  }} />
                ))}
                {startOffset !== null && barLen !== null && (
                  <div style={{
                    position: 'absolute',
                    left: startOffset * CELL_W + 2,
                    width: Math.min(barLen * CELL_W - 4, (totalDays - startOffset) * CELL_W - 4),
                    height: 18,
                    borderRadius: 4,
                    background: barColor,
                    opacity: 0.85,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 600,
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}>
                    {barLen > 3 && item.planDays != null ? `${item.planDays}天` : ''}
                  </div>
                )}
                {/* 今日线 */}
                {today.isBetween(startDate, endDate, 'day', '[]') && (
                  <div style={{
                    position: 'absolute',
                    left: today.diff(startDate, 'day') * CELL_W + CELL_W / 2,
                    top: 0, bottom: 0, width: 2,
                    background: '#1890ff', opacity: 0.5, zIndex: 10,
                    pointerEvents: 'none',
                  }} />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ===================== 待补录检测工具函数 =====================
/**
 * 计算项目的待补录日期列表（限制在计划日期范围内）
 * @param {object} item - 检修项目（需含 planStartDate）
 * @param {Array} existingLogs - 已有的日报记录 [{ logDate: '2026-01-01', ... }]
 * @param {string} planEndDate - 检修计划的结束日期（YYYY-MM-DD），用于限制补录范围
 * @returns {Array<string>} 缺失的日期列表，按日期升序排列
 */
function getMissingLogDates(item, existingLogs, planEndDate) {
  // 进度已达 100%，不再提示补录
  if (item?.latestCompletion != null && Number(item.latestCompletion) >= 1) return []
  if (!item?.planStartDate) return []
  const start = dayjs(item.planStartDate)
  // 上限取 yesterday 和 planEndDate 中较早者（不检查未来日期）
  const yesterday = dayjs().subtract(1, 'day')
  const planEnd = planEndDate ? dayjs(planEndDate) : yesterday
  const end = planEnd.isBefore(yesterday) ? planEnd : yesterday
  if (end.isBefore(start)) return []
  const existingDates = new Set(existingLogs.map(l => l.logDate))
  const missing = []
  let d = start
  while (d.isBefore(end) || d.isSame(end, 'day')) {
    const dateStr = d.format('YYYY-MM-DD')
    if (!existingDates.has(dateStr)) missing.push(dateStr)
    d = d.add(1, 'day')
  }
  return missing
}

// ===================== 待补录日报弹窗 =====================
function BackfillModal({ open, dates, item, displayName, onSelect, onClose }) {
  if (!open || !dates?.length) return null
  return (
    <Modal
      title={<Space><ExclamationCircleOutlined style={{ color: '#faad14' }} />待补录日报</Space>}
      open={open}
      onCancel={onClose}
      footer={null}
      width={480}
      destroyOnHidden
    >
      <div style={{ marginBottom: 16 }}>
        <Text>
          检测到 <Text strong style={{ color: '#faad14' }}>「{displayName || item?.deviceName || ''}」</Text> 
          有 <Text strong style={{ color: '#faad14' }}>{dates.length}</Text> 条日报未录入，
          请按日期顺序依次补录：
        </Text>
      </div>
      <List
        size="small"
        bordered
        dataSource={dates}
        renderItem={(date, index) => (
          <List.Item
            style={{ cursor: 'pointer', transition: 'background 0.2s' }}
            onMouseEnter={e => e.currentTarget.style.background = '#fafafa'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            onClick={() => onSelect(date)}
          >
            <Space>
              <Tag>#{index + 1}</Tag>
              <CalendarOutlined />
              <Text>{date}</Text>
              <Text type="secondary">({dayjs(date).format('M月D日 dddd')})</Text>
            </Space>
          </List.Item>
        )}
      />
      <div style={{ marginTop: 12, textAlign: 'center' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>点击某条记录，进入该日期的日报补录</Text>
      </div>
    </Modal>
  )
}

// ===================== 日报录入/编辑抽屉 =====================
function DailyLogDrawer({ open, item, displayName, editingLog, backfillDate, onClose, onSaved }) {
  const [form] = Form.useForm()
  const [fileList, setFileList] = useState([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [existingLog, setExistingLog] = useState(null)
  const [dragOver, setDragOver] = useState(false)    // 拖拽高亮
  const uploadingRef = useRef(false)                  // 防重复粘贴上传
  const drawerBodyRef = useRef(null)

  // 当item变化或抽屉打开时，加载已有日报 + 上次完成率
  useEffect(() => {
    if (!open || !item) return
    form.resetFields()
    setFileList([])
    setExistingLog(null)

    // 如果是编辑模式，直接预填日报数据
    if (editingLog) {
      setExistingLog(editingLog)
      form.setFieldsValue({
        logDate: dayjs(editingLog.logDate),
        completionRate: editingLog.completionRate != null ? Math.round(editingLog.completionRate * 100) : undefined,
        progressDesc: editingLog.progressDesc,
        remark: editingLog.remark,
      })
      setFileList(
        (editingLog.photos || []).map((p, i) => ({
          uid: String(p.id || i),
          name: p.photoName || `照片${i + 1}`,
          status: 'done',
          url: resolvePhotoUrl(p.photoUrl),
          photoUrl: p.photoUrl,
          photoName: p.photoName,
          photoSize: p.photoSize,
        }))
      )
      return
    }

    // 新建模式：补录日期优先，否则默认今天
    if (backfillDate) {
      form.setFieldsValue({ logDate: dayjs(backfillDate) })
    } else {
      form.setFieldsValue({ logDate: dayjs() })
    }

    // 加载该条目最新的日报完成率，作为新建日报的预填值
    overhaulApi.getItem(item.id).then(detail => {
      if (!detail?.data?.dailyLogs) return
      const logs = detail.data.dailyLogs
      if (logs.length === 0) return
      // 按日期排序，取最近一条
      const sorted = [...logs].sort((a, b) => b.logDate.localeCompare(a.logDate))
      const latest = sorted[0]
      if (latest?.completionRate != null) {
        form.setFieldValue('completionRate', Math.round(latest.completionRate * 100))
      }
    }).catch(() => {})
  }, [open, item, editingLog, backfillDate])

  // 监听日期变化，加载已有日报
  const handleDateChange = async (date) => {
    if (!date || !item) return
    try {
      const detail = await overhaulApi.getItem(item.id)
      if (detail?.data?.dailyLogs) {
        const log = detail.data.dailyLogs.find(l => l.logDate === date.format('YYYY-MM-DD'))
        if (log) {
          setExistingLog(log)
          form.setFieldsValue({
            completionRate: log.completionRate != null ? Math.round(log.completionRate * 100) : undefined,
            progressDesc: log.progressDesc,
            remark: log.remark,
          })
          setFileList(
            (log.photos || []).map((p, i) => ({
              uid: String(p.id || i),
              name: p.photoName || `照片${i + 1}`,
              status: 'done',
              url: resolvePhotoUrl(p.photoUrl),
              photoUrl: p.photoUrl,
              photoName: p.photoName,
              photoSize: p.photoSize,
            }))
          )
        } else {
          setExistingLog(null)
          // 清空进度描述（日期变了，描述需要重新填写）
          // 但保留完成率（填上次进度）
          form.setFieldsValue({ progressDesc: undefined, remark: undefined })
          setFileList([])
        }
      }
    } catch { /* ignore */ }
  }

  const handleUpload = async ({ file, onSuccess, onError }) => {
    setUploading(true)
    try {
      const res = await uploadApi.upload(file)
      onSuccess(res.data)
      return res.data
    } catch (e) {
      onError(e)
    } finally {
      setUploading(false)
    }
  }

  // 粘贴板上传：将 ClipboardEvent 中的图片上传并追加到 fileList
  const handlePasteUpload = async (imageFile) => {
    if (uploadingRef.current) return  // 防重复
    if (fileList.length >= 20) {
      message.warning('最多上传 20 张照片')
      return
    }
    const isImage = imageFile.type.startsWith('image/')
    if (!isImage) return
    const isLt10M = imageFile.size / 1024 / 1024 < 10
    if (!isLt10M) {
      message.error('粘贴的图片大小不能超过 10MB！')
      return
    }
    // 生成唯一 uid
    const uid = `paste-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const previewUrl = URL.createObjectURL(imageFile)
    // 先以 uploading 状态插入占位
    const placeholderItem = {
      uid,
      name: imageFile.name || `粘贴图片_${Date.now()}.png`,
      status: 'uploading',
      url: previewUrl,
      originFileObj: imageFile,
    }
    uploadingRef.current = true
    setFileList(prev => [...prev, placeholderItem])
    setUploading(true)
    try {
      const res = await uploadApi.upload(imageFile)
      setFileList(prev => prev.map(f =>
        f.uid === uid
          ? { ...f, status: 'done', url: previewUrl, response: res.data, photoUrl: res.data.url, photoName: res.data.fileName, photoSize: res.data.fileSize }
          : f
      ))
      message.success('粘贴图片上传成功')
    } catch {
      setFileList(prev => prev.map(f => f.uid === uid ? { ...f, status: 'error' } : f))
      message.error('粘贴图片上传失败')
    } finally {
      setUploading(false)
      setTimeout(() => { uploadingRef.current = false }, 300)  // 延迟释放锁
    }
  }

  // 拖拽上传：处理拖入的文件列表
  const handleDropFiles = async (droppedFiles) => {
    const validFiles = []
    for (const file of droppedFiles) {
      if (fileList.length + validFiles.length >= 20) {
        message.warning('最多上传 20 张照片')
        break
      }
      if (!file.type.startsWith('image/')) {
        message.error(`"${file.name}" 不是图片文件，已跳过`)
        continue
      }
      if (file.size / 1024 / 1024 > 10) {
        message.error(`"${file.name}" 大小超过 10MB，已跳过`)
        continue
      }
      validFiles.push(file)
    }
    if (validFiles.length === 0) return

    // 批量插入占位并逐个上传
    const placeholders = validFiles.map(f => {
      const uid = `drag-${Date.now()}-${Math.random().toString(36).slice(2)}`
      return {
        uid, name: f.name, status: 'uploading', url: URL.createObjectURL(f), originFileObj: f,
      }
    })
    setFileList(prev => [...prev, ...placeholders])
    for (const pf of placeholders) {
      try {
        const res = await uploadApi.upload(pf.originFileObj)
        setFileList(prev => prev.map(f => f.uid === pf.uid ? {
          ...f, status: 'done', response: res.data, photoUrl: res.data.url, photoName: res.data.fileName, photoSize: res.data.fileSize,
        } : f))
      } catch {
        setFileList(prev => prev.map(f => f.uid === pf.uid ? { ...f, status: 'error' } : f))
        message.error(`"${pf.name}" 上传失败`)
      }
    }
  }

  const handleDragOver = (e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true) }
  const handleDragLeave = (e) => { e.preventDefault(); e.stopPropagation(); setDragOver(false) }
  const handleDrop = (e) => {
    e.preventDefault(); e.stopPropagation(); setDragOver(false)
    // 如果 drop 目标在 Upload 组件内部，由 Upload 原生处理，避免双重上传
    if (e.target.closest('.ant-upload-wrapper')) return
    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) handleDropFiles(files)
  }

  // 监听抽屉内 paste 事件（抽屉打开时挂载）
  useEffect(() => {
    if (!open) return
    const onPaste = (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          e.preventDefault()
          const file = item.getAsFile()
          if (file) handlePasteUpload(file)
          break
        }
      }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [open, fileList])

  const handleFileChange = ({ file, fileList: newList }) => {
    // 删除：Upload 传回的 newList 已移除该项，必须直接采用；
    // 若仍走下方"以旧列表为底合并"的逻辑，被删条目会从 prev 中复活，导致删除无效。
    if (file?.status === 'removed') {
      setFileList(newList)
      return
    }
    // 非删除场景：用功能更新合并，外部手动添加的条目（如粘贴/拖拽上传）不应被 Upload 内部状态覆盖
    setFileList(prev => {
      const prevMap = new Map(prev.map(f => [f.uid, f]))
      for (const f of newList) {
        // Upload 传来的条目优先（status 可能已更新为 done/error）
        prevMap.set(f.uid, f)
      }
      return Array.from(prevMap.values())
    })
  }

  const handleSave = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const photos = fileList
        .filter(f => f.status === 'done')
        .map(f => ({
          photoUrl: f.response?.url || f.photoUrl || f.url,
          photoName: f.name,
          photoSize: f.size || f.photoSize,
        }))
      await overhaulApi.saveDailyLog({
        itemId: item.id,
        logDate: values.logDate.format('YYYY-MM-DD'),
        completionRate: values.completionRate != null ? values.completionRate / 100 : null,
        progressDesc: values.progressDesc,
        remark: values.remark,
        photos,
      })
      message.success('日报保存成功')
      // 自动阶段流转
      if (item.phase === 'prepare') {
        try { await overhaulApi.updateItemPhase(item.id, 'working') } catch {}
      } else if (item.phase === 'working' && values.completionRate != null && values.completionRate >= 100) {
        try { await overhaulApi.updateItemPhase(item.id, 'acceptance') } catch {}
      }
      onSaved()
      onClose()
    } catch {
      message.error('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      title={
        <Space>
          <CameraOutlined style={{ color: '#1890ff' }} />
          <span>{editingLog ? '编辑日报' : '录入每日进度'}</span>
          {item && <Tag color="blue">{displayName || item.deviceName}</Tag>}
        </Space>
      }
      open={open}
      onClose={onClose}
      width={520}
      footer={
        <div style={{ textAlign: 'right' }}>
          <Button onClick={onClose} style={{ marginRight: 8 }}>取消</Button>
          <Button type="primary" loading={saving} onClick={handleSave}>
            保存日报
          </Button>
        </div>
      }
    >
      {item && (
        <div style={{ marginBottom: 16, padding: 12, background: '#f6ffed', borderRadius: 8, border: '1px solid #b7eb8f' }}>
          <div><Text strong>{displayName || item.deviceName}</Text><Text type="secondary"> · {item.workshop}</Text></div>
          <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>{item.workContent}</div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            <Tag color="orange">{item.contractor || '自有'}</Tag>
            <Tag>计划 {item.planDays ?? '-'} 天</Tag>
            {item.planStartDate && <Tag color="geekblue">{item.planStartDate} ~ {item.planEndDate}</Tag>}
          </div>
        </div>
      )}

      {existingLog && (
        <div style={{ marginBottom: 12, padding: 8, background: '#fffbe6', borderRadius: 6, border: '1px solid #ffe58f', fontSize: 12 }}>
          ⚠️ 该日期已有日报记录，保存后将覆盖原有内容（含照片）
        </div>
      )}

      <Form form={form} layout="vertical">
        <Form.Item name="logDate" label="日报日期" rules={[{ required: true }]}>
          <DatePicker style={{ width: '100%' }} onChange={handleDateChange} />
        </Form.Item>
        <Form.Item name="completionRate" label="完成率（%）">
          <InputNumber min={0} max={100} style={{ width: '100%' }} placeholder="0~100" />
        </Form.Item>
        <Form.Item name="progressDesc" label="进度描述" rules={[{ required: true, message: '请填写进度描述' }]}>
          <TextArea rows={4} placeholder="描述今日完成的工作内容、关键节点进展..." showCount maxLength={500} />
        </Form.Item>
        <Form.Item name="remark" label="备注">
          <TextArea rows={2} placeholder="可选，如：等待材料、天气影响等" />
        </Form.Item>

        <Divider orientation="left">
          <Space>
            <PictureOutlined />
            现场照片（可上传多张）
          </Space>
        </Divider>

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onPaste={(e) => {
            const items = e.clipboardData?.items
            if (!items) return
            for (const it of items) {
              if (it.kind === 'file' && it.type.startsWith('image/')) {
                e.preventDefault()
                const file = it.getAsFile()
                if (file && !uploadingRef.current) { e.preventDefault(); handlePasteUpload(file) }
                break
              }
            }
          }}
          tabIndex={0}
          style={{
            border: dragOver ? '2px dashed #1890ff' : '2px dashed #d9d9d9',
            borderRadius: 8,
            padding: 8,
            background: dragOver ? 'rgba(24,144,255,0.04)' : '#fafafa',
            transition: 'all 0.2s',
            outline: 'none',
            minHeight: 102,
          }}
        >
          <Upload
            customRequest={handleUpload}
            listType="picture-card"
            fileList={fileList}
            onChange={handleFileChange}
            accept="image/*"
            multiple
            showUploadList={{ showPreviewIcon: false }}
            beforeUpload={(file) => {
              const isImage = file.type.startsWith('image/')
              if (!isImage) {
                message.error('只能上传图片文件！')
                return false
              }
              const isLt10M = file.size / 1024 / 1024 < 10
              if (!isLt10M) {
                message.error('图片大小不能超过10MB！')
                return false
              }
              return true
            }}
          >
            {fileList.length < 20 ? (
              <div>
                <PlusOutlined />
                <div style={{ marginTop: 8, fontSize: 12 }}>上传照片</div>
              </div>
            ) : null}
          </Upload>
          <div style={{ fontSize: 12, color: '#999', marginTop: fileList.length > 0 ? 6 : 0 }}>
            支持 JPG、PNG、WEBP 等格式，单张最大 10MB，最多 20 张
          </div>
        </div>
      </Form>
    </Drawer>
  )
}

// ===================== 照片预览模态框 =====================
function PhotoViewModal({ open, log, item, onClose }) {
  if (!log) return null
  const photos = log.photos || []
  return (
    <Modal
      title={
        <Space>
          <PictureOutlined />
          {displayName || item?.deviceName} · {log.logDate} 现场照片
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width={780}
    >
      {photos.length === 0 ? (
        <Empty description="本次日报暂无照片" />
      ) : (
        <Image.PreviewGroup>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {photos.map((p, i) => (
              <div key={i} style={{ position: 'relative' }}>
                <Image
                  src={resolvePhotoUrl(p.photoUrl)}
                  width={160}
                  height={120}
                  style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #f0f0f0' }}
                  fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyBIPSCARCy3IRYyiIKCgoGBkXEBgcP///8zAAAMDA0MBgYHFgAAAABI+"
                />
                <div style={{ textAlign: 'center', fontSize: 11, color: '#666', marginTop: 2 }}>
                  照片 {i + 1}
                </div>
              </div>
            ))}
          </div>
        </Image.PreviewGroup>
      )}
      {log.progressDesc && (
        <div style={{ marginTop: 16, padding: 12, background: '#f6ffed', borderRadius: 6 }}>
          <Text strong>进度描述：</Text>
          <div style={{ marginTop: 4 }}>{log.progressDesc}</div>
        </div>
      )}
    </Modal>
  )
}

// ===================== 日报列表模态框 =====================
function DailyLogListModal({ open, item, displayName, onClose }) {
  const { message } = App.useApp()
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !item) return
    setLoading(true)
    overhaulApi.getDailyLogsByItem(item.id)
      .then(res => {
        setLogs(res.data || [])
      })
      .catch(() => {
        message.error('加载日报记录失败')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [open, item, message])

  const columns = [
    {
      title: '日期',
      dataIndex: 'logDate',
      key: 'logDate',
      width: 120,
      render: (text) => text || '-',
    },
    {
      title: '完成率',
      dataIndex: 'completionRate',
      key: 'completionRate',
      width: 100,
      render: (rate) => {
        if (rate == null) return <Text type="secondary">-</Text>
        const pct = Math.round(Number(rate) * 100)
        return (
          <Progress
            percent={pct}
            size="small"
            format={() => `${pct}%`}
            style={{ minWidth: 60 }}
          />
        )
      },
    },
    {
      title: '进度描述',
      dataIndex: 'progressDesc',
      key: 'progressDesc',
      ellipsis: { showTitle: false },
      render: (text) => (
        <Tooltip title={text || '-'} placement="topLeft">
          <Text style={{ maxWidth: 300 }} ellipsis>{text || '-'}</Text>
        </Tooltip>
      ),
    },
    {
      title: '照片',
      key: 'photos',
      width: 260,
      render: (_, record) => {
        const photos = record.photos
        if (!photos || photos.length === 0) {
          return <Text type="secondary">无</Text>
        }
        return (
          <Image.PreviewGroup>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {photos.map((p, idx) => (
                <Image
                  key={idx}
                  width={52}
                  height={52}
                  src={resolvePhotoUrl(p.photoUrl)}
                  style={{ objectFit: 'cover', borderRadius: 4 }}
                />
              ))}
            </div>
          </Image.PreviewGroup>
        )
      }
    },
  ]

  return (
    <Modal
      title={`「${displayName || item?.deviceName || ''}」日报记录`}
      open={open}
      onCancel={onClose}
      footer={null}
      width={800}
      destroyOnHidden
    >
      <Spin spinning={loading}>
        {!loading && logs.length === 0 ? (
          <Empty description="暂无日报记录" />
        ) : (
          <Table
            rowKey="id"
            dataSource={logs}
            columns={columns}
            pagination={false}
            size="small"
            scroll={{ y: 400 }}
          />
        )}
      </Spin>
    </Modal>
  )
}

// ===================== 看板拖拽组件 =====================
function DroppableColumn({ phase, count, children }) {
  const { isOver, setNodeRef } = useDroppable({ id: phase.key })
  return (
    <div
      ref={setNodeRef}
      style={{
        minWidth: 280, maxWidth: 320, flex: 1,
        outline: isOver ? `2px dashed ${phase.color}` : 'none',
        outlineOffset: -2,
        borderRadius: 6,
        transition: 'outline 0.15s',
      }}
    >
      <div style={{
        background: phase.color, color: '#fff', padding: '8px 12px',
        borderRadius: '6px 6px 0 0', fontWeight: 600, fontSize: 14,
        display: 'flex', justifyContent: 'space-between',
      }}>
        <span>{phase.title}</span>
        <Badge count={count} style={{ backgroundColor: 'rgba(255,255,255,0.3)' }} />
      </div>
      <div style={{
        background: isOver ? '#f0f5ff' : '#fafafa', minHeight: 200, padding: 8,
        borderRadius: '0 0 6px 6px', border: '1px solid #f0f0f0', borderTop: 0,
        transition: 'background 0.15s',
      }}>
        {children.length === 0 ? (
          <Empty description={
            isOver 
              ? '松开以移入' 
              : phase.key === 'prepare' ? '暂无需准备的检修项目'
              : phase.key === 'working' ? '暂无施工中的项目'
              : phase.key === 'acceptance' ? '暂无待验收的项目'
              : '暂无已完成的项目'
          } image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ paddingTop: 40 }} />
        ) : (
          children
        )}
      </div>
    </div>
  )
}

// ===================== 已完成阶段附件组件 =====================
const DONE_MAX_FILE_SIZE = 50 * 1024 * 1024 // 单文件 50MB
// 危险扩展名黑名单（与后端保持一致）
const DONE_BLOCKED_EXTS = ['exe', 'bat', 'sh', 'ps1', 'cmd', 'com', 'scr', 'vbs', 'js']
// 允许的常见格式（PDF/Word/图片/Excel/文本/压缩包）
const DONE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.gif,.bmp,.webp,.txt,.zip,.rar'

// 按文件扩展名返回类型图标：pdf→红, word→蓝, excel→绿, 图片→紫, 其他→灰
const getDoneFileIcon = (fileName) => {
  const ext = (fileName || '').split('.').pop().toLowerCase()
  if (ext === 'pdf') return <FilePdfOutlined style={{ color: '#ff4d4f' }} />
  if (['doc', 'docx'].includes(ext)) return <FileWordOutlined style={{ color: '#1890ff' }} />
  if (['xls', 'xlsx'].includes(ext)) return <FileExcelOutlined style={{ color: '#52c41a' }} />
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext)) return <FileImageOutlined style={{ color: '#722ed1' }} />
  return <FileTextOutlined style={{ color: '#8c8c8c' }} />
}

// 触发按钮 + 模态窗口，支持双击上传、拖拽上传、粘贴上传
function DoneAttachments({ itemId }) {
  const { message } = App.useApp()
  const [modalOpen, setModalOpen] = useState(false)
  const [attachments, setAttachments] = useState([])
  const [uploadingFiles, setUploadingFiles] = useState([]) // [{ uid, name, percent }]

  const loadAttachments = useCallback(async () => {
    try {
      const res = await overhaulApi.getDoneAttachments(itemId)
      setAttachments(res.data || [])
    } catch {
      setAttachments([])
    }
  }, [itemId])

  useEffect(() => { loadAttachments() }, [loadAttachments])

  // 粘贴上传：监听 paste 事件读取剪贴板文件
  useEffect(() => {
    if (!modalOpen) return
    const handlePaste = (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.kind === 'file') {
          const file = item.getAsFile()
          if (file) doUpload(file)
        }
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [modalOpen, /* doUpload ref */])

  // 上传前校验
  const validateFile = (file) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (DONE_BLOCKED_EXTS.includes(ext)) {
      message.error(`不允许上传 .${ext} 格式文件`)
      return false
    }
    if (file.size > DONE_MAX_FILE_SIZE) {
      message.error(`「${file.name}」超过 50MB 大小限制`)
      return false
    }
    return true
  }

  // 自定义上传逻辑
  const doUpload = async (file) => {
    if (!validateFile(file)) return
    const uid = file.uid || `${Date.now()}-${Math.random()}`
    setUploadingFiles(prev => [...prev, { uid, name: file.name, percent: 0 }])
    const formData = new FormData()
    formData.append('file', file)
    try {
      await overhaulApi.uploadDoneFile(itemId, formData, (percent) => {
        setUploadingFiles(prev => prev.map(f => (f.uid === uid ? { ...f, percent } : f)))
      })
      message.success(`「${file.name}」上传成功`)
      loadAttachments()
    } catch (err) {
      message.error(err?.message || `「${file.name}」上传失败`)
    } finally {
      setUploadingFiles(prev => prev.filter(f => f.uid !== uid))
    }
  }

  // 上传前校验（Upload.Dragger 标准回调）
  const beforeUpload = (file) => {
    return validateFile(file)
  }

  // 自定义请求（Upload.Dragger 标准回调）
  const customRequest = async ({ file, onSuccess, onError }) => {
    await doUpload(file)
    onSuccess()
  }

  const handleDelete = async (att) => {
    try {
      await overhaulApi.deleteDoneAttachment(att.id)
      message.success('已删除')
      loadAttachments()
    } catch {
      message.error('删除失败')
    }
  }

  const handlePreview = (att) => {
    window.open(overhaulApi.previewDoneAttachment(att.id), '_blank')
  }

  const handleDownload = (att) => {
    const link = document.createElement('a')
    link.href = overhaulApi.downloadDoneAttachment(att.id)
    link.download = att.fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <>
      <div
        style={{ borderTop: '1px dashed #f0f0f0', paddingTop: 8 }}
        onClick={e => e.stopPropagation()}
        onDoubleClick={e => e.stopPropagation()}
      >
        <Button
          size="small"
          icon={<PaperClipOutlined />}
          block
          onClick={(e) => { e.stopPropagation(); setModalOpen(true) }}
        >
          {attachments.length > 0 ? `附件 (${attachments.length})` : '上传附件'}
        </Button>
        {/* 已上传文件缩略列表（仅显示前3个） */}
        {attachments.slice(0, 3).map(att => (
          <div
            key={att.id}
            style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 6px', marginTop: 3, fontSize: 12 }}
          >
            {getDoneFileIcon(att.fileName)}
            <Text style={{ flex: 1, fontSize: 12, minWidth: 0 }} ellipsis={{ tooltip: att.fileName }}>
              {att.fileName}
            </Text>
          </div>
        ))}
        {attachments.length > 3 && (
          <Text type="secondary" style={{ fontSize: 11, paddingLeft: 6 }}>+{attachments.length - 3} 个文件</Text>
        )}
      </div>

      <Modal
        title="已完成阶段附件"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={640}
        destroyOnClose
      >
        {/* 拖拽/点击上传区域 */}
        <Upload.Dragger
          multiple
          accept={DONE_ACCEPT}
          showUploadList={false}
          beforeUpload={beforeUpload}
          customRequest={customRequest}
          style={{ marginBottom: 16 }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined style={{ fontSize: 36, color: '#1677ff' }} />
          </p>
          <p className="ant-upload-text">点击上传 或 拖拽文件到此处</p>
          <p className="ant-upload-hint">支持双击、拖拽、Ctrl+V 粘贴上传</p>
          <p className="ant-upload-hint" style={{ fontSize: 11, color: '#999' }}>
            支持 PDF / Word / Excel / 图片 / TXT / ZIP / RAR，单文件 ≤50MB
          </p>
        </Upload.Dragger>

        {/* 上传中进度条 */}
        {uploadingFiles.map(f => (
          <div key={f.uid} style={{ marginBottom: 8 }}>
            <Text style={{ fontSize: 12, display: 'block' }} ellipsis={{ tooltip: f.name }}>{f.name}</Text>
            <Progress percent={f.percent} size="small" status="active" style={{ margin: 0 }} />
          </div>
        ))}

        {/* 已上传文件列表 */}
        {attachments.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
              已上传文件 ({attachments.length})
            </Text>
            {attachments.map(att => (
              <div
                key={att.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', borderRadius: 6, background: '#fafafa', marginBottom: 4,
                }}
              >
                {getDoneFileIcon(att.fileName)}
                <Text style={{ fontSize: 13, flex: 1, minWidth: 0 }} ellipsis={{ tooltip: att.fileName }}>
                  {att.fileName}
                </Text>
                <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                  {att.fileSize ? `${(att.fileSize / 1024 / 1024).toFixed(1)} MB` : ''}
                </Text>
                <Tooltip title="预览">
                  <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => handlePreview(att)} />
                </Tooltip>
                <Tooltip title="下载">
                  <Button size="small" type="text" icon={<DownloadOutlined />} onClick={() => handleDownload(att)} />
                </Tooltip>
                <Popconfirm title="删除该附件？" okText="删除" cancelText="取消" onConfirm={() => handleDelete(att)}>
                  <Tooltip title="删除">
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                  </Tooltip>
                </Popconfirm>
              </div>
            ))}
          </div>
        )}

        {attachments.length === 0 && uploadingFiles.length === 0 && (
          <Empty description="暂无附件，拖拽或粘贴文件到上方区域上传" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </Modal>
    </>
  )
}

function DraggableCard({ item, phase, hasNotice, hasPermit, onOpenDrawer, onOpenParts, onOpenNotice, onOpenAcceptance, onOpenPermit, onOpenDailyLogs, onPhaseChange, getDisplayName }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('overhaul:create')
  const canUpdate = hasPermission('overhaul:update')
  const canAcceptance = hasPermission('acceptance:create')
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id, disabled: item.phase === 'done' })
  const style = {
    marginBottom: 8,
    cursor: isDragging ? 'grabbing' : 'grab',
    opacity: isDragging ? 0.5 : 1,
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
  }
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <Tooltip
        mouseEnterDelay={0.5}
        mouseLeaveDelay={0.1}
        title={
          <div style={{ maxWidth: 320, maxHeight: 260, overflowY: 'auto', fontSize: 12 }}>
            <div style={{ marginBottom: 6 }}><Text strong style={{ fontSize: 14 }}>{getDisplayName(item)}</Text></div>
            {item.workContent && (
              <div style={{ marginBottom: 4 }}>
                <Text type="secondary">检修内容：</Text>
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{item.workContent}</div>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 12px' }}>
              <Text type="secondary">车间：</Text><Text>{item.workshop || '-'}</Text>
              <Text type="secondary">施工单位：</Text><Text>{item.contractor || '-'}</Text>
              <Text type="secondary">计划时间：</Text>
              <Text>
                {item.planStartDate ? item.planStartDate + (item.planEndDate ? ' ~ ' + item.planEndDate : '') : '-'}
              </Text>
              {item.budget != null && (
                <><Text type="secondary">预算：</Text><Text>{Number(item.budget).toLocaleString()} 元</Text></>
              )}
              {item.phase && (
                <><Text type="secondary">阶段：</Text>
                <Tag color={PHASES.find(p => p.key === item.phase)?.color} style={{ margin: 0, fontSize: 11 }}>
                  {PHASES.find(p => p.key === item.phase)?.title}
                </Tag></>
              )}
              {item.isCritical && (
                <><Text type="secondary">优先级：</Text><Tag color="red" style={{ margin: 0, fontSize: 11 }}>重点</Tag></>
              )}
              {item.remark && (
                <><Text type="secondary">备注：</Text><Text style={{ whiteSpace: 'pre-wrap' }}>{item.remark}</Text></>
              )}
            </div>
          </div>
        }
        styles={{ root: { maxWidth: 360 } }}
      >
      <Card
        size="small"
        hoverable
        style={{ pointerEvents: 'auto' }}
        onDoubleClick={(e) => { e.stopPropagation(); phase.key === 'done' && onOpenDailyLogs ? onOpenDailyLogs() : onOpenDrawer() }}
        title={
          <Text strong style={{ fontSize: 13 }}>{getDisplayName(item)}</Text>
        }
        extra={
          <div onClick={e => e.stopPropagation()} style={{ display: 'flex', gap: 4 }}>
            {item.phase === 'prepare' && (
              <>
                <Tooltip title="备品备件"><Button size="small" type="text" icon={<CalendarOutlined />} onClick={(e) => { e.stopPropagation(); onOpenParts() }} /></Tooltip>
                <Tooltip title="安全许可单"><Button size="small" type="text" icon={<SafetyOutlined />} onClick={(e) => { e.stopPropagation(); onOpenPermit() }} /></Tooltip>
                <Tooltip title="施工通知单"><Button size="small" type="text" icon={<FileTextOutlined />} onClick={(e) => { e.stopPropagation(); onOpenNotice() }} /></Tooltip>
              </>
            )}
            {item.phase === 'working' && canCreate && (
              <Tooltip title="录入日报"><Button size="small" type="text" icon={<CameraOutlined />} onClick={(e) => { e.stopPropagation(); onOpenDrawer() }} /></Tooltip>
            )}
            {item.phase === 'acceptance' && canAcceptance && (
              <Tooltip title="验收"><Button size="small" type="text" icon={<CheckCircleOutlined />} onClick={(e) => { e.stopPropagation(); onOpenAcceptance() }} /></Tooltip>
            )}
            {canUpdate && (
              <Dropdown
                menu={{
                  items: PHASES.filter(p => p.key !== (item.phase || 'prepare')).map(p => ({ key: p.key, label: `移至 ${p.title}` })),
                  onClick: ({ key, domEvent }) => { domEvent.stopPropagation(); onPhaseChange(item.id, key) },
                }}
              >
                <Button size="small" type="text" icon={<ClockCircleOutlined />} />
              </Dropdown>
            )}
          </div>
        }
      >
        {/* 准备阶段：突出准备信息 */}
        {item.phase === 'prepare' ? (
          <Row gutter={[8, 4]}>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>车间</Text><br /><Text style={{ fontSize: 12 }}>{item.workshop || '-'}</Text></Col>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>施工单位</Text><br /><Text style={{ fontSize: 12 }}>{item.contractor || '-'}</Text></Col>
            <Col span={24} style={{ marginTop: 4 }}>
              <Space wrap size={4}>
                {hasNotice && <Tag color="green" style={{ fontSize: 11 }}>已开具施工通知单</Tag>}
                {hasPermit && <Tag color="blue" style={{ fontSize: 11 }}>已创建安全许可单</Tag>}
                {!hasNotice && !hasPermit && <Text type="secondary" style={{ fontSize: 11 }}>待准备</Text>}
              </Space>
            </Col>
          </Row>
        ) : item.phase === 'working' ? (
          /* 施工阶段：突出施工进度 */
          <Row gutter={[8, 4]}>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>车间</Text><br /><Text style={{ fontSize: 12 }}>{item.workshop || '-'}</Text></Col>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>施工单位</Text><br /><Text style={{ fontSize: 12 }}>{item.contractor || '-'}</Text></Col>
            <Col span={24} style={{ marginTop: 4 }}>
              <Progress
                percent={item.latestCompletion ? Math.round(Number(item.latestCompletion) * 100) : 0}
                size="small"
                format={p => `${Math.round(p)}%`}
                style={{ margin: 0 }}
              />
            </Col>
            {item.latestLogDate && (
              <Col span={24}><Text type="secondary" style={{ fontSize: 11 }}>最近日报：{item.latestLogDate}</Text></Col>
            )}
          </Row>
        ) : item.phase === 'acceptance' ? (
          /* 验收阶段：突出验收信息 */
          <Row gutter={[8, 4]}>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>车间</Text><br /><Text style={{ fontSize: 12 }}>{item.workshop || '-'}</Text></Col>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>施工单位</Text><br /><Text style={{ fontSize: 12 }}>{item.contractor || '-'}</Text></Col>
            <Col span={24} style={{ marginTop: 4 }}>
              {item.acceptance ? (
                <Tag color="purple" style={{ fontSize: 11 }}>已开具验收单</Tag>
              ) : (
                <Tag color="default" style={{ fontSize: 11 }}>待验收</Tag>
              )}
            </Col>
          </Row>
        ) : (
          /* 完成阶段：突出归档信息 + 文件附件 */
          <Row gutter={[8, 4]}>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>车间</Text><br /><Text style={{ fontSize: 12 }}>{item.workshop || '-'}</Text></Col>
            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>施工单位</Text><br /><Text style={{ fontSize: 12 }}>{item.contractor || '-'}</Text></Col>
            <Col span={24} style={{ marginTop: 4 }}>
              <Space wrap size={4}>
                {item.planStartDate && <Tag color="green" style={{ fontSize: 11 }}>{item.planStartDate} 至 {item.planEndDate}</Tag>}
                <Tag color="success" style={{ fontSize: 11 }}>已归档</Tag>
              </Space>
            </Col>
            <Col span={24}>
              <DoneAttachments itemId={item.id} />
            </Col>
          </Row>
        )}
      </Card>
      </Tooltip>
    </div>
  )
}

// ===================== 主页面 =====================
export default function OverhaulPlanDetail() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('overhaul:create')
  const canUpdate = hasPermission('overhaul:update')
  const canDelete = hasPermission('overhaul:delete')
  const canExport = hasPermission('overhaul:export')
  const canSpareExport = hasPermission('spare_parts_overview:export')
  const canNoticeExport = hasPermission('notices:export')
  const { id } = useParams()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [plan, setPlan] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState('gantt')
  const [viewMode, setViewMode] = useState('table') // 'table' | 'kanban'

  // 拖拽传感器：必须移动 8px 才触发拖拽，避免双击/点击误触
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  )

  // 日报录入/编辑抽屉
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [detailItem, setDetailItem] = useState(null) // 查看详情弹窗
  const [dailyLogListOpen, setDailyLogListOpen] = useState(false) // 已完成列日报列表弹窗
  const [dailyLogListItem, setDailyLogListItem] = useState(null) // 日报列表对应的检修项目
  const [selectedItem, setSelectedItem] = useState(null)
  const [editingLog, setEditingLog] = useState(null)  // 当前正在编辑的日报

  // 待补录日报
  const [backfillOpen, setBackfillOpen] = useState(false)
  const [backfillDates, setBackfillDates] = useState([])
  const [backfillItem, setBackfillItem] = useState(null)
  const [backfillDate, setBackfillDate] = useState(null)

  // 日报状态标记 — 各项目 todayFilledMap
  const [todayFilledMap, setTodayFilledMap] = useState({})
  const todayRef = useRef(dayjs().format('YYYY-MM-DD'))

  // 查看照片模态框
  const [photoModalOpen, setPhotoModalOpen] = useState(false)
  const [selectedLog, setSelectedLog] = useState(null)

  // 项目状态标签 + 排序
  const getItemStatus = (item) => {
    const pct = item.latestCompletion != null ? Number(item.latestCompletion) : 0
    if (pct >= 1) return 'completed'
    if (pct === 0 && !todayFilledMap[item.id]) return 'pending'
    return 'inProgress'
  }
  const statusLabel = (s) => s === 'completed' ? '已完成' : s === 'pending' ? '未开始' : '进行中'
  const statusColor = (s) => s === 'completed' ? 'success' : s === 'pending' ? 'default' : 'processing'

  // 优先显示别名，无别名才显示设备名
  const getDeviceDisplayName = (item) => {
    if (item?.equipmentId) {
      const info = deviceNameLookup.current[item.equipmentId]
      if (info?.aliases) return info.aliases
    }
    return item?.deviceName || ''
  }

  const sortOrder = { inProgress: 0, pending: 1, completed: 2 }
  const sortedItems = useMemo(() => {
    const withStatus = items.map(item => ({ ...item, _status: getItemStatus(item) }))
    return withStatus.sort((a, b) => {
      // 先按状态排序
      const s = sortOrder[a._status] - sortOrder[b._status]
      if (s !== 0) return s
      // 同状态下按设备名再按 sortOrder 分组
      if (a.deviceName !== b.deviceName) return (a.deviceName || '').localeCompare(b.deviceName || '')
      return (a.sortOrder || 0) - (b.sortOrder || 0)
    })
  }, [items, todayFilledMap])
  const [selectedLogItem, setSelectedLogItem] = useState(null)

  // 项目管理
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [itemForm] = Form.useForm()

  // 项目详情（展开时加载日报列表）
  const [itemDetail, setItemDetail] = useState({}) // { [itemId]: detailObj }

  // 下拉选项
  const [workshopOptions, setWorkshopOptions] = useState([])
  const [deviceNameTreeData, setDeviceNameTreeData] = useState([]) // 一级设备选项
  const deviceNameLookup = useRef({})  // id -> { name, code } 映射
  const equipmentTreeRef = useRef([])  // 完整设备树，用于提取子树

  // 根据 deviceName 从 lookup 中解析 deviceId
  const resolveDeviceId = (deviceName) => {
    if (!deviceName) return null
    for (const id of Object.keys(deviceNameLookup.current)) {
      if (deviceNameLookup.current[id]?.name === deviceName) {
        return Number(id)
      }
    }
    return null
  }

  // 从 raw 设备树中查找指定节点的子树（返回 TreeSelect treeData 格式）
  const getSubTreeFromRaw = (nodes, rootId) => {
    for (const n of nodes || []) {
      if (n.id === rootId) {
        const toNode = (x) => ({
          value: x.id,
          title: `${x.code || ''} ${x.name}`,
          label: `${x.code || ''} ${x.name}`,
          children: x.children?.length ? x.children.map(toNode) : undefined,
        })
        return (n.children || []).map(toNode)
      }
      if (n.children?.length) {
        const found = getSubTreeFromRaw(n.children, rootId)
        if (found) return found
      }
    }
    return undefined
  }

  // 子设备动态行（检修设备清单）
  const [subDeviceRows, setSubDeviceRows] = useState([]) // [{id, name, code, maintenanceMeasure:''}]
  const [subDeviceSelectKey, setSubDeviceSelectKey] = useState(0) // 强制 TreeSelect 刷新
  const isEditingSubDevice = useRef(false) // 编辑模式下跳过设备切换清空
  const watchedDeviceName = Form.useWatch('deviceName', itemForm)

  // 设备变更时清空子设备列表（新增模式；编辑模式由 handleEditItem 控制）
  useEffect(() => {
    if (isEditingSubDevice.current) {
      isEditingSubDevice.current = false
      return
    }
    setSubDeviceRows([])
  }, [watchedDeviceName?.value])

  // 添加子设备行
  const addSubDeviceRow = (deviceId, deviceName, deviceCode) => {
    // 去重
    if (subDeviceRows.some(r => r.id === deviceId)) return
    setSubDeviceRows(prev => [...prev, {
      id: deviceId,
      name: deviceName,
      code: deviceCode || '',
      maintenanceMeasure: '',
    }])
    setSubDeviceSelectKey(k => k + 1)
  }

  // 删除子设备行
  const removeSubDeviceRow = (idx) => {
    setSubDeviceRows(prev => prev.filter((_, i) => i !== idx))
  }

  // 更新子设备行维修措施
  const updateSubDeviceRow = (idx, field, value) => {
    setSubDeviceRows(prev => prev.map((r, i) => i === idx ? { ...r, [field]: value } : r))
  }

  // 子设备行层级（用于 Table 缩进展示）
  const subDeviceRowsWithLevel = useMemo(() => {
    if (!equipmentTreeRef.current?.length || subDeviceRows.length === 0) return []
    const lookupDepth = (nodes, targetId, depth = 0) => {
      for (const n of nodes || []) {
        if (n.id === targetId) return depth
        if (n.children?.length) {
          const d = lookupDepth(n.children, targetId, depth + 1)
          if (d >= 0) return d
        }
      }
      return -1
    }
    const depths = subDeviceRows.map(r => lookupDepth(equipmentTreeRef.current, r.id))
    const baseDepth = Math.min(...depths)
    const indent = (d) => {
      const rel = d - baseDepth
      return rel > 0 ? '\u00A0\u00A0'.repeat(rel) + '\u251C ' : ''
    }
    return subDeviceRows.map((row, idx) => ({
      ...row,
      _idx: idx,
      _depth: depths[idx],
      _indent: indent(depths[idx]),
    }))
  }, [subDeviceRows])

  // 子设备 Table 列定义（updateSubDeviceRow/removeSubDeviceRow 使用 functional updater，闭包安全）
  const subDeviceColumns = useMemo(() => [
    {
      title: '',
      dataIndex: 'code',
      key: 'device',
      render: (code, record) => (
        <span style={{ fontSize: 13, lineHeight: '22px', display: 'flex', alignItems: 'center', gap: 6 }}>
          {record._indent ? <span style={{ color: '#d9d9d9', fontFamily: 'monospace', fontSize: 11 }}>{record._indent}</span> : null}
          <span style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 20, height: 20, borderRadius: '50%',
            background: '#f0f5ff', color: '#1677ff', fontSize: 11, fontWeight: 600,
            flexShrink: 0,
          }}>
            {record._idx + 1}
          </span>
          {code ? <Tag style={{ margin: 0, fontSize: 11, fontFamily: 'monospace' }}>{code}</Tag> : null}
          <Text style={{ fontWeight: 500 }}>{record.name}</Text>
        </span>
      ),
    },
    {
      title: '',
      dataIndex: 'maintenanceMeasure',
      key: 'measure',
      width: 180,
      render: (val, record) => (
        <Popover
          trigger="click"
          destroyTooltipOnHide
          content={
            <div>
              <div style={{ marginBottom: 4, fontSize: 12, color: '#888' }}>编辑维修措施</div>
              <Input.TextArea
                rows={3}
                value={record.maintenanceMeasure}
                onChange={e => updateSubDeviceRow(record._idx, 'maintenanceMeasure', e.target.value)}
                placeholder="描述维护/检修方式..."
                style={{ width: 260 }}
              />
            </div>
          }
        >
          <Text
            style={{
              fontSize: 12, cursor: 'pointer', lineHeight: '22px',
              color: val ? '#333' : '#bfbfbf',
              borderBottom: val ? '1px dashed #d9d9d9' : 'none',
              padding: '1px 4px', borderRadius: 2,
              transition: 'background 0.2s',
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
          >
            {val || '点击填写维修措施...'}
          </Text>
        </Popover>
      ),
    },
    {
      title: '',
      key: 'action',
      width: 80,
      align: 'right',
      render: (_, record) => (
        <Space size={2}>
          <Tooltip title="查看设备">
            <Button type="text" size="small" icon={<EyeOutlined />}
              style={{ color: '#1677ff' }}
              onClick={() => navigate(`/equipment/${record.id}`)} />
          </Tooltip>
          <Popconfirm
            title="确定移除此子设备？"
            onConfirm={() => removeSubDeviceRow(record._idx)}
            okText="确定"
            cancelText="取消"
          >
            <Tooltip title="移除">
              <Button type="text" danger size="small" icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ], [])

  const [contractorOptions, setContractorOptions] = useState([])
  const [partsModalItem, setPartsModalItem] = useState(null)
  const [acceptanceModalItem, setAcceptanceModalItem] = useState(null)
  const [noticeModalItem, setNoticeModalItem] = useState(null)

  // 安全许可单
  const [permitModalOpen, setPermitModalOpen] = useState(false)
  const [permitItem, setPermitItem] = useState(null)
  const [savedPermitId, setSavedPermitId] = useState(null) // 已有许可单 ID（用于导出）
  const [permitForm] = Form.useForm()

  // 备品备件选项卡数据
  const [sparePartsData, setSparePartsData] = useState([])
  const [sparePartsItem, setSparePartsItem] = useState(null) // 用于添加备件弹窗（选择项目）

  const [noticeMap, setNoticeMap] = useState({})
  const [permitMap, setPermitMap] = useState({}) // 安全许可单状态

  const loadNotices = async () => {
    if (!id) return
    try {
      const res = await overhaulApi.getConstructionNotices(id)
      const map = {}
      ;(res.data || []).forEach(n => { if (n.itemId) map[n.itemId] = true })
      setNoticeMap(map)
    } catch { /* ignore */ }
  }

  const loadPermits = async () => {
    if (!id) return
    try {
      const itemsRes = await overhaulApi.listItems(id)
      const itemsList = itemsRes?.data || []
      const map = {}
      for (const item of itemsList) {
        try {
          const r = await overhaulApi.getItemPermit(item.id)
          if (r?.data?.id) map[item.id] = true
        } catch {}
      }
      setPermitMap(map)
    } catch {}
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const [planRes, itemsRes] = await Promise.all([
        overhaulApi.getPlan(id),
        overhaulApi.listItems(id),
      ])
      setPlan(planRes.data)
      setItems(itemsRes.data || [])
    } catch {
      message.error('加载数据失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData(); loadNotices(); loadPermits(); loadSpareParts() }, [id])

  // 日报状态标记 — 定时轮询刷新
  const checkTodayStatus = useCallback(async () => {
    if (!id) return
    try {
      const res = await overhaulApi.todayLogStatus(id)
      setTodayFilledMap(res?.data?.filled || {})
    } catch { setTodayFilledMap({}) }
  }, [id])

  useEffect(() => {
    checkTodayStatus()
    const timer = setInterval(checkTodayStatus, 60000) // 每分钟刷新
    return () => clearInterval(timer)
  }, [checkTodayStatus])

  // ===================== 日报录入入口：统一处理补录检测 =====================
  const handleOpenDailyLog = async (item) => {
    setSelectedItem(item)
    setEditingLog(null)
    try {
      const res = await overhaulApi.getDailyLogsByItem(item.id)
      const existingLogs = res.data || []
      const missing = getMissingLogDates(item, existingLogs, plan?.endDate)
      if (missing.length > 0) {
        setBackfillItem(item)
        setBackfillDates(missing)
        setBackfillOpen(true)
        return
      }
    } catch {
      message.error('检测日报状态失败')
      return
    }
    setDrawerOpen(true)
  }

  const handleBackfillSelect = (date) => {
    setBackfillDate(date)
    setBackfillOpen(false)
    setDrawerOpen(true)
  }

  const handleDailyLogSaved = async () => {
    loadData()
    checkTodayStatus()
    setEditingLog(null)
    if (selectedItem) {
      overhaulApi.getItem(selectedItem.id).then(res => {
        setItemDetail(prev => ({ ...prev, [selectedItem.id]: res.data }))
      })
    }
    // 如果是补录模式，检查是否还有缺失日期
    if (backfillItem && backfillDate) {
      try {
        const res = await overhaulApi.getDailyLogsByItem(backfillItem.id)
        const existingLogs = res.data || []
        const missing = getMissingLogDates(backfillItem, existingLogs, plan?.endDate)
        if (missing.length > 0) {
          setBackfillDates(missing)
          setBackfillOpen(true)
        }
      } catch { /* ignore */ }
    }
  }

  // 跨天检测 — 日期变更时重置标记
  useEffect(() => {
    const interval = setInterval(() => {
      const now = dayjs().format('YYYY-MM-DD')
      if (now !== todayRef.current) {
        todayRef.current = now
        checkTodayStatus()
      }
    }, 30000)
    return () => clearInterval(interval)
  }, [checkTodayStatus])

  // 备品备件：未保存变更追踪
  const originalSparePartsRef = useRef([])

  // 判断某行是否有未保存的变更
  const isRowDirty = (partId) => {
    const current = sparePartsData.find(p => p.id === partId)
    if (!current) return false
    const original = originalSparePartsRef.current.find(p => p.id === partId)
    if (!original) return false
    const fields = ['name', 'source', 'type', 'qty', 'unit', 'scheduledDate', 'actualDate', 'status']
    return fields.some(f => JSON.stringify(current[f]) !== JSON.stringify(original[f]))
  }

  // 备品备件：按项目分组
  const groupSparePartsByItem = (data) => {
    const groups = {}
    data.forEach(d => {
      const key = d.itemId
      if (!groups[key]) groups[key] = []
      groups[key].push(d)
    })
    return groups
  }

  // 备品备件：加载全量数据
  const loadSpareParts = async () => {
    if (!id) return
    try {
      const res = await overhaulApi.getPlanSpareParts(id)
      const data = res.data || []
      setSparePartsData(data)
      originalSparePartsRef.current = JSON.parse(JSON.stringify(data)) // 深拷贝快照
    } catch { /* ignore */ }
  }

  // 备品备件：仅本地更新（不调 API）
  const handleUpdatePart = (partId, field, value) => {
    setSparePartsData(prev => prev.map(p => {
      if (p.id !== partId) return p
      const updated = { ...p, [field]: value }
      if (field === 'actualDate') {
        updated.status = value ? 'delivered' : 'pending'
      }
      return updated
    }))
  }

  // 备品备件：保存单行变更
  const savePartRow = async (partId) => {
    const current = sparePartsData.find(p => p.id === partId)
    if (!current) return
    const original = originalSparePartsRef.current.find(p => p.id === partId)
    if (!original) return
    const changes = {}
    const fields = ['type', 'qty', 'unit', 'scheduledDate', 'actualDate', 'status']
    fields.forEach(f => {
      if (JSON.stringify(current[f]) !== JSON.stringify(original[f])) {
        changes[f] = current[f]
      }
    })
    if (Object.keys(changes).length === 0) return
    try {
      await overhaulApi.updateSparePart(partId, changes)
      // 更新快照
      originalSparePartsRef.current = originalSparePartsRef.current.map(p =>
        p.id === partId ? { ...current } : p
      )
      message.success('已保存')
    } catch {
      message.error('保存失败')
    }
  }

  // 备品备件：放弃单行修改
  const discardPartRow = (partId) => {
    const original = originalSparePartsRef.current.find(p => p.id === partId)
    if (original) {
      setSparePartsData(prev => prev.map(p => p.id === partId ? { ...original } : p))
    }
  }

  // 备品备件：仅本地删除（标记删除）
  const handleDeletePart = (partId) => {
    setSparePartsData(prev => prev.filter(p => p.id !== partId))
  }

  // 备品备件：执行实际删除
  const confirmDeletePart = async (partId) => {
    try {
      await overhaulApi.deleteSparePart(partId)
      originalSparePartsRef.current = originalSparePartsRef.current.filter(p => p.id !== partId)
      message.success('已删除')
    } catch {
      message.error('删除失败')
    }
  }

  // 备品备件：放弃全部修改
  const discardAllParts = () => {
    setSparePartsData(JSON.parse(JSON.stringify(originalSparePartsRef.current)))
  }

  // 备品备件：导出 Excel
  const handleExportSpareParts = async () => {
    try {
      const res = await overhaulApi.exportSpareParts(id)
      const blob = new Blob([res], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `备品备件清单_${plan?.planName || ''}.xlsx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      message.success('导出成功')
    } catch {
      message.error('导出失败')
    }
  }

  // 加载下拉选项（车间从字段库缓存，设备名称从设备清单，施工单位从合作单位）
  const { getOptions } = useFieldOptions()
  useEffect(() => {
    // 车间：从全局缓存读取
    const cached = getOptions('maintenance.workshop')
    if (cached.length > 0) {
      setWorkshopOptions(cached)
    }

    // 设备名称：仅一级设备（不支持选子设备），但 lookup 包含全树用于编辑回显
    equipmentApi.tree().then(res => {
      const fullTree = res.data || []
      equipmentTreeRef.current = fullTree  // 缓存完整树

      // 递归收集 lookup（仅设备节点，跳过文件夹；文件夹下的设备仍需遍历）
      const walkAll = (nodes) => {
        for (const n of nodes || []) {
          if (n.nodeType === 'folder') {
            if (n.children?.length) walkAll(n.children)
            continue
          }
          if (n.name && n.id) {
            const aliasSuffix = n.aliases ? ` (${n.aliases})` : ''
            deviceNameLookup.current[n.id] = { name: n.name, code: n.code || '', aliases: n.aliases || '' }
          }
          if (n.children?.length) walkAll(n.children)
        }
      }
      walkAll(fullTree)

      // 递归收集"一级设备"（parent 为 folder 的 device 节点）
      const collectTopDevices = (nodes, parentType) => {
        const result = []
        for (const n of nodes || []) {
          const nt = n.nodeType
          if (nt === 'device' && parentType === 'folder') {
            result.push({
              value: n.id,
              title: `${n.code || ''} ${n.name}${n.aliases ? ` (${n.aliases})` : ''}`,
              label: `${n.code || ''} ${n.name}${n.aliases ? ` (${n.aliases})` : ''}`,
            })
          }
          if (n.children?.length) {
            result.push(...collectTopDevices(n.children, nt || parentType))
          }
        }
        return result
      }
      const treeData = collectTopDevices(fullTree || [], 'folder')
      setDeviceNameTreeData(treeData)
    }).catch(() => {})

    // 施工单位：从合作单位加载
    supplierApi.list().then(res => {
      setContractorOptions((res.data || []).map(s => ({ value: s.name, label: s.name })))
    }).catch(() => {})
  }, [getOptions])

  // 导出日报Excel
  const handleExport = async () => {
    try {
      const res = await overhaulApi.exportDailyReport(id)
      const blob = new Blob([res], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const filename = plan?.planName 
        ? `兴业红狮${plan.planName}${dayjs().format('D')}日进度汇报.xlsx`
        : `兴业红狮日报进度汇报.xlsx`
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      message.success('导出成功')
    } catch {
      message.error('导出失败')
    }
  }

  // 展开行时加载项目详情
  const handleExpand = async (expanded, record) => {
    if (!expanded) return
    if (itemDetail[record.id]) return
    try {
      const res = await overhaulApi.getItem(record.id)
      setItemDetail(prev => ({ ...prev, [record.id]: res.data }))
    } catch { /* ignore */ }
  }

  // 项目表格的展开内容：该项目的历史日报列表
  const expandedRowRender = (record) => {
    const detail = itemDetail[record.id]
    if (!detail) return <Spin size="small" style={{ padding: 16 }} />
    const logs = detail.dailyLogs || []
    if (logs.length === 0) return (
      <div style={{ padding: '12px 24px' }}>
        <Empty description="暂无日报记录" imageStyle={{ height: 40 }} />
        <Button
          type="link" icon={<PlusOutlined />}
          onClick={() => handleOpenDailyLog(record)}
        >
          录入第一条日报
        </Button>
      </div>
    )
    return (
      <div style={{ padding: '8px 24px' }}>
        <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong style={{ fontSize: 13 }}>历史日报（{logs.length} 条）</Text>
          <Button
            size="small" type="primary" ghost icon={<PlusOutlined />}
            onClick={() => handleOpenDailyLog(record)}
          >
            新增日报
          </Button>
        </div>
        <Table
          size="small"
          rowKey="id"
          dataSource={logs}
          pagination={false}
          columns={[
            { title: '日期', dataIndex: 'logDate', width: 100 },
            {
              title: '完成率',
              dataIndex: 'completionRate',
              width: 120,
              render: (v) => v != null
                ? <Progress percent={Math.round(Number(v) * 100)} size="small" style={{ width: 90 }} />
                : '-'
            },
              {
              title: '进度描述',
              dataIndex: 'progressDesc',
              width: 200,
              render: (text) => (
                <div style={{ whiteSpace: 'normal', wordBreak: 'break-all', lineHeight: 1.5 }}>
                  {text || '-'}
                </div>
              ),
            },
            {
              title: '照片预览',
              width: 180,
              render: (_, log) => {
                const photos = log.photos || []
                if (photos.length === 0) {
                  return <Text type="secondary" style={{ fontSize: 12 }}>-</Text>
                }
                const MAX_DISPLAY = 4
                const displayPhotos = photos.slice(0, MAX_DISPLAY)
                return (
                  <div
                    style={{
                      display: 'flex',
                      gap: 4,
                      alignItems: 'center',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      setSelectedLog(log)
                      setSelectedLogItem(record)
                      setPhotoModalOpen(true)
                    }}
                  >
                    {displayPhotos.map((p, i) => (
                      <div
                        key={i}
                        style={{
                          flexShrink: 0,
                          width: 40,
                          height: 30,
                          borderRadius: 4,
                          overflow: 'hidden',
                          border: '1px solid #f0f0f0',
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'scale(1.08)'
                          e.currentTarget.style.borderColor = '#1890ff'
                          e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)'
                          e.stopPropagation()
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'scale(1)'
                          e.currentTarget.style.borderColor = '#f0f0f0'
                          e.currentTarget.style.boxShadow = 'none'
                        }}
                      >
                        <Image
                          src={resolvePhotoUrl(p.photoUrl)}
                          width={40}
                          height={30}
                          style={{ objectFit: 'cover', display: 'block' }}
                          fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN88P/BfwAJhAPk5e8/cQAAAABJRU5ErkJggg=="
                          preview={false}
                        />
                      </div>
                    ))}
                  </div>
                )
              },
            },
            {
              title: '照片',
              width: 80,
              render: (_, log) => (
                <Button
                  type="link" size="small" icon={<PictureOutlined />}
                  onClick={() => {
                    setSelectedLog(log)
                    setSelectedLogItem(record)
                    setPhotoModalOpen(true)
                  }}
                >
                  {(log.photos || []).length} 张
                </Button>
              ),
            },
            {
              title: '操作',
              width: 110,
              render: (_, log) => (
                <Space size={4}>
                  <Tooltip title="编辑">
                    <Button
                      size="small" icon={<EditOutlined />}
                      onClick={() => {
                        setSelectedItem(record)
                        setEditingLog(log)
                        setDrawerOpen(true)
                      }}
                    />
                  </Tooltip>
                  <Popconfirm
                    title="确认删除此条日报？"
                    onConfirm={async () => {
                      await overhaulApi.deleteDailyLog(log.id)
                      message.success('已删除')
                      const res = await overhaulApi.getItem(record.id)
                      setItemDetail(prev => ({ ...prev, [record.id]: res.data }))
                      loadData()
                    }}
                  >
                    <Button danger size="small" icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </div>
    )
  }

  // 新增/编辑项目
  const handleAddItem = () => {
    setEditingItem(null)
    itemForm.resetFields()
    setSubDeviceRows([])
    itemForm.setFieldsValue({ isOutsource: true, sortOrder: items.length })
    setItemModalOpen(true)
  }

  // 注意：以下子设备/配件清单相关代码已废弃，统一使用备品备件表 overhaul_spare_part
  // 备品备件管理通过 PartsScheduling 组件和 SparePartsPage 页面实现

  const handleEditItem = (item) => {
    setEditingItem(item)
    // 标记编辑模式，防止 useEffect 清空已恢复的子设备列表
    isEditingSubDevice.current = true
    // 查找 deviceName 对应的设备ID（支持子设备）
    let deviceLabel = undefined
    for (const id of Object.keys(deviceNameLookup.current)) {
      const info = deviceNameLookup.current[id]
      if (info?.name === item.deviceName) {
        deviceLabel = { value: Number(id), label: `${info.code || ''} ${info.name}` }
        break
      }
    }
    itemForm.setFieldsValue({
      workshop: item.workshop,
      deviceName: deviceLabel,
      workContent: item.workContent,
      isOutsource: item.isOutsource,
      contractor: item.contractor,
      planWorkers: item.planWorkers,
      dateRange: item.planStartDate ? [dayjs(item.planStartDate), dayjs(item.planEndDate)] : undefined,
      planDays: item.planDays,
      sortOrder: item.sortOrder,
    })
    // 恢复子设备清单
    try {
      const saved = item.subItems ? JSON.parse(item.subItems) : []
      setSubDeviceRows(saved.map(s => ({
        id: s.equipmentId,
        name: s.name || '',
        code: s.code || '',
        maintenanceMeasure: s.maintenanceMeasure || '',
      })))
    } catch { setSubDeviceRows([]) }
    setItemModalOpen(true)
  }

  const handleSaveItem = async () => {
    const values = await itemForm.validateFields()
    const [pStart, pEnd] = values.dateRange || [null, null]
    // labelInValue 下 deviceName 是 {value: id, label: "CODE Name"} 对象
    const deviceId = values.deviceName?.value
    const deviceName = deviceId ? (deviceNameLookup.current[deviceId]?.name || '') : ''
    const payload = {
      planId: Number(id),
      equipmentId: deviceId,
      workshop: values.workshop,
      deviceName,
      workContent: values.workContent,
      isOutsource: values.isOutsource,
      contractor: values.contractor,
      planWorkers: values.planWorkers,
      planStartDate: pStart ? pStart.format('YYYY-MM-DD') : null,
      planEndDate: pEnd ? pEnd.format('YYYY-MM-DD') : null,
      planDays: values.planDays,
      sortOrder: values.sortOrder || 0,
      // 子设备清单（待检修设备）
      subItems: JSON.stringify(subDeviceRows.map(r => ({
        equipmentId: r.id,
        name: r.name,
        code: r.code,
        maintenanceMeasure: r.maintenanceMeasure || '',
      }))),
    }
    try {
      if (editingItem) {
        await overhaulApi.updateItem(editingItem.id, payload)
        message.success('更新成功')
      } else {
        await overhaulApi.createItem(payload)
        message.success('添加成功')
      }
      setItemModalOpen(false)
      loadData()
    } catch {
      message.error('保存失败')
    }
  }

  const handleDeleteItem = async (itemId) => {
    await overhaulApi.deleteItem(itemId)
    message.success('已删除')
    loadData()
  }

  // 阶段流转处理
  const handlePhaseChange = async (itemId, newPhase) => {
    try {
      await overhaulApi.updateItemPhase(itemId, newPhase)
      message.success('阶段已更新')
      loadData()
      loadSpareParts() // 备品备件状态联动刷新
    } catch {
      message.error('更新失败')
    }
  }

  const handleSaveAcceptance = async (itemId, acceptance) => {
    await overhaulApi.saveAcceptance(itemId, acceptance)
    message.success('验收结论已保存')
    loadData()
    setAcceptanceModalItem(null)
  }

  // 安全许可单
  const openPermit = async (item) => {
    setPermitItem(item)
    setSavedPermitId(null)
    setPermitModalOpen(true)
    permitForm.resetFields()
    try {
      const noRes = await overhaulApi.getNextPermitNo()
      if (noRes?.data) {
        permitForm.setFieldsValue({ permitNo: noRes.data, risks: [], workersCount: 0 })
      }
    } catch {}
    try {
      const res = await overhaulApi.getItemPermit(item.id)
      if (res?.data?.id) {
        setSavedPermitId(res.data.id)
        const p = res.data
        permitForm.setFieldsValue({
          permitNo: p.permitNo,
          fileNo: p.fileNo || '',
          projectName: p.projectName || '',
          workTime: p.workTime || '',
          workContent: p.workContent || '',
          workUnit: p.workUnit || '',
          workersCount: p.workersCount || 0,
          risks: p.risks ? JSON.parse(p.risks) : [],
          siteLeader: p.siteLeader || '',
          safetyLeader: p.safetyLeader || '',
        })
      }
    } catch {}
    // 从施工通知单联动填充（先查项目级，再查计划级）
    const fetchNoticeForFill = async () => {
      let notices = []
      // 先查项目级
      try {
        const r = await overhaulApi.getItemConstructionNotices(item.id)
        notices = r?.data || []
      } catch {}
      // 无数据时回退到计划级
      if (notices.length === 0) {
        try {
          const r = await overhaulApi.getConstructionNotices(id)
          notices = r?.data || []
        } catch {}
      }
      const latest = notices[notices.length - 1]
      if (!latest) return
      const current = permitForm.getFieldsValue()
      const workTimeFromNotice = latest.periodStart && latest.periodEnd
        ? `${latest.periodStart} 至 ${latest.periodEnd}` : ''
      permitForm.setFieldsValue({
        fileNo: current.fileNo || latest.fileNo || '',
        projectName: current.projectName || latest.projectName || '',
        workContent: current.workContent || latest.constructionContent || '',
        workTime: current.workTime || workTimeFromNotice,
        workUnit: current.workUnit || latest.contractorName || '',
        siteLeader: current.siteLeader || latest.supervisorSite || '',
        safetyLeader: current.safetyLeader || latest.supervisorSafety || '',
      })
    }
    fetchNoticeForFill()
  }

  const handleSavePermit = async () => {
    try {
      const values = await permitForm.validateFields()
      const payload = {
        itemId: permitItem.id,
        planId: Number(id),
        permitNo: values.permitNo,
        fileNo: values.fileNo || '',
        projectName: values.projectName,
        workTime: values.workTime,
        workContent: values.workContent,
        workUnit: values.workUnit,
        workersCount: values.workersCount || 0,
        risks: JSON.stringify(values.risks || []),
        measures: JSON.stringify((values.risks || []).map(rk => {
          const pair = RISK_MEASURE_PAIRS.find(p => p.key === rk)
          return pair ? pair.measure : ''
        })),
        siteLeader: values.siteLeader,
        safetyLeader: values.safetyLeader,
      }

      let existingId = null
      try {
        const checkRes = await overhaulApi.getItemPermit(permitItem.id)
        if (checkRes?.data?.id) existingId = checkRes.data.id
      } catch {}

      if (existingId) {
        await overhaulApi.updatePermit(existingId, payload)
        message.success('安全许可单已更新')
      } else {
        const res = await overhaulApi.createPermit(payload)
        if (res?.data) setSavedPermitId(res.data)
        message.success('安全许可单已创建')
      }
      setPermitModalOpen(false)
      loadPermits()
    } catch (err) {
      if (err?.errorFields) return
      message.error('保存失败')
    }
  }

  // 导出安全许可单 Word
  const handleExportPermit = async () => {
    if (!savedPermitId) { message.warning('请先保存许可单后再导出'); return }
    try {
      const res = await overhaulApi.exportPermit(savedPermitId)
      const blob = new Blob([res], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const pf = permitForm.getFieldsValue()
      const fname = (pf.workUnit ? pf.workUnit + '_' : '')
        + (pf.projectName ? pf.projectName + '_' : '')
        + (pf.permitNo ? pf.permitNo + '_' : '') + '外包作业安全许可单.docx'
      link.download = fname
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch { message.error('导出失败') }
  }

  const getCompletionColor = (v) => {
    if (v == null) return '#d9d9d9'
    const p = Number(v)
    if (p >= 1) return '#52c41a'
    if (p >= 0.8) return '#1890ff'
    if (p >= 0.5) return '#faad14'
    return '#ff4d4f'
  }

  // 项目列表列
  const itemColumns = [
    { title: '车间', dataIndex: 'workshop', width: 90, render: (v) => <Tag>{v || '-'}</Tag> },
    {
      title: '设备/工序',
      dataIndex: 'deviceName',
      width: 140,
      render: (v, r) => (
        <div>
          {r.equipmentId ? (
            <a style={{ fontWeight: 500, cursor: 'pointer' }} onClick={() => window.open(`/equipment/${r.equipmentId}`)}>
              {getDeviceDisplayName(r)}
            </a>
          ) : (
            <div style={{ fontWeight: 500 }}>{getDeviceDisplayName(r)}</div>
          )}
          <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{r.workContent?.slice(0, 30)}{r.workContent?.length > 30 ? '...' : ''}</div>
        </div>
      )
    },
    {
      title: '状态',
      width: 90,
      render: (_, r) => <Tag color={statusColor(r._status)}>{statusLabel(r._status)}</Tag>
    },
    {
      title: '外协/施工单位',
      width: 160,
      render: (_, r) => (
        <div>
          {r.isOutsource ? <Tag color="orange">外协</Tag> : <Tag color="green">自施</Tag>}
          <div style={{ fontSize: 11, color: '#666' }}>{r.contractor || '-'}</div>
        </div>
      )
    },
    {
      title: '计划时间',
      width: 130,
      render: (_, r) => (
        <div style={{ fontSize: 12 }}>
          <div>{r.planStartDate || '-'}</div>
          <div>{r.planEndDate || '-'}</div>
          {r.planDays && <Tag color="blue">{r.planDays} 天</Tag>}
        </div>
      )
    },
    {
      title: '最新进度',
      width: 140,
      render: (_, r) => (
        <div>
          <Progress
            percent={r.latestCompletion != null ? Math.round(Number(r.latestCompletion) * 100) : 0}
            size="small"
            strokeColor={getCompletionColor(r.latestCompletion)}
            style={{ width: 100, margin: 0 }}
          />
          {r.latestLogDate && (
            <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>
              <ClockCircleOutlined /> {r.latestLogDate}
            </div>
          )}
        </div>
      )
    },
    {
      title: '日报',
      width: 100,
      render: (_, r) => todayFilledMap[r.id]
        ? <Tag color="green" style={{ margin: 0 }}>已填写</Tag>
        : (r.latestCompletion != null && Number(r.latestCompletion) >= 1)
          ? <Tag color="processing" style={{ margin: 0 }}>已完成</Tag>
          : <Tag style={{ margin: 0 }}>未填写</Tag>
    },
    {
      title: '操作',
      width: 130,
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="查看详情">
            <Button size="small" icon={<EyeOutlined />} onClick={() => setDetailItem(record)} />
          </Tooltip>
          {canCreate && (
            <Tooltip title="录入日报">
              <Button
                type="primary" size="small" icon={<CameraOutlined />}
                onClick={() => handleOpenDailyLog(record)}
              />
            </Tooltip>
          )}
          {canUpdate && (
            <Tooltip title="编辑项目">
              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditItem(record)} />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm title="确认删除此检修项目及其所有日报？" onConfirm={() => handleDeleteItem(record.id)}>
              <Tooltip title="删除">
                <Button danger size="small" icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      )
    },
  ]

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}><Spin size="large" /></div>
  if (!plan) return <Empty description="计划不存在" />

  const totalCompletion = items.length > 0
    ? items.reduce((sum, item) => sum + (item.latestCompletion ? Number(item.latestCompletion) : 0), 0) / items.length
    : 0

  return (
    <div>
      <style>{SPARE_PARTS_SEG_STYLE}</style>
      {/* 顶部信息栏 */}
      <Card style={{ marginBottom: 16, borderRadius: 8 }} styles={{ body: { padding: '12px 20px' } }}>
        <Row align="middle" gutter={16}>
          <Col>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/overhaul')}>返回</Button>
          </Col>
          <Col flex={1}>
            <Title level={4} style={{ margin: 0 }}>{plan.planName}</Title>
            <Space style={{ marginTop: 4 }}>
              <Text type="secondary"><CalendarOutlined /> {plan.startDate} ~ {plan.endDate}</Text>
              <Tag color={plan.status === 'completed' ? 'success' : plan.status === 'ongoing' ? 'processing' : 'default'}>
                {plan.status === 'completed' ? '已完成' : plan.status === 'ongoing' ? '进行中' : '计划中'}
              </Tag>
            </Space>
          </Col>
          <Col>
            <Row gutter={24} align="middle">
              <Col>
                <Statistic title="检修项目" value={items.length} suffix="项" />
              </Col>
              <Col>
                <Statistic
                  title="整体进度"
                  value={Math.round(totalCompletion * 100)}
                  suffix="%"
                  valueStyle={{ color: totalCompletion >= 1 ? '#52c41a' : '#1890ff' }}
                />
              </Col>
              <Col>
                <Statistic
                  title="已完成"
                  value={items.filter(i => i.latestCompletion != null && Number(i.latestCompletion) >= 1).length}
                  suffix={`/ ${items.length}`}
                  valueStyle={{ color: '#52c41a' }}
                />
              </Col>
              <Col>
                <Space>
                  <Button icon={<ToolOutlined />} onClick={() => setActiveTab('spare-parts')}>
                    备品备件总览
                  </Button>
                  {canExport && (
                    <Button
                      type="primary"
                      icon={<FileExcelOutlined />}
                      onClick={handleExport}
                    >
                      导出日报Excel
                    </Button>
                  )}
                </Space>
              </Col>
            </Row>
          </Col>
        </Row>
      </Card>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        tabBarExtraContent={canCreate ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAddItem}>
            添加检修项目
          </Button>
        ) : null}
        items={[
          {
            key: 'gantt',
            label: <span><CalendarOutlined /> 甘特图</span>,
            children: (
              <Card styles={{ body: { padding: '8px 4px', overflowX: 'auto' } }}>
                <GanttChart plan={plan} items={items} deviceNameLookup={deviceNameLookup} />
              </Card>
            )
          },
          {
            key: 'list',
            label: <span><ProjectOutlined /> 检修项目列表</span>,
            children: (
              <div>
                <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
                  <Segmented
                    value={viewMode}
                    onChange={setViewMode}
                    options={[
                      { value: 'table', label: '列表' },
                      { value: 'kanban', label: '看板' },
                    ]}
                  />
                </div>
                {viewMode === 'kanban' ? (
                  <DndContext sensors={sensors} onDragEnd={({ active, over }) => {
                    if (!over) return
                    handlePhaseChange(active.id, over.id)
                  }}>
                    <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 16 }}>
                      {PHASES.map(phase => {
                        const phaseItems = items.filter(item => (item.phase || 'prepare') === phase.key)
                        return (
                          <DroppableColumn key={phase.key} phase={phase} count={phaseItems.length}>
                            {phaseItems.map(item => (
                              <DraggableCard
                                key={item.id}
                                item={item}
                                phase={phase}
                                hasNotice={!!noticeMap[item.id]}
                                hasPermit={!!permitMap[item.id]}
                                onOpenDrawer={() => handleOpenDailyLog(item)}
                                onOpenParts={() => setPartsModalItem({ ...item, deviceId: resolveDeviceId(item.deviceName) })}
                                onOpenPermit={() => openPermit(item)}
                                onOpenNotice={() => setNoticeModalItem(item)}
                                onOpenAcceptance={() => setAcceptanceModalItem(item)}
                                onOpenDailyLogs={() => { setDailyLogListItem(item); setDailyLogListOpen(true) }}
                                onPhaseChange={handlePhaseChange}
                                getDisplayName={getDeviceDisplayName}
                              />
                            ))}
                          </DroppableColumn>
                        )
                      })}
                    </div>
                  </DndContext>
                ) : (
                  <div>
                    <div style={{ marginBottom: 8, fontSize: 12, color: '#888' }}>共 {sortedItems.length} 条检修项目</div>
                    <Table
                      rowKey="id"
                      dataSource={sortedItems}
                      columns={itemColumns}
                      expandable={{
                        expandedRowRender,
                        onExpand: handleExpand,
                      }}
                      pagination={false}
                      size="small"
                      scroll={{ y: 420 }}
                    />
                  </div>
                )}
              </div>
            )
          },
          {
            key: 'notices',
            label: <span><FileTextOutlined /> 施工通知单</span>,
            children: (
              <ConstructionNoticePanel
                planId={Number(id)}
                noticeMap={noticeMap}
                onRefresh={() => { loadData(); loadNotices() }}
                onEditNotice={(item) => setNoticeModalItem(item)}
              />
            )
          },
          {
            key: 'spare-parts',
            label: <span><ToolOutlined /> 备品备件</span>,
            children: (
              <div>
                <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text type="secondary">
                    共 {Object.keys(groupSparePartsByItem(sparePartsData)).length} 个项目，{sparePartsData.length} 条备品备件
                  </Text>
                  <Space>
                    {canUpdate && (
                      <>
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => setSparePartsItem({})}>
                          添加备品备件
                        </Button>
                        <Button icon={<UndoOutlined />} onClick={discardAllParts}>
                          放弃全部修改
                        </Button>
                      </>
                    )}
                    {canSpareExport && (
                      <Button icon={<DownloadOutlined />} onClick={handleExportSpareParts}>
                        导出Excel
                      </Button>
                    )}
                  </Space>
                </div>

                {sparePartsData.length === 0 ? (
                  <Empty description="暂无备品备件数据" />
                ) : (
                  Object.entries(groupSparePartsByItem(sparePartsData)).map(([itemId, parts]) => {
                    const item = items.find(i => i.id === Number(itemId))
                    return (
                      <Card
                        key={itemId}
                        size="small"
                        style={{ marginBottom: 12 }}
                        title={<Text strong>{getDeviceDisplayName(item) || '项目#' + itemId}（{parts.length} 项）</Text>}
                      >
                        <Table
                          rowKey="id"
                          dataSource={parts}
                          columns={[
                                                        { title: '备件名称', dataIndex: 'name', width: 150,
                              render: (v, record) => {
                                if (record.source === 'equipment' && record.equipmentId) {
                                  return <a onClick={() => navigate(`/equipment/${record.equipmentId}`)} style={{ color: '#1677ff', cursor: 'pointer' }} onMouseEnter={e => e.target.style.textDecoration = 'underline'} onMouseLeave={e => e.target.style.textDecoration = 'none'}>{v || '-'}</a>
                                }
                                return <Text>{v || '-'}</Text>
                              }
                            },
                            {
                              title: '来源', dataIndex: 'source', width: 90,
                              render: (v) => {
                                const s = { equipment: { label: '设备清单', color: 'blue' }, manual: { label: '手动输入', color: 'orange' } }[v]
                                return s ? <Tag color={s.color}>{s.label}</Tag> : <Tag>{v || '-'}</Tag>
                              }
                            },
                            {
                              title: '类型', dataIndex: 'type', width: 110,
                              render: (v, r) => (
                                <Segmented
                                  size="small"
                                  className="spare-parts-type-seg"
                                  value={v}
                                  onChange={(val) => handleUpdatePart(r.id, 'type', val)}
                                  options={[
                                    { value: 'replace', label: '更换' },
                                    { value: 'repair', label: '检修' },
                                  ]}
                                />
                              )
                            },
                            {
                              title: '数量', dataIndex: 'qty', width: 70,
                              render: (v, r) => (
                                <InputNumber
                                  size="small"
                                  min={1}
                                  value={v}
                                  onChange={(val) => val && handleUpdatePart(r.id, 'qty', val)}
                                  style={{ width: 60 }}
                                />
                              )
                            },
                            { title: '单位', dataIndex: 'unit', width: 60 },
                            {
                              title: '计划到货', dataIndex: 'scheduledDate', width: 130,
                              render: (v, r) => (
                                <DatePicker
                                  size="small"
                                  value={v ? dayjs(v) : null}
                                  onChange={(d) => handleUpdatePart(r.id, 'scheduledDate', d ? d.format('YYYY-MM-DD') : null)}
                                  style={{ width: 120 }}
                                  allowClear
                                />
                              )
                            },
                            {
                              title: '实际到货', dataIndex: 'actualDate', width: 130,
                              render: (v, r) => (
                                <DatePicker
                                  size="small"
                                  value={v ? dayjs(v) : null}
                                  onChange={(d) => handleUpdatePart(r.id, 'actualDate', d ? d.format('YYYY-MM-DD') : null)}
                                  style={{ width: 120 }}
                                  allowClear
                                />
                              )
                            },
                            {
                              title: '状态', dataIndex: 'status', width: 100,
                              render: (v, r) => (
                                <Select
                                  size="small"
                                  value={v}
                                  onChange={(val) => handleUpdatePart(r.id, 'status', val)}
                                  style={{ width: 85 }}
                                  options={[
                                    { value: 'pending', label: '未到货' },
                                    { value: 'delivered', label: '已到货' },
                                  ]}
                                />
                              )
                            },
                            {
                              title: '操作', width: 130,
                              render: (_, r) => {
                                const dirty = isRowDirty(r.id)
                                return (
                                  <Space size={0}>
                                    {canUpdate && dirty && (
                                      <>
                                        <Tooltip title="保存">
                                          <Button type="link" size="small" icon={<SaveOutlined />} onClick={() => savePartRow(r.id)} />
                                        </Tooltip>
                                        <Tooltip title="放弃修改">
                                          <Button type="link" size="small" icon={<UndoOutlined />} onClick={() => discardPartRow(r.id)} />
                                        </Tooltip>
                                      </>
                                    )}
                                    {canDelete && (
                                      <Popconfirm
                                        title="确认删除此备品备件？"
                                        onConfirm={() => confirmDeletePart(r.id)}
                                      >
                                        <Button danger size="small" icon={<DeleteOutlined />} />
                                      </Popconfirm>
                                    )}
                                  </Space>
                                )
                              }
                            },
                          ]}
                          pagination={false}
                          size="small"
                        />
                      </Card>
                    )
                  })
                )}

                {/* 添加备品备件弹窗：选择项目后打开 PartsScheduling */}
                <Modal
                  title="选择检修项目"
                  open={!!sparePartsItem}
                  onCancel={() => setSparePartsItem(null)}
                  footer={null}
                  destroyOnHidden
                >
                  <Select
                    style={{ width: '100%' }}
                    placeholder="选择要添加备品备件的检修项目"
                    showSearch
                    filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
                    options={items.map(i => ({ value: i.id, label: getDeviceDisplayName(i) }))}
                    onChange={(itemId) => {
                      setSparePartsItem(null)
                      const found = items.find(i => i.id === itemId)
                      setPartsModalItem(found ? { id: itemId, deviceId: resolveDeviceId(found.deviceName) } : { id: itemId })
                    }}
                  />
                </Modal>
              </div>
            )
          }
        ]}
      />

      {/* 备品备件弹窗 */}
      <PartsScheduling
        open={!!partsModalItem}
        onClose={() => setPartsModalItem(null)}
        itemId={partsModalItem?.id || null}
        itemDeviceId={partsModalItem?.deviceId || null}
        onSaved={() => { loadData(); loadSpareParts() }}
        equipmentTreeRef={equipmentTreeRef}
      />
      <AcceptanceModal
        open={!!acceptanceModalItem}
        onClose={() => setAcceptanceModalItem(null)}
        item={acceptanceModalItem}
        onSave={handleSaveAcceptance}
      />
      <ConstructionNoticeModal
        open={!!noticeModalItem}
        onClose={() => setNoticeModalItem(null)}
        planId={Number(id)}
        itemId={noticeModalItem?.id || null}
        workContent={noticeModalItem?.workContent || ''}
        onSaved={() => { loadData(); loadNotices() }}
      />

      {/* 日报录入/编辑抽屉 */}
      <DailyLogDrawer
        open={drawerOpen}
        item={selectedItem}
        displayName={selectedItem ? getDeviceDisplayName(selectedItem) : ''}
        editingLog={editingLog}
        backfillDate={backfillDate}
        onClose={() => {
          setDrawerOpen(false)
          setEditingLog(null)
          setBackfillDate(null)
        }}
        onSaved={handleDailyLogSaved}
      />

      {/* 照片查看弹窗 */}
      <PhotoViewModal
        open={photoModalOpen}
        log={selectedLog}
        item={selectedLogItem}
        onClose={() => setPhotoModalOpen(false)}
      />

      {/* 已完成列日报列表弹窗 */}
      <DailyLogListModal
        open={dailyLogListOpen}
        item={dailyLogListItem}
        displayName={dailyLogListItem ? getDeviceDisplayName(dailyLogListItem) : ''}
        onClose={() => { setDailyLogListOpen(false); setDailyLogListItem(null) }}
      />

      {/* 待补录日报弹窗 */}
      <BackfillModal
        open={backfillOpen}
        dates={backfillDates}
        item={backfillItem}
        displayName={backfillItem ? getDeviceDisplayName(backfillItem) : ''}
        onSelect={handleBackfillSelect}
        onClose={() => { setBackfillOpen(false); setBackfillDates([]) }}
      />

      {/* 新增/编辑检修项目弹窗 */}
      <Modal
        title={editingItem ? '编辑检修项目' : '添加检修项目'}
        open={itemModalOpen}
        onOk={handleSaveItem}
        onCancel={() => { setItemModalOpen(false) }}
        okText="保存" cancelText="取消"
        width={720}
        destroyOnHidden
      >
        <Form form={itemForm} layout="vertical" style={{ marginTop: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="workshop" label="车间">
                <Select
                  placeholder="请选择车间"
                  options={workshopOptions}
                  allowClear
                  showSearch
                  filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="deviceName" label="设备" rules={[{ required: true, message: '请选择设备' }]}>
                <TreeSelect
                  placeholder="请选择设备（仅一级设备）"
                  treeData={deviceNameTreeData}
                  allowClear
                  showSearch
                  labelInValue
                  treeNodeFilterProp="title"
                  filterTreeNode={(input, node) =>
                    (node?.title || '').toLowerCase().includes(input.toLowerCase())
                  }
                  dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* 子设备动态行 */}
          {watchedDeviceName?.value && (() => {
            const subTree = getSubTreeFromRaw(equipmentTreeRef.current, watchedDeviceName.value)
            const hasSubDevices = subTree && subTree.length > 0

            // 已选设备但无子设备
            if (!hasSubDevices) {
              return (
                <div style={{ marginTop: 8, padding: 16, background: '#fafafa', borderRadius: 8, border: '1px solid #f0f0f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <ToolOutlined style={{ color: '#1677ff', fontSize: 14 }} />
                    <Text style={{ fontWeight: 500, fontSize: 13 }}>待检修设备清单</Text>
                  </div>
                  <Empty
                    description="该设备无子设备"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    style={{ margin: '12px 0' }}
                  />
                </div>
              )
            }

            // 有子设备但未添加任何行
            if (subDeviceRows.length === 0) {
              return (
                <div style={{ marginTop: 8, padding: 16, background: '#fafafa', borderRadius: 8, border: '1px solid #f0f0f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <ToolOutlined style={{ color: '#1677ff', fontSize: 14 }} />
                    <Text style={{ fontWeight: 500, fontSize: 13 }}>待检修设备清单</Text>
                    <Tag style={{ margin: 0 }}>0 项</Tag>
                  </div>
                  <Empty
                    description="暂无待检修子设备，从下方选择器添加"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    style={{ margin: '8px 0' }}
                  />
                  <div style={{ marginTop: 8 }}>
                    {(() => {
                      const addedIds = new Set(subDeviceRows.map(r => r.id))
                      const markDisabled = (nodes) => nodes.map(n => ({
                        ...n,
                        disabled: addedIds.has(n.value),
                        children: n.children ? markDisabled(n.children) : undefined,
                      }))
                      const filteredTree = markDisabled(subTree)
                      return (
                        <TreeSelect
                          key={subDeviceSelectKey}
                          placeholder="搜索并添加待检修子设备..."
                          treeData={filteredTree}
                          showSearch
                          treeNodeFilterProp="title"
                          filterTreeNode={(input, node) =>
                            (node?.title || '').toLowerCase().includes(input.toLowerCase())
                          }
                          value={undefined}
                          onChange={(value, label) => {
                            if (value) {
                              const codeMatch = (Array.isArray(label) ? label[0] : label || '').match(/^(\S+)\s/)
                              addSubDeviceRow(value, Array.isArray(label) ? label[label.length - 1] : label || '', codeMatch ? codeMatch[1] : '')
                            }
                          }}
                          style={{ width: '100%' }}
                          dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}
                          allowClear={false}
                        />
                      )
                    })()}
                  </div>
                </div>
              )
            }

            // 有子设备且已添加 → 清单卡片 + 选择器
            return (
              <div style={{
                marginTop: 8, padding: '12px 16px', background: '#fafafa',
                borderRadius: 8, border: '1px solid #e8e8e8',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ToolOutlined style={{ color: '#1677ff', fontSize: 14 }} />
                    <Text style={{ fontWeight: 500, fontSize: 13 }}>待检修设备清单</Text>
                    <Tag color="blue">{subDeviceRows.length} 项</Tag>
                  </div>
                  <Popconfirm
                    title="确定清空全部待检修子设备？"
                    onConfirm={() => setSubDeviceRows([])}
                    okText="确定"
                    cancelText="取消"
                  >
                    <Button type="link" size="small" danger>清空全部</Button>
                  </Popconfirm>
                </div>
                <Table
                  dataSource={subDeviceRowsWithLevel}
                  rowKey="id"
                  size="small"
                  pagination={false}
                  showHeader={false}
                  columns={subDeviceColumns}
                  style={{ marginBottom: 8 }}
                  locale={{ emptyText: ' ' }}
                />
                {(() => {
                  const addedIds = new Set(subDeviceRows.map(r => r.id))
                  const markDisabled = (nodes) => nodes.map(n => ({
                    ...n,
                    disabled: addedIds.has(n.value),
                    children: n.children ? markDisabled(n.children) : undefined,
                  }))
                  const filteredTree = markDisabled(subTree)
                  return (
                    <TreeSelect
                      key={subDeviceSelectKey}
                      placeholder="+ 搜索并添加待检修子设备..."
                      treeData={filteredTree}
                      showSearch
                      treeNodeFilterProp="title"
                      filterTreeNode={(input, node) =>
                        (node?.title || '').toLowerCase().includes(input.toLowerCase())
                      }
                      value={undefined}
                      onChange={(value, label) => {
                        if (value) {
                          const codeMatch = (Array.isArray(label) ? label[0] : label || '').match(/^(\S+)\s/)
                          addSubDeviceRow(value, Array.isArray(label) ? label[label.length - 1] : label || '', codeMatch ? codeMatch[1] : '')
                        }
                      }}
                      style={{ width: '100%' }}
                      dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}
                      allowClear={false}
                    />
                  )
                })()}
              </div>
            )
          })()}

          <Form.Item name="workContent" label="检修内容">
            <TextArea rows={2} placeholder="简要描述检修工作内容" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="isOutsource" label="是否外协" valuePropName="checked">
                <Switch checkedChildren="外协" unCheckedChildren="自施" />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="contractor" label="施工单位">
                <Select
                  placeholder="请选择施工单位"
                  options={contractorOptions}
                  allowClear
                  showSearch
                  filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="planWorkers" label="计划人数">
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="dateRange" label="计划时间">
                <DatePicker.RangePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="planDays" label="计划工期（天）">
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="sortOrder" label="排序">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          {/* 备品备件 */}
          {editingItem && (
            <>
              <Divider orientation="left" style={{ fontSize: 13, marginTop: 8, marginBottom: 8 }}>
                备品备件
              </Divider>
              <Button
                icon={<TagOutlined />}
                onClick={() => {
                  setItemModalOpen(false)
                  setPartsModalItem({
                    ...editingItem,
                    deviceId: resolveDeviceId(editingItem?.deviceName),
                  })
                }}
              >
                管理备品备件
              </Button>
            </>
          )}
        </Form>
      </Modal>

      {/* 检修项目详情弹窗 */}
      <Modal
        title={<Space><ProjectOutlined />检修项目详情</Space>}
        open={!!detailItem}
        onCancel={() => setDetailItem(null)}
        footer={(_, { CancelBtn }) => <CancelBtn />}
        width={720}
        destroyOnHidden
      >
        {detailItem && (
          <div style={{ padding: '4px 0' }}>
            {/* 组1：基本信息 */}
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="车间" span={2}>{detailItem.workshop || '-'}</Descriptions.Item>
              <Descriptions.Item label="设备名称" span={2}>
                <Text strong>{getDeviceDisplayName(detailItem) || '-'}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="检修内容" span={2}>
                <Text>{detailItem.workContent || '-'}</Text>
              </Descriptions.Item>
            </Descriptions>

            <Divider style={{ margin: '12px 0' }} />

            {/* 组2：施工安排 */}
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="是否外协">
                {detailItem.isOutsource ? <Tag color="orange">外协</Tag> : <Tag color="green">自施</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="施工单位">{detailItem.contractor || '-'}</Descriptions.Item>
              <Descriptions.Item label="计划人数">{detailItem.planWorkers || '-'}</Descriptions.Item>
              <Descriptions.Item label="计划工期">{detailItem.planDays ? `${detailItem.planDays} 天` : '-'}</Descriptions.Item>
              <Descriptions.Item label="计划开始">{detailItem.planStartDate || '-'}</Descriptions.Item>
              <Descriptions.Item label="计划结束">{detailItem.planEndDate || '-'}</Descriptions.Item>
            </Descriptions>

            <Divider style={{ margin: '12px 0' }} />

            {/* 组3：进度信息 */}
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="当前阶段">
                <Tag color={
                  detailItem.phase === 'working' ? 'blue' :
                  detailItem.phase === 'acceptance' ? 'purple' :
                  detailItem.phase === 'done' ? 'green' : 'gold'
                }>
                  {detailItem.phase === 'prepare' ? '准备阶段' :
                   detailItem.phase === 'working' ? '施工中' :
                   detailItem.phase === 'acceptance' ? '验收中' :
                   detailItem.phase === 'done' ? '已完成' : detailItem.phase || '准备阶段'}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="最新进度">
                <Progress
                  percent={detailItem.latestCompletion != null ? Math.round(Number(detailItem.latestCompletion) * 100) : 0}
                  size="small"
                  strokeColor={getCompletionColor(detailItem.latestCompletion)}
                  format={(p) => `${p}%`}
                />
              </Descriptions.Item>
            </Descriptions>

            {/* 组4：其他（条件渲染） */}
            {detailItem.subItems && (() => {
              try {
                const subs = JSON.parse(detailItem.subItems)
                // 防御：仅当包含预期的子设备结构（name 字段）才展示
                // 避免历史脏数据（如验收单 JSON）显示成乱码
                const validSubs = Array.isArray(subs) && subs.length > 0
                  ? subs.filter(s => s && (s.name || s.code))
                  : []
                return validSubs.length > 0 ? (
                  <>
                    <Divider style={{ margin: '12px 0' }} />
                    <Descriptions bordered size="small" column={2}>
                      <Descriptions.Item label="待检修设备清单" span={2}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: '100%', overflow: 'hidden', wordBreak: 'break-word' }}>
                        {validSubs.map((s, i) => (
                          <Tag key={i} color="blue" style={{ marginBottom: 4, marginRight: 0, maxWidth: '100%', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                            {s.code ? `${s.code} ` : ''}{s.name}
                            {s.maintenanceMeasure ? `：${s.maintenanceMeasure}` : ''}
                          </Tag>
                        ))}
                        </div>
                      </Descriptions.Item>
                    </Descriptions>
                  </>
                ) : null
              } catch { return null }
            })()}
            {detailItem.acceptance && (
              <>
                <Divider style={{ margin: '12px 0' }} />
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="验收信息" span={2}>
                    {(() => {
                      // 友好展示 acceptance JSON：提取合同编号/工程名称/施工单位/验收日期
                      try {
                        const a = JSON.parse(detailItem.acceptance)
                        if (a && typeof a === 'object') {
                          const lines = []
                          if (a.contractNo) lines.push(['合同号', a.contractNo])
                          if (a.projectName) lines.push(['工程名称', a.projectName])
                          if (a.contractor) lines.push(['施工单位', a.contractor])
                          if (a.leader) lines.push(['负责人', a.leader])
                          if (a.date) lines.push(['验收日期', a.date])
                          if (a.address) lines.push(['工程地址', a.address])
                          if (a.quantity) lines.push(['验收范围', a.quantity])
                          if (lines.length > 0) {
                            return (
                              <div>
                                {lines.map(([k, v], i) => (
                                  <div key={i} style={{ marginBottom: 4 }}>
                                    <Text type="secondary" style={{ marginRight: 8 }}>{k}：</Text>
                                    <Text>{v}</Text>
                                  </div>
                                ))}
                                {Array.isArray(a.photos) && a.photos.length > 0 && (
                                  <div style={{ marginTop: 4 }}>
                                    <Text type="secondary" style={{ marginRight: 8 }}>验收照片：</Text>
                                    <Text>{a.photos.length} 张</Text>
                                  </div>
                                )}
                              </div>
                            )
                          }
                        }
                      } catch { /* 非 JSON 格式：fallback 到原文 */ }
                      return <Text>{detailItem.acceptance}</Text>
                    })()}
                  </Descriptions.Item>
                </Descriptions>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* 外包作业安全许可单 */}
      <Modal
        title="外包作业安全许可单"
        open={permitModalOpen}
        onCancel={() => setPermitModalOpen(false)}
        onOk={handleSavePermit}
        okText="保存" cancelText="取消"
        width={820}
        destroyOnHidden
        footer={(_, { OkBtn, CancelBtn }) => (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              {savedPermitId && canNoticeExport && (
                <Button icon={<DownloadOutlined />} onClick={handleExportPermit}>导出Word</Button>
              )}
            </div>
            <Space>
              <CancelBtn />
              <OkBtn />
            </Space>
          </div>
        )}
      >
        <Form form={permitForm} layout="vertical" style={{ marginTop: 16 }}>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="permitNo" label="编号">
                <Input disabled />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="fileNo" label="文件号">
                <Input placeholder="自动填充或手动输入" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="projectName" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="workTime" label="作业时间" rules={[{ required: true, message: '请选择作业时间' }]}>
                <Input placeholder="如：2026-06-16 至 2026-06-18" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="workersCount" label="作业人数">
                <InputNumber min={0} style={{ width: '100%' }}
                  formatter={(v) => v != null ? `${v} 人` : ''}
                  parser={(v) => v ? parseInt(v.replace(' 人', '')) : 0}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="workContent" label="作业内容" rules={[{ required: true, message: '请输入作业内容' }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="workUnit" label="作业单位" rules={[{ required: true, message: '请输入作业单位' }]}>
            <Input />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="siteLeader" label="现场负责人" rules={[{ required: true, message: '请输入现场负责人' }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="safetyLeader" label="安全负责人" rules={[{ required: true, message: '请输入安全负责人' }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" style={{ fontSize: 13 }}>风险与安全措施（请勾选 5 项）</Divider>
          <Form.Item name="risks" rules={[{
            validator: (_, value) => {
              if (!value || value.length !== 5) return Promise.reject(new Error('请勾选恰好 5 项风险-措施组合'))
              return Promise.resolve()
            }
          }]}>
            <Checkbox.Group style={{ width: '100%' }}>
              <Row gutter={[8, 8]}>
                {RISK_MEASURE_PAIRS.map(pair => (
                  <Col span={12} key={pair.key}>
                    <Checkbox value={pair.key}>
                      <span style={{ fontWeight: 500 }}>{pair.risk}</span>
                      <span style={{ color: '#888', marginLeft: 8, fontSize: 12 }}>→ {pair.measure}</span>
                    </Checkbox>
                  </Col>
                ))}
              </Row>
            </Checkbox.Group>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
